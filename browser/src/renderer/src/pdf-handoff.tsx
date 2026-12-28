import './pdf-handoff.css'
import { useState } from 'react'
import { ArrowUpRight, FileText, X } from 'lucide-react'
import {
  pdfChatURL,
  pdfWebProviders,
  type PdfWebProvider,
  type PdfWebTarget,
} from '../../shared/pdf-web'
import type { PdfDocument } from '../../shared/model'
import { run, useBrowser } from './store'
import { IconButton } from './ui'

export function PdfHandoff({
  document,
  configured,
  dismiss,
  t,
  initialProvider,
}: {
  document: PdfDocument
  configured: boolean
  dismiss: () => void
  t: (label: string) => string
  initialProvider: PdfWebProvider
}) {
  const [provider, setProvider] = useState<PdfWebTarget['provider']>(initialProvider)
  const [expanded, setExpanded] = useState(false)
  const [customURL, setCustomURL] = useState('')
  const [showApi, setShowApi] = useState(false)
  const [key, setKey] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [chooseCopy, setChooseCopy] = useState(false)
  const [summary, setSummary] = useState('')
  const disclosure = t(
    'Your PDF is sent to OpenAI only when you choose Send. API charges may apply.',
  )
  const action = t(chooseCopy ? 'Choose saved PDF…' : 'Send to OpenAI')

  const send = async () => {
    setBusy(true)
    const result = await run({ type: 'pdfSend', id: document.id, chooseCopy })
    setBusy(false)
    if (result?.status === 'choose-copy') setChooseCopy(true)
    if (result?.status === 'complete') setSummary(result.summary)
  }

  return (
    <section className="pdf-handoff" aria-label={t('PDF document')}>
      <div className="pdf-handoff-line">
        <span className="pdf-handoff-icon" aria-hidden="true">
          <FileText size={17} />
        </span>
        <div className="pdf-handoff-copy">
          <strong title={document.name}>{document.name}</strong>
        </div>
        <button
          className="button primary"
          type="button"
          aria-expanded={expanded}
          disabled={busy}
          onClick={() => setExpanded(!expanded)}
        >
          {t('Web chat')}
        </button>
        <IconButton label={t('Dismiss PDF actions')} onClick={dismiss}>
          <X size={15} />
        </IconButton>
      </div>
      {expanded && (
        <>
          <form
            className="pdf-handoff-form"
            onSubmit={async (event) => {
              event.preventDefault()
              const url = provider === 'custom' ? pdfChatURL(customURL.trim())?.href : undefined
              if (busy || (provider === 'custom' && !url)) return
              setBusy(true)
              try {
                await run({
                  type: 'pdfWebOpen',
                  id: document.id,
                  provider,
                  ...(url ? { url } : {}),
                })
              } finally {
                setBusy(false)
              }
            }}
          >
            <select
              aria-label={t('Web chat')}
              value={provider}
              onChange={(event) => setProvider(event.target.value as PdfWebTarget['provider'])}
            >
              {Object.entries(pdfWebProviders).map(([id, option]) => (
                <option value={id} key={id}>
                  {option.name}
                </option>
              ))}
              <option value="custom">{t('Other web chat')}</option>
            </select>
            {provider === 'custom' && (
              <input
                aria-label={t('HTTPS address of the web chat')}
                type="url"
                required
                maxLength={2048}
                placeholder="https://"
                value={customURL}
                onChange={(event) => setCustomURL(event.currentTarget.value)}
              />
            )}
            <button
              className="button primary"
              disabled={busy || (provider === 'custom' && !pdfChatURL(customURL.trim()))}
            >
              <ArrowUpRight size={15} />
              {t('Open web chat and attach PDF')}
            </button>
          </form>
          <button
            className="button pdf-handoff-api"
            type="button"
            aria-expanded={showApi}
            disabled={busy}
            onClick={() => {
              setShowApi(!showApi)
              setConnecting(false)
              setKey('')
            }}
          >
            {t('Via OpenAI API')}
          </button>
          {showApi && (
            <div className="pdf-handoff-api-controls">
              <small id="pdf-handoff-note" role="status">
                {busy
                  ? t('Reading with OpenAI…')
                  : chooseCopy && !summary
                    ? t('An opened PDF could not be read. Choose your saved copy.')
                    : disclosure}
              </small>
              {!summary && !connecting && (
                <button
                  className="button"
                  type="button"
                  aria-describedby="pdf-handoff-note"
                  disabled={busy}
                  onClick={() => (configured ? void send() : setConnecting(true))}
                >
                  {configured ? action : t('Connect OpenAI')}
                </button>
              )}
            </div>
          )}
          {connecting && !configured && (
            <form
              className="pdf-handoff-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (!key.trim() || busy) return
                setBusy(true)
                void window.browser
                  .run({ type: 'pdfSaveKey', value: key })
                  .then(() => setConnecting(false))
                  .catch((error: Error) => {
                    const message = error.message.replace(
                      /^Error invoking remote method '[^']+': (Error: )?/,
                      '',
                    )
                    useBrowser.getState().set({ error: message })
                  })
                  .finally(() => {
                    setKey('')
                    setBusy(false)
                  })
              }}
            >
              <input
                aria-label={t('OpenAI API key')}
                type="password"
                autoComplete="off"
                autoFocus
                maxLength={600}
                value={key}
                placeholder={t('OpenAI API key')}
                onChange={(event) => setKey(event.currentTarget.value)}
              />
              <button
                type="button"
                className="button"
                onClick={() => {
                  setKey('')
                  setConnecting(false)
                }}
              >
                {t('Cancel connection')}
              </button>
              <button className="button primary" disabled={!key.trim() || busy}>
                {t('Save key')}
              </button>
            </form>
          )}
          {showApi && summary && (
            <div className="pdf-handoff-summary" role="status">
              <h2>{t('OpenAI summary')}</h2>
              <p>{summary}</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
