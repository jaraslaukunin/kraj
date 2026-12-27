import { ArrowLeft, CircleAlert, RotateCw, ShieldAlert, WifiOff } from 'lucide-react'
import type { TabState } from '../../shared/model'
import { humanAddress } from './ui'
import { run } from './store'
import { useText } from './text'

export function PageError({ tab }: { tab: TabState }) {
  const t = useText()
  const offline = tab.error === 'No internet connection'
  const certificate = tab.error === 'The site’s certificate could not be verified.'
  const Icon = certificate ? ShieldAlert : offline ? WifiOff : CircleAlert
  return (
    <main className="page-error" aria-labelledby="page-error-heading">
      <section>
        <span className="page-error-icon">
          <Icon size={24} aria-hidden="true" />
        </span>
        <h1 id="page-error-heading">{t(tab.error || 'The page could not be loaded.')}</h1>
        {offline && <p>{t('Reconnect to Wi-Fi or Ethernet and try again.')}</p>}
        {certificate && <p>{t('Check your system date or contact the site owner.')}</p>}
        <p className="page-error-site">{humanAddress(tab.url)}</p>
        {tab.errorCode && <code>{tab.errorCode}</code>}
        <div className="page-error-actions">
          <button
            type="button"
            className="button primary"
            onClick={() => void run({ type: 'reload' })}
          >
            <RotateCw size={15} /> {t('Try again')}
          </button>
          {tab.canBack && (
            <button type="button" className="button" onClick={() => void run({ type: 'back' })}>
              <ArrowLeft size={15} /> {t('Back')}
            </button>
          )}
        </div>
      </section>
    </main>
  )
}
