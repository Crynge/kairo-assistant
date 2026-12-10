import type { ChatMessage, ChatRequest, ChatResponse, LLMProvider, ToolCall } from './types.js';
import { LLMError } from './types.js';

interface Options {
  id: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  embeddingModel?: string;
  transcribeModel?: string;
  extraHeaders?: Record<string, string>;
}

/** Works with OpenAI and every OpenAI-compatible API (Gemini, OpenRouter, Groq, DeepSeek, Mistral, Together, xAI, Ollama, vLLM, LM Studio...). */
export class OpenAICompatibleProvider implements LLMProvider {
  readonly id: string;
  readonly model: string;
  constructor(private readonly opts: Options) {
    this.id = opts.id;
    this.model = opts.model;
  }

  private headers(json = true): Record<string, string> {
    const h: Record<string, string> = { ...this.opts.extraHeaders };
    if (json) h['Content-Type'] = 'application/json';
    if (this.opts.apiKey) h.Authorization = `Bearer ${this.opts.apiKey}`;
    return h;
  }

  private url(path: string) {
    return `${this.opts.baseUrl.replace(/\/+$/, '')}${path}`;
  }

  static toWire(messages: ChatMessage[]) {
    return messages.map((m) => {
      if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: m.content };
      if (m.role === 'assistant' && m.toolCalls?.length) {
        return {
          role: 'assistant',
          content: m.content || null,
          tool_calls: m.toolCalls.map((c) => ({
            id: c.id,
            type: 'function',
            function: { name: c.name, arguments: JSON.stringify(c.arguments ?? {}) },
          })),
        };
      }
      return { role: m.role, content: m.content };
    });
  }

  static parseToolCalls(raw: unknown): ToolCall[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((c: any, i: number) => {
      let args: Record<string, unknown> = {};
      const str = c?.function?.arguments;
      if (typeof str === 'string' && str.trim()) {
        try {
          args = JSON.parse(str);
        } catch {
          args = { _raw: str };
        }
      } else if (str && typeof str === 'object') args = str;
      return { id: c.id || `call_${Date.now()}_${i}`, name: c?.function?.name ?? 'unknown', arguments: args };
    });
  }

  async chat(req: ChatRequest): Promise<ChatResponse> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: OpenAICompatibleProvider.toWire(req.messages),
      temperature: req.temperature ?? 0.4,
    };
    if (req.maxTokens) body.max_tokens = req.maxTokens;
    if (req.tools?.length) {
      body.tools = req.tools.map((t) => ({ type: 'function', function: t }));
      body.tool_choice = 'auto';
    }
    if (req.json) body.response_format = { type: 'json_object' };

    const res = await fetch(this.url('/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });
    const text = await res.text();
    if (!res.ok) throw new LLMError(`${this.id} ${res.status}: ${text.slice(0, 400)}`, res.status);
    const data = JSON.parse(text);
    const msg = data.choices?.[0]?.message ?? {};
    return {
      content: typeof msg.content === 'string' ? msg.content : '',
      toolCalls: OpenAICompatibleProvider.parseToolCalls(msg.tool_calls),
      usage: { inputTokens: data.usage?.prompt_tokens, outputTokens: data.usage?.completion_tokens },
    };
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!this.opts.embeddingModel) throw new LLMError('No embedding model configured');
    const res = await fetch(this.url('/embeddings'), {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ model: this.opts.embeddingModel, input: texts }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new LLMError(`embeddings ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status);
    const data = (await res.json()) as { data: { embedding: number[] }[] };
    return data.data.map((d) => d.embedding);
  }

  async transcribe(audio: Buffer, filename: string, mimeType: string): Promise<string> {
    if (!this.opts.transcribeModel) throw new LLMError('No speech-to-text model configured for this provider');
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audio)], { type: mimeType }), filename);
    form.append('model', this.opts.transcribeModel);
    const res = await fetch(this.url('/audio/transcriptions'), {
      method: 'POST',
      headers: this.headers(false),
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new LLMError(`transcribe ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status);
    const data = (await res.json()) as { text: string };
    return data.text;
  }
}
