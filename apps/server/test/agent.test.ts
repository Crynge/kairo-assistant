import { describe, expect, it } from 'vitest';
import { resolveApproval, runAgent } from '../src/agent/agent.js';
import { needsApproval, pendingApprovals } from '../src/agent/guardian.js';
import { all } from '../src/db.js';
import { setSetting } from '../src/settings.js';
import { FakeLLM } from './fake-llm.js';

setSetting('memory.autoExtract', 'false');

describe('agent loop', () => {
  it('runs internal tools on its own and answers', async () => {
    const fake = new FakeLLM([
      { content: '', toolCalls: [{ id: 'c1', name: 'create_task', arguments: { title: 'Book dentist', priority: 'high' } }] },
      { content: 'Added "Book dentist" to your list.', toolCalls: [] },
    ]);
    const res = await runAgent({ userText: 'remind me to book the dentist', provider: fake });
    expect(res.reply).toContain('Book dentist');
    expect(res.toolsUsed).toEqual(['create_task']);
    expect(all<{ title: string }>('SELECT title FROM tasks').map((t) => t.title)).toContain('Book dentist');
    // Tool results are fed back to the model.
    expect(fake.calls[1].messages.at(-1)?.role).toBe('tool');
  });

  it('holds outward actions for approval, then runs them on approve', async () => {
    setSetting('webhooks', JSON.stringify([{ name: 'crm', url: 'https://127.0.0.1/hook', description: 'Add lead' }]));
    const fake = new FakeLLM([
      { content: '', toolCalls: [{ id: 'c2', name: 'run_automation', arguments: { name: 'crm', payload: { lead: 'Asha' } } }] },
      { content: 'I need your OK to add Asha to the CRM.', toolCalls: [] },
    ]);
    const res = await runAgent({ userText: 'add Asha to my CRM', provider: fake });
    expect(res.approvals).toHaveLength(1);
    expect(pendingApprovals()[0].tool).toBe('run_automation');

    // Approving runs it; the private address is refused by the SSRF guard, so it reports failure honestly.
    const out = await resolveApproval(res.approvals[0].id, true);
    expect(out.approval.status).toBe('failed');
    expect(out.reply).toMatch(/private network/);
  });

  it('respects autonomy levels', () => {
    expect(needsApproval('read', 'ask')).toBe(false);
    expect(needsApproval('internal', 'ask')).toBe(true);
    expect(needsApproval('internal', 'balanced')).toBe(false);
    expect(needsApproval('external', 'balanced')).toBe(true);
    expect(needsApproval('external', 'auto')).toBe(false);
    expect(needsApproval('critical', 'auto')).toBe(true);
  });
});
