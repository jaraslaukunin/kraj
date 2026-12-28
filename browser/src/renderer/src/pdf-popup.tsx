import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { FileText, X } from 'lucide-react'
import type { PdfPopupState } from '../../shared/pdf-web'
import { translate } from '../../shared/text'
import { PdfHandoff } from './pdf-handoff'
import { run, useBrowser } from './store'
import './pdf-handoff.css'

export function PdfPopup() {
  const [state, setState] = useState<PdfPopupState>()
  const surface = useRef<HTMLDivElement>(null)
  const error = useBrowser((ui) => ui.error)

  useEffect(() => {
    let current = true
    let updated = false
    const dispose = window.browser.onPdfPopup((next) => {
      updated = true
      setState(next)
    })
    void window.browser
      .pdfPopup()
      .then((initial) => {
        if (current && !updated) setState(initial)
      })
      .catch(() => undefined)
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void run({ type: 'dismissPdfPopup' })
    }
    window.addEventListener('keydown', dismiss)
    return () => {
      current = false
      dispose()
      window.removeEventListener('keydown', dismiss)
    }
  }, [])

  useLayoutEffect(() => {
    const element = surface.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const height = Math.min(600, Math.ceil(element.getBoundingClientRect().height))
      if (height > 0) void run({ type: 'resizePdfPopup', height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [!!state])

  if (!state) return null
  const t = (label: string) => translate(state.language, label)
  const dismiss = () => void run({ type: 'dismissPdfPopup' })
  return (
    <div
      ref={surface}
      className="browser pdf-popup"
      data-theme={state.dark ? 'dark' : 'light'}
      style={{ '--accent': state.accent } as CSSProperties}
      lang={state.language}
    >
      {state.pending ? (
        <PendingPdfPopup key={state.pending.destination} state={state} t={t} dismiss={dismiss} />
      ) : state.document ? (
        <PdfHandoff
          key={state.document.id}
          document={state.document}
          initialProvider={state.provider}
          configured={state.configured}
          t={t}
          dismiss={dismiss}
        />
      ) : null}
      {error && (
        <div role="alert" className="pdf-popup-error">
          <span>{t(error)}</span>
          <button
            type="button"
            className="icon-button"
            aria-label={t('Dismiss error')}
            onClick={() => useBrowser.getState().set({ error: '' })}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

function PendingPdfPopup({
  state,
  t,
  dismiss,
}: {
  state: PdfPopupState
  t: (label: string) => string
  dismiss: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const pending = state.pending
  if (!pending) return null
  return (
    <section className="pdf-handoff" aria-label={t('PDF saved for web chat')}>
      <div className="pdf-handoff-line">
        <span className="pdf-handoff-icon" aria-hidden="true">
          <FileText size={17} />
        </span>
        <div className="pdf-handoff-copy">
          <strong title={pending.name}>{pending.name}</strong>
          <small role="status">
            {pending.label} ·{' '}
            {t(pending.attached ? 'Attached to web chat' : 'PDF saved for web chat')}
          </small>
        </div>
        <button
          className="button"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {t('PDF actions')}
        </button>
        <button
          className="icon-button"
          type="button"
          aria-label={t('Dismiss PDF actions')}
          onClick={dismiss}
        >
          <X size={15} />
        </button>
      </div>
      {expanded && (
        <div className="pdf-handoff-form">
          {!pending.attached && (
            <button
              className="button primary"
              onClick={() =>
                void run({ type: state.onDestination ? 'pdfWebAttach' : 'pdfWebResume' })
              }
            >
              {t(state.onDestination ? 'Attach PDF' : 'Open web chat')}
            </button>
          )}
          <button className="button" onClick={() => void run({ type: 'pdfWebSaveCopy' })}>
            {t('Save PDF for manual upload')}
          </button>
          <button className="button" onClick={() => void run({ type: 'pdfWebDiscard' })}>
            {t('Remove saved copy')}
          </button>
        </div>
      )}
    </section>
  )
}
