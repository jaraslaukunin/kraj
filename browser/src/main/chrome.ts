import { app, protocol, type Session, type WebPreferences } from 'electron'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { pdfScheme } from './pdf-ai'

export const chromeScheme = 'kraj'
export const chromeURL = 'kraj://ui/index.html'
const configuredURL = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
const dev = configuredURL ? new URL(configuredURL) : undefined
if (
  dev &&
  (dev.protocol !== 'http:' || dev.hostname !== '127.0.0.1' || dev.username || dev.password)
) {
  throw new Error('Kraj development server must use HTTP on 127.0.0.1.')
}
export const developmentURL = dev?.href
export const trustedURL = developmentURL ?? chromeURL

export const safePreferences: WebPreferences = {
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
  webSecurity: true,
  webviewTag: false,
  allowRunningInsecureContent: false,
  spellcheck: false,
}

export function registerChromeScheme() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: chromeScheme,
      privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
    },
    { scheme: pdfScheme, privileges: { standard: true, secure: true, stream: true } },
  ])
}

export function configureChrome(session: Session) {
  const mime: Record<string, string> = {
    html: 'text/html',
    js: 'text/javascript',
    css: 'text/css',
    png: 'image/png',
    woff2: 'font/woff2',
  }
  session.protocol.handle(chromeScheme, async ({ url, method }) => {
    const target = new URL(url)
    const path = target.pathname
    if (
      method !== 'GET' ||
      target.host !== 'ui' ||
      !/^\/(?:index\.html|assets\/[\w.-]+\.(?:js|css|png|woff2))$/.test(path)
    ) {
      return new Response(null, { status: 404 })
    }
    try {
      const file = await readFile(join(__dirname, '../renderer', path))
      return new Response(new Uint8Array(file), {
        headers: {
          'Content-Type': mime[path.split('.').at(-1)!],
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'",
        },
      })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
  session.setPermissionCheckHandler(() => false)
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url)
    const devRequest = dev && url.host === dev.host && ['http:', 'ws:'].includes(url.protocol)
    callback({ cancel: !(devRequest || url.protocol === 'kraj:' || url.protocol === 'data:') })
  })
}
