export const aiProviders = [
  'openai',
  'gemini',
  'anthropic',
  'deepseek',
  'openai-compatible',
  'ollama',
] as const
export type AIProviderKind = (typeof aiProviders)[number]

export const aiProviderMeta = {
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    requiresKey: true,
  },
  gemini: {
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
    requiresKey: true,
  },
  anthropic: {
    label: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-20250514',
    requiresKey: true,
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    requiresKey: true,
  },
  'openai-compatible': {
    label: 'OpenAI-compatible',
    baseUrl: 'http://127.0.0.1:1234/v1',
    model: 'local-model',
    requiresKey: false,
  },
  ollama: {
    label: 'Ollama',
    baseUrl: 'http://127.0.0.1:11434',
    model: 'llama3.2',
    requiresKey: false,
  },
} as const satisfies Record<
  AIProviderKind,
  { label: string; baseUrl: string; model: string; requiresKey: boolean }
>

export type AISettings = {
  provider: AIProviderKind
  baseUrl: string
  model: string
}

export const defaultAISettings: AISettings = {
  provider: 'ollama',
  baseUrl: aiProviderMeta.ollama.baseUrl,
  model: aiProviderMeta.ollama.model,
}

export function validAIBaseURL(value: string) {
  try {
    const url = new URL(value)
    if (url.username || url.password || url.search || url.hash) return false
    if (url.protocol === 'https:') return true
    if (url.protocol === 'http:') {
      return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    }
    return false
  } catch {
    return false
  }
}

export function aiEndpoint(settings: AISettings) {
  const { baseUrl, provider } = settings
  const localOrCustom = provider === 'ollama' || provider === 'openai-compatible'
  return localOrCustom ? baseUrl : aiProviderMeta[provider].baseUrl
}

// The main-process coordinator supplies this only after explicit per-request consent.
export interface ApprovedPageContext {
  tabId: string
  url: string
  title: string
  excerpt: string
}

export interface AIProvider {
  readonly kind: AIProviderKind
  complete(
    request: { prompt: string; page?: ApprovedPageContext },
    signal: AbortSignal,
  ): AsyncIterable<string>
}
