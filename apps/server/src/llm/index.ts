import { getSetting } from '../settings.js';
import { AnthropicProvider } from './anthropic.js';
import { OpenAICompatibleProvider } from './openai.js';
import { presetById } from './presets.js';
import type { LLMProvider, ProviderConfig } from './types.js';
import { LLMError } from './types.js';

export * from './types.js';
export { PRESETS } from './presets.js';

export function providerConfigFromSettings(): ProviderConfig {
  return {
    provider: getSetting('llm.provider'),
    apiKey: getSetting('llm.apiKey'),
    model: getSetting('llm.model'),
    baseUrl: getSetting('llm.baseUrl'),
    embeddingModel: getSetting('llm.embeddingModel'),
    transcribeModel: getSetting('llm.transcribeModel'),
  };
}

export function createProvider(cfg: ProviderConfig): LLMProvider {
  const preset = presetById(cfg.provider);
  const baseUrl = cfg.baseUrl || preset.baseUrl;
  const model = cfg.model || preset.defaultModel;
  if (!baseUrl) throw new LLMError('Set a base URL for the custom provider in Settings.');
  if (!model) throw new LLMError('Set a model name in Settings.');
  if (preset.needsKey && !cfg.apiKey) throw new LLMError(`Add your ${preset.label} API key in Settings.`);

  if (preset.protocol === 'anthropic') return new AnthropicProvider(cfg.apiKey, model, baseUrl);
  return new OpenAICompatibleProvider({
    id: preset.id,
    baseUrl,
    apiKey: cfg.apiKey,
    model,
    embeddingModel: cfg.embeddingModel || preset.embeddingModel,
    transcribeModel: cfg.transcribeModel || preset.transcribeModel,
    extraHeaders:
      preset.id === 'openrouter' ? { 'HTTP-Referer': 'https://github.com/Crynge/kairo-assistant', 'X-Title': 'Kairo' } : undefined,
  });
}

/** Provider built from current settings. Rebuilt each call so key changes apply immediately. */
export function llm(): LLMProvider {
  return createProvider(providerConfigFromSettings());
}
