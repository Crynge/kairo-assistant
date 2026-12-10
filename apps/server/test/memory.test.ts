import { describe, expect, it } from 'vitest';
import { forget, recall, remember } from '../src/services/memory.js';
import { getSetting, publicSettings, setSettings } from '../src/settings.js';
import { get } from '../src/db.js';

describe('memory', () => {
  it('stores, dedupes, recalls by keyword and forgets', async () => {
    await remember("Sameer's sister Aisha is vegetarian", 'person', 4);
    await remember("Sameer's sister Aisha is vegetarian", 'person', 4);
    await remember('Prefers aisle seats on flights', 'preference');
    const hits = await recall('dinner with Aisha');
    expect(hits).toHaveLength(1);
    expect(hits[0].content).toMatch(/vegetarian/);
    expect(forget('aisle seats')).toBe(1);
    expect(await recall('flights seats')).toHaveLength(0);
  });
});

describe('settings', () => {
  it('encrypts secrets at rest and masks them for the app', () => {
    setSettings({ 'llm.apiKey': 'sk-live-1234567890abcd' });
    const raw = get<{ value: string }>("SELECT value FROM settings WHERE key = 'llm.apiKey'");
    expect(raw?.value).not.toContain('sk-live');
    expect(getSetting('llm.apiKey')).toBe('sk-live-1234567890abcd');
    expect(publicSettings()['llm.apiKey']).toBe('sk-••••abcd');
    // A masked value sent back from the app leaves the key unchanged.
    setSettings({ 'llm.apiKey': 'sk-••••abcd' });
    expect(getSetting('llm.apiKey')).toBe('sk-live-1234567890abcd');
  });
});
