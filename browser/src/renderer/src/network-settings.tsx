import { useState } from 'react'
import {
  aiRoutes,
  normalizeProxyEndpoint,
  normalizeRoutingDomain,
  type NetworkSettings as Preferences,
} from '../../shared/network'
import { navigate, run } from './store'
import { useText } from './text'

export function NetworkSettings({
  settings,
  privateWindow,
}: {
  settings: Preferences
  privateWindow: boolean
}) {
  const t = useText()
  const [draft, setDraft] = useState(settings)
  const [sites, setSites] = useState(settings.routing.domains.join('\n'))
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const editRoute = (value: Partial<Preferences['routing']>) =>
    setDraft({ ...draft, routing: { ...draft.routing, ...value } })
  const route = draft.routing
  if (privateWindow) return <p>{t('Other sites use the system connection.')}</p>
  return (
    <>
      <section className="settings-group">
        <h2>{t('Network')}</h2>
        <form
          className="settings-card"
          onSubmit={(event) => {
          event.preventDefault()
          const endpoint = normalizeProxyEndpoint(route.endpoint)
          const lines = sites
            .split(/\r?\n/)
            .map((value) => value.trim())
            .filter(Boolean)
          const domains = lines.map(normalizeRoutingDomain)
          if ((route.enabled || route.endpoint.trim()) && !endpoint) {
            setStatus(t('Enter a proxy host and port, for example 127.0.0.1:1080.'))
            return
          }
          if (
            domains.some((domain) => !domain) ||
            lines.length > 64 ||
            (route.enabled && !lines.length)
          ) {
            setStatus(t('Enter valid domains, one per line.'))
            return
          }
          const value = {
            ...draft,
            routing: {
              ...route,
              endpoint: endpoint ?? '',
              domains: [...new Set(domains.filter(Boolean) as string[])],
            },
          }
          setBusy(true)
          setStatus('')
          void run({ type: 'saveNetwork', value }).then((result) => {
            setStatus(t(result?.configured ? 'Routing saved.' : 'Proxy routing is unavailable.'))
            setBusy(false)
          })
        }}
      >
        <label className="setting-row">
          <span>
            <strong>{t('Block ads and trackers')}</strong>
            <small>{t('Blocks requests to known advertising and tracking domains.')}</small>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={draft.blockAds}
            onChange={(event) => setDraft({ ...draft, blockAds: event.target.checked })}
          />
        </label>
        <label className="setting-row">
          <strong>{t('Private DNS')}</strong>
          <select
            value={draft.dns}
            onChange={(event) => {
              const dns = event.target.value
              if (dns === 'system' || dns === 'cloudflare' || dns === 'quad9')
                setDraft({ ...draft, dns })
            }}
          >
            <option value="system">{t('Use system DNS')}</option>
            <option value="cloudflare">Cloudflare</option>
            <option value="quad9">Quad9</option>
          </select>
        </label>
        <label className="setting-row">
          <span>
            <strong>{t('Route selected sites through a proxy')}</strong>
            <small>{t('Other sites use the system connection.')}</small>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={route.enabled}
            onChange={(event) => editRoute({ enabled: event.target.checked })}
          />
        </label>
        <label className="setting-row">
          <strong>{t('Proxy type')}</strong>
          <select
            value={route.protocol}
            onChange={(event) =>
              editRoute({
                protocol: event.target.value === 'http' ? 'http' : 'socks5',
              })
            }
          >
            <option value="socks5">SOCKS5</option>
            <option value="http">HTTP</option>
          </select>
        </label>
        <label className="setting-row">
          <strong>{t('Proxy address')}</strong>
          <input
            value={route.endpoint}
            maxLength={260}
            placeholder="127.0.0.1:1080"
            onChange={(event) => editRoute({ endpoint: event.target.value })}
          />
        </label>
        <label className="css-editor">
          <strong>{t('Sites to route')}</strong>
          <small>{t('One domain per line. Subdomains are included.')}</small>
          <textarea
            value={sites}
            maxLength={16000}
            rows={5}
            spellCheck={false}
            onChange={(event) => setSites(event.target.value)}
          />
        </label>
        <div className="settings-actions" role="group" aria-label={t('Add AI service sites')}>
          {Object.entries(aiRoutes).map(([name, hosts]) => (
            <button
              type="button"
              className="button"
              key={name}
              onClick={() =>
                setSites([...new Set([...sites.split(/\s+/).filter(Boolean), ...hosts])].join('\n'))
              }
            >
              + {name}
            </button>
          ))}
        </div>
        <div className="settings-actions" style={{ paddingBottom: 14 }}>
          <button type="submit" className="button primary" disabled={busy}>
            {t('Save routing')}
          </button>
          {status && <span role="status">{status}</span>}
        </div>
        </form>
      </section>
      <section className="settings-group">
        <h2>WireGuard</h2>
        <div className="settings-card">
          <div className="setting-row">
            <span>{t('Import your .conf file and activate your tunnel in WireGuard.')}</span>
            <div className="setting-control">
              <button
                type="button"
                className="button"
                onClick={() => void run({ type: 'openWireGuard' })}
              >
                {t('Open WireGuard')}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => navigate('https://www.wireguard.com/install/')}
              >
                {t('Install WireGuard')}
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
