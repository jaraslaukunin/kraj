import { useText } from './text'
import { layoutNames } from './layout-names'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bookmark,
  Clock3,
  Command,
  CornerDownLeft,
  Globe2,
  FileText,
  KeyRound,
  LayoutPanelLeft,
  Plus,
  Search,
  Settings2,
  Shield,
  Sparkles,
  Square,
  X,
} from 'lucide-react'
import type { Snapshot } from '../../shared/model'
import { layouts } from '../../shared/model'
import { humanAddress, IconButton, SiteIcon, WorkspaceGlyph } from './ui'
import { navigate, newTab, run, showPanel, useBrowser } from './store'
import { lookup } from './omnibox'

type Action = {
  id: string
  label: string
  meta?: string
  icon: React.ReactNode
  keywords?: string
  action: () => void
}

export function Palette({ state, closing }: { state: Snapshot; closing: boolean }) {
  const t = useText()
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!closing) inputRef.current?.focus()
  }, [closing])
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const close = () => useBrowser.getState().set({ palette: false })
  const results = useMemo(() => {
    const commands: Action[] = [
      { id: 'tab', label: 'New tab', icon: <Plus />, action: newTab },
      {
        id: 'ai',
        label: 'Ask AI',
        keywords: 'ai assistant gemini openai ollama byok',
        icon: <Sparkles />,
        action: () => useBrowser.getState().set({ aiOpen: true, palette: false }),
      },
      {
        id: 'whats-new',
        label: "What's new",
        keywords: 'changelog release update about',
        icon: <Sparkles />,
        action: () => showPanel('whats-new'),
      },
      {
        id: 'settings',
        label: 'Open settings',
        icon: <Settings2 />,
        action: () => showPanel('settings'),
      },
      {
        id: 'private',
        label: 'Open private window',
        icon: <Shield />,
        action: () => void run({ type: 'private' }),
      },
      {
        id: 'downloads',
        label: 'View downloads',
        icon: <ArrowDown />,
        action: () => showPanel('downloads'),
      },
      {
        id: 'fullscreen',
        label: state.fullscreen ? 'Exit full screen' : 'Enter full screen',
        icon: <Square />,
        action: () => void run({ type: 'fullscreen' }),
      },
      {
        id: 'restore',
        label: 'Reopen closed tab',
        icon: <Clock3 />,
        action: () => void run({ type: 'restore' }),
      },
      {
        id: 'zen',
        label: state.settings.zen ? 'Exit Zen mode' : 'Enter Zen mode',
        icon: <LayoutPanelLeft />,
        action: () => void run({ type: 'settings', value: { zen: !state.settings.zen } }),
      },
      {
        id: 'sidebar',
        label: state.settings.sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar',
        icon: <LayoutPanelLeft />,
        action: () =>
          void run({
            type: 'settings',
            value: { sidebarCollapsed: !state.settings.sidebarCollapsed },
          }),
      },
      {
        id: 'compact',
        label: state.settings.compact ? 'Disable compact mode' : 'Enable compact mode',
        icon: <LayoutPanelLeft />,
        action: () => void run({ type: 'settings', value: { compact: !state.settings.compact } }),
      },
      ...(!state.private
        ? [
            {
              id: 'bookmarks-bar',
              label: state.settings.bookmarksBar ? 'Hide bookmarks bar' : 'Show bookmarks bar',
              keywords: 'bookmarks bar toolbar',
              icon: <Bookmark />,
              action: () =>
                void run({
                  type: 'settings',
                  value: { bookmarksBar: !state.settings.bookmarksBar },
                }),
            },
          ]
        : []),
      {
        id: 'diagnostics',
        label: 'Open diagnostics',
        icon: <Command />,
        action: () => showPanel('diagnostics'),
      },
      ...layouts.map((layout): Action => ({
        id: layout,
        label: layoutNames[layout] + ' layout',
        keywords: 'tabs sidebar',
        icon: <LayoutPanelLeft />,
        action: () => void run({ type: 'settings', value: { layout } }),
      })),
      ...(['light', 'dark', 'system'] as const).map((mode): Action => ({
        id: mode,
        label: 'Use ' + mode + ' theme',
        keywords: 'appearance color',
        icon: <ArrowLeftRight />,
        action: () =>
          void run({ type: 'settings', value: { theme: { ...state.settings.theme, mode } } }),
      })),
    ].filter(({ id }) => id !== 'restore' || state.closedCount > 0)
    if (!state.private)
      commands.splice(
        3,
        0,
        {
          id: 'history',
          label: 'Open history',
          icon: <Clock3 />,
          action: () => showPanel('history'),
        },
        {
          id: 'bookmarks',
          label: 'Open bookmarks',
          icon: <Bookmark />,
          action: () => showPanel('bookmarks'),
        },
      )
    const needle = query.trim().toLowerCase()
    const matches = (value: string) => value.toLowerCase().includes(needle)
    return [
      ...(needle
        ? [
            {
              id: 'navigate',
              label: t('Open or search for') + ' “' + query.trim() + '”',
              icon: <Search />,
              meta: state.settings.search,
              action: () => navigate(query),
            },
          ]
        : []),
      ...state.tabs
        .filter((tab) => tab.id !== state.activeId && matches(tab.title + ' ' + tab.url))
        .slice(0, 7)
        .map((tab): Action => ({
          id: 'tab-' + tab.id,
          label: tab.title,
          icon: <SiteIcon tab={tab} />,
          meta: 'Open tab',
          action: () => {
            useBrowser.getState().set({ panel: undefined })
            void run({ type: 'select', id: tab.id })
          },
        })),
      ...state.workspaces
        .filter(({ name }) => !state.private && matches(name))
        .map((workspace): Action => ({
          id: workspace.id,
          label: workspace.name,
          meta: 'Workspace',
          icon: <WorkspaceGlyph workspace={workspace} />,
          action: () => {
            useBrowser.getState().set({ panel: undefined })
            void run({ type: 'workspace', id: workspace.id })
          },
        })),
      ...lookup(query, state.bookmarks).map((entry): Action => ({
        id: 'bookmark-' + entry.id,
        label: entry.title,
        meta: humanAddress(entry.url),
        icon: <Bookmark />,
        action: () => navigate(entry.url),
      })),
      ...lookup(query, state.history).map((entry): Action => ({
        id: 'visit-' + entry.id,
        label: entry.title,
        meta: humanAddress(entry.url),
        icon: <Globe2 />,
        action: () => navigate(entry.url),
      })),
      ...commands
        .filter(({ label, keywords }) => matches(label + ' ' + t(label) + ' ' + (keywords ?? '')))
        .map((command) => ({ ...command, label: t(command.label) })),
    ]
    if (!state.private) {
      commands.push({
        id: 'pdf-open',
        label: 'Open PDF…',
        icon: <FileText />,
        keywords: 'document file pdf',
        action: () => void run({ type: 'pdfOpenLocal' }),
      })
      if (state.pdfAIConfigured)
        commands.push({
          id: 'pdf-remove-key',
          label: 'Remove OpenAI key',
          icon: <KeyRound />,
          action: () => void run({ type: 'pdfRemoveKey' }),
        })
    }
  }, [state, query, t])

  function activate(action: Action | undefined) {
    if (!action) return
    close()
    action.action()
  }

  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <div
      className="dialog-scrim"
      data-exiting={closing}
      aria-hidden={closing}
      inert={closing}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <section
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label={t('Command palette')}
      >
        <div className="palette-input">
          <Search size={20} />
          <input
            aria-label={t('Search commands and sites')}
            ref={inputRef}
            role="combobox"
            aria-controls="palette-results"
            aria-expanded="true"
            aria-activedescendant={results[index] ? 'palette-' + index : undefined}
            placeholder={t('Search or run a command…')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close()
              if (event.key === 'Enter') {
                event.preventDefault()
                activate(results[index])
              }
              if (results.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
                event.preventDefault()
                setIndex(
                  (value) =>
                    (value + (event.key === 'ArrowDown' ? 1 : -1) + results.length) %
                    results.length,
                )
              }
            }}
          />
          <IconButton label="Close command palette" onClick={close}>
            <X size={17} />
          </IconButton>
        </div>
        <div
          className="palette-results"
          ref={list}
          id="palette-results"
          role="listbox"
          aria-label={t('Commands')}
        >
          {results.map((result, i) => (
            <button
              key={result.id}
              id={'palette-' + i}
              tabIndex={-1}
              type="button"
              role="option"
              aria-selected={i === index}
              onMouseEnter={() => setIndex(i)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => activate(result)}
            >
              <span className="palette-icon">{result.icon}</span>
              <span className="result-title">{result.label}</span>
              {result.meta && <small>{t(result.meta)}</small>}
            </button>
          ))}
        </div>
        <div className="palette-footer">
          <span>
            <ArrowUp size={12} />
            <ArrowDown size={12} /> {t('Navigate')}
          </span>
          <span>
            <CornerDownLeft size={12} /> {t('Open')}
          </span>
          <span>{t('Esc Close')}</span>
        </div>
      </section>
    </div>
  )
}
