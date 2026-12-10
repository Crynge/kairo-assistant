import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function env(name: string, fallback = ''): string {
  return process.env[name]?.trim() || fallback;
}

const dataDir = resolve(env('KAIRO_DATA_DIR', './data'));
mkdirSync(dataDir, { recursive: true });

const accessToken = env('KAIRO_ACCESS_TOKEN');
const secret = env('KAIRO_SECRET');

export const config = {
  port: Number(env('PORT', '8787')),
  host: env('HOST', '0.0.0.0'),
  dataDir,
  dbPath: resolve(env('KAIRO_DB_PATH', `${dataDir}/kairo.db`)),
  /** Bearer token the mobile app uses. Generated per boot (and printed) when unset, which is fine for local dev only. */
  accessToken: accessToken || randomBytes(24).toString('base64url'),
  accessTokenGenerated: !accessToken,
  /** Key used to encrypt API keys and passwords at rest. */
  secret: secret || 'kairo-dev-secret-change-me',
  secretIsDefault: !secret,
  timezone: env('KAIRO_TIMEZONE', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
  /** Optional LLM defaults from env. Values saved from the app override these. */
  llm: {
    provider: env('LLM_PROVIDER'),
    apiKey: env('LLM_API_KEY'),
    model: env('LLM_MODEL'),
    baseUrl: env('LLM_BASE_URL'),
  },
  search: {
    tavilyKey: env('TAVILY_API_KEY'),
    braveKey: env('BRAVE_API_KEY'),
    searxngUrl: env('SEARXNG_URL'),
  },
  logLevel: env('LOG_LEVEL', 'info'),
};

mkdirSync(dirname(config.dbPath), { recursive: true });
