import './vault-panel.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Clipboard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import type { LoginSummary } from '../../shared/vault'
import { maxLoginPassword, maxLoginUrl, maxLoginUsername } from '../../shared/vault-limits'
import { run } from './store'
import { useText } from './text'
import { IconButton } from './ui'

type VaultForm = { id?: string; url: string; username: string; password: string }
const blankLogin: VaultForm = { url: '', username: '', password: '' }
const pageSize = 50

export function VaultPanel() {
  const t = useText()
  const [logins, setLogins] = useState<LoginSummary[]>()
  const [failed, setFailed] = useState(false)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(pageSize)
  const [form, setForm] = useState<VaultForm>()
  const [removing, setRemoving] = useState<string>()
  const [revealed, setRevealed] = useState<{ id: string; password: string }>()
  const revealRequest = useRef(0)
  const revealTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const load = useCallback(async () => {
    const result = await run({ type: 'listLogins' })
    if (!result) {
      setFailed(true)
      return
    }
    setLogins(
      result.sort((a, b) => a.url.localeCompare(b.url) || a.username.localeCompare(b.username)),
    )
    setFailed(false)
  }, [])

  const hide = useCallback(() => {
    revealRequest.current++
    clearTimeout(revealTimer.current)
    setRevealed(undefined)
  }, [])

  useEffect(() => {
    void load()
    window.addEventListener('blur', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      revealRequest.current++
      clearTimeout(revealTimer.current)
      window.removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [hide, load])

  async function perform(action: () => Promise<void>) {
    if (working) return
    setWorking(true)
    setMessage('')
    try {
      await action()
    } finally {
      setWorking(false)
    }
  }

  const search = query.trim().toLowerCase()
  const matches = logins?.filter(
    ({ url, username }) =>
      url.toLowerCase().includes(search) || username.toLowerCase().includes(search),
  )

  return (
    <section className="vault-panel" aria-label={t('Password manager')}>
      <p className="vault-detail">
        {t('Passwords stay on this device and are encrypted using your operating system.')}
      </p>
      <p className="vault-detail">
        {t('Press Alt+Shift+L in a login field to choose a saved login.')}
      </p>
      {failed ? (
        <div className="vault-card vault-notice">
          <button
            type="button"
            className="button"
            disabled={working}
            onClick={() => void perform(load)}
          >
            {t('Try again')}
          </button>
        </div>
      ) : !logins ? (
        <p className="vault-detail" role="status">
          {t('Loading passwords…')}
        </p>
      ) : (
        <>
          <div className="vault-toolbar">
            <label className="vault-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                placeholder={t('Search logins')}
                aria-label={t('Search logins')}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setVisibleCount(pageSize)
                  hide()
                }}
              />
            </label>
            <div className="vault-actions">
              <button
                type="button"
                className="button"
                disabled={working}
                onClick={() =>
                  void perform(async () => {
                    hide()
                    const result = await run({ type: 'importLogins' })
                    if (result?.status !== 'imported') return
                    await load()
                    setMessage(
                      t('Logins imported') +
                        ' · ' +
                        result.added +
                        (result.skipped ? ' · ' + t('Rows skipped') + ' · ' + result.skipped : ''),
                    )
                  })
                }
              >
                <Upload size={15} />
                {t('Import passwords')}
              </button>
              <button
                type="button"
                className="button"
                disabled={working || logins.length === 0}
                onClick={() =>
                  void perform(async () => {
                    hide()
                    const result = await run({ type: 'exportLogins' })
                    if (result?.exported) setMessage(t('Passwords exported'))
                  })
                }
              >
                <Download size={15} />
                {t('Export passwords')}
              </button>
              <button
                type="button"
                className="button primary"
                disabled={working}
                onClick={() => {
                  hide()
                  setRemoving(undefined)
                  setForm(blankLogin)
                }}
              >
                <Plus size={15} />
                {t('Add login')}
              </button>
            </div>
          </div>
          {form && (
            <form
              key={form.id ?? 'new'}
              className="vault-card vault-form"
              autoComplete="off"
              onSubmit={(event) => {
                event.preventDefault()
                void perform(async () => {
                  const value = {
                    url: form.url,
                    username: form.username,
                    password: form.password || undefined,
                  }
                  const result = await run({ type: 'saveLogin', id: form.id, value })
                  if (!result) return
                  setForm(undefined)
                  await load()
                })
              }}
            >
              <h2>{t(form.id ? 'Edit login' : 'Add login')}</h2>
              <label>
                {t('Website URL')}
                <input
                  type="url"
                  required
                  autoFocus
                  value={form.url}
                  maxLength={maxLoginUrl}
                  onChange={(event) => setForm({ ...form, url: event.target.value })}
                />
              </label>
              <label>
                {t('Username')}
                <input
                  type="text"
                  value={form.username}
                  maxLength={maxLoginUsername}
                  autoCapitalize="off"
                  spellCheck={false}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                />
              </label>
              <label>
                {t('Password')}
                <input
                  type="password"
                  value={form.password}
                  required={!form.id}
                  maxLength={maxLoginPassword}
                  autoComplete="new-password"
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                />
                {form.id && <small>{t('Leave blank to keep the current password.')}</small>}
              </label>
              <div className="vault-actions">
                <button
                  type="button"
                  className="button"
                  disabled={working}
                  onClick={() => setForm(undefined)}
                >
                  {t('Cancel')}
                </button>
                <button className="button primary" disabled={working}>
                  {t('Save login')}
                </button>
              </div>
            </form>
          )}
          {matches?.length ? (
            <ul className="vault-card vault-list">
              {matches.slice(0, visibleCount).map((login) => {
                const shown = revealed?.id === login.id
                const hostname = new URL(login.url).host
                return (
                  <li className="vault-login" key={login.id}>
                    <div className="vault-login-main">
                      <span className="vault-glyph" aria-hidden="true">
                        <KeyRound size={16} />
                      </span>
                      <span className="vault-login-name">
                        <strong title={login.url}>{hostname}</strong>
                        {login.username && <small>{login.username}</small>}
                      </span>
                    </div>
                    {removing === login.id ? (
                      <div className="vault-actions">
                        <span>{t('Remove this login?')}</span>
                        <button
                          type="button"
                          autoFocus
                          className="button"
                          disabled={working}
                          onClick={() => setRemoving(undefined)}
                        >
                          {t('Cancel')}
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={working}
                          onClick={() =>
                            void perform(async () => {
                              const result = await run({ type: 'removeLogin', id: login.id })
                              if (!result?.removed) return
                              setRemoving(undefined)
                              await load()
                            })
                          }
                        >
                          {t('Remove')}
                        </button>
                      </div>
                    ) : (
                      <div className="vault-actions">
                        <IconButton
                          label={t(shown ? 'Hide password' : 'Reveal password') + ' · ' + hostname}
                          disabled={working}
                          onClick={() => {
                            hide()
                            if (shown) return
                            const request = revealRequest.current
                            void perform(async () => {
                              const result = await run({ type: 'revealLogin', id: login.id })
                              if (
                                !result ||
                                request !== revealRequest.current ||
                                !document.hasFocus()
                              )
                                return
                              setRevealed({ id: login.id, password: result.password })
                              revealTimer.current = setTimeout(hide, 30_000)
                            })
                          }}
                        >
                          {shown ? <EyeOff size={17} /> : <Eye size={17} />}
                        </IconButton>
                        <IconButton
                          label={t('Copy password') + ' · ' + hostname}
                          disabled={working}
                          onClick={() =>
                            void perform(async () => {
                              hide()
                              const result = await run({ type: 'copyLogin', id: login.id })
                              if (result?.copied) setMessage(t('Password copied'))
                            })
                          }
                        >
                          <Clipboard size={16} />
                        </IconButton>
                        <IconButton
                          label={t('Edit login') + ' · ' + hostname}
                          disabled={working}
                          onClick={() => {
                            hide()
                            setRemoving(undefined)
                            setForm({ ...login, password: '' })
                          }}
                        >
                          <Pencil size={16} />
                        </IconButton>
                        <IconButton
                          label={t('Remove login') + ' · ' + hostname}
                          disabled={working}
                          onClick={() => {
                            hide()
                            setForm(undefined)
                            setRemoving(login.id)
                          }}
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </div>
                    )}
                    {shown && <code className="vault-revealed">{revealed.password}</code>}
                  </li>
                )
              })}
            </ul>
          ) : (
            !form && (
              <div className="vault-card vault-notice">
                {t(logins.length ? 'No logins match your search.' : 'No saved logins')}
              </div>
            )
          )}
          {matches && matches.length > visibleCount && (
            <button
              type="button"
              className="button vault-more"
              onClick={() => setVisibleCount((count) => count + pageSize)}
            >
              {t('Show more logins')}
            </button>
          )}
        </>
      )}
      <div className="vault-detail vault-status" role="status">
        {message}
      </div>
    </section>
  )
}
