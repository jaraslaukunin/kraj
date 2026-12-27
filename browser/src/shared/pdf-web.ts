export const pdfWebProviders = {
  chatgpt: { name: 'ChatGPT', origin: 'https://chatgpt.com' },
  gemini: { name: 'Gemini', origin: 'https://gemini.google.com' },
  claude: { name: 'Claude', origin: 'https://claude.ai' },
} as const

export type PdfWebProvider = keyof typeof pdfWebProviders
export type PendingPdf = { name: string; provider: PdfWebProvider; attached: boolean }

export function recentPdfProvider(history: readonly { url: string }[]): PdfWebProvider {
  for (const { url } of history) {
    for (const provider of ['chatgpt', 'gemini', 'claude'] as const) {
      if (
        url === pdfWebProviders[provider].origin ||
        url.startsWith(pdfWebProviders[provider].origin + '/')
      )
        return provider
    }
  }
  return 'chatgpt'
}
