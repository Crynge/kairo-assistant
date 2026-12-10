# LLM providers

Kairo talks to models through two adapters:

- **OpenAI-compatible** (`/chat/completions`), used by OpenAI, Gemini, OpenRouter, Groq, DeepSeek, Mistral, Together, xAI, Ollama and any custom endpoint.
- **Anthropic Messages API**, used for Claude, with native tool use.

## Choosing a provider

Set it in the app (**Settings → Brain**) or in `apps/server/.env`:

```env
LLM_PROVIDER=anthropic
LLM_API_KEY=your-key
LLM_MODEL=            # empty = provider default
```

Settings saved in the app override the `.env` values.

## Tips

- Use a model that supports **tool calling**. Small local models may skip tools or format them badly.
- **Semantic memory** uses embeddings when the provider offers them (OpenAI by default). Without embeddings, memory search falls back to full-text search, which works well.
- **Voice input** needs a transcription endpoint. OpenAI (`whisper-1`) and Groq (`whisper-large-v3-turbo`) have one. You can set `llm.transcribeModel` in Settings for custom endpoints.

## Custom endpoints

Anything that speaks the OpenAI Chat Completions format works:

```env
LLM_PROVIDER=custom
LLM_BASE_URL=http://my-vllm:8000/v1
LLM_MODEL=Qwen/Qwen3-32B
LLM_API_KEY=optional
```

This covers vLLM, LM Studio, LiteLLM, llama.cpp server, Azure OpenAI behind a proxy and similar gateways.

## Local and private: Ollama

```bash
ollama pull llama3.1
```

```env
LLM_PROVIDER=ollama
LLM_BASE_URL=http://localhost:11434/v1   # http://host.docker.internal:11434/v1 from Docker
```

No key is needed and nothing leaves your machine except web searches you allow.
