import { engines, webURL, type Settings } from './model'

const hostname =
  /^(?:localhost|(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+|\[[a-f\d:]+\])(?::\d+)?(?:[/?#][^\s]*)?$/iu

export function resolveSiteAddress(input: string): string | undefined {
  const value = input.trim()
  const explicit = webURL(value)
  if (explicit) return explicit.href
  if (!hostname.test(value)) return
  const loopback = /^(?:localhost|127(?:\.\d+){3}|\[::1\])(?=[:/?#]|$)/i.test(value)
  return webURL((loopback ? 'http://' : 'https://') + value)?.href
}

export function resolveAddress(
  input: string,
  search: Settings['search'],
  dark?: boolean,
): string | undefined {
  const value = input.trim()
  if (!value) return undefined
  const url = resolveSiteAddress(value)
  if (url) return url
  if (/^[a-z][a-z\d+.-]*:/i.test(value)) return undefined
  let target = engines[search] + new URLSearchParams({ q: value }).toString().slice(2)
  if (search === 'DuckDuckGo' && dark !== undefined) target += dark ? '&kae=d' : '&kae=-1'
  return webURL(target)?.href
}

export function isGooglePasskeyPage(input: string): boolean {
  const url = webURL(input)
  return (
    url?.origin === 'https://accounts.google.com' &&
    /^\/v3\/signin\/challenge\/pk(?:\/|$)/.test(url.pathname)
  )
}
