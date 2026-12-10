import { Cron } from 'croner';
import { all, get, id, logActivity, now, run } from '../db.js';
import { forget, recall, remember } from '../services/memory.js';
import { getSetting } from '../settings.js';
import { defineTool } from '../agent/types.js';

const str = (description: string) => ({ type: 'string', description });

export const timeTool = defineTool<{}>({
  name: 'get_current_time',
  description: "Current date and time in the user's time zone.",
  parameters: { type: 'object', properties: {} },
  risk: 'read',
  run: () => {
    const tz = getSetting('timezone') || 'UTC';
    return { iso: new Date().toISOString(), local: new Date().toLocaleString('en-US', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' }), timezone: tz };
  },
});

export const rememberTool = defineTool<{ content: string; category?: string; importance?: number }>({
  name: 'remember',
  description: 'Save a durable fact about the user, the people in their life, their preferences, routines, goals or standing rules. Use when the user shares something worth knowing later.',
  parameters: {
    type: 'object',
    properties: {
      content: str('The fact, written as a short standalone sentence.'),
      category: { type: 'string', enum: ['fact', 'preference', 'person', 'goal', 'rule'] },
      importance: { type: 'integer', minimum: 1, maximum: 5, description: '5 = always relevant' },
    },
    required: ['content'],
  },
  risk: 'internal',
  summarize: (a) => `Remember: ${a.content}`,
  run: (a) => remember(a.content, a.category, a.importance ?? 3, 'agent'),
});

export const recallTool = defineTool<{ query: string }>({
  name: 'recall',
  description: 'Search long-term memory for anything relevant to a topic, person or request.',
  parameters: { type: 'object', properties: { query: str('What to look for') }, required: ['query'] },
  risk: 'read',
  run: (a) => recall(a.query, 10),
});

export const forgetTool = defineTool<{ what: string }>({
  name: 'forget',
  description: 'Delete memories matching an id or text. Use when the user asks you to forget something.',
  parameters: { type: 'object', properties: { what: str('Memory id or text to match') }, required: ['what'] },
  risk: 'internal',
  summarize: (a) => `Forget memories matching "${a.what}"`,
  run: (a) => ({ deleted: forget(a.what) }),
});

export const createTaskTool = defineTool<{ title: string; notes?: string; due_at?: string; priority?: string; goal_id?: string }>({
  name: 'create_task',
  description: "Add a to-do to the user's task list.",
  parameters: {
    type: 'object',
    properties: {
      title: str('Short task title, starting with a verb'),
      notes: str('Details'),
      due_at: str('ISO 8601 due date-time, if any'),
      priority: { type: 'string', enum: ['low', 'medium', 'high'] },
      goal_id: str('Goal this task belongs to'),
    },
    required: ['title'],
  },
  risk: 'internal',
  summarize: (a) => `Add task "${a.title}"`,
  run: (a) => {
    const t = { id: id(), title: a.title, notes: a.notes ?? '', priority: a.priority ?? 'medium', due_at: a.due_at ?? null, goal_id: a.goal_id ?? null, created_at: now() };
    run('INSERT INTO tasks (id, title, notes, priority, due_at, goal_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      t.id, t.title, t.notes, t.priority, t.due_at, t.goal_id, t.created_at, t.created_at);
    return t;
  },
});

export const listTasksTool = defineTool<{ status?: string }>({
  name: 'list_tasks',
  description: "List the user's tasks. Defaults to open ones.",
  parameters: { type: 'object', properties: { status: { type: 'string', enum: ['open', 'in_progress', 'waiting', 'done', 'all'] } } },
  risk: 'read',
  run: (a) =>
    a.status === 'all'
      ? all('SELECT * FROM tasks ORDER BY updated_at DESC LIMIT 100')
      : all("SELECT * FROM tasks WHERE status = ? ORDER BY COALESCE(due_at, '9999') ASC LIMIT 100", a.status ?? 'open'),
});

export const updateTaskTool = defineTool<{ id: string; status?: string; title?: string; notes?: string; due_at?: string; priority?: string }>({
  name: 'update_task',
  description: 'Change a task: mark done, rename, reschedule, add notes.',
  parameters: {
    type: 'object',
    properties: {
      id: str('Task id'),
      status: { type: 'string', enum: ['open', 'in_progress', 'waiting', 'done', 'cancelled'] },
      title: str('New title'), notes: str('New notes'), due_at: str('New ISO due date-time'),
      priority: { type: 'string', enum: ['low', 'medium', 'high'] },
    },
    required: ['id'],
  },
  risk: 'internal',
  summarize: (a) => `Update task ${a.id}${a.status ? ` to ${a.status}` : ''}`,
  run: (a) => {
    const t = get('SELECT * FROM tasks WHERE id = ?', a.id);
    if (!t) return { error: 'No task with that id' };
    for (const f of ['status', 'title', 'notes', 'due_at', 'priority'] as const) {
      if (a[f] !== undefined) run(`UPDATE tasks SET ${f} = ?, updated_at = ? WHERE id = ?`, a[f]!, now(), a.id);
    }
    return get('SELECT * FROM tasks WHERE id = ?', a.id);
  },
});

export function nextCronRun(cron: string, tz: string): string | null {
  try {
    return new Cron(cron, { timezone: tz }).nextRun()?.toISOString() ?? null;
  } catch {
    return null;
  }
}

export const reminderTool = defineTool<{ text: string; at?: string; cron?: string; task_id?: string }>({
  name: 'set_reminder',
  description:
    'Schedule a push notification to the user. Give `at` (ISO 8601 with offset) for a one-off, or `cron` (5-field cron in the user time zone, e.g. "0 9 * * 1-5") to repeat.',
  parameters: {
    type: 'object',
    properties: { text: str('What to remind them of'), at: str('ISO 8601 date-time'), cron: str('Repeat rule in cron syntax'), task_id: str('Related task id') },
    required: ['text'],
  },
  risk: 'internal',
  summarize: (a) => `Remind "${a.text}" ${a.cron ? `on schedule ${a.cron}` : `at ${a.at}`}`,
  run: (a) => {
    const tz = getSetting('timezone') || 'UTC';
    const fireAt = a.at ? new Date(a.at) : a.cron ? new Date(nextCronRun(a.cron, tz) ?? NaN) : new Date(NaN);
    if (Number.isNaN(fireAt.getTime())) return { error: 'Give a valid ISO `at` time or a valid cron rule.' };
    const r = { id: id(), text: a.text, fire_at: fireAt.toISOString(), cron: a.cron ?? null, task_id: a.task_id ?? null };
    run('INSERT INTO reminders (id, text, fire_at, cron, task_id, created_at) VALUES (?, ?, ?, ?, ?, ?)', r.id, r.text, r.fire_at, r.cron, r.task_id, now());
    return r;
  },
});

export const listRemindersTool = defineTool<{}>({
  name: 'list_reminders',
  description: 'List scheduled reminders.',
  parameters: { type: 'object', properties: {} },
  risk: 'read',
  run: () => all("SELECT * FROM reminders WHERE status = 'scheduled' ORDER BY fire_at LIMIT 100"),
});

export const cancelReminderTool = defineTool<{ id: string }>({
  name: 'cancel_reminder',
  description: 'Cancel a scheduled reminder.',
  parameters: { type: 'object', properties: { id: str('Reminder id') }, required: ['id'] },
  risk: 'internal',
  summarize: (a) => `Cancel reminder ${a.id}`,
  run: (a) => ({ cancelled: Number(run("UPDATE reminders SET status = 'cancelled' WHERE id = ?", a.id).changes) }),
});

export const createGoalTool = defineTool<{ title: string; why?: string; steps: string[]; check_in_cron?: string }>({
  name: 'create_goal',
  description:
    'Turn a longer-term goal into a tracked plan of concrete steps. Kairo checks in on goals on the given schedule, adjusts the plan, and nudges the user.',
  parameters: {
    type: 'object',
    properties: {
      title: str('The goal'), why: str('Why it matters to the user'),
      steps: { type: 'array', items: { type: 'string' }, description: 'Ordered, concrete steps' },
      check_in_cron: str('How often to check in, cron syntax, e.g. "0 19 * * 0" for Sunday 7pm'),
    },
    required: ['title', 'steps'],
  },
  risk: 'internal',
  summarize: (a) => `Create goal "${a.title}" with ${a.steps?.length ?? 0} steps`,
  run: (a) => {
    const g = { id: id(), title: a.title, why: a.why ?? '', plan: JSON.stringify((a.steps ?? []).map((s) => ({ step: s, done: false }))), check_in_cron: a.check_in_cron ?? '0 19 * * 0' };
    run('INSERT INTO goals (id, title, why, plan, check_in_cron, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', g.id, g.title, g.why, g.plan, g.check_in_cron, now(), now());
    return { ...g, plan: JSON.parse(g.plan) };
  },
});

export const listGoalsTool = defineTool<{}>({
  name: 'list_goals',
  description: "List the user's active goals and plan progress.",
  parameters: { type: 'object', properties: {} },
  risk: 'read',
  run: () => all<{ plan: string }>("SELECT * FROM goals WHERE status = 'active'").map((g) => ({ ...g, plan: JSON.parse(g.plan) })),
});

export const updateGoalTool = defineTool<{ id: string; done_steps?: number[]; add_steps?: string[]; status?: string }>({
  name: 'update_goal',
  description: 'Mark goal steps done (by index from 0), add steps, or change status (active, paused, achieved, dropped).',
  parameters: {
    type: 'object',
    properties: {
      id: str('Goal id'),
      done_steps: { type: 'array', items: { type: 'integer' } },
      add_steps: { type: 'array', items: { type: 'string' } },
      status: { type: 'string', enum: ['active', 'paused', 'achieved', 'dropped'] },
    },
    required: ['id'],
  },
  risk: 'internal',
  summarize: (a) => `Update goal ${a.id}`,
  run: (a) => {
    const g = get<{ plan: string }>('SELECT * FROM goals WHERE id = ?', a.id);
    if (!g) return { error: 'No goal with that id' };
    const plan = JSON.parse(g.plan) as { step: string; done: boolean }[];
    for (const i of a.done_steps ?? []) if (plan[i]) plan[i].done = true;
    for (const s of a.add_steps ?? []) plan.push({ step: s, done: false });
    run('UPDATE goals SET plan = ?, status = COALESCE(?, status), updated_at = ? WHERE id = ?', JSON.stringify(plan), a.status ?? null, now(), a.id);
    return { id: a.id, plan, status: a.status };
  },
});

export const backgroundTaskTool = defineTool<{ instructions: string; delay_minutes?: number }>({
  name: 'start_background_task',
  description:
    'Hand off longer work to run in the background, even after the user closes the app (research, multi-step planning, monitoring). The result is posted to the chat and pushed as a notification.',
  parameters: {
    type: 'object',
    properties: { instructions: str('Complete instructions for the background run'), delay_minutes: { type: 'integer', minimum: 0, description: 'Start later' } },
    required: ['instructions'],
  },
  risk: 'internal',
  summarize: (a) => `Background task: ${a.instructions.slice(0, 120)}`,
  run: (a, ctx) => {
    const jobId = id();
    const runAfter = new Date(Date.now() + (a.delay_minutes ?? 0) * 60_000).toISOString();
    run('INSERT INTO jobs (id, kind, payload, run_after, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      jobId, 'agent_run', JSON.stringify({ instructions: a.instructions, conversationId: ctx.conversationId }), runAfter, now(), now());
    logActivity('job', `Queued background task: ${a.instructions.slice(0, 120)}`);
    return { job_id: jobId, starts_at: runAfter, note: 'Running in the background. The user will be notified when it finishes.' };
  },
});

export const coreTools = [
  timeTool, rememberTool, recallTool, forgetTool,
  createTaskTool, listTasksTool, updateTaskTool,
  reminderTool, listRemindersTool, cancelReminderTool,
  createGoalTool, listGoalsTool, updateGoalTool,
  backgroundTaskTool,
];
