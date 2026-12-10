import { config } from './config.js';
import { decrypt, encrypt, mask } from './crypto.js';
import { all, get, logActivity, run } from './db.js';

/** Settings that hold credentials. Stored encrypted and never returned in clear text. */
export const SECRET_KEYS = new Set([
  'llm.apiKey',
  'email.password',
  'search.tavilyKey',
  'search.braveKey',
]);

export const DEFAULTS: Record<string, string> = {
  'llm.provider': config.llm.provider || 'openai',
  'llm.model': config.llm.model || '',
  'llm.baseUrl': config.llm.baseUrl || '',
  'llm.apiKey': config.llm.apiKey || '',
  'llm.temperature': '0.4',
  'llm.embeddingModel': '',
  'llm.transcribeModel': '',
  'assistant.name': 'Kairo',
  'profile.name': '',
  'profile.about': '',
  timezone: config.timezone,
  /** ask = every write needs approval; balanced = low-risk writes run, outward actions ask; auto = only critical asks */
  autonomy: 'balanced',
  'brief.enabled': 'true',
  'brief.time': '08:00',
  'checkins.enabled': 'true',
  'memory.autoExtract': 'true',
  'email.imapHost': '',
  'email.imapPort': '993',
  'email.smtpHost': '',
  'email.smtpPort': '465',
  'email.user': '',
  'email.password': '',
  'email.from': '',
  webhooks: '[]',
  'search.tavilyKey': config.search.tavilyKey,
  'search.braveKey': config.search.braveKey,
  'search.searxngUrl': config.search.searxngUrl,
};

export function getSetting(key: string): string {
  const row = get<{ value: string; secret: number }>('SELECT value, secret FROM settings WHERE key = ?', key);
  if (!row) return DEFAULTS[key] ?? '';
  if (row.secret) {
    try {
      return decrypt(row.value);
    } catch {
      return '';
    }
  }
  return row.value;
}

export function setSetting(key: string, value: string) {
  const secret = SECRET_KEYS.has(key);
  run(
    `INSERT INTO settings (key, value, secret) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, secret = excluded.secret`,
    key,
    secret && value ? encrypt(value) : value,
    secret ? 1 : 0,
  );
}

export function setSettings(values: Record<string, unknown>) {
  const changed: string[] = [];
  for (const [key, raw] of Object.entries(values)) {
    if (!(key in DEFAULTS)) continue;
    const value = typeof raw === 'string' ? raw : JSON.stringify(raw);
    // Masked placeholders coming back from the app mean "unchanged".
    if (SECRET_KEYS.has(key) && value.includes('••••')) continue;
    setSetting(key, value);
    changed.push(key);
  }
  if (changed.length) logActivity('settings', `Updated ${changed.join(', ')}`);
  return changed;
}

/** Everything the app may see. Secrets are masked. */
export function publicSettings() {
  const out: Record<string, string> = {};
  const stored = new Map(all<{ key: string }>('SELECT key FROM settings').map((r) => [r.key, true]));
  for (const key of Object.keys(DEFAULTS)) {
    const value = getSetting(key);
    out[key] = SECRET_KEYS.has(key) ? mask(value) : value;
  }
  out['_configured'] = String(Boolean(getSetting('llm.apiKey')) || getSetting('llm.provider') === 'ollama');
  out['_stored'] = String(stored.size);
  return out;
}

export const bool = (key: string) => getSetting(key) === 'true';
