import { useState } from 'react'
import { run } from './store'
import { useText } from './text'

export function ProfileTransfer() {
  const t = useText()
  const [restoreLayout, setRestoreLayout] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  const transfer = async (direction: 'import' | 'export') => {
    setBusy(true)
    setStatus('')
    try {
      if (direction === 'export') {
        const result = await run({ type: 'exportProfile' })
        if (result?.exported) setStatus(t('Profile exported.'))
        return
      }
      const result = await run({ type: 'importProfile', restoreLayout })
      if (result?.status === 'imported')
        setStatus(
          t('Profile imported. Bookmarks added: {bookmarks}. Workspaces added: {workspaces}.')
            .replace('{bookmarks}', String(result.bookmarks))
            .replace('{workspaces}', String(result.workspaces)),
        )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="setting-row">
        <small>
          {t(
            'Transfer preferences, bookmarks and workspaces. Passwords, open tabs and history stay on this device.',
          )}
        </small>
      </div>
      <label className="setting-row">
        <strong>{t('Restore window layout')}</strong>
        <input
          type="checkbox"
          className="switch"
          checked={restoreLayout}
          disabled={busy}
          onChange={(event) => setRestoreLayout(event.currentTarget.checked)}
        />
      </label>
      <div className="settings-actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => void transfer('import')}
        >
          {t('Import profile')}
        </button>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => void transfer('export')}
        >
          {t('Export profile')}
        </button>
        <small role="status">{status}</small>
      </div>
    </>
  )
}
