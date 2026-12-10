import { defineTool } from '../agent/types.js';
import { getSetting } from '../settings.js';
import { assertPublicUrl } from './net.js';

export interface Webhook { name: string; url: string; description: string; risk?: 'internal' | 'external' | 'critical' }

export function webhooks(): Webhook[] {
  try {
    const list = JSON.parse(getSetting('webhooks') || '[]');
    return Array.isArray(list) ? list.filter((w) => w?.name && w?.url) : [];
  } catch {
    return [];
  }
}

/**
 * Connect anything: n8n, Make, Zapier, Home Assistant, your CRM. Each webhook the user registers in Settings
 * becomes an action the agent can trigger with a JSON payload, after approval.
 */
export const listWebhooksTool = defineTool<{}>({
  name: 'list_automations',
  description: 'List the automations (n8n, Make, Zapier, Home Assistant, custom webhooks) the user has connected, with what each does.',
  parameters: { type: 'object', properties: {} },
  risk: 'read',
  run: () => webhooks().map(({ name, description }) => ({ name, description })),
});

export const runWebhookTool = defineTool<{ name: string; payload?: Record<string, unknown> }>({
  name: 'run_automation',
  description: 'Trigger one of the user\'s connected automations by name with a JSON payload.',
  parameters: {
    type: 'object',
    properties: { name: { type: 'string' }, payload: { type: 'object', additionalProperties: true } },
    required: ['name'],
  },
  risk: 'external',
  summarize: (a) => `Run automation "${a.name}"`,
  run: async (a) => {
    const hook = webhooks().find((w) => w.name.toLowerCase() === a.name.toLowerCase());
    if (!hook) return { error: `No automation named "${a.name}". Use list_automations.` };
    const url = await assertPublicUrl(hook.url);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Kairo/0.1' },
      body: JSON.stringify({ source: 'kairo', ...a.payload }),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    return { status: res.status, response: text.slice(0, 4000) };
  },
});

export const webhookTools = [listWebhooksTool, runWebhookTool];
