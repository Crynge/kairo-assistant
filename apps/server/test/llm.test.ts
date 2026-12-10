import { describe, expect, it } from 'vitest';
import { AnthropicProvider } from '../src/llm/anthropic.js';
import { OpenAICompatibleProvider } from '../src/llm/openai.js';
import { createProvider } from '../src/llm/index.js';
import type { ChatMessage } from '../src/llm/types.js';

const convo: ChatMessage[] = [
  { role: 'system', content: 'be brief' },
  { role: 'user', content: 'hi' },
  { role: 'assistant', content: '', toolCalls: [{ id: 't1', name: 'a', arguments: { x: 1 } }, { id: 't2', name: 'b', arguments: {} }] },
  { role: 'tool', content: '"r1"', toolCallId: 't1' },
  { role: 'tool', content: '"r2"', toolCallId: 't2' },
];

describe('provider adapters', () => {
  it('maps tool calls to the OpenAI wire format', () => {
    const wire = OpenAICompatibleProvider.toWire(convo) as any[];
    expect(wire[2].tool_calls[0].function).toEqual({ name: 'a', arguments: '{"x":1}' });
    expect(wire[3]).toEqual({ role: 'tool', tool_call_id: 't1', content: '"r1"' });
  });

  it('groups tool results into one user turn for Anthropic', () => {
    const { system, messages } = AnthropicProvider.toWire(convo);
    expect(system).toBe('be brief');
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(messages[2].content).toHaveLength(2);
    expect(messages[1].content[0]).toMatchObject({ type: 'tool_use', id: 't1', input: { x: 1 } });
  });

  it('parses malformed tool arguments without crashing', () => {
    const calls = OpenAICompatibleProvider.parseToolCalls([{ id: 'x', function: { name: 'f', arguments: '{bad' } }]);
    expect(calls[0].arguments).toEqual({ _raw: '{bad' });
  });

  it('builds providers from presets and asks for missing keys', () => {
    expect(createProvider({ provider: 'groq', apiKey: 'k', model: '' }).model).toBe('llama-3.3-70b-versatile');
    expect(createProvider({ provider: 'anthropic', apiKey: 'k', model: 'claude-x' }).id).toBe('anthropic');
    expect(createProvider({ provider: 'ollama', apiKey: '', model: '' }).id).toBe('ollama');
    expect(() => createProvider({ provider: 'openai', apiKey: '', model: '' })).toThrow(/API key/);
  });
});
