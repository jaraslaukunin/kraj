import { useText } from './text'
import { useLayoutEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Clock3,
  Globe2,
  LockKeyhole,
  RotateCw,
  Search,
  X,
} from 'lucide-react'
import type { Entry, Snapshot, TabState } from '../../shared/model'
import { humanAddress, IconButton } from './ui'
import { navigate, run, showPanel, useBrowser } from './store'

export function lookup(query: string, entries: Entry[], limit = 6) {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  return entries
    .filter(({ title, url }) => (title + ' ' + url).toLowerCase().includes(needle))
    .slice(0, limit)
}

export function Omnibox({ state, tab, side }: { state: Snapshot; tab?: TabState; side: boolean }) {
  const t = useText()
  return (
    <div className={'toolbar' + (side ? ' toolbar-side' : '')} aria-label={t('Navigation')}>
      <div className="navigation-buttons">
        <IconButton
          label="Back"
          disabled={!tab?.canBack}
          onClick={() => void run({ type: 'back' })}
        >
          <ArrowLeft size={17} />
        </IconButton>
        <IconButton
          label="Forward"
          disabled={!tab?.canForward}
          onClick={() => void run({ type: 'forward' })}
        >
          <ArrowRight size={17} />
        </IconButton>
        <IconButton
          label={tab?.loading ? 'Stop loading' : 'Reload'}
          disabled={!tab?.url}
          onClick={() => void run({ type: tab?.loading ? 'stop' : 'reload' })}
        >
          {tab?.loading ? <X size={16} /> : <RotateCw size={15} />}
        </IconButton>
      </div>
      <AddressInput key={tab?.id} state={state} tab={tab} />
      {!side && (
        <IconButton label="Downloads" onClick={() => showPanel('downloads')}>
          <ArrowDown size={17} />
        </IconButton>
      )}
    </div>
  )
}

function AddressInput({ state, tab }: { state: Snapshot; tab?: TabState }) {
  const t = useText()
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [index, setIndex] = useState(-1)
  const url = tab?.url ?? ''
  const suggestions = lookup(editing ? draft : '', [...state.bookmarks, ...state.history]).filter(
    (entry, i, all) => all.findIndex((other) => other.url === entry.url) === i,
  )
  const expanded = !!suggestions.length && editing && draft !== url
  useLayoutEffect(() => {
    if (!expanded) return
    useBrowser.getState().set({ suggestions: true })
    return () => {
      useBrowser.getState().set({ suggestions: false })
    }
  }, [expanded])
  const bookmarked = state.bookmarks.some((entry) => entry.url === url)

  const submit = (value: string) => {
    document.getElementById('omnibox')?.blur()
    setEditing(false)
    navigate(value)
  }

  return (
    <div className="omnibox" data-loading={!!tab?.loading}>
      <form
        className="address-field"
        onSubmit={(event) => {
          event.preventDefault()
          submit(
            expanded && index >= 0 ? (suggestions[index]?.url ?? draft) : editing ? draft : url,
          )
        }}
      >
        {tab?.loading && (
          <span className="address-progress" role="progressbar" aria-label={t('Opening page…')} />
        )}
        {url.startsWith('https:') ? (
          <LockKeyhole size={13} />
        ) : url ? (
          <Globe2 size={14} />
        ) : (
          <Search size={15} />
        )}
        <input
          id="omnibox"
          role="combobox"
          aria-label={t('Address and search')}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? 'suggestions' : undefined}
          aria-activedescendant={expanded && index >= 0 ? 'suggestion-' + index : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('Search or enter an address')}
          value={editing ? draft : url}
          onFocus={() => {
            setEditing(true)
            setDraft(url)
            setIndex(-1)
          }}
          onBlur={() => setEditing(false)}
          onChange={(event) => {
            setDraft(event.target.value)
            setIndex(-1)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.currentTarget.blur()
              setEditing(false)
            }
            if (expanded && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
              event.preventDefault()
              setIndex((previous) =>
                previous < 0 && event.key === 'ArrowUp'
                  ? suggestions.length - 1
                  : (previous + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) %
                    suggestions.length,
              )
            }
          }}
        />
        {url && !state.private && (
          <IconButton
            label={bookmarked ? 'Remove bookmark' : 'Bookmark page'}
            className={bookmarked ? 'bookmarked' : ''}
            onClick={() => void run({ type: 'bookmark' })}
          >
            <Bookmark size={15} fill={bookmarked ? 'currentColor' : 'none'} />
          </IconButton>
        )}
      </form>
      {expanded && (
        <div
          className="suggestion-list"
          id="suggestions"
          role="listbox"
          aria-label={t('Local suggestions')}
        >
          {suggestions.map((entry, i) => (
            <button
              key={entry.id}
              id={'suggestion-' + i}
              type="button"
              role="option"
              aria-selected={index === i}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => submit(entry.url)}
            >
              {state.bookmarks.some(({ id }) => id === entry.id) ? (
                <Bookmark size={15} />
              ) : (
                <Clock3 size={15} />
              )}
              <span className="result-title">{entry.title}</span>
              <small>{humanAddress(entry.url)}</small>
              <ArrowUpRight size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
