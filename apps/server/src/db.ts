import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

const migrations: string[] = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, secret INTEGER NOT NULL DEFAULT 0);

   CREATE TABLE IF NOT EXISTS messages (
     id TEXT PRIMARY KEY,
     conversation_id TEXT NOT NULL DEFAULT 'main',
     role TEXT NOT NULL,              -- user | assistant | tool | system
     content TEXT NOT NULL DEFAULT '',
     tool_calls TEXT,                 -- JSON array for assistant turns that call tools
     tool_call_id TEXT,
     name TEXT,
     source TEXT NOT NULL DEFAULT 'chat', -- chat | proactive | reminder | job
     created_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);

   CREATE TABLE IF NOT EXISTS memories (
     id TEXT PRIMARY KEY,
     content TEXT NOT NULL,
     category TEXT NOT NULL DEFAULT 'fact', -- fact | preference | person | goal | rule
     importance INTEGER NOT NULL DEFAULT 3,
     embedding TEXT,
     source TEXT NOT NULL DEFAULT 'user',
     created_at TEXT NOT NULL,
     last_used_at TEXT
   );
   CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(content, content='memories', content_rowid='rowid');
   CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
     INSERT INTO memories_fts(rowid, content) VALUES (new.rowid, new.content);
   END;
   CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
     INSERT INTO memories_fts(memories_fts, rowid, content) VALUES ('delete', old.rowid, old.content);
   END;
   CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
     INSERT INTO memories_fts(memories_fts, rowid, content) VALUES ('delete', old.rowid, old.content);
     INSERT INTO memories_fts(rowid, content) VALUES (new.rowid, new.content);
   END;

   CREATE TABLE IF NOT EXISTS tasks (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     notes TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'open', -- open | in_progress | waiting | done | cancelled
     priority TEXT NOT NULL DEFAULT 'medium',
     due_at TEXT,
     goal_id TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );

   CREATE TABLE IF NOT EXISTS reminders (
     id TEXT PRIMARY KEY,
     text TEXT NOT NULL,
     fire_at TEXT NOT NULL,
     cron TEXT,                        -- optional repeat rule (cron syntax)
     task_id TEXT,
     status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | fired | cancelled
     created_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(status, fire_at);

   CREATE TABLE IF NOT EXISTS goals (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     why TEXT NOT NULL DEFAULT '',
     plan TEXT NOT NULL DEFAULT '[]',  -- JSON array of {step, done}
     status TEXT NOT NULL DEFAULT 'active',
     check_in_cron TEXT,
     last_check_in_at TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );

   CREATE TABLE IF NOT EXISTS approvals (
     id TEXT PRIMARY KEY,
     tool TEXT NOT NULL,
     args TEXT NOT NULL,
     summary TEXT NOT NULL,
     risk TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected | executed | failed | expired
     result TEXT,
     conversation_id TEXT NOT NULL DEFAULT 'main',
     created_at TEXT NOT NULL,
     decided_at TEXT
   );

   CREATE TABLE IF NOT EXISTS jobs (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,               -- agent_run | brief | goal_check_in
     payload TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'queued', -- queued | running | done | failed
     result TEXT,
     attempts INTEGER NOT NULL DEFAULT 0,
     run_after TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_jobs_queue ON jobs(status, run_after);

   CREATE TABLE IF NOT EXISTS activity (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,               -- tool_call | approval | reminder | job | proactive | settings | error
     summary TEXT NOT NULL,
     detail TEXT,
     created_at TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS idx_activity_time ON activity(created_at);

   CREATE TABLE IF NOT EXISTS devices (
     token TEXT PRIMARY KEY,
     platform TEXT,
     created_at TEXT NOT NULL
   );`,
];

db.exec('CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY)');
const applied = new Set(
  (db.prepare('SELECT version FROM _migrations').all() as { version: number }[]).map((r) => r.version),
);
migrations.forEach((sql, i) => {
  if (applied.has(i + 1)) return;
  db.exec('BEGIN');
  try {
    db.exec(sql);
    db.prepare('INSERT INTO _migrations (version) VALUES (?)').run(i + 1);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

export const now = () => new Date().toISOString();
export const id = () => randomUUID();

export type Row = Record<string, unknown>;
export function all<T = Row>(sql: string, ...params: (string | number | null)[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}
export function get<T = Row>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}
export function run(sql: string, ...params: (string | number | null)[]) {
  return db.prepare(sql).run(...params);
}

export function logActivity(kind: string, summary: string, detail?: unknown) {
  run(
    'INSERT INTO activity (id, kind, summary, detail, created_at) VALUES (?, ?, ?, ?, ?)',
    id(),
    kind,
    summary.slice(0, 500),
    detail === undefined ? null : JSON.stringify(detail).slice(0, 8000),
    now(),
  );
}
