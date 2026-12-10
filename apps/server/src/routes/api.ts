import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { resolveApproval, runAgent } from '../agent/agent.js';
import { pendingApprovals, recentApprovals } from '../agent/guardian.js';
import { all, get, id, logActivity, now, run } from '../db.js';
import { createProvider, llm, PRESETS, providerConfigFromSettings } from '../llm/index.js';
import { visibleMessages } from '../services/conversation.js';
import { forget, listMemories, remember } from '../services/memory.js';
import { notify } from '../services/push.js';
import { enqueue } from '../services/scheduler.js';
import { publicSettings, setSettings } from '../settings.js';
import { TOOLS } from '../tools/index.js';
import { nextCronRun } from '../tools/core.js';
import { getSetting } from '../settings.js';

function parse<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const r = schema.safeParse(body ?? {});
  if (!r.success) throw Object.assign(new Error(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')), { statusCode: 400 });
  return r.data;
}

export async function apiRoutes(app: FastifyInstance) {
  // ---- Chat ----
  app.get('/api/messages', async (req) => {
    const q = req.query as { before?: string; limit?: string; conversation?: string };
    return { messages: visibleMessages(q.conversation ?? 'main', q.before, Math.min(Number(q.limit ?? 50), 200)) };
  });

  app.post('/api/chat', async (req) => {
    const body = parse(z.object({ text: z.string().min(1).max(20_000), conversation: z.string().optional() }), req.body);
    const result = await runAgent({ conversationId: body.conversation ?? 'main', userText: body.text });
    return { reply: result.reply, approvals: result.approvals, toolsUsed: result.toolsUsed };
  });

  app.post('/api/transcribe', async (req, reply) => {
    const file = await req.file();
    if (!file) return reply.code(400).send({ error: 'Send an audio file in field "file"' });
    const provider = llm();
    if (!provider.transcribe) return reply.code(400).send({ error: 'Your LLM provider has no speech-to-text. Set a transcribe model in Settings, or use OpenAI or Groq.' });
    const text = await provider.transcribe(await file.toBuffer(), file.filename || 'audio.m4a', file.mimetype || 'audio/m4a');
    return { text };
  });

  // ---- Approvals & activity ----
  app.get('/api/approvals', async () => ({ pending: pendingApprovals(), recent: recentApprovals(50) }));
  app.post('/api/approvals/:id/:decision', async (req) => {
    const { id: approvalId, decision } = req.params as { id: string; decision: string };
    if (!['approve', 'reject'].includes(decision)) throw Object.assign(new Error('decision must be approve or reject'), { statusCode: 400 });
    return resolveApproval(approvalId, decision === 'approve');
  });
  app.get('/api/activity', async (req) => {
    const limit = Math.min(Number((req.query as { limit?: string }).limit ?? 100), 500);
    return { activity: all('SELECT * FROM activity ORDER BY created_at DESC LIMIT ?', limit) };
  });

  // ---- Tasks ----
  app.get('/api/tasks', async (req) => {
    const status = (req.query as { status?: string }).status;
    return {
      tasks: status && status !== 'all'
        ? all("SELECT * FROM tasks WHERE status = ? ORDER BY COALESCE(due_at,'9999'), created_at DESC", status)
        : all("SELECT * FROM tasks ORDER BY CASE status WHEN 'done' THEN 1 WHEN 'cancelled' THEN 2 ELSE 0 END, COALESCE(due_at,'9999'), created_at DESC LIMIT 300"),
    };
  });
  const taskBody = z.object({
    title: z.string().min(1).max(300).optional(),
    notes: z.string().max(5000).optional(),
    status: z.enum(['open', 'in_progress', 'waiting', 'done', 'cancelled']).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    due_at: z.string().nullable().optional(),
  });
  app.post('/api/tasks', async (req) => {
    const b = parse(taskBody.extend({ title: z.string().min(1).max(300) }), req.body);
    const t = { id: id(), created_at: now() };
    run('INSERT INTO tasks (id, title, notes, status, priority, due_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      t.id, b.title, b.notes ?? '', b.status ?? 'open', b.priority ?? 'medium', b.due_at ?? null, t.created_at, t.created_at);
    return get('SELECT * FROM tasks WHERE id = ?', t.id);
  });
  app.patch('/api/tasks/:id', async (req) => {
    const b = parse(taskBody, req.body);
    const taskId = (req.params as { id: string }).id;
    for (const [k, v] of Object.entries(b)) run(`UPDATE tasks SET ${k} = ?, updated_at = ? WHERE id = ?`, (v ?? null) as string | null, now(), taskId);
    return get('SELECT * FROM tasks WHERE id = ?', taskId);
  });
  app.delete('/api/tasks/:id', async (req) => ({ deleted: Number(run('DELETE FROM tasks WHERE id = ?', (req.params as { id: string }).id).changes) }));

  // ---- Reminders ----
  app.get('/api/reminders', async () => ({ reminders: all("SELECT * FROM reminders WHERE status = 'scheduled' ORDER BY fire_at") }));
  app.post('/api/reminders', async (req) => {
    const b = parse(z.object({ text: z.string().min(1), at: z.string().optional(), cron: z.string().optional() }), req.body);
    const fireAt = b.at ?? (b.cron ? nextCronRun(b.cron, getSetting('timezone') || 'UTC') : null);
    if (!fireAt || Number.isNaN(new Date(fireAt).getTime())) throw Object.assign(new Error('Give a valid "at" or "cron"'), { statusCode: 400 });
    const rid = id();
    run('INSERT INTO reminders (id, text, fire_at, cron, created_at) VALUES (?, ?, ?, ?, ?)', rid, b.text, new Date(fireAt).toISOString(), b.cron ?? null, now());
    return get('SELECT * FROM reminders WHERE id = ?', rid);
  });
  app.delete('/api/reminders/:id', async (req) => ({
    cancelled: Number(run("UPDATE reminders SET status = 'cancelled' WHERE id = ?", (req.params as { id: string }).id).changes),
  }));

  // ---- Goals ----
  app.get('/api/goals', async () => ({
    goals: all<{ plan: string }>("SELECT * FROM goals WHERE status != 'dropped' ORDER BY created_at DESC").map((g) => ({ ...g, plan: JSON.parse(g.plan) })),
  }));

  // ---- Memory ----
  app.get('/api/memories', async (req) => ({ memories: listMemories((req.query as { q?: string }).q) }));
  app.post('/api/memories', async (req) => {
    const b = parse(z.object({ content: z.string().min(1).max(1000), category: z.string().optional(), importance: z.number().int().min(1).max(5).optional() }), req.body);
    return remember(b.content, b.category ?? 'fact', b.importance ?? 3, 'user');
  });
  app.delete('/api/memories/:id', async (req) => ({ deleted: forget((req.params as { id: string }).id) }));

  // ---- Settings ----
  app.get('/api/settings', async () => ({ settings: publicSettings(), providers: PRESETS, tools: TOOLS.map((t) => ({ name: t.name, risk: t.risk, description: t.description })) }));
  app.put('/api/settings', async (req) => ({ changed: setSettings(parse(z.record(z.string(), z.unknown()), req.body)), settings: publicSettings() }));
  app.post('/api/settings/test-llm', async () => {
    const started = Date.now();
    const provider = createProvider(providerConfigFromSettings());
    const res = await provider.chat({ messages: [{ role: 'user', content: 'Reply with exactly: ok' }], maxTokens: 10, temperature: 0 });
    return { ok: true, provider: provider.id, model: provider.model, reply: res.content.trim(), ms: Date.now() - started };
  });

  // ---- Devices & proactive ----
  app.post('/api/devices', async (req) => {
    const b = parse(z.object({ token: z.string().min(10).max(300), platform: z.string().optional() }), req.body);
    run('INSERT OR REPLACE INTO devices (token, platform, created_at) VALUES (?, ?, ?)', b.token, b.platform ?? null, now());
    logActivity('settings', `Registered a ${b.platform ?? ''} device for notifications`);
    return { ok: true };
  });
  app.post('/api/notify/test', async () => notify('Kairo', 'Notifications are working. I\'ll ping you here when something needs you.', { type: 'test' }));
  app.post('/api/brief/now', async () => ({ jobId: enqueue('brief', {}) }));
  app.get('/api/jobs', async () => ({ jobs: all('SELECT id, kind, status, result, run_after, updated_at FROM jobs ORDER BY created_at DESC LIMIT 50') }));
}
