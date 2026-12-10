export interface Preset {
  id: string;
  label: string;
  /** Wire protocol the adapter speaks */
  protocol: 'openai' | 'anthropic';
  baseUrl: string;
  defaultModel: string;
  embeddingModel?: string;
  transcribeModel?: string;
  keyUrl?: string;
  needsKey: boolean;
}

/**
 * Any OpenAI-compatible endpoint works through the `custom` preset.
 * Model names change often: every default here can be overridden in Settings.
 */
export const PRESETS: Preset[] = [
  { id: 'openai', label: 'OpenAI', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4.1-mini', embeddingModel: 'text-embedding-3-small', transcribeModel: 'whisper-1', keyUrl: 'https://platform.openai.com/api-keys', needsKey: true },
  { id: 'anthropic', label: 'Anthropic Claude', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', defaultModel: 'claude-sonnet-5-5', keyUrl: 'https://console.anthropic.com/settings/keys', needsKey: true },
  { id: 'gemini', label: 'Google Gemini', protocol: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.5-flash', embeddingModel: 'text-embedding-004', keyUrl: 'https://aistudio.google.com/apikey', needsKey: true },
  { id: 'openrouter', label: 'OpenRouter (300+ models)', protocol: 'openai', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openrouter/auto', keyUrl: 'https://openrouter.ai/keys', needsKey: true },
  { id: 'groq', label: 'Groq', protocol: 'openai', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', transcribeModel: 'whisper-large-v3-turbo', keyUrl: 'https://console.groq.com/keys', needsKey: true },
  { id: 'deepseek', label: 'DeepSeek', protocol: 'openai', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat', keyUrl: 'https://platform.deepseek.com/api_keys', needsKey: true },
  { id: 'mistral', label: 'Mistral', protocol: 'openai', baseUrl: 'https://api.mistral.ai/v1', defaultModel: 'mistral-large-latest', embeddingModel: 'mistral-embed', keyUrl: 'https://console.mistral.ai/api-keys', needsKey: true },
  { id: 'together', label: 'Together AI', protocol: 'openai', baseUrl: 'https://api.together.xyz/v1', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', keyUrl: 'https://api.together.ai/settings/api-keys', needsKey: true },
  { id: 'xai', label: 'xAI Grok', protocol: 'openai', baseUrl: 'https://api.x.ai/v1', defaultModel: 'grok-3-mini', keyUrl: 'https://console.x.ai', needsKey: true },
  { id: 'ollama', label: 'Ollama (local, free)', protocol: 'openai', baseUrl: 'http://localhost:11434/v1', defaultModel: 'llama3.1', embeddingModel: 'nomic-embed-text', needsKey: false },
  { id: 'custom', label: 'Custom (any OpenAI-compatible API)', protocol: 'openai', baseUrl: '', defaultModel: '', needsKey: false },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[PRESETS.length - 1];
