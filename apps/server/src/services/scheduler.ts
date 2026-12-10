import { Cron } from 'croner';
import { runAgent } from '../agent/agent.js';
import { expireOldApprovals } from '../agent/guardian.js';
import { all, get, id, logActivity, now, run } from '../db.js';
import { nextCronRun } from '../tools/core.js';
import { bool, getSetting, setSetting } from '../settings.js';
import { saveMessage } from './conversation.js';
import { notify } from './push.js';

let ticking = false;

function localParts(tz: string, d = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
}

async function fireReminders() {
  const due = all<{ id: string; text: string; cron: string | null }>(
    "SELECT id, text, cron FROM reminders WHERE status = 'scheduled' AND fire_at <= ? ORDER BY fire_at LIMIT 20", now(),
  );
  const tz = getSetting('timezone') || 'UTC';
  for (const r of due) {
    saveMessage('main', { role: 'assistant', content: `⏰ Reminder: ${r.text}` }, 'reminder');
    await notify('Reminder', r.text, { type: 'reminder', id: r.id });
    const next = r.cron ? nextCronRun(r.cron, tz) : null;
    if (next) run('UPDATE reminders SET fire_at = ? WHERE id = ?', next, r.id);
    else run("UPDATE reminders SET status = 'fired' WHERE id = ?", r.id);
    logActivity('reminder', `Reminded: ${r.text}`);
  }
}

export function enqueue(kind: string, payload: Record<string, unknown>, runAfter = new Date()) {
  const jobId = id();
  run('INSERT INTO jobs (id, kind, payload, run_after, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    jobId, kind, JSON.stringify(payload), runAfter.toISOString(), now(), now());
  return jobId;
}

async function runJobs() {
  const jobs = all<{ id: string; kind: string; payload: string; attempts: number }>(
    "SELECT id, kind, payload, attempts FROM jobs WHERE status = 'queued' AND run_after <= ? ORDER BY run_after LIMIT 3", now(),
  );
  for (const job of jobs) {
    run("UPDATE jobs SET status = 'running', attempts = attempts + 1, updated_at = ? WHERE id = ?", now(), job.id);
    const payload = JSON.parse(job.payload);
    try {
      let title = 'Kairo';
      let instructions = '';
      if (job.kind === 'agent_run') {
        title = 'Background task finished';
        instructions = `Carry out this background task end to end with your tools, then report the result to the user in a short message: ${payload.instructions}`;
      } else if (job.kind === 'brief') {
        title = 'Your morning brief';
        instructions =
          "Write the user's morning brief. Check today's tasks, overdue items, reminders, active goals and (if email is connected) important unread email. " +
          'Open with the one thing that matters most today. Then at most 5 short lines. End with one proactive suggestion you can take off their plate. Keep it under 120 words.';
      } else if (job.kind === 'goal_check_in') {
        const goal = get<{ title: string; plan: string }>('SELECT title, plan FROM goals WHERE id = ?', payload.goalId);
        if (!goal) throw new Error('Goal no longer exists');
        title = `Check-in: ${goal.title}`;
        instructions =
          `Run a check-in on the goal "${goal.title}" (id ${payload.goalId}). Plan: ${goal.plan}. ` +
          'Look at related tasks, decide the next concrete step, adjust the plan with update_goal if needed, and ask the user one short question about progress.';
        run('UPDATE goals SET last_check_in_at = ? WHERE id = ?', now(), payload.goalId);
      } else {
        throw new Error(`Unknown job kind ${job.kind}`);
      }
      const result = await runAgent({ conversationId: payload.conversationId ?? 'main', userText: instructions, source: job.kind, hidden: true });
      run("UPDATE jobs SET status = 'done', result = ?, updated_at = ? WHERE id = ?", result.reply.slice(0, 4000), now(), job.id);
      const waiting = result.approvals.length;
      await notify(
        waiting ? `${title} · ${waiting} waiting for your OK` : title,
        result.reply.slice(0, 240),
        { type: waiting ? 'approval' : job.kind, jobId: job.id },
      );
      logActivity('job', `${title}`, { jobId: job.id });
    } catch (err) {
      const retry = job.attempts + 1 < 3;
      run('UPDATE jobs SET status = ?, result = ?, run_after = ?, updated_at = ? WHERE id = ?',
        retry ? 'queued' : 'failed', String(err), new Date(Date.now() + 5 * 60_000).toISOString(), now(), job.id);
      logActivity('error', `Job ${job.kind} failed${retry ? ', will retry' : ''}: ${(err as Error).message}`);
    }
  }
}

function scheduleBrief() {
  if (!bool('brief.enabled')) return;
  const tz = getSetting('timezone') || 'UTC';
  const { date, time } = localParts(tz);
  const target = getSetting('brief.time') || '08:00';
  if (time >= target && getSetting('state.lastBriefDate') !== date) {
    setSetting('state.lastBriefDate', date);
    enqueue('brief', {});
  }
}

function scheduleGoalCheckIns() {
  if (!bool('checkins.enabled')) return;
  const tz = getSetting('timezone') || 'UTC';
  const goals = all<{ id: string; check_in_cron: string | null; last_check_in_at: string | null; created_at: string }>(
    "SELECT id, check_in_cron, last_check_in_at, created_at FROM goals WHERE status = 'active' AND check_in_cron IS NOT NULL",
  );
  for (const g of goals) {
    try {
      const since = new Date(g.last_check_in_at ?? g.created_at);
      const next = new Cron(g.check_in_cron!, { timezone: tz }).nextRun(since);
      const already = get("SELECT 1 FROM jobs WHERE kind = 'goal_check_in' AND status IN ('queued','running') AND payload LIKE ?", `%${g.id}%`);
      if (next && next <= new Date() && !already) enqueue('goal_check_in', { goalId: g.id });
    } catch {
      /* invalid cron: ignore */
    }
  }
}

export async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await fireReminders();
    scheduleBrief();
    scheduleGoalCheckIns();
    expireOldApprovals();
    await runJobs();
  } catch (err) {
    logActivity('error', 'Scheduler tick failed', String(err));
  } finally {
    ticking = false;
  }
}

export function startScheduler(intervalMs = 30_000) {
  // Jobs left running by a crash go back in the queue.
  run("UPDATE jobs SET status = 'queued' WHERE status = 'running'");
  const timer = setInterval(() => void tick(), intervalMs);
  void tick();
  return () => clearInterval(timer);
}
