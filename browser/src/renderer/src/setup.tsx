import './setup.css'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Download, X } from 'lucide-react'
import {
  isLanguage,
  languageNames,
  languages,
  presetLayouts,
  styles,
} from '../../shared/appearance'
import type { Settings } from '../../shared/model'
import { styleNames } from './personalize'
import { run } from './store'
import { useText } from './text'
import { EntryMark, IconButton } from './ui'

export function Setup({ settings, exit }: { settings: Settings; exit: () => void }) {
  const t = useText()
  const [step, setStep] = useState<0 | 1>(0)
  const [name, setName] = useState(settings.profileName)
  const [status, setStatus] = useState<number>()
  const [busy, setBusy] = useState(false)
  const firstRun = !settings.setupComplete
  const [splash, setSplash] = useState(() => {
    if (!firstRun) return false
    return !matchMedia('(prefers-reduced-motion: reduce)').matches && settings.theme.animation
  })
  const heading = useRef<HTMLHeadingElement>(null)
  const language = settings.chrome.language

  useEffect(() => {
    if (!splash) return
    const timer = setTimeout(() => setSplash(false), 1650)
    return () => clearTimeout(timer)
  }, [splash])

  useEffect(() => {
    if (step === 1) heading.current?.focus()
  }, [step])

  if (splash) {
    return (
      <main
        className="setup-splash"
        role="button"
        tabIndex={0}
        aria-label={t('Skip intro')}
        onClick={() => setSplash(false)}
        onKeyDown={() => setSplash(false)}
      >
        <div className="setup-splash-aura" aria-hidden="true" />
        <div className="setup-splash-mark" aria-hidden="true">
          <EntryMark />
        </div>
      </main>
    )
  }

  return (
    <main className="setup-page">
      <form
        className="setup-sheet"
        onSubmit={(event) => {
          event.preventDefault()
          if (step === 0) {
            setStep(1)
            return
          }
          setBusy(true)
          void window.browser
            .run({ type: 'settings', value: { profileName: name.trim(), setupComplete: true } })
            .then(exit)
            .catch(() => setBusy(false))
        }}
      >
        <div className="setup-body">
          <div className="setup-topline">
            <span className="setup-sign" aria-hidden="true">
              <EntryMark />
            </span>
            <span
              role="img"
              aria-label={t('Setup step') + ' ' + (step + 1) + '/2'}
              className="setup-progress"
            >
              <i data-current={step === 0} />
              <i data-current={step === 1} />
            </span>
            {settings.setupComplete && (
              <IconButton label="Close setup" onClick={exit}>
                <X size={17} />
              </IconButton>
            )}
          </div>
          <div className="setup-content" key={step}>
            <h1 ref={heading} tabIndex={-1}>
              {t(step === 0 ? 'Make Kraj yours' : 'Set up your space')}
            </h1>
            <p>
              {t(
                step === 0
                  ? 'Your settings and bookmarks stay on this device.'
                  : 'Pick a layout and bring your bookmarks along.',
              )}
            </p>
            {step === 0 ? (
              <div className="setup-fields">
                <label>
                  <span>{t('Your name')}</span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={40}
                    autoComplete="off"
                    placeholder={t('Optional')}
                  />
                </label>
                <label>
                  <span>{t('Language')}</span>
                  <select
                    value={language}
                    onChange={(event) => {
                      const selected = event.target.value
                      if (!isLanguage(selected)) return
                      void run({
                        type: 'settings',
                        value: {
                          chrome: { ...settings.chrome, language: selected },
                        },
                      })
                    }}
                  >
                    {languages.map((code) => (
                      <option key={code} value={code} lang={code}>
                        {languageNames[code]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <>
                <fieldset className="setup-styles">
                  <legend>{t('Choose an interface')}</legend>
                  <div className="style-tiles">
                    {styles.map((style) => (
                      <button
                        key={style}
                        className="style-tile"
                        type="button"
                        aria-pressed={settings.chrome.style === style}
                        onClick={() =>
                          void run({
                            type: 'settings',
                            value: {
                              ...presetLayouts[style],
                              zen: false,
                              sidebarCollapsed: false,
                              chrome: {
                                ...settings.chrome,
                                style,
                                wallpaper: style === 'studio' ? 'horizon' : 'plain',
                              },
                            },
                          })
                        }
                      >
                        <span className={'style-mini mini-' + style} aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                        <span>
                          {t(styleNames[style])}
                          {settings.chrome.style === style && <Check size={14} />}
                        </span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="setup-import">
                  <div>
                    <strong>{t('Bring your bookmarks')}</strong>
                    <small>
                      {status === undefined
                        ? t('Choose a bookmark HTML file from your previous browser.')
                        : t('Bookmarks added') + ' · ' + status}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="button"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true)
                      void run({ type: 'importBookmarks' })
                        .then((result) => {
                          if (result) setStatus(result.imported)
                        })
                        .finally(() => setBusy(false))
                    }}
                  >
                    <Download size={15} />
                    {t('Import')}
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="setup-actions">
            {step === 1 && (
              <button className="text-button" type="button" onClick={() => setStep(0)}>
                {t('Back')}
              </button>
            )}
            <button type="submit" className="button primary" disabled={busy}>
              {t(step === 0 ? 'Continue setup' : 'Start browsing')}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </form>
    </main>
  )
}
