const dnsLabel = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
const domainPattern = new RegExp(`^(?:${dnsLabel}\\.)+${dnsLabel}$`, 'i')

export function normalizeRoutingDomain(value: string) {
  const domain = value.trim().toLowerCase().replace(/^\*\./, '').replace(/\.$/, '')
  if (!domain || domain.length > 253 || /[^\p{L}\p{M}\p{N}.-]/u.test(domain)) return undefined
  try {
    const host = new URL('https://' + domain).hostname
    if (!domainPattern.test(host) || /\.\d+$/.test(host)) return undefined
    if (host.endsWith('.localhost')) return undefined
    return host
  } catch {
    return undefined
  }
}

export function normalizeProxyEndpoint(value: string) {
  const match = /^(\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?):(\d{1,5})$/i.exec(value.trim())
  if (!match) return undefined
  const port = Number(match[2])
  if (port < 1 || port > 65535) return undefined
  try {
    const { hostname } = new URL('http://' + match[1])
    return `${hostname}:${port}`
  } catch {
    return undefined
  }
}

export const proxyProtocols = ['http', 'socks5'] as const
export const dnsProviders = ['system', 'cloudflare', 'quad9'] as const
export type RoutingSettings = {
  enabled: boolean
  protocol: (typeof proxyProtocols)[number]
  endpoint: string
  domains: string[]
}
export type NetworkSettings = {
  blockAds: boolean
  routing: RoutingSettings
  dns: (typeof dnsProviders)[number]
}

export const defaultNetwork: NetworkSettings = {
  blockAds: true,
  routing: { enabled: false, protocol: 'socks5', endpoint: '', domains: [] },
  dns: 'system',
}

export const aiRoutes = {
  ChatGPT: [
    'chatgpt.com',
    'chat.openai.com',
    'auth.openai.com',
    'oaistatic.com',
    'oaiusercontent.com',
  ],
  Claude: ['claude.ai'],
  Gemini: ['gemini.google.com'],
} as const
