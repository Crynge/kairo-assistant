import type { ChatRequest, ChatResponse, LLMProvider } from '../src/llm/types.js';

/** Scripted provider: each call returns the next response, and records what it was sent. */
export class FakeLLM implements LLMProvider {
  readonly id = 'fake';
  readonly model = 'fake-1';
  calls: ChatRequest[] = [];
  constructor(private script: ChatResponse[]) {}
  async chat(req: ChatRequest) {
    this.calls.push(req);
    return this.script.shift() ?? { content: 'ok', toolCalls: [] };
  }
}
