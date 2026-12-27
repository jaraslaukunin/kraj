import './panels.css'
import { useText } from './text'
import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUpRight,
  Bookmark,
  Clock3,
  FolderOpen,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import type { Diagnostics, Snapshot } from '../../shared/model'
import { resolveSiteAddress } from '../../shared/navigation'
import { navigate, run, showPanel, useBrowser, type Panel } from './store'
import { formatSize, humanAddress, IconButton } from './ui'

export function Library({
  panel,
  state,
}: {
  panel: Exclude<Panel, 'settings' | 'setup' | 'whats-new'>
  state: Snapshot
}) {
  const t = useText()
  const title = {
    history: 'History',
    bookmarks: 'Bookmarks',
    downloads: 'Downloads',
    diagnostics: 'Diagnostics',
  }[panel]
  return (
    <main className="library-page">
      <div className="library-content">
        <div className="internal-header">
          <h1>{t(title)}</h1>
          <IconButton label={'Close ' + title.toLowerCase()} onClick={() => showPanel(undefined)}>
            <X size={18} />
          </IconButton>
        </div>
        {(panel === 'history' || panel === 'bookmarks') && (
          <Entries key={panel} state={state} bookmarks={panel === 'bookmarks'} />
        )}
        {panel === 'downloads' && <Downloads state={state} />}
        {panel === 'diagnostics' && <DiagnosticsView />}
      </div>
    </main>
  )
}

function Entries({ state, bookmarks }: { state: Snapshot; bookmarks: boolean }) {
  const t = useText()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [url, setURL] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [imported, setImported] = useState<number>()
  const entries = (bookmarks ? state.bookmarks : state.history).filter(({ title, url }) =>
    (title + ' ' + url).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const Icon = bookmarks ? Bookmark : Clock3
  return (
    <>
      <div className="library-toolbar">
        <label className="library-search">
          <Search size={16} />
          <input
            aria-label={t(bookmarks ? 'Search bookmarks' : 'Search history')}
            placeholder={t(bookmarks ? 'Search bookmarks' : 'Search history')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {bookmarks ? (
          <button className="button" onClick={() => setAdding(!adding)}>
            <Plus size={15} /> {t('Add bookmark')}
          </button>
        ) : (
          <button
            className="button"
            disabled={!state.history.length}
            onClick={() => setConfirm(true)}
          >
            {t('Clear history')}
          </button>
        )}
      </div>
      {bookmarks && (
        <div className="bookmark-transfer">
          <button
            className="button"
            onClick={() =>
              void run({ type: 'importBookmarks' }).then((report) => {
                if (report) setImported(report.imported)
              })
            }
          >
            {t('Import bookmarks')}
          </button>
          <button
            className="button"
            disabled={!state.bookmarks.length}
            onClick={() => void run({ type: 'exportBookmarks' })}
          >
            {t('Export bookmarks')}
          </button>
          {imported !== undefined && (
            <span role="status">
              {t('Bookmarks added')} · {imported}
            </span>
          )}
        </div>
      )}
      {confirm && (
        <div className="confirm-row">
          <span>{t('Clear browsing history?')}</span>
          <button className="button" onClick={() => setConfirm(false)}>
            {t('Cancel')}
          </button>
          <button
            className="button primary"
            onClick={() => {
              setConfirm(false)
              void run({ type: 'clearHistory' })
            }}
          >
            {t('Clear history')}
          </button>
        </div>
      )}
      {adding && (
        <form
          className="bookmark-form"
          onSubmit={(event) => {
            event.preventDefault()
            const resolved = resolveSiteAddress(url)
            if (!resolved) {
              useBrowser.getState().set({ error: t('Enter an HTTP or HTTPS website address.') })
              return
            }
            void run({
              type: 'addBookmark',
              title: name.trim() || humanAddress(resolved),
              url: resolved,
            })
            setName('')
            setURL('')
            setAdding(false)
          }}
        >
          <input
            aria-label={t('Bookmark name')}
            placeholder={t('Name')}
            maxLength={512}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            aria-label={t('Bookmark URL')}
            placeholder="https://example.com"
            required
            autoFocus
            value={url}
            onChange={(event) => setURL(event.target.value)}
          />
          <button className="button primary" type="submit">
            {t('Save')}
          </button>
        </form>
      )}
      {!entries.length && (
        <div className="empty-state">
          <Icon size={28} />
          <p>
            {query
              ? 'No matching results'
              : bookmarks
                ? 'No bookmarks yet'
                : 'No browsing history yet'}
          </p>
        </div>
      )}
      <div className="entry-list">
        {entries.slice(0, 250).map((entry) => (
          <div className="entry-row" key={entry.id}>
            <button className="entry-hit" onClick={() => navigate(entry.url)}>
              <Icon size={16} />
              <span>
                <strong>{entry.title}</strong>
                <small>{humanAddress(entry.url)}</small>
              </span>
              <ArrowUpRight size={14} />
            </button>
            {bookmarks ? (
              <IconButton
                label={t('Remove') + ' · ' + entry.title}
                onClick={() => void run({ type: 'removeBookmark', id: entry.id })}
              >
                <Trash2 size={15} />
              </IconButton>
            ) : (
              <time dateTime={new Date(entry.at).toISOString()}>
                {new Date(entry.at).toLocaleDateString(document.documentElement.lang, {
                  month: 'short',
                  day: 'numeric',
                })}
              </time>
            )}
          </div>
        ))}
      </div>
      {entries.length > 250 && (
        <p className="muted">
          {t('Showing the 250 most recent matches. Search to narrow the list.')}
        </p>
      )}
    </>
  )
}

function Downloads({ state }: { state: Snapshot }) {
  const t = useText()
  if (!state.downloads.length)
    return (
      <div className="empty-state">
        <ArrowDown size={28} />
        <p>{t('No downloads in this window')}</p>
      </div>
    )
  return (
    <div className="entry-list">
      {state.downloads.map((download) => (
        <div className="entry-row download-row" data-status={download.status} key={download.id}>
          <ArrowDown size={17} />
          <div className="download-main">
            <strong>{download.name}</strong>
            <small>
              {t(download.status)} · {formatSize(download.received)}
              {download.total > 0 ? ' / ' + formatSize(download.total) : ''}
            </small>
            {(download.status === 'progressing' || download.status === 'paused') && (
              <progress
                aria-label={t('Download progress for {name}').replace(
                  '{name}',
                  () => download.name,
                )}
                max={download.total || undefined}
                value={download.total ? download.received : undefined}
              />
            )}
          </div>
          {download.status === 'completed' && (
            <IconButton
              label={t('Show downloaded file') + ' · ' + download.name}
              onClick={() => void run({ type: 'revealDownload', id: download.id })}
            >
              <FolderOpen size={17} />
            </IconButton>
          )}
          {download.active && (
            <>
              {(download.status === 'progressing' || download.resumable) && (
                <IconButton
                  label={download.resumable ? 'Resume download' : 'Pause download'}
                  onClick={() => void run({ type: 'pauseDownload', id: download.id })}
                >
                  {download.resumable ? <Play size={16} /> : <Pause size={16} />}
                </IconButton>
              )}
              <IconButton
                label="Cancel download"
                onClick={() => void run({ type: 'cancelDownload', id: download.id })}
              >
                <X size={17} />
              </IconButton>
            </>
          )}
        </div>
      ))}
    </div>
  )
}

function DiagnosticsView() {
  const t = useText()
  const [stats, setStats] = useState<Diagnostics>()
  useEffect(() => {
    let mounted = true
    const update = () => {
      void run({ type: 'diagnostics' }).then((result) => {
        if (mounted && result) setStats(result)
      })
    }
    update()
    const timer = setInterval(update, 2000)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [])
  if (!stats) return <p role="status">{t('Measuring processes…')}</p>
  const memory = stats.processes.reduce((sum, { memory }) => sum + memory, 0)
  return (
    <>
      <dl className="metrics">
        <div>
          <dt>{t('Working set')}</dt>
          <dd>{formatSize(memory)}</dd>
        </div>
        <div>
          <dt>{t('Startup')}</dt>
          <dd>
            {stats.startupMs} {t('ms')}
          </dd>
        </div>
        <div>
          <dt>{t('Open tabs')}</dt>
          <dd>{stats.tabs}</dd>
        </div>
        <div>
          <dt>{t('Live contents')}</dt>
          <dd>{stats.live}</dd>
        </div>
        <div>
          <dt>{t('Sleeping tabs')}</dt>
          <dd>{stats.sleeping}</dd>
        </div>
      </dl>
      <table className="process-table">
        <thead>
          <tr>
            <th>{t('Process')}</th>
            <th>PID</th>
            <th>{t('Working set')}</th>
            <th>CPU</th>
          </tr>
        </thead>
        <tbody>
          {stats.processes.map((process) => (
            <tr key={process.pid}>
              <td>{process.type}</td>
              <td>{process.pid}</td>
              <td>{formatSize(process.memory)}</td>
              <td>{process.cpu.toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
