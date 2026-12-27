import { useState } from 'react'
import { aiProviderMeta, aiProviders, type AIProviderKind } from '../../shared/ai'
import type { Settings } from '../../shared/model'
import { useText } from './text'

export function AISettingsPanel({
  settings,
  configured,
  privateWindow,
  patch,
}: {
  settings: Settings
  configured?: boolean
  privateWindow: boolean
  patch: (value: Partial<Settings>) => void
}) {
  const t = useText()
  const ai = settings.ai
  const meta = aiProviderMeta[ai.provider]
  const [keyDraft, setKeyDraft] = useState('')
  const [status, setStatus] = useState('')

  const setProvider = (provider: AIProviderKind) => {
    const next = aiProviderMeta[provider]
    setStatus('')
    patch({ ai: { provider, baseUrl: next.baseUrl, model: next.model } })
  }

  return (
    <>
      <section className="settings-group">
        <h2>{t('Provider')}</h2>
        <div className="settings-card">
          <label className="setting-row">
            <span>
              <strong>{t('AI provider')}</strong>
              <small>
                {t('Keys are encrypted on this device and never shared with websites.')}
              </small>
            </span>
            <span className="setting-control">
              <select
                value={ai.provider}
                onChange={(event) => setProvider(event.target.value as AIProviderKind)}
              >
                {aiProviders.map((provider) => (
                  <option key={provider} value={provider}>
                    {aiProviderMeta[provider].label}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="setting-row">
            <span>
              <strong>{t('Model')}</strong>
              <small>
                {t('Default')}: {meta.model}
              </small>
            </span>
            <span className="setting-control">
              <input
                type="text"
                value={ai.model}
                maxLength={120}
                spellCheck={false}
                onChange={(event) => patch({ ai: { ...ai, model: event.target.value } })}
              />
            </span>
          </label>
          <label className="setting-row">
            <span>
              <strong>{t('Endpoint URL')}</strong>
              <small>{t('Use HTTPS or localhost (for example Ollama at 127.0.0.1:11434).')}</small>
            </span>
            <span className="setting-control">
              <input
                type="url"
                value={meta.requiresKey ? meta.baseUrl : ai.baseUrl}
                readOnly={meta.requiresKey}
                maxLength={300}
                spellCheck={false}
                onChange={(event) => patch({ ai: { ...ai, baseUrl: event.target.value } })}
              />
            </span>
          </label>
        </div>
      </section>

      <section className="settings-group">
        <h2>{t('API key')}</h2>
        <div className="settings-card">
          {privateWindow ? (
            <div className="setting-row">
              <span className="muted">{t('AI keys are managed from a regular window.')}</span>
            </div>
          ) : !meta.requiresKey ? (
            <div className="setting-row">
              <span>
                <strong>{t('No API key required')}</strong>
                <small>{t('Local providers like Ollama run directly on your device.')}</small>
              </span>
            </div>
          ) : (
            <div className="setting-row">
              <span>
                <strong>{meta.label}</strong>
                <small>
                  {t(
                    configured ? 'Key saved in secure storage.' : 'Enter your own API key (BYOK).',
                  )}
                </small>
              </span>
              <form
                className="setting-control"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!keyDraft.trim()) return
                  setStatus('')
                  void window.browser
                    .run({ type: 'aiSaveKey', value: keyDraft })
                    .then(() => {
                      setKeyDraft('')
                      setStatus('API key saved.')
                    })
                    .catch((failure: Error) =>
                      setStatus(
                        failure.message.replace(
                          /^Error invoking remote method '[^']+': (Error: )?/,
                          '',
                        ),
                      ),
                    )
                }}
              >
                <input
                  type="password"
                  placeholder="sk-…"
                  value={keyDraft}
                  maxLength={600}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setKeyDraft(event.target.value)}
                />
                <button type="submit" className="button primary" disabled={!keyDraft.trim()}>
                  {t('Save')}
                </button>
                {configured && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      setStatus('')
                      void window.browser
                        .run({ type: 'aiRemoveKey' })
                        .then(() => setStatus('API key removed.'))
                        .catch((failure: Error) => setStatus(failure.message))
                    }}
                  >
                    {t('Remove')}
                  </button>
                )}
              </form>
            </div>
          )}
          {status && (
            <div className="setting-row">
              <small role="status">{t(status)}</small>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
