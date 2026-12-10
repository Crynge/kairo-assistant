import { all, get, id, now, run } from '../db.js';
import { llm } from '../llm/index.js';
import { bool } from '../settings.js';

export interface Memory {
  id: string;
  content: string;
  category: string;
  importance: number;
  created_at: string;
  last_used_at: string | null;
  score?: number;
}

function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

async function tryEmbed(text: string): Promise<number[] | null> {
  try {
    const p = llm();
    if (!p.embed) return null;
    const [v] = await p.embed([text]);
    return v ?? null;
  } catch {
    return null; // embeddings are optional; keyword search still works
  }
}

export async function remember(content: string, category = 'fact', importance = 3, source = 'user'): Promise<Memory> {
  const clean = content.trim();
  const dupe = get<Memory>('SELECT * FROM memories WHERE lower(content) = lower(?)', clean);
  if (dupe) return dupe;
  const embedding = await tryEmbed(clean);
  const mem = { id: id(), content: clean, category, importance: Math.max(1, Math.min(5, importance)), created_at: now() };
  run(
    'INSERT INTO memories (id, content, category, importance, embedding, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    mem.id, mem.content, mem.category, mem.importance, embedding ? JSON.stringify(embedding) : null, source, mem.created_at,
  );
  return { ...mem, last_used_at: null };
}

function ftsQuery(q: string) {
  const words = q.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  return words.slice(0, 12).map((w) => `"${w}"*`).join(' OR ');
}

/** Hybrid recall: semantic similarity when embeddings exist, plus FTS keyword match, plus importance. */
export async function recall(query: string, limit = 8): Promise<Memory[]> {
  const scores = new Map<string, number>();
  const fq = ftsQuery(query);
  if (fq) {
    const rows = all<{ id: string; rank: number }>(
      `SELECT m.id, bm25(memories_fts) AS rank FROM memories_fts JOIN memories m ON m.rowid = memories_fts.rowid
       WHERE memories_fts MATCH ? ORDER BY rank LIMIT 30`, fq,
    );
    rows.forEach((r, i) => scores.set(r.id, (scores.get(r.id) ?? 0) + 1 / (i + 1)));
  }
  const qv = await tryEmbed(query);
  if (qv) {
    const rows = all<{ id: string; embedding: string }>('SELECT id, embedding FROM memories WHERE embedding IS NOT NULL');
    for (const r of rows) {
      const sim = cosine(qv, JSON.parse(r.embedding));
      if (sim > 0.25) scores.set(r.id, (scores.get(r.id) ?? 0) + sim * 2);
    }
  }
  const ids = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  const out: Memory[] = [];
  for (const [mid, score] of ids) {
    const m = get<Memory>('SELECT id, content, category, importance, created_at, last_used_at FROM memories WHERE id = ?', mid);
    if (m) out.push({ ...m, score: Number(score.toFixed(3)) });
  }
  if (out.length) run(`UPDATE memories SET last_used_at = ? WHERE id IN (${out.map(() => '?').join(',')})`, now(), ...out.map((m) => m.id));
  return out;
}

/** Highest-importance memories, always given to the model as standing context. */
export function coreMemories(limit = 25): Memory[] {
  return all<Memory>(
    `SELECT id, content, category, importance, created_at, last_used_at FROM memories
     ORDER BY importance DESC, COALESCE(last_used_at, created_at) DESC LIMIT ?`, limit,
  );
}

export function listMemories(search?: string): Memory[] {
  if (search) {
    return all<Memory>(
      `SELECT id, content, category, importance, created_at, last_used_at FROM memories WHERE content LIKE ? ORDER BY created_at DESC LIMIT 500`,
      `%${search}%`,
    );
  }
  return all<Memory>('SELECT id, content, category, importance, created_at, last_used_at FROM memories ORDER BY created_at DESC LIMIT 500');
}

export function forget(idOrText: string): number {
  const byId = run('DELETE FROM memories WHERE id = ?', idOrText);
  if (Number(byId.changes)) return Number(byId.changes);
  return Number(run('DELETE FROM memories WHERE content LIKE ?', `%${idOrText}%`).changes);
}

/** After a conversation turn, pull out durable facts the user stated. Runs in the background. */
export async function extractMemories(userText: string, assistantText: string) {
  if (!bool('memory.autoExtract') || userText.trim().length < 12) return [];
  const existing = coreMemories(40).map((m) => `- ${m.content}`).join('\n');
  const res = await llm().chat({
    json: true,
    temperature: 0,
    maxTokens: 500,
    messages: [
      {
        role: 'system',
        content:
          'You maintain a personal assistant\'s long-term memory. Extract durable facts the USER stated about themselves, their people, preferences, routines, goals or standing rules. ' +
          'Skip small talk, one-off requests, anything already known, passwords, card or ID numbers, and anything about health or money unless the user explicitly asked you to remember it. ' +
          'Return JSON: {"memories":[{"content":"...","category":"fact|preference|person|goal|rule","importance":1-5}]}. Return {"memories":[]} when nothing qualifies.',
      },
      { role: 'user', content: `Already known:\n${existing || '(nothing)'}\n\nUser said:\n${userText}\n\nAssistant replied:\n${assistantText.slice(0, 1500)}` },
    ],
  });
  let parsed: { memories?: { content: string; category?: string; importance?: number }[] } = {};
  try {
    parsed = JSON.parse(res.content.replace(/^```(json)?|```$/g, '').trim());
  } catch {
    return [];
  }
  const saved: Memory[] = [];
  for (const m of parsed.memories ?? []) {
    if (m?.content && m.content.length < 400) saved.push(await remember(m.content, m.category ?? 'fact', m.importance ?? 3, 'auto'));
  }
  return saved;
}
