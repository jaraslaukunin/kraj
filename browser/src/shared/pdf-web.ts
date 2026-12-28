export const pdfWebProviders = {
  chatgpt: { name: 'ChatGPT', origin: 'https://chatgpt.com' },
  gemini: { name: 'Gemini', origin: 'https://gemini.google.com' },
  claude: { name: 'Claude', origin: 'https://claude.ai' },
  copilot: { name: 'Copilot', origin: 'https://copilot.microsoft.com' },
  perplexity: { name: 'Perplexity', origin: 'https://www.perplexity.ai' },
  deepseek: { name: 'DeepSeek', origin: 'https://chat.deepseek.com' },
  grok: { name: 'Grok', origin: 'https://grok.com' },
  mistral: { name: 'Le Chat', origin: 'https://chat.mistral.ai' },
  poe: { name: 'Poe', origin: 'https://poe.com' },
  qwen: { name: 'Qwen Chat', origin: 'https://chat.qwen.ai' },
} as const

export type PdfWebProvider = keyof typeof pdfWebProviders

export function pdfChatURL(value: string): URL | undefined {
  if (value.length > 2048 || !/^https:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url
  } catch {
    return undefined
  }
}

export type PdfWebTarget = { provider: PdfWebProvider | 'custom'; url?: string }
export type PendingPdf = { name: string; destination: string; label: string; attached: boolean }

export function recentPdfProvider(history: readonly { url: string }[]): PdfWebProvider {
  const providers = Object.entries(pdfWebProviders) as [PdfWebProvider, { origin: string }][]
  for (const { url } of history) {
    const origin = pdfChatURL(url)?.origin
    const match = providers.find(([, provider]) => provider.origin === origin)
    if (match) return match[0]
  }
  return 'chatgpt'
}

export type PdfPopupState = {
  language: import('./appearance').Language
  dark: boolean
  accent: string
  document?: import('./model').PdfDocument
  provider: PdfWebProvider
  configured: boolean
  pending?: PendingPdf
  onDestination: boolean
}
