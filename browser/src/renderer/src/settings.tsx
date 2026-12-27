import './panels.css'
import { useId, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  KeyRound,
  LayoutPanelLeft,
  Palette,
  Shield,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react'
import {
  engines,
  layouts,
  workspaceIcons,
  type Settings,
  type Snapshot,
  type Theme,
  type Workspace,
} from '../../shared/model'
import { shortcuts } from '../../shared/bindings'
import { isLanguage, languageNames, languages } from '../../shared/appearance'
import { layoutNames } from './layout-names'
import { CardSettings } from './card-settings'
import { InterfaceSettings, ToolbarEditor } from './personalize'
import { ThemeCatalog } from './theme-catalog'
import { ThemeLibrary } from './theme-library'
import { AppIconSettings } from './app-icon-settings'
import { NetworkSettings } from './network-settings'
import { AISettingsPanel } from './ai-settings'
import { AboutHero } from './whats-new'
import { VaultPanel } from './vault-panel'
import { ProfileTransfer } from './profile-transfer'
import { useText } from './text'
import { run, showPanel, useBrowser } from './store'
import { IconButton, WorkspaceGlyph, workspaceGlyphs } from './ui'

const sections = [
  ['General', SlidersHorizontal],
  ['Appearance', Palette],
  ['Layout & Tabs', LayoutPanelLeft],
  ['AI', Sparkles],
  ['Privacy & Network', Shield],
  ['Passwords & Cards', KeyRound],
  ['System & Performance', Activity],
] as const
export type Section = (typeof sections)[number][0]

function Field({
  label,
  detail,
  children,
}: {
  label: string
  detail?: string
  children: ReactNode
}) {
  const t = useText()
  return (
    <label className="setting-row">
      <span>
        <strong>{t(label)}</strong>
        {detail && <small>{t(detail)}</small>}
      </span>
      <span className="setting-control">{children}</span>
    </label>
  )
}
function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const t = useText()
  return (
    <section className="settings-group">
      <h2>{t(title)}</h2>
      <div className="settings-card">{children}</div>
    </section>
  )
}

const accentPresets = [
  ['Indigo', '#4962ac'],
  ['Clay', '#a6452f'],
  ['Rose', '#a7486f'],
  ['Iris', '#7160ba'],
  ['Blue', '#3667a6'],
  ['Teal', '#26776f'],
  ['Graphite', '#596271'],
] as const

function ThemeColors({ theme }: { theme: Theme }) {
  const t = useText()
  const dark =
    theme.mode === 'dark' ||
    (theme.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  return (
    <>
      <div className="setting-row">
        <strong>{t('Theme')}</strong>
        <div className="theme-segments" role="group" aria-label={t('Theme')}>
          {(['system', 'light', 'dark'] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              aria-pressed={theme.mode === mode}
              onClick={() => themePatch({ mode })}
            >
              {t({ system: 'System', light: 'Light', dark: 'Dark' }[mode])}
            </button>
          ))}
        </div>
      </div>
      <div className="setting-row color-row">
        <strong>{t('Accent color')}</strong>
        <div className="color-controls">
          <div className="swatch-set" role="group" aria-label={t('Accent preset')}>
            {accentPresets.map(([name, value]) => (
              <button
                type="button"
                key={value}
                className="color-swatch"
                style={{ backgroundColor: value }}
                title={t(name)}
                aria-label={t(name)}
                aria-pressed={theme.accent.toLowerCase() === value}
                onClick={() => themePatch({ accent: value })}
              />
            ))}
          </div>
          <ColorPicker
            label={t('Custom color')}
            hexLabel={t('Accent color HEX')}
            value={theme.accent}
            onChange={(accent) => themePatch({ accent })}
          />
        </div>
      </div>
      <div className="setting-row">
        <strong>{t('Page background')}</strong>
        <div className="setting-control">
          {theme.background && (
            <button type="button" className="button" onClick={() => themePatch({ background: '' })}>
              {t('Reset')}
            </button>
          )}
          <ColorPicker
            label={t('Page background')}
            hexLabel={t('Page background HEX')}
            value={theme.background || (dark ? '#171a22' : '#f7f8fb')}
            automatic={!theme.background}
            onChange={(background) => themePatch({ background })}
          />
        </div>
      </div>
    </>
  )
}

function ColorPicker({
  label,
  hexLabel,
  value,
  automatic,
  onChange,
}: {
  label: string
  hexLabel: string
  value: string
  automatic?: boolean
  onChange: (value: string) => void
}) {
  const t = useText()
  const messageId = useId()
  const [draft, setDraft] = useState<{ value: string; baseline: string; invalid: boolean }>()
  const current = draft?.baseline === value ? draft : undefined
  return (
    <span className="color-entry">
      <span className="color-picker">
        <input
          type="color"
          aria-label={label}
          value={value}
          onChange={(event) => {
            setDraft(undefined)
            onChange(event.target.value)
          }}
        />
        <input
          className="color-hex"
          type="text"
          aria-label={hexLabel}
          aria-invalid={current?.invalid || undefined}
          aria-describedby={current?.invalid || automatic ? messageId : undefined}
          value={current?.value ?? value.toUpperCase()}
          maxLength={14}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) =>
            setDraft({ value: event.target.value, baseline: value, invalid: false })
          }
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') setDraft(undefined)
          }}
          onBlur={() => {
            if (!current) return
            const hex = current.value.trim().replace(/^#/, '').toLowerCase()
            if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(hex)) {
              setDraft({ ...current, invalid: true })
              return
            }
            const expanded =
              hex.length === 3 ? [...hex].map((digit) => digit.repeat(2)).join('') : hex
            setDraft(undefined)
            onChange(`#${expanded}`)
          }}
        />
      </span>
      {(current?.invalid || automatic) && (
        <small id={messageId} role={current?.invalid ? 'alert' : undefined}>
          {t(current?.invalid ? 'Enter 3 or 6 hex digits.' : 'Default background')}
        </small>
      )}
    </span>
  )
}

function Toggle({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string
  detail?: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <Field label={label} detail={detail}>
      <input
        type="checkbox"
        className="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </Field>
  )
}
function Range({
  label,
  value,
  min,
  max,
  suffix = '',
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  suffix?: string
  onChange: (value: number) => void
}) {
  return (
    <Field label={label}>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <output>
        {value}
        {suffix}
      </output>
    </Field>
  )
}
function patch(value: Partial<Settings>) {
  const { state, set } = useBrowser.getState()
  if (state) set({ state: { ...state, settings: { ...state.settings, ...value } } })
  void run({ type: 'settings', value })
}
function themePatch(value: Partial<Theme>) {
  const theme = useBrowser.getState().state?.settings.theme
  if (theme) patch({ theme: { ...theme, ...value } })
}

export function SettingsPage({
  state,
  page,
  setPage,
}: {
  state: Snapshot
  page: Section
  setPage: (page: Section) => void
}) {
  const t = useText()
  const settings = state.settings
  const theme = settings.theme
  const [cssDraft, setCssDraft] = useState<{ value: string; baseline: string }>()
  const css = cssDraft?.baseline === theme.css ? cssDraft.value : undefined
  const [confirmation, setConfirmation] = useState<'site' | 'reset' | undefined>()
  const [siteStatus, setSiteStatus] = useState('')
  const libraryHeading = useRef<HTMLHeadingElement>(null)
  const content: Record<Section, ReactNode> = {
    General: (
      <>
        <SettingsGroup title="Local profile">
          <Field label="Local profile" detail="Your profile is stored on this device.">
            <input
              key={settings.profileName}
              defaultValue={settings.profileName}
              maxLength={40}
              onBlur={(event) => patch({ profileName: event.target.value })}
            />
          </Field>
          <Field label="Language">
            <select
              value={settings.chrome.language}
              onChange={(event) => {
                const language = event.target.value
                if (isLanguage(language)) patch({ chrome: { ...settings.chrome, language } })
              }}
            >
              {languages.map((code) => (
                <option key={code} value={code} lang={code}>
                  {languageNames[code]}
                </option>
              ))}
            </select>
          </Field>
          {!state.private && (
            <div className="setting-row">
              <strong>{t('Browser setup')}</strong>
              <button className="button" onClick={() => showPanel('setup')}>
                {t('Open setup')}
              </button>
            </div>
          )}
        </SettingsGroup>
        <SettingsGroup title="Start page">
          <Toggle
            label="Restore previous session"
            detail="Reopen your tabs and workspaces at launch."
            checked={settings.restore}
            onChange={(restore) => patch({ restore })}
          />
          <Field label="Default search engine">
            <select
              value={settings.search}
              onChange={(event) => patch({ search: event.target.value as Settings['search'] })}
            >
              {Object.keys(engines).map((engine) => (
                <option key={engine}>{engine}</option>
              ))}
            </select>
          </Field>
          <Field label="New tab greeting">
            <input
              maxLength={80}
              value={settings.greeting}
              onChange={(event) => patch({ greeting: event.target.value })}
            />
          </Field>
          <Toggle
            label="Quick links on new tabs"
            checked={settings.showQuickLinks}
            onChange={(showQuickLinks) => patch({ showQuickLinks })}
          />
          <Toggle
            label="Show recently visited sites"
            checked={settings.recent}
            onChange={(recent) => patch({ recent })}
          />
        </SettingsGroup>
        {['darwin', 'win32'].includes(state.platform) && !state.private && (
          <SettingsGroup title="Default browser">
            <div className="setting-row">
              <span>
                {t(
                  state.defaultBrowser
                    ? 'Kraj is the default browser'
                    : 'Kraj is not the default browser',
                )}
              </span>
              {!state.defaultBrowser && (
                <button className="button" onClick={() => void run({ type: 'makeDefaultBrowser' })}>
                  {t(state.platform === 'win32' ? 'Open default app settings' : 'Make default')}
                </button>
              )}
            </div>
          </SettingsGroup>
        )}
        <SettingsGroup title="Downloads">
          <Toggle
            label="Ask where to save each file"
            checked={settings.askDownloads}
            onChange={(askDownloads) => patch({ askDownloads })}
          />
          <div className="settings-actions">
            <button className="button" onClick={() => showPanel('downloads')}>
              {t('Open downloads')}
            </button>
          </div>
        </SettingsGroup>
        {!state.private && (
          <SettingsGroup title="Profile transfer">
            <ProfileTransfer />
          </SettingsGroup>
        )}
        <div className="settings-actions">
          <button className="button" onClick={() => setConfirmation('reset')}>
            {t('Reset settings')}
          </button>
        </div>
      </>
    ),
    Appearance: (
      <>
        <ThemeCatalog
          settings={settings}
          onApply={patch}
          onOpenLibrary={() => {
            libraryHeading.current?.focus({ preventScroll: true })
            libraryHeading.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
          }}
        />
        <ThemeLibrary settings={settings} headingRef={libraryHeading} />
        <SettingsGroup title="Colors">
          <ThemeColors theme={theme} />
        </SettingsGroup>
        <InterfaceSettings settings={settings} patch={patch} />
        <SettingsGroup title="Window and text">
          <Toggle
            label="New tab gradient"
            checked={theme.gradient}
            onChange={(gradient) => themePatch({ gradient })}
          />
          {state.platform === 'darwin' && (
            <Toggle
              label="Translucent sidebar"
              checked={theme.transparency}
              onChange={(transparency) => themePatch({ transparency })}
            />
          )}
          <Range
            label="Corner radius"
            value={theme.radius}
            min={0}
            max={24}
            suffix=" px"
            onChange={(radius) => themePatch({ radius })}
          />
          <Range
            label="Interface font size"
            value={theme.fontSize}
            min={11}
            max={18}
            suffix=" px"
            onChange={(fontSize) => themePatch({ fontSize })}
          />
          <Toggle
            label="Interface animations"
            checked={theme.animation}
            onChange={(animation) => themePatch({ animation })}
          />
        </SettingsGroup>
        {(state.platform === 'darwin' || state.platform === 'win32') && (
          <SettingsGroup title="App icon">
            <AppIconSettings
              value={settings.appIcon}
              onChange={(appIcon) => patch({ appIcon })}
              platform={state.platform}
            />
          </SettingsGroup>
        )}
        <SettingsGroup title="Advanced">
          <label className="css-editor">
            <strong>{t('Interface CSS')}</strong>
            <small>{t('Applies to Kraj’s interface.')}</small>
            <textarea
              value={css ?? theme.css}
              maxLength={20000}
              spellCheck={false}
              rows={5}
              onChange={(event) => setCssDraft({ value: event.target.value, baseline: theme.css })}
            />
          </label>
          <div className="settings-actions">
            {css !== undefined && css !== theme.css && (
              <button
                className="button"
                onClick={() => {
                  themePatch({ css })
                  setCssDraft(undefined)
                }}
              >
                {t('Apply CSS')}
              </button>
            )}
            {theme.css && (
              <button
                className="button"
                onClick={() => {
                  themePatch({ css: '' })
                  setCssDraft(undefined)
                }}
              >
                {t('Remove CSS')}
              </button>
            )}
          </div>
        </SettingsGroup>
      </>
    ),
    'Layout & Tabs': (
      <>
        <SettingsGroup title="Tab layout">
          <div className="layout-options" aria-label={t('Tab layout')}>
            {layouts.map((layout) => (
              <button
                key={layout}
                type="button"
                aria-pressed={settings.layout === layout}
                onClick={() => patch({ layout })}
              >
                <span className={'layout-preview preview-' + layout}>
                  <i />
                  <i />
                </span>
                <span>{t(layoutNames[layout])}</span>
              </button>
            ))}
          </div>
          <Field label="Address bar position">
            <select
              value={
                settings.addressPosition === 'side' && settings.layout === 'horizontal'
                  ? 'top'
                  : settings.addressPosition
              }
              onChange={(event) =>
                patch({ addressPosition: event.target.value as Settings['addressPosition'] })
              }
            >
              <option value="top">{t('Top')}</option>
              <option value="bottom">{t('Bottom')}</option>
              {settings.layout !== 'horizontal' && <option value="side">{t('Sidebar')}</option>}
            </select>
          </Field>
          {settings.layout !== 'horizontal' && (
            <>
              <Range
                label="Sidebar width"
                value={settings.sidebarWidth}
                min={168}
                max={420}
                suffix=" px"
                onChange={(sidebarWidth) => patch({ sidebarWidth })}
              />
              <Toggle
                label="Collapse sidebar"
                checked={settings.sidebarCollapsed}
                onChange={(sidebarCollapsed) => patch({ sidebarCollapsed })}
              />
            </>
          )}
          <Toggle
            label="Compact mode"
            checked={settings.compact}
            onChange={(compact) => patch({ compact })}
          />
          {!state.private && (
            <Toggle
              label="Bookmarks bar"
              detail="Show saved bookmarks directly beneath the address bar."
              checked={settings.bookmarksBar}
              onChange={(bookmarksBar) => patch({ bookmarksBar })}
            />
          )}
          <Toggle
            label="Zen mode"
            detail="Hide tabs and navigation for more space."
            checked={settings.zen}
            onChange={(zen) => patch({ zen })}
          />
          <Toggle
            label="Full screen"
            checked={state.fullscreen}
            onChange={() => void run({ type: 'fullscreen' })}
          />
        </SettingsGroup>
        <SettingsGroup title="Tabs">
          <Range
            label="Tab height"
            value={settings.tabHeight}
            min={28}
            max={48}
            suffix=" px"
            onChange={(tabHeight) => patch({ tabHeight })}
          />
          <Toggle
            label="Open link menu tabs in the background"
            checked={settings.backgroundTabs}
            onChange={(backgroundTabs) => patch({ backgroundTabs })}
          />
          <div className="settings-actions">
            <button
              className="button"
              disabled={!state.closedCount}
              onClick={() => void run({ type: 'restore' })}
            >
              {t('Reopen closed tab')}
            </button>
          </div>
        </SettingsGroup>
        <section className="settings-group">
          <h2>{t('Window toolbar')}</h2>
          <p className="muted" style={{ marginBottom: 8 }}>
            {t('Choose which controls appear and in what order.')}
          </p>
          <ToolbarEditor settings={settings} patch={patch} />
        </section>
        <SettingsGroup title="Workspaces">
          {state.private ? (
            <p className="empty-state">{t('Manage workspaces from your regular window.')}</p>
          ) : (
            <WorkspaceSettings state={state} />
          )}
        </SettingsGroup>
      </>
    ),
    AI: (
      <AISettingsPanel
        settings={settings}
        configured={state.aiConfigured}
        privateWindow={state.private}
        patch={patch}
      />
    ),
    'Privacy & Network': (
      <>
        <SettingsGroup title="Privacy & Security">
          <Toggle
            label="Ask for site permissions"
            detail="Control requests for camera, microphone, location and notifications."
            checked={settings.permissionPrompts}
            onChange={(permissionPrompts) => patch({ permissionPrompts })}
          />
          {state.platform === 'darwin' && !state.private && (
            <Toggle
              label="Require Touch ID for passwords and cards"
              detail="Ask for Touch ID before revealing, copying or exporting secrets."
              checked={settings.touchIdVault}
              onChange={(touchIdVault) => patch({ touchIdVault })}
            />
          )}
          <div className="setting-row">
            <span>
              <strong>{t('Cookies and site data')}</strong>
              <small>{t('Applies to this browsing session.')}</small>
            </span>
            <button
              className="button"
              onClick={() => {
                setSiteStatus('')
                setConfirmation('site')
              }}
            >
              {t('Clear site data')}
            </button>
          </div>
          {siteStatus && <p role="status">{t(siteStatus)}</p>}
          <div className="settings-actions">
            <button className="button" onClick={() => void run({ type: 'private' })}>
              {t('Open private window')}
            </button>
          </div>
        </SettingsGroup>
        <NetworkSettings settings={settings.network} privateWindow={state.private} />
      </>
    ),
    'Passwords & Cards': state.private ? (
      <p>{t('Passwords are unavailable in private windows.')}</p>
    ) : (
      <>
        <VaultPanel />
        <CardSettings />
      </>
    ),
    'System & Performance': (
      <>
        <AboutHero
          appIcon={settings.appIcon}
          onOpenWhatsNew={() => showPanel('whats-new')}
          onOpenDiagnostics={() => showPanel('diagnostics')}
        />
        <SettingsGroup title="Performance">
          <Range
            label="Unload idle tabs after"
            min={0}
            max={120}
            value={settings.unloadMinutes}
            suffix={settings.unloadMinutes ? t(' min') : t(' (off)')}
            onChange={(unloadMinutes) => patch({ unloadMinutes })}
          />
          <Range
            label="Live tab target"
            min={0}
            max={24}
            value={settings.liveTabTarget}
            suffix={settings.liveTabTarget ? '' : t(' (off)')}
            onChange={(liveTabTarget) => patch({ liveTabTarget })}
          />
          <p className="muted" style={{ paddingBlock: 8 }}>
            {t('Kraj unloads idle tabs first. Protected tabs can exceed the target.')}
          </p>
        </SettingsGroup>
        <SettingsGroup title="Keyboard Shortcuts">
          <div className="shortcut-settings">
            {shortcuts
              .filter(([id]) => !state.private || id !== 'sidebar')
              .map(([id, label, key]) => (
                <div className="setting-row" key={id}>
                  <span>{t(label)}</span>
                  <kbd>
                    {state.platform === 'darwin' ? '⌘' : 'Ctrl'} {key}
                  </kbd>
                </div>
              ))}
          </div>
        </SettingsGroup>
      </>
    ),
  }
  return (
    <main className="settings-page">
      <nav className="settings-nav" aria-label={t('Settings sections')}>
        <h2>{t('Settings')}</h2>
        {sections.map(([section, Icon]) => (
          <button
            key={section}
            className={page === section ? 'selected' : ''}
            type="button"
            aria-current={page === section ? 'page' : undefined}
            onClick={() => {
              setConfirmation(undefined)
              setPage(section)
            }}
          >
            <Icon size={16} />
            <span>{t(section)}</span>
          </button>
        ))}
      </nav>
      <section className="settings-view">
        <div className="internal-header">
          <h1>{t(page)}</h1>
          <IconButton label="Close settings" onClick={() => showPanel(undefined)}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="settings-section" key={page}>
          {content[page]}
        </div>
        {confirmation && (
          <div className="confirm-row" role="alert">
            <span>
              {t(
                confirmation === 'reset'
                  ? 'Restore the default browser settings?'
                  : 'Clear cookies, cache and site storage?',
              )}
            </span>
            <button className="button" onClick={() => setConfirmation(undefined)}>
              {t('Cancel')}
            </button>
            <button
              className="button primary"
              onClick={() => {
                const type = confirmation === 'reset' ? 'resetSettings' : 'clearSiteData'
                setConfirmation(undefined)
                void window.browser
                  .run({ type })
                  .then(() => {
                    if (type === 'clearSiteData') setSiteStatus('Site data cleared.')
                  })
                  .catch((error: Error) => useBrowser.getState().set({ error: error.message }))
              }}
            >
              {t('Confirm')}
            </button>
          </div>
        )}
      </section>
    </main>
  )
}

function WorkspaceSettings({ state }: { state: Snapshot }) {
  const t = useText()
  const [editing, setEditing] = useState<Omit<Workspace, 'id'> & { id?: string }>()
  return (
    <>
      {state.workspaces.map((space) => (
        <div className="setting-row workspace-setting" key={space.id}>
          <span className="workspace-name">
            <WorkspaceGlyph workspace={space} />
            <strong>{space.name}</strong>
          </span>
          <span className="setting-control">
            <button className="button" onClick={() => setEditing({ ...space })}>
              {t('Edit')}
            </button>
            <button
              className="button"
              disabled={state.workspaces.length < 2}
              onClick={() => {
                if (editing?.id === space.id) setEditing(undefined)
                void run({ type: 'deleteWorkspace', id: space.id })
              }}
            >
              {t('Delete')}
            </button>
          </span>
        </div>
      ))}
      {!editing ? (
        <div className="settings-actions">
          <button
            className="button primary"
            onClick={() =>
              setEditing({ name: '', color: state.settings.theme.accent, icon: 'circle' })
            }
          >
            {t('New workspace')}
          </button>
        </div>
      ) : (
        <form
          className="workspace-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (!editing.name.trim()) return
            void window.browser
              .run({ type: 'saveWorkspace', value: editing })
              .then(() => setEditing(undefined))
              .catch((error: Error) => useBrowser.getState().set({ error: error.message }))
          }}
        >
          <Field label="Name">
            <input
              autoFocus
              value={editing.name}
              required
              maxLength={45}
              onChange={(event) => setEditing({ ...editing, name: event.target.value })}
            />
          </Field>
          <Field label="Color">
            <input
              type="color"
              value={editing.color}
              onChange={(event) => setEditing({ ...editing, color: event.target.value })}
            />
          </Field>
          <div className="setting-row">
            <strong>{t('Icon')}</strong>
            <span className="setting-control">
              {workspaceIcons.map((icon) => {
                const Icon = workspaceGlyphs[icon]
                return (
                  <IconButton
                    key={icon}
                    label={icon}
                    aria-pressed={editing.icon === icon}
                    onClick={() => setEditing({ ...editing, icon })}
                  >
                    <Icon size={15} />
                  </IconButton>
                )
              })}
            </span>
          </div>
          <div className="settings-actions">
            <button className="button" type="button" onClick={() => setEditing(undefined)}>
              {t('Cancel')}
            </button>
            <button type="submit" className="button primary">
              {t('Save workspace')}
            </button>
          </div>
        </form>
      )}
    </>
  )
}
