import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronDown,
  Command,
  Maximize,
  Minimize,
  PanelLeft,
  PanelRight,
  Plus,
  Settings2,
  Shield,
  Sparkles,
  X,
} from 'lucide-react'
import type { ToolbarItem } from '../../shared/appearance'
import { isGooglePasskeyPage } from '../../shared/navigation'
import { PageError } from './page-error'
import { useText } from './text'
import { feedback, useExit } from './motion'
import { webURL, type Snapshot } from '../../shared/model'
import type { Shortcut } from '../../shared/bindings'
import type { Viewport } from '../../shared/ipc'
import { Omnibox } from './omnibox'
import type { Section } from './settings'
import { Sidebar, WorkspacePopover } from './sidebar'
import { StartPage } from './start'
import {
  focusAddress,
  navigate,
  newTab,
  receive,
  receivePatch,
  run,
  showPanel,
  useBrowser,
} from './store'
import { TabList } from './tabs'
import { humanAddress, IconButton, WorkspaceGlyph } from './ui'

const Library = lazy(() => import('./library').then((module) => ({ default: module.Library })))
const Palette = lazy(() => import('./palette').then((module) => ({ default: module.Palette })))
const AIPanel = lazy(() => import('./ai-panel').then((module) => ({ default: module.AIPanel })))
const Setup = lazy(() => import('./setup').then((module) => ({ default: module.Setup })))
const PdfHandoff = lazy(() =>
  import('./pdf-handoff').then((module) => ({ default: module.PdfHandoff })),
)
const SettingsPage = lazy(() =>
  import('./settings').then((module) => ({ default: module.SettingsPage })),
)
const WhatsNewPage = lazy(() =>
  import('./whats-new').then((module) => ({ default: module.WhatsNewPage })),
)

export function App() {
  const state = useBrowser((ui) => ui.state)
  const error = useBrowser((ui) => ui.error)
  const language = state?.settings.chrome.language ?? 'en'
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  useEffect(() => {
    let mounted = true
    let revision: number | undefined
    const pending: [Partial<Snapshot>, number][] = []
    const update = (patch: Partial<Snapshot>, next: number) => {
      if (revision === undefined) pending.push([patch, next])
      else if (next > revision) {
        revision = next
        receivePatch(patch)
      }
    }
    const dispose = window.browser.onSnapshot(update)
    void window.browser
      .sync()
      .then((initial) => {
        if (!mounted) return
        revision = initial.revision
        receive(initial.state)
        for (const [patch, next] of pending) update(patch, next)
        pending.length = 0
      })
      .catch((failure: Error) => useBrowser.getState().set({ error: failure.message }))
    return () => {
      mounted = false
      dispose()
    }
  }, [])
  if (!state) return <main className="initial-state">{error}</main>
  return <BrowserShell state={state} />
}

function BrowserShell({ state }: { state: Snapshot }) {
  const t = useText()
  const panel = useBrowser((ui) => ui.panel)
  const palette = useBrowser((ui) => ui.palette)
  const aiOpen = useBrowser((ui) => ui.aiOpen)
  const find = useBrowser((ui) => ui.find)
  const error = useBrowser((ui) => ui.error)
  const launch = useBrowser((ui) => ui.launch)
  const suggestions = useBrowser((ui) => ui.suggestions)
  const [section, setSection] = useState<Section>('General')
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [dragWidth, setDragWidth] = useState<number>()
  const [dismissedPDF, setDismissedPDF] = useState<string>()
  const viewport = useRef<HTMLDivElement>(null)
  const lastViewport = useRef('')
  const settings = state.settings
  const active = state.tabs.find(({ id }) => id === state.activeId)
  const tabs = state.tabs.filter(({ workspaceId }) => workspaceId === state.workspaceId)
  const workspace = state.workspaces.find(({ id }) => id === state.workspaceId)
  const right = settings.layout === 'vertical-right'
  const horizontal = settings.layout === 'horizontal' || settings.layout === 'hybrid'
  const sidebar = !settings.zen && settings.layout !== 'horizontal' && !settings.sidebarCollapsed
  const sideAddress = sidebar && settings.addressPosition === 'side'
  const bottomAddress = settings.addressPosition === 'bottom'
  const motion = settings.theme.animation && settings.chrome.effects !== 'off'
  const palettePresence = useExit(palette, motion)
  const workspacePresence = useExit(workspaceOpen, motion)
  const setup = !state.private && (!settings.setupComplete || panel === 'setup')
  const onStart = !setup && (!panel || panel === 'settings') && (!active?.url || !!launch)
  const seamlessChrome = !setup && (!!panel || !active?.url || !!launch)
  const webVisible =
    !!active?.url &&
    !active.error &&
    !launch &&
    !setup &&
    !panel &&
    !palettePresence.visible &&
    !aiOpen &&
    !workspacePresence.visible &&
    !suggestions &&
    !error

  useEffect(() => {
    const shortcut = (action: Shortcut, argument?: number) => {
      const ui = useBrowser.getState()
      const current = ui.state
      if (!current) return
      switch (action) {
        case 'new':
          newTab()
          break
        case 'close':
          if (ui.panel) showPanel(undefined)
          else if (current.activeId) void run({ type: 'close', id: current.activeId })
          break
        case 'restore':
          ui.set({ panel: undefined })
          void run({ type: 'restore' })
          break
        case 'address':
          focusAddress()
          break
        case 'reload':
          void run({ type: 'reload' })
          break
        case 'find':
          if (current.tabs.some((tab) => tab.id === current.activeId && tab.url)) {
            ui.set({ panel: undefined, find: !ui.find })
            if (ui.find) void run({ type: 'closeFind' })
          }
          break
        case 'palette':
          ui.set({ palette: !ui.palette, aiOpen: false })
          break
        case 'ai':
          ui.set({ aiOpen: !ui.aiOpen, palette: false })
          break
        case 'settings':
          showPanel('settings')
          break
        case 'private':
          void run({ type: 'private' })
          break
        case 'sidebar': {
          const value =
            current.settings.layout === 'horizontal'
              ? { layout: 'hybrid' as const, sidebarCollapsed: false, zen: false }
              : { sidebarCollapsed: !current.settings.sidebarCollapsed, zen: false }
          void run({ type: 'settings', value })
          break
        }
        case 'bookmarksBar':
          if (!current.private) {
            void run({
              type: 'settings',
              value: { bookmarksBar: !current.settings.bookmarksBar },
            })
          }
          break
        case 'tabNumber': {
          const available = current.tabs.filter((tab) => tab.workspaceId === current.workspaceId)
          const ordered = [
            ...available.filter((tab) => tab.pinned),
            ...available.filter((tab) => !tab.pinned),
          ]
          const target = argument === 9 ? ordered.at(-1) : ordered[(argument ?? 1) - 1]
          if (target) {
            ui.set({ panel: undefined })
            void run({ type: 'select', id: target.id })
          }
          break
        }
        case 'escape':
          if (ui.aiOpen) ui.set({ aiOpen: false })
          else if (ui.palette) ui.set({ palette: false })
          else if (workspaceOpen) setWorkspaceOpen(false)
          else if (ui.find) {
            ui.set({ find: false })
            void run({ type: 'closeFind' })
          } else if (ui.error) ui.set({ error: '' })
          break
        case 'zoomIn':
          void run({ type: 'zoom', delta: 'in' })
          break
        case 'zoomOut':
          void run({ type: 'zoom', delta: 'out' })
          break
        case 'zoomReset':
          void run({ type: 'zoom', delta: 'reset' })
          break
      }
    }
    return window.browser.onShortcut(shortcut)
  }, [workspaceOpen])

  useLayoutEffect(() => {
    const managed = viewport.current
    if (!managed) return
    const update = () => {
      const bounds = managed.getBoundingClientRect()
      const value: Viewport = {
        x: Math.max(0, Math.round(bounds.x)),
        y: Math.max(0, Math.round(bounds.y)),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
        visible: webVisible,
      }
      const signature = JSON.stringify(value)
      if (signature !== lastViewport.current) {
        lastViewport.current = signature
        void run({ type: 'viewport', value })
      }
    }
    const observer = new ResizeObserver(update)
    observer.observe(managed)
    update()
    return () => observer.disconnect()
  }, [
    webVisible,
    settings.layout,
    settings.addressPosition,
    settings.sidebarCollapsed,
    settings.zen,
    find,
    dragWidth,
  ])

  useEffect(() => {
    document.documentElement.lang = settings.chrome.language
  }, [settings.chrome.language])

  const colors = {
    '--accent': settings.theme.accent,
    '--paper': settings.theme.background || undefined,
    '--radius': settings.theme.radius + 'px',
    '--base-size': settings.theme.fontSize + 'px',
    '--rail-width': (dragWidth ?? settings.sidebarWidth) + 'px',
    '--tab-height': settings.tabHeight + 'px',
    '--ambient-strength': (settings.chrome.ambientIntensity / 100).toFixed(2),
  } as CSSProperties

  const pendingPdf = state.pendingPdf
  const onPendingPdfSite =
    pendingPdf && active && webURL(active.url)?.origin === new URL(pendingPdf.destination).origin
  const toolbar = !settings.zen && <Omnibox state={state} tab={active} side={sideAddress} />
  const manage = () => {
    setSection('Layout & Tabs')
    setWorkspaceOpen(false)
    if (useBrowser.getState().panel !== 'settings') showPanel('settings')
  }

  return (
    <div
      className="browser"
      data-style={settings.chrome.style}
      data-setup={setup}
      onPointerDownCapture={feedback}
      onClickCapture={feedback}
      data-effects={settings.chrome.effects}
      data-ambient={settings.chrome.ambientPalette}
      data-ambient-scope={settings.chrome.ambientScope}
      data-pulse={settings.chrome.pulse}
      data-wallpaper={settings.chrome.wallpaper}
      data-typeface={settings.chrome.font}
      data-platform={state.platform}
      data-theme={settings.theme.mode}
      data-compact={settings.compact}
      data-motion={settings.theme.animation}
      data-vibrancy={state.platform === 'darwin' && settings.theme.transparency}
      data-gradient={settings.theme.gradient}
      data-custom-background={!!settings.theme.background}
      data-layout={settings.layout}
      data-on-start={onStart}
      data-seamless={seamlessChrome}
      data-searching={!!launch}
      data-private={state.private}
      style={colors}
    >
      {settings.theme.css && <style>{settings.theme.css}</style>}
      <div className="browser-aura" aria-hidden="true" />
      <header
        className={
          'titlebar' + (state.platform === 'darwin' && !state.fullscreen ? ' native-controls' : '')
        }
      >
        {state.private && (
          <span className="private-window-label" title={t('Private browsing')}>
            <Shield size={14} />
          </span>
        )}
        {!setup && !sidebar && !state.private && workspace && (
          <button className="header-workspace" onClick={() => setWorkspaceOpen(true)}>
            <WorkspaceGlyph workspace={workspace} />
            <span>{workspace.name}</span>
            <ChevronDown size={13} />
          </button>
        )}
        <span className="grow" />
        {!setup && settings.zen && (
          <button
            className="text-button no-drag"
            onClick={() => void run({ type: 'settings', value: { zen: false } })}
          >
            {t('Exit Zen mode')}
          </button>
        )}
        {!setup && !settings.zen && !sidebar && (
          <IconButton label="New tab" onClick={newTab}>
            <Plus size={17} />
          </IconButton>
        )}
        {!setup && (
          <div className="window-tools" aria-label={t('Window toolbar')}>
            {settings.chrome.toolbar.map((item) => (
              <WindowTool key={item} item={item} state={state} sidebar={sidebar} right={right} />
            ))}
            {!sidebar && !settings.chrome.toolbar.includes('settings') && (
              <WindowTool item="settings" state={state} sidebar={sidebar} right={right} />
            )}
          </div>
        )}
      </header>
      {!setup && !settings.zen && (horizontal || !sidebar) && (
        <TabList horizontal tabs={tabs} active={state.activeId} />
      )}
      <div className={'body-row' + (right ? ' right-rail' : '')}>
        {!setup && sidebar && (
          <>
            <Sidebar
              state={state}
              tabs={tabs}
              toolbar={sideAddress ? toolbar : undefined}
              openWorkspaces={() => {
                if (!state.private) setWorkspaceOpen(true)
              }}
            />
            <div
              className="sidebar-resize"
              role="separator"
              aria-label={t('Sidebar width')}
              aria-orientation="vertical"
              aria-valuenow={dragWidth ?? settings.sidebarWidth}
              aria-valuemin={168}
              aria-valuemax={420}
              tabIndex={0}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
                event.preventDefault()
                const delta = event.key === 'ArrowRight' ? 8 : -8
                const width = Math.max(
                  168,
                  Math.min(420, settings.sidebarWidth + (right ? -delta : delta)),
                )
                void run({ type: 'settings', value: { sidebarWidth: width } })
              }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId)
                setDragWidth(settings.sidebarWidth)
              }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                const max = Math.min(420, window.innerWidth - 350)
                setDragWidth(
                  Math.max(
                    168,
                    Math.min(max, right ? window.innerWidth - event.clientX : event.clientX),
                  ),
                )
              }}
              onPointerCancel={() => setDragWidth(undefined)}
              onPointerUp={() => {
                if (dragWidth !== undefined)
                  void run({ type: 'settings', value: { sidebarWidth: dragWidth } }).then(() =>
                    setDragWidth(undefined),
                  )
              }}
            />
          </>
        )}
        <div className="main-column">
          {!setup && !sideAddress && !bottomAddress && toolbar}
          {!setup && !settings.zen && !state.private && settings.bookmarksBar && !bottomAddress && (
            <BookmarksBar state={state} />
          )}
          {!setup &&
            !panel &&
            active &&
            isGooglePasskeyPage(active.url) &&
            state.platform === 'darwin' && (
              <div className="browser-context-notice">
                <span>
                  {t('On the Google page, choose “Try another way” to see your sign-in options.')}
                </span>
                <button
                  className="button"
                  onClick={() => void run({ type: 'googleSignInOptions' })}
                >
                  {t('Try another way')}
                </button>
              </div>
            )}
          {!setup && !panel && pendingPdf && (
            <div className="browser-context-notice">
              <span>
                {pendingPdf.name} · {pendingPdf.label} ·{' '}
                {t(pendingPdf.attached ? 'Attached to web chat' : 'PDF saved for web chat')}
              </span>
              <div className="settings-actions">
                {!pendingPdf.attached && (
                  <button
                    className="button"
                    onClick={() =>
                      void run({ type: onPendingPdfSite ? 'pdfWebAttach' : 'pdfWebResume' })
                    }
                  >
                    {t(onPendingPdfSite ? 'Attach PDF' : 'Open web chat')}
                  </button>
                )}
                <button className="button" onClick={() => void run({ type: 'pdfWebSaveCopy' })}>
                  {t('Save PDF for manual upload')}
                </button>
                <button className="button" onClick={() => void run({ type: 'pdfWebDiscard' })}>
                  {t('Remove saved copy')}
                </button>
              </div>
            </div>
          )}
          {find && active?.url && !panel && <FindBar key={active.id} />}
          <div ref={viewport} className="web-slot">
            {setup ? (
              <Suspense fallback={null}>
                <Setup
                  settings={settings}
                  exit={() => useBrowser.getState().set({ panel: undefined })}
                />
              </Suspense>
            ) : panel === 'settings' ? (
              <Suspense fallback={null}>
                <SettingsPage state={state} page={section} setPage={setSection} />
              </Suspense>
            ) : panel === 'whats-new' ? (
              <Suspense fallback={null}>
                <WhatsNewPage appIcon={settings.appIcon} />
              </Suspense>
            ) : panel && panel !== 'setup' ? (
              <Suspense fallback={null}>
                <Library panel={panel} state={state} />
              </Suspense>
            ) : !active?.url || launch ? (
              <StartPage key={active?.id} state={state} pending={launch?.value} />
            ) : active.error ? (
              <PageError tab={active} />
            ) : (
              <div className="site-background" />
            )}
          </div>
          {!setup && !sideAddress && bottomAddress && (
            <div className="bottom-toolbar">{toolbar}</div>
          )}
          {!setup &&
            !panel &&
            !palette &&
            !state.private &&
            active?.pdf &&
            dismissedPDF !== active.pdf.id && (
              <Suspense fallback={null}>
                <PdfHandoff
                  key={active.pdf.id}
                  document={active.pdf}
                  configured={!!state.pdfAIConfigured}
                  dismiss={() => setDismissedPDF(active.pdf?.id)}
                />
              </Suspense>
            )}
        </div>
      </div>
      {workspacePresence.visible && (
        <WorkspacePopover
          state={state}
          closing={workspacePresence.closing}
          toggle={() => setWorkspaceOpen(false)}
          manage={manage}
        />
      )}
      {palettePresence.visible && (
        <Suspense fallback={null}>
          <Palette state={state} closing={palettePresence.closing} />
        </Suspense>
      )}
      {aiOpen && (
        <Suspense fallback={null}>
          <AIPanel
            state={state}
            close={() => useBrowser.getState().set({ aiOpen: false })}
            openSettings={() => {
              setSection('AI')
              useBrowser.getState().set({ aiOpen: false, panel: 'settings', palette: false })
            }}
          />
        </Suspense>
      )}
      {error && (
        <div className="error-toast" role="alert">
          <span>{t(error)}</span>
          <IconButton
            label="Dismiss error"
            onClick={() => useBrowser.getState().set({ error: '' })}
          >
            <X size={15} />
          </IconButton>
        </div>
      )}
    </div>
  )
}

function WindowTool({
  item,
  state,
  sidebar,
  right,
}: {
  item: ToolbarItem
  state: Snapshot
  sidebar: boolean
  right: boolean
}) {
  const t = useText()
  switch (item) {
    case 'sidebar':
      return (
        <IconButton
          label={sidebar ? 'Hide sidebar' : 'Show sidebar'}
          onClick={() =>
            void run({
              type: 'settings',
              value:
                state.settings.layout === 'horizontal'
                  ? { layout: 'hybrid', sidebarCollapsed: false, zen: false }
                  : { sidebarCollapsed: sidebar, zen: false },
            })
          }
        >
          {right ? <PanelRight size={17} /> : <PanelLeft size={17} />}
        </IconButton>
      )
    case 'commands':
      return (
        <button
          className="command-button"
          title={t('Command palette')}
          onClick={() => useBrowser.getState().set({ palette: true })}
        >
          <Command size={14} />
          <span>{t('Commands')}</span>
          <kbd>{state.platform === 'darwin' ? '⌘' : 'Ctrl'} K</kbd>
        </button>
      )
    case 'ai':
      return (
        <IconButton
          label="Ask AI"
          onClick={() =>
            useBrowser.getState().set({ aiOpen: !useBrowser.getState().aiOpen, palette: false })
          }
        >
          <Sparkles size={16} />
        </IconButton>
      )
    case 'settings':
      return (
        <IconButton label="Settings" onClick={() => showPanel('settings')}>
          <Settings2 size={17} />
        </IconButton>
      )
    case 'downloads':
      return (
        <IconButton label="Downloads" onClick={() => showPanel('downloads')}>
          <ArrowDown size={17} />
        </IconButton>
      )
    case 'fullscreen':
      return (
        <IconButton
          label={state.fullscreen ? 'Exit full screen' : 'Enter full screen'}
          onClick={() => void run({ type: 'fullscreen' })}
        >
          {state.fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
        </IconButton>
      )
  }
}

function BookmarksBar({ state }: { state: Snapshot }) {
  const t = useText()
  const items = state.bookmarks.slice(0, 12)
  return (
    <nav className="bookmarks-bar" aria-label={t('Bookmarks bar')}>
      {items.map((entry) => (
        <button
          key={entry.id}
          type="button"
          className="bookmark-chip"
          title={entry.url}
          onClick={() => navigate(entry.url)}
        >
          <span className="bookmark-chip-glyph" aria-hidden="true">
            {Array.from(humanAddress(entry.url))[0]?.toUpperCase() || <Bookmark size={12} />}
          </span>
          <span>{entry.title}</span>
        </button>
      ))}
      <button
        type="button"
        className="bookmark-chip bookmark-chip-add"
        aria-label={t('Add bookmark')}
        onClick={() => showPanel('bookmarks')}
      >
        <Plus size={13} />
        {items.length === 0 && <span>{t('Add bookmark')}</span>}
      </button>
    </nav>
  )
}

function FindBar() {
  const t = useText()
  const [value, setValue] = useState('')
  const [count, setCount] = useState({ active: 0, total: 0 })
  useEffect(() => window.browser.onFind(setCount), [])
  const close = () => {
    useBrowser.getState().set({ find: false })
    void run({ type: 'closeFind' })
    void run({ type: 'focusPage' })
  }
  return (
    <form
      className="find-bar"
      onSubmit={(event) => {
        event.preventDefault()
        void run({ type: 'find', value, direction: 'next' })
      }}
    >
      <input
        autoFocus
        aria-label={t('Find on page')}
        placeholder={t('Find on page')}
        value={value}
        onChange={(event) => {
          setValue(event.target.value)
          void run({ type: 'find', value: event.target.value, direction: 'first' })
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') close()
          if (event.key === 'Enter' && event.shiftKey) {
            event.preventDefault()
            void run({ type: 'find', value, direction: 'previous' })
          }
        }}
      />
      <span aria-live="polite">{value ? count.active + ' / ' + count.total : ''}</span>
      <IconButton
        label="Previous match"
        disabled={!value}
        onClick={() => void run({ type: 'find', value, direction: 'previous' })}
      >
        <ArrowUp size={15} />
      </IconButton>
      <IconButton
        label="Next match"
        disabled={!value}
        onClick={() => void run({ type: 'find', value, direction: 'next' })}
      >
        <ArrowDown size={15} />
      </IconButton>
      <IconButton label="Close find bar" onClick={close}>
        <X size={15} />
      </IconButton>
    </form>
  )
}
