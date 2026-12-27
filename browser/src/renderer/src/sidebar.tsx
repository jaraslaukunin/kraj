import { useText } from './text'
import type { ReactNode } from 'react'
import {
  ArrowDown,
  Bookmark,
  ChevronDown,
  ChevronsUpDown,
  Clock3,
  Ellipsis,
  Plus,
  Settings2,
  Shield,
} from 'lucide-react'
import type { Snapshot, TabState } from '../../shared/model'
import { IconButton, WorkspaceGlyph } from './ui'
import { navigate, newTab, run, showPanel, useBrowser } from './store'
import { TabList } from './tabs'

export function Sidebar({
  state,
  tabs,
  toolbar,
  openWorkspaces,
}: {
  state: Snapshot
  tabs: TabState[]
  toolbar?: ReactNode
  openWorkspaces: () => void
}) {
  const t = useText()
  const hybrid = state.settings.layout === 'hybrid'
  const workspace = state.workspaces.find((space) => space.id === state.workspaceId)
  return (
    <aside className="sidebar" aria-label={t('Sidebar')}>
      <div className="sidebar-main">
        {workspace &&
          (state.private ? (
            <div className="workspace-button">
              <span className="workspace-icon">
                <Shield size={15} />
              </span>
              <span>
                <strong>{t('Private')}</strong>
                <small>{t('Browsing window')}</small>
              </span>
            </div>
          ) : (
            <button className="workspace-button" onClick={openWorkspaces} type="button">
              <span className="workspace-icon">
                <WorkspaceGlyph workspace={workspace} />
              </span>
              <span>
                <strong>{workspace.name}</strong>
              </span>
              <ChevronsUpDown size={14} />
            </button>
          ))}
        {toolbar}
        <div className="sidebar-group">
          <div className="rail-heading">
            <span>{t(hybrid ? 'Pinned' : 'Tabs')}</span>
          </div>
          <TabList
            active={state.activeId}
            tabs={hybrid ? tabs.filter(({ pinned }) => pinned) : tabs}
          />
          <button type="button" className="new-tab-row" onClick={newTab}>
            <Plus size={15} />
            <span>{t('New tab')}</span>
            <kbd>{state.platform === 'darwin' ? '⌘' : 'Ctrl'} T</kbd>
          </button>
        </div>
        {(hybrid || state.bookmarks.length > 0) && !state.private && (
          <div className="sidebar-group rail-bookmarks">
            <div className="rail-heading">
              <span>{t('Bookmarks')}</span>
              <IconButton label="Manage bookmarks" onClick={() => showPanel('bookmarks')}>
                <Ellipsis size={15} />
              </IconButton>
            </div>
            {state.bookmarks.slice(0, 8).map((entry) => (
              <button className="rail-link" key={entry.id} onClick={() => navigate(entry.url)}>
                <Bookmark size={14} />
                <span>{entry.title}</span>
              </button>
            ))}
            {!state.bookmarks.length && (
              <button className="rail-link" onClick={() => showPanel('bookmarks')}>
                <Plus size={14} />
                <span>{t('Add bookmark')}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="sidebar-footer">
        {state.private ? (
          <span className="private-footer">
            <Shield size={15} /> {t('Private')}
          </span>
        ) : (
          <>
            <IconButton label="Bookmarks" onClick={() => showPanel('bookmarks')}>
              <Bookmark size={16} />
            </IconButton>
            <IconButton label="History" onClick={() => showPanel('history')}>
              <Clock3 size={16} />
            </IconButton>
          </>
        )}
        <IconButton label="Downloads" onClick={() => showPanel('downloads')}>
          <ArrowDown size={16} />
        </IconButton>
        <span className="grow" />
        <IconButton label="Settings" onClick={() => showPanel('settings')}>
          <Settings2 size={16} />
        </IconButton>
      </div>
    </aside>
  )
}

export function WorkspacePopover({
  state,
  closing,
  toggle,
  manage,
}: {
  state: Snapshot
  closing: boolean
  toggle: () => void
  manage: () => void
}) {
  const t = useText()
  return (
    <div
      className="popover-layer"
      data-exiting={closing}
      aria-hidden={closing}
      inert={closing}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) toggle()
      }}
    >
      <section className="workspace-popover" role="dialog" aria-label={t('Switch workspace')}>
        <h2>{t('Workspaces')}</h2>
        {state.workspaces.map((workspace) => (
          <button
            key={workspace.id}
            className="workspace-choice"
            aria-pressed={workspace.id === state.workspaceId}
            onClick={() => {
              toggle()
              useBrowser.getState().set({ panel: undefined })
              void run({ type: 'workspace', id: workspace.id })
            }}
          >
            <WorkspaceGlyph workspace={workspace} />
            <span>{workspace.name}</span>
            {workspace.id === state.workspaceId && <ChevronDown size={14} />}
          </button>
        ))}
        <button className="workspace-choice workspace-manage" onClick={manage}>
          <Settings2 size={15} />
          <span>{t('Manage workspaces')}</span>
        </button>
      </section>
    </div>
  )
}
