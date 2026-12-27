import { useText } from './text'
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CodeXml,
  GitFork,
  Plus,
  Search,
  Shield,
} from 'lucide-react'
import type { Snapshot } from '../../shared/model'
import { humanAddress } from './ui'
import { navigate, showPanel } from './store'

const starters = [
  { title: 'Wikipedia', url: 'https://www.wikipedia.org/', icon: BookOpen, color: 'stone' },
  { title: 'GitHub', url: 'https://github.com/', icon: GitFork, color: 'sage' },
  { title: 'MDN', url: 'https://developer.mozilla.org/', icon: CodeXml, color: 'clay' },
]

export function StartPage({ state, pending }: { state: Snapshot; pending?: string }) {
  const t = useText()
  const [query, setQuery] = useState('')
  const links = state.bookmarks.length
    ? state.bookmarks.slice(0, 4).map(({ title, url }) => ({
        title,
        url,
        icon: undefined,
        color: ['clay', 'sage', 'stone'][humanAddress(url).length % 3],
      }))
    : starters
  return (
    <main className="start-page" data-private={state.private} data-searching={!!pending}>
      <div className="start-content">
        <div className="start-heading">
          {state.private && <Shield size={24} className="start-private-icon" />}
          {state.private ? (
            <h1>{t('Private browsing')}</h1>
          ) : (
            state.settings.greeting && (
              <h1>
                {state.settings.greeting === 'Where to?' && state.settings.profileName
                  ? t('Where to, {name}?').replace('{name}', () => state.settings.profileName)
                  : t(state.settings.greeting)}
              </h1>
            )
          )}
          {state.private && <p>{t('Browsing history stays out of your regular window.')}</p>}
        </div>
        <div className="start-focus">
          <form
            className="start-search"
            aria-busy={!!pending}
            onSubmit={(event) => {
              event.preventDefault()
              navigate(query)
            }}
          >
            <Search size={19} aria-hidden="true" />
            <input
              aria-label={t('Search the web')}
              placeholder={t('Search the web')}
              value={pending ?? query}
              readOnly={!!pending}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button
              type="submit"
              className="search-submit"
              aria-label={t('Search')}
              disabled={!!pending || !query.trim()}
            >
              <ArrowRight size={17} />
            </button>
          </form>
        </div>
        <div className="search-state" role="status">
          {pending ? t('Opening page…') : ''}
        </div>
        {!state.private && state.settings.showQuickLinks && (
          <section className="quick-section" aria-label={t('Quick links')}>
            <div className="section-rule">
              <h2>{t('Quick links')}</h2>
              <button type="button" className="text-button" onClick={() => showPanel('bookmarks')}>
                <Plus size={14} /> {t('Add link')}
              </button>
            </div>
            <div className="quick-grid">
              {links.map(({ title, url, icon: Icon, color }) => (
                <button
                  className="quick-link"
                  type="button"
                  key={url}
                  disabled={!!pending}
                  onClick={() => navigate(url)}
                >
                  <span className={'quick-icon ' + color}>
                    {Icon ? (
                      <Icon size={16} />
                    ) : (
                      <span aria-hidden="true">
                        {Array.from(humanAddress(url))[0]?.toUpperCase()}
                      </span>
                    )}
                  </span>
                  <span className="quick-copy">
                    <span className="quick-label">{title}</span>
                    <small>{humanAddress(url)}</small>
                  </span>
                  <ArrowUpRight size={13} className="quick-arrow" />
                </button>
              ))}
            </div>
          </section>
        )}
        {!state.private && state.settings.recent && state.history.length > 0 && (
          <section className="recent-section">
            <div className="section-rule">
              <h2>{t('Recently visited')}</h2>
              <button className="text-button" onClick={() => showPanel('history')}>
                {t('View history')} <ArrowUpRight size={13} />
              </button>
            </div>
            {state.history.slice(0, 3).map((entry) => (
              <button className="recent-row" key={entry.id} onClick={() => navigate(entry.url)}>
                <span>{entry.title}</span>
                <small>{humanAddress(entry.url)}</small>
                <ArrowUpRight size={13} />
              </button>
            ))}
          </section>
        )}
      </div>
    </main>
  )
}
