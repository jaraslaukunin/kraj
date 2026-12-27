import './theme-library.css'
import { useLayoutEffect, useRef, useState, type Ref } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Paintbrush, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Settings } from '../../shared/model'
import { maxSavedThemes, maxThemeNameLength } from '../../shared/appearance'
import { run } from './store'
import { useText } from './text'
import { IconButton } from './ui'

type ThemeEdit =
  { action: 'rename'; name: string; nextName: string } | { action: 'remove'; name: string }
type ThemeFocus = Pick<ThemeEdit, 'name' | 'action'> | 'name-field'

export function ThemeLibrary({
  settings,
  headingRef,
}: {
  settings: Settings
  headingRef: Ref<HTMLHeadingElement>
}) {
  const t = useText()
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<ThemeEdit>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const nameField = useRef<HTMLInputElement>(null)
  const themeList = useRef<HTMLUListElement>(null)
  const pendingFocus = useRef<ThemeFocus>(undefined)
  const full = settings.appearances.length >= maxSavedThemes
  const updating = settings.appearances.some((theme) => theme.name === name.trim())

  useLayoutEffect(() => {
    const target = pendingFocus.current
    if (!target || edit || busy) return
    if (target === 'name-field') {
      pendingFocus.current = undefined
      nameField.current?.focus()
      return
    }
    const action = Array.from(
      themeList.current?.querySelectorAll<HTMLButtonElement>('[data-theme-action]') ?? [],
    ).find(
      ({ dataset }) => dataset.themeName === target.name && dataset.themeAction === target.action,
    )
    if (action) {
      pendingFocus.current = undefined
      action.focus()
    } else if (document.activeElement === document.body) {
      nameField.current?.focus()
    } else if (document.activeElement !== nameField.current) {
      pendingFocus.current = undefined
    }
  }, [busy, edit, settings.appearances])

  function finishEdit(focus: ThemeFocus) {
    pendingFocus.current = focus
    setEdit(undefined)
  }

  async function perform(action: () => Promise<string | undefined>) {
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      setStatus((await action()) || '')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="theme-library" aria-labelledby="theme-library-title">
      <div className="theme-library-heading">
        <h2 id="theme-library-title" ref={headingRef} tabIndex={-1}>
          {t('Your themes')}
        </h2>
        <div className="theme-library-actions">
          <button
            type="button"
            className="button"
            disabled={busy || full}
            onClick={() =>
              void perform(async () => {
                const result = await run({ type: 'importTheme' })
                if (result?.status === 'imported')
                  return (
                    (result.cssOmitted ? t('Imported without CSS') : t('Theme imported')) +
                    ' · ' +
                    result.name
                  )
              })
            }
          >
            <ArrowUpFromLine size={15} />
            {t('Import theme')}
          </button>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() =>
              void perform(async () => {
                const result = await run({ type: 'exportTheme' })
                if (result?.exported) return t('Theme exported')
              })
            }
          >
            <ArrowDownToLine size={15} />
            {t('Export current theme')}
          </button>
        </div>
      </div>
      <p className="theme-library-detail">
        {t('Save the current theme, layout and toolbar together.')}
      </p>
      <div className="theme-library-card">
        <form
          className="appearance-save"
          onSubmit={(event) => {
            event.preventDefault()
            if (!name.trim() || (full && !updating)) return
            void perform(async () => {
              const result = await run({ type: 'saveTheme', name })
              if (!result) return
              setName('')
              return t('Theme saved') + ' · ' + result.name
            })
          }}
        >
          <input
            ref={nameField}
            maxLength={maxThemeNameLength}
            aria-label={t('Theme name')}
            placeholder={t('Theme name')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button className="button primary" disabled={busy || !name.trim() || (full && !updating)}>
            <Plus size={15} />
            {t(updating ? 'Update theme' : 'Save theme')}
          </button>
        </form>
        {full && <p className="theme-library-note">{t('Your theme library is full.')}</p>}
        {settings.appearances.length > 0 && (
          <ul ref={themeList} className="theme-library-list">
            {settings.appearances.map(({ name, value }) => (
              <li className="theme-library-row" key={name}>
                {edit?.name === name ? (
                  edit.action === 'rename' ? (
                    <form
                      className="appearance-save"
                      onSubmit={(event) => {
                        event.preventDefault()
                        if (!edit.nextName.trim()) return
                        void perform(async () => {
                          const result = await run({
                            type: 'renameSavedTheme',
                            name,
                            nextName: edit.nextName,
                          })
                          if (!result) return
                          finishEdit({ action: 'rename', name: result.name })
                          return t('Theme renamed') + ' · ' + result.name
                        })
                      }}
                    >
                      <input
                        aria-label={t('New theme name')}
                        maxLength={maxThemeNameLength}
                        autoFocus
                        value={edit.nextName}
                        onChange={(event) => setEdit({ ...edit, nextName: event.target.value })}
                      />
                      <button type="button" className="button" onClick={() => finishEdit(edit)}>
                        {t('Cancel')}
                      </button>
                      <button className="button primary" disabled={busy || !edit.nextName.trim()}>
                        {t('Rename')}
                      </button>
                    </form>
                  ) : (
                    <div className="theme-library-confirm">
                      <span>{t('Remove this saved theme?')}</span>
                      <div className="theme-library-actions">
                        <button
                          type="button"
                          className="button"
                          autoFocus
                          onClick={() => finishEdit(edit)}
                        >
                          {t('Cancel')}
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={busy}
                          onClick={() =>
                            void perform(async () => {
                              const result = await run({ type: 'removeSavedTheme', name })
                              if (!result) return
                              finishEdit('name-field')
                              return t('Theme removed') + ' · ' + result.name
                            })
                          }
                        >
                          {t('Remove')}
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <>
                    <span
                      className="theme-library-swatch"
                      style={{ backgroundColor: value.theme.accent }}
                      aria-hidden="true"
                    />
                    <strong className="theme-library-name" title={name}>
                      {name}
                    </strong>
                    {value.theme.css && (
                      <small className="theme-library-css">{t('Custom CSS')}</small>
                    )}
                    <div className="theme-library-actions">
                      <IconButton
                        label={t('Apply theme') + ' · ' + name}
                        disabled={busy}
                        onClick={() =>
                          void perform(async () => {
                            const result = await run({ type: 'applySavedTheme', name })
                            if (result) return t('Theme applied') + ' · ' + result.name
                          })
                        }
                      >
                        <Paintbrush size={15} />
                      </IconButton>
                      <IconButton
                        label={t('Export theme') + ' · ' + name}
                        disabled={busy}
                        onClick={() =>
                          void perform(async () => {
                            const result = await run({ type: 'exportSavedTheme', name })
                            if (result?.exported) return t('Theme exported') + ' · ' + name
                          })
                        }
                      >
                        <ArrowDownToLine size={15} />
                      </IconButton>
                      <IconButton
                        label={t('Rename theme') + ' · ' + name}
                        data-theme-action="rename"
                        data-theme-name={name}
                        disabled={busy}
                        onClick={() => setEdit({ action: 'rename', name, nextName: name })}
                      >
                        <Pencil size={15} />
                      </IconButton>
                      <IconButton
                        label={t('Remove theme') + ' · ' + name}
                        data-theme-action="remove"
                        data-theme-name={name}
                        disabled={busy}
                        onClick={() => setEdit({ action: 'remove', name })}
                      >
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="theme-library-note" role="status">
        {status}
      </div>
    </section>
  )
}
