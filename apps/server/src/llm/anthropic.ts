import type { ChatMessage, ChatRequest, ChatResponse, LLMProvider } from './types.js';
import { LLMError } from './types.js';

type Block =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string };

/** Native Anthropic Messages API adapter with tool use. */
export class AnthropicProvider implements LLMProvider {
  readonly id = 'anthropic';
  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly baseUrl = 'https://api.anthropic.com/v1',
  ) {}

  /** Converts neutral messages to Anthropic's format: system pulled out, tool results grouped into user turns. */
  static toWire(messages: ChatMessage[]) {
    const system = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    const out: { role: 'user' | 'assistant'; content: Block[] }[] = [];
    const push = (role: 'user' | 'assistant', blocks: Block[]) => {
      const last = out[out.length - 1];
      if (last && last.role === role) last.content.push(...blocks);
      else out.push({ role, content: blocks });
    };
    for (const m of messages) {
      if (m.role === 'system') continue;
      if (m.role === 'tool') {
        push('user', [{ type: 'tool_result', tool_use_id: m.toolCallId ?? '', content: m.content || '(empty)' }]);
      } else if (m.role === 'assistant') {
        const blocks: Block[] = [];
        if (m.content) blocks.push({ type: 'text', text: m.content });
        for (const c of m.toolCalls ?? []) blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: c.arguments ?? {} });
        if (blocks.length) push('assistant', blocks);
      } else {
        push('user', [{ type: 'text', text: m.content || '(empty)' }]);
      }
    }
    // The API requires the conversation to start with a user turn.
    if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: [{ type: 'text', text: '(continuing)' }] });
    return { system, messages: out };
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const { system, messages } = AnthropicProvider.toWire(req.messages);
    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: req.maxTokens ?? 4096,
      temperature: req.temperature ?? 0.4,
      messages,
    };
    if (system) body.system = req.json ? `${system}\n\nRespond with a single JSON object only.` : system;
    if (req.tools?.length) {
      body.tools = req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
    }
    const res = await fetch(`${this.baseUrl.replace(/\/+$/, '')}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });
    const text = await res.text();
    if (!res.ok) throw new LLMError(`anthropic ${res.status}: ${text.slice(0, 400)}`, res.status);
    const data = JSON.parse(text) as { content: Block[]; usage?: { input_tokens: number; output_tokens: number } };
    return {
      content: data.content
        .filter((b): b is Extract<Block, { type: 'text' }> => b.type === 'text')
        .map((b) => b.text)
        .join('\n'),
      toolCalls: data.content
        .filter((b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use')
        .map((b) => ({ id: b.id, name: b.name, arguments: b.input ?? {} })),
      usage: { inputTokens: data.usage?.input_tokens, outputTokens: data.usage?.output_tokens },
    };
  }
}
