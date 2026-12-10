import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import { config } from './config.js';
import { safeEqual } from './crypto.js';
import './db.js';
import { LLMError } from './llm/types.js';
import { apiRoutes } from './routes/api.js';
import { startScheduler } from './services/scheduler.js';

export async function buildServer() {
  const app = Fastify({ logger: { level: config.logLevel }, bodyLimit: 2 * 1024 * 1024 });
  await app.register(cors, { origin: true });
  await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024, files: 1 } });

  app.get('/', async () => ({ name: 'Kairo', status: 'running', docs: 'https://github.com/Crynge/kairo-assistant' }));
  app.get('/api/health', async () => ({ ok: true, time: new Date().toISOString() }));

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api/') || req.url.startsWith('/api/health')) return;
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token || !safeEqual(token, config.accessToken)) {
      return reply.code(401).send({ error: 'Unauthorized. Use the access token from your server.' });
    }
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    const upstream = err instanceof LLMError ? (err as LLMError).status : undefined;
    const status = err instanceof LLMError ? (upstream && upstream < 500 ? 422 : 502) : (err.statusCode ?? 500);
    if (status >= 500) app.log.error(err);
    reply.code(status).send({ error: err.message });
  });

  await app.register(apiRoutes);
  return app;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!);

if (isMain || process.env.KAIRO_START === '1') {
  const app = await buildServer();
  await app.listen({ port: config.port, host: config.host });
  if (config.accessTokenGenerated) {
    app.log.warn(`KAIRO_ACCESS_TOKEN is not set. Temporary token for this run: ${config.accessToken}`);
  }
  if (config.secretIsDefault) app.log.warn('KAIRO_SECRET is not set. Set it before storing real API keys.');
  startScheduler();
}
