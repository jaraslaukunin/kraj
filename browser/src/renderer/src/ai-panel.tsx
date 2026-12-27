import './ai-panel.css'
import { useState } from 'react'
import { ArrowUp, Check, Copy, FileText, Sparkles } from 'lucide-react'
import { aiProviderMeta } from '../../shared/ai'
import { webURL, type Snapshot } from '../../shared/model'
import { humanAddress } from './ui'
import { useText } from './text'

export function AIPanel({
  state,
  close,
  openSettings,
}: {
  state: Snapshot
  close: () => void
  openSettings: () => void
}) {
  const t = useText()
  const active = state.tabs.find(({ id }) => id === state.activeId)
  const canSharePage =
    !state.private &&
    !!active?.ready &&
    !active.loading &&
    !!webURL(active.url) &&
    !active.error &&
    !active.pdf
  const [prompt, setPrompt] = useState('')
  const [includePage, setIncludePage] = useState(false)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const ai = state.settings.ai
  const meta = aiProviderMeta[ai.provider]

  const submit = async () => {
    const trimmed = prompt.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError('')
    setAnswer('')
    setCopied(false)
    try {
      const result = await window.browser.run({
        type: 'aiAsk',
        prompt: trimmed,
        includePage: canSharePage && includePage,
      })
      if (result) setAnswer(result.answer)
    } catch (failure) {
      setError(
        String(failure instanceof Error ? failure.message : failure).replace(
          /^Error invoking remote method '[^']+': (Error: )?/,
          '',
        ),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="dialog-scrim ai-scrim"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <section className="ai-spotlight" role="dialog" aria-label={t('Ask AI')}>
        <form
          className="ai-input-row"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Sparkles size={17} className="ai-mark" aria-hidden="true" />
          <input
            autoFocus
            type="text"
            maxLength={4000}
            value={prompt}
            placeholder={t('Ask AI…')}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close()
            }}
          />
          <button
            type="submit"
            className="ai-go"
            disabled={!prompt.trim() || busy}
            aria-label={t('Send')}
          >
            {busy ? <span className="spinner" /> : <ArrowUp size={15} />}
          </button>
        </form>

        {(error || answer) && (
          <div className="ai-stream">
            {error && (
              <div className="ai-error-line" role="alert">
                <span>{t(error)}</span>
                <button type="button" className="text-button" onClick={openSettings}>
                  {t('AI settings')}
                </button>
              </div>
            )}
            {answer && (
              <>
                <p className="ai-reply">{answer}</p>
                <div className="ai-reply-meta">
                  <button
                    type="button"
                    className="ai-pill-btn"
                    onClick={() => {
                      void navigator.clipboard.writeText(answer).then(() => setCopied(true))
                    }}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    <span>{t(copied ? 'Copied' : 'Copy')}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <footer className="ai-bar">
          {canSharePage ? (
            <button
              type="button"
              className="ai-pill-btn"
              aria-pressed={includePage}
              onClick={() => setIncludePage((current) => !current)}
            >
              <FileText size={12} />
              <span>
                {t('Include page text')} · {humanAddress(active.url)}
              </span>
            </button>
          ) : active?.pdf ? (
            <span>{t('Use the PDF controls to share this document.')}</span>
          ) : (
            <span />
          )}
          <span className="ai-bar-right">
            <button type="button" className="ai-pill-btn ai-model-btn" onClick={openSettings}>
              {meta.label} · {ai.model}
            </button>
            <kbd>Esc</kbd>
          </span>
        </footer>
      </section>
    </div>
  )
}
