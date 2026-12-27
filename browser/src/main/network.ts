import { app, shell, type Session, type ProxyConfig } from 'electron'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { NetworkSettings, RoutingSettings } from '../shared/network'

const advertisingHosts = [
  'adnxs.com',
  'ads.twitter.com',
  'adsrvr.org',
  'amazon-adsystem.com',
  'amplitude.com',
  'analytics.google.com',
  'analytics.tiktok.com',
  'app-measurement.com',
  'bat.bing.com',
  'bidswitch.net',
  'clarity.ms',
  'connect.facebook.net',
  'criteo.com',
  'criteo.net',
  'doubleclick.net',
  'googleadservices.com',
  'google-analytics.com',
  'googlesyndication.com',
  'googletagservices.com',
  'hotjar.com',
  'mc.yandex.ru',
  'metrika.yandex.ru',
  'mixpanel.com',
  'openx.net',
  'outbrain.com',
  'pixel.facebook.com',
  'pubmatic.com',
  'rubiconproject.com',
  'scorecardresearch.com',
  'segment.io',
  'smartadserver.com',
  'stats.g.doubleclick.net',
  'taboola.com',
] as const

const doh = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  quad9: 'https://dns.quad9.net/dns-query',
}

export function matchesDomain(host: string, domain: string) {
  return host === domain || host.endsWith('.' + domain)
}

export function createProxyConfig(routing: RoutingSettings): ProxyConfig {
  if (!routing.enabled) return { mode: 'system' }
  const proxy = (routing.protocol === 'socks5' ? 'SOCKS5 ' : 'PROXY ') + routing.endpoint
  const pac = `
function FindProxyForURL(url, host) {
  var sites = ${JSON.stringify(routing.domains)};
  host = host.toLowerCase().replace(/\\.$/, '');
  for (var index = 0; index < sites.length; index += 1) {
    var site = sites[index];
    if (host === site || host.slice(-site.length - 1) === '.' + site) return ${JSON.stringify(proxy)};
  }
  return 'DIRECT';
}`
  return {
    mode: 'pac_script',
    pacScript:
      'data:application/x-ns-proxy-autoconfig;base64,' + Buffer.from(pac).toString('base64'),
  }
}

type SessionPolicy = {
  settings: NetworkSettings
  applied: RoutingSettings | undefined
  pending: RoutingSettings | undefined
  update: Promise<void>
}

export class NetworkManager {
  private readonly policies = new WeakMap<Session, SessionPolicy>()
  private configuredDNS?: NetworkSettings['dns']

  configure(session: Session, settings: NetworkSettings) {
    if (settings.dns !== this.configuredDNS) {
      app.configureHostResolver(
        settings.dns === 'system'
          ? { secureDnsMode: 'automatic' }
          : { secureDnsMode: 'secure', secureDnsServers: [doh[settings.dns]] },
      )
      this.configuredDNS = settings.dns
    }

    let existing = this.policies.get(session)
    if (!existing) {
      const state: SessionPolicy = {
        settings,
        applied: settings.routing.enabled ? undefined : settings.routing,
        pending: undefined,
        update: Promise.resolve(),
      }
      this.policies.set(session, state)
      existing = state
      session.webRequest.onBeforeRequest((request, respond) => {
        const { protocol, hostname } = new URL(request.url)
        const host = hostname.replace(/\.$/, '')
        if (
          protocol !== 'http:' &&
          protocol !== 'https:' &&
          protocol !== 'ws:' &&
          protocol !== 'wss:'
        ) {
          respond({})
          return
        }
        if (
          state.settings.blockAds &&
          request.resourceType !== 'mainFrame' &&
          advertisingHosts.some((domain) => matchesDomain(host, domain))
        ) {
          respond({ cancel: true })
          return
        }
        const route = state.settings.routing
        if (route.enabled && route.domains.some((domain) => matchesDomain(host, domain))) {
          // Wait for Chromium to install the route before sending the request.
          void state.update.then(() =>
            respond({ cancel: state.applied !== state.settings.routing }),
          )
          return
        }
        respond({})
      })
    }
    const policy = existing
    const routing = settings.routing
    const sameRoute = JSON.stringify(policy.settings.routing) === JSON.stringify(routing)
    policy.settings = sameRoute ? { ...settings, routing: policy.settings.routing } : settings
    const desired = policy.settings.routing
    if (desired === policy.applied || desired === policy.pending)
      return policy.update.then(() => policy.applied === desired)

    policy.pending = desired
    policy.update = policy.update.then(async () => {
      if (policy.pending !== desired) return
      try {
        await session.setProxy(createProxyConfig(desired))
        if (desired.enabled) {
          const route = await session.resolveProxy('https://' + desired.domains[0])
          const expected = (desired.protocol === 'socks5' ? 'SOCKS5 ' : 'PROXY ') + desired.endpoint
          if (route !== expected) throw new Error('Proxy routing is unavailable.')
        }
        if (policy.applied && (policy.applied.enabled || desired.enabled))
          await session.closeAllConnections()
        policy.applied = desired
      } catch {
        policy.applied = undefined
      } finally {
        if (policy.pending === desired) policy.pending = undefined
      }
    })
    return policy.update.then(() => policy.applied === desired)
  }
}

export async function openWireGuard() {
  try {
    if (process.platform === 'darwin') {
      await promisify(execFile)('/usr/bin/open', ['-a', 'WireGuard'], { timeout: 5000 })
      return true
    }
    if (process.platform === 'win32') {
      return !(await shell.openPath(
        join(
          process.env.ProgramW6432 || process.env.ProgramFiles || 'C:\\Program Files',
          'WireGuard',
          'wireguard.exe',
        ),
      ))
    }
  } catch {
    return false
  }
  return false
}
