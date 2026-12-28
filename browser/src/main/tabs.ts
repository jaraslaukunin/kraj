import { setTimeout as deadline } from 'node:timers/promises'
import {
  BrowserWindow,
  Menu,
  WebContentsView,
  dialog,
  type Input,
  type Session,
  type WebContents,
} from 'electron'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { safePreferences } from './chrome'
import { navigationError } from '../shared/page-errors'
import { translate } from '../shared/text'
import { NavigationManager } from './navigation'
import { pdfPageURL, type LocalPdf, type PdfSource } from './pdf-ai'
import {
  webURL,
  type BrowserSession,
  type PdfDocument,
  type Settings,
  type Tab,
  type TabState,
  type Workspace,
} from '../shared/model'
import type { Viewport } from '../shared/ipc'

type Runtime = {
  tab: Tab
  view?: WebContentsView
  loading: boolean
  ready: boolean
  favicon?: string
  error?: string
  errorCode?: string
  usedAt: number
  probeAfter?: number
  retiring?: 'sleep' | 'close'
  pageGeneration: number
  findRequest?: number
  pdf?: { label: PdfDocument; source: PdfSource }
  localPdf?: LocalPdf
}

type TabOptions = {
  window: BrowserWindow
  session: Session
  passwordForms: boolean
  initial: BrowserSession
  workspaces: () => Workspace[]
  settings: () => Settings
  publish: () => void
  save: (state: BrowserSession) => void
  visit: (url: string, title: string) => void
  title: (url: string, title: string) => void
  key: (event: Electron.Event, input: Input) => void
  found: (result: { active: number; total: number }) => void
  releasePDF: (pdf: LocalPdf) => void
}

export class TabManager {
  private list: Runtime[] = []
  private closed: Tab[] = []
  private selection = new Map<string, string>()
  private attached?: WebContentsView
  private region: Viewport = { x: 0, y: 0, width: 0, height: 0, visible: false }
  private navigation = new NavigationManager()
  private disposed = false
  workspaceId: string

  constructor(private options: TabOptions) {
    const { initial } = options
    const spaces = options.workspaces()
    const ids = new Set(spaces.map((space) => space.id))
    this.workspaceId = ids.has(initial.workspaceId) ? initial.workspaceId : spaces[0].id
    const seen = new Set<string>()
    this.list = initial.tabs
      .filter(({ id, workspaceId }) => {
        if (seen.has(id) || !ids.has(workspaceId)) return false
        seen.add(id)
        return true
      })
      .map((tab) => this.runtime(tab))
    for (const [workspaceId, id] of Object.entries(initial.active)) {
      if (this.get(id)?.tab.workspaceId === workspaceId) this.selection.set(workspaceId, id)
    }
    this.ensureActive()
  }

  get active() {
    return this.get(this.selection.get(this.workspaceId) ?? '')
  }
  get contents() {
    return this.active?.view?.webContents
  }
  get closedCount() {
    return this.closed.length
  }
  get count() {
    return this.list.length
  }
  get liveCount() {
    return this.list.filter((item) => item.view).length
  }
  get sleepingCount() {
    return this.list.filter(({ view, tab }) => !view && tab.url).length
  }
  get activePDFLabel() {
    const item = this.active
    return item ? this.pdfLabel(item) : undefined
  }

  private pdfLabel({ ready, error, pdf, tab }: Runtime) {
    return ready && !error && pdf && pdfPageURL(tab.url) === pdf.source.url ? pdf.label : undefined
  }

  get states(): TabState[] {
    return this.list.map((item) => {
      const { tab, view, loading, ready, favicon, error, errorCode } = item
      return {
        ...tab,
        loading,
        ready,
        favicon,
        error,
        errorCode: error ? errorCode : undefined,
        pdf: this.pdfLabel(item),
        audible: view?.webContents.isCurrentlyAudible() ?? false,
        sleeping: !view && !!tab.url,
        canBack: view?.webContents.navigationHistory.canGoBack() ?? false,
        canForward: view?.webContents.navigationHistory.canGoForward() ?? false,
      }
    })
  }
  get session(): BrowserSession {
    const persisted = this.list.filter(({ tab }) => !tab.url || !!webURL(tab.url))
    const ids = new Set(persisted.map(({ tab }) => tab.id))
    return {
      tabs: persisted.map(({ tab }) => ({ ...tab })),
      workspaceId: this.workspaceId,
      active: Object.fromEntries([...this.selection].filter(([, id]) => ids.has(id))),
    }
  }

  owns(contents: WebContents) {
    return this.list.some((item) => item.view?.webContents === contents)
  }

  create(
    url = '',
    background = false,
    workspaceId = this.workspaceId,
    source?: Tab,
    localPdf?: LocalPdf,
    localTitle?: string,
  ) {
    if (this.disposed) return
    if (this.list.length >= 800) throw new Error('You can open up to 800 tabs.')
    if (!this.options.workspaces().some((space) => space.id === workspaceId)) return
    const id = randomUUID()
    const item = this.runtime({
      url,
      id,
      workspaceId,
      title: source?.title ?? localPdf?.name ?? localTitle ?? (webURL(url)?.hostname || 'New tab'),
      pinned: source?.pinned ?? false,
      muted: source?.muted ?? false,
      zoom: source?.zoom ?? 1,
    })
    item.localPdf = localPdf
    this.list.push(item)
    if (!background || !this.active) this.select(id)
    else this.publish(true)
    return id
  }

  openPDF(pdf: LocalPdf) {
    this.create(pdf.url, false, this.workspaceId, undefined, pdf)
  }

  rememberPDF(contentsId: number, source: PdfSource) {
    const item = this.list.find(({ view }) => view?.webContents.id === contentsId)
    if (item) this.setPDF(item, source)
  }

  activePDF(id: string) {
    const item = this.active
    const contents = item?.view?.webContents
    if (!item || !item.ready || item.error || item.retiring || !contents || contents.isDestroyed())
      return
    const source = item.pdf?.source
    if (
      !source ||
      source.id !== id ||
      pdfPageURL(item.tab.url) !== source.url ||
      pdfPageURL(contents.getURL()) !== source.url ||
      contents.isLoadingMainFrame()
    )
      return
    return { source, contents, local: source.kind === 'local' ? item.localPdf : undefined }
  }

  private setPDF(item: Runtime, source: PdfSource) {
    item.pdf = { source, label: { id: source.id, name: source.name, kind: source.kind } }
    this.publish()
  }

  select(id: string) {
    const item = this.get(id)
    if (!item || item.retiring === 'close') return
    item.probeAfter = undefined
    const now = Date.now()
    const previous = this.active
    if (previous && previous !== item) previous.usedAt = now
    this.workspaceId = item.tab.workspaceId
    this.selection.set(this.workspaceId, id)
    item.usedAt = now
    this.sync()
    this.publish(true)
  }

  selectNumber(number: number) {
    const tabs = this.list.filter(({ tab }) => tab.workspaceId === this.workspaceId)
    const ordered = [
      ...tabs.filter(({ tab }) => tab.pinned),
      ...tabs.filter(({ tab }) => !tab.pinned),
    ]
    const item = number === 9 ? ordered.at(-1) : ordered[number - 1]
    if (item) this.select(item.tab.id)
  }

  workspace(id: string) {
    if (!this.options.workspaces().some((space) => space.id === id)) return
    const previous = this.active
    if (previous) previous.usedAt = Date.now()
    this.workspaceId = id
    this.ensureActive()
    this.sync()
    this.publish(true)
  }

  removeWorkspace(id: string, destination: string) {
    for (const item of this.list)
      if (item.tab.workspaceId === id) item.tab.workspaceId = destination
    this.selection.delete(id)
    if (this.workspaceId === id) this.workspaceId = destination
    this.ensureActive()
    this.sync()
    this.publish(true)
  }

  move(id: string, workspaceId: string) {
    const item = this.get(id)
    if (
      !item ||
      workspaceId === item.tab.workspaceId ||
      !this.options.workspaces().some((space) => space.id === workspaceId)
    )
      return
    if (this.active === item) item.usedAt = Date.now()
    if (this.selection.get(item.tab.workspaceId) === id) this.selection.delete(item.tab.workspaceId)
    item.tab.workspaceId = workspaceId
    this.ensureActive()
    this.sync()
    this.publish(true)
  }

  reorder(id: string, target: string) {
    const item = this.get(id)
    const peer = this.get(target)
    if (
      !item ||
      !peer ||
      item === peer ||
      item.tab.workspaceId !== peer.tab.workspaceId ||
      item.tab.pinned !== peer.tab.pinned
    )
      return
    const targetIndex = this.list.indexOf(peer)
    this.list.splice(this.list.indexOf(item), 1)
    this.list.splice(targetIndex, 0, item)
    this.publish(true)
  }

  close(id: string) {
    const item = this.get(id)
    if (!item || item.retiring) return
    if (!item.view) {
      this.remove(item)
      return
    }
    item.retiring = 'close'
    item.view.webContents.close({ waitForBeforeUnload: true })
  }

  duplicate(id: string) {
    const item = this.get(id)
    if (item && webURL(item.tab.url))
      this.create(item.tab.url, false, item.tab.workspaceId, item.tab)
    else if (item && !item.tab.url) this.create('', false, item.tab.workspaceId, item.tab)
  }

  restore() {
    if (this.list.length >= 800) throw new Error('You can open up to 800 tabs.')
    const tab = this.closed.pop()
    if (!tab) return
    const workspaceId = this.options.workspaces().some((space) => space.id === tab.workspaceId)
      ? tab.workspaceId
      : this.workspaceId
    this.create(tab.url, false, workspaceId, tab)
  }

  pin(id: string) {
    const item = this.get(id)
    if (!item) return
    item.tab.pinned = !item.tab.pinned
    this.publish(true)
  }

  mute(id: string) {
    const item = this.get(id)
    if (!item) return
    item.tab.muted = !item.tab.muted
    item.view?.webContents.setAudioMuted(item.tab.muted)
    this.publish(true)
  }

  navigate(url: string) {
    const item = this.active
    if (!item) {
      this.create(url)
      return
    }
    item.tab.url = url
    item.error = undefined
    item.favicon = undefined
    if (item.view) this.load(item, url)
    else if (!item.retiring) this.instantiate(item)
    this.sync()
    this.publish(true)
  }

  reload() {
    const item = this.active
    if (!item?.view) return
    if (item.error || item.view.webContents.getURL() !== item.tab.url) this.load(item, item.tab.url)
    else item.view.webContents.reload()
  }

  zoom(delta: 'in' | 'out' | 'reset') {
    const item = this.active
    if (!item?.view) return
    const direction = delta === 'in' ? 0.1 : -0.1
    item.tab.zoom =
      delta === 'reset'
        ? 1
        : Math.max(0.5, Math.min(3, Math.round((item.tab.zoom + direction) * 10) / 10))
    item.view.webContents.setZoomFactor(item.tab.zoom)
    this.publish(true)
  }

  find(value: string, direction: 'first' | 'next' | 'previous') {
    const item = this.active
    if (!item?.view) return
    if (!value) {
      this.closeFind()
      return
    }
    item.findRequest = item.view.webContents.findInPage(value, {
      forward: direction !== 'previous',
      findNext: direction !== 'first',
    })
  }

  closeFind() {
    if (this.active) this.active.findRequest = undefined
    this.contents?.stopFindInPage('clearSelection')
    this.options.found({ active: 0, total: 0 })
  }

  viewport(region: Viewport) {
    this.region = region
    this.sync()
  }

  contextMenu(id: string) {
    const item = this.get(id)
    if (!item) return
    const t = (message: string) => translate(this.options.settings().chrome.language, message)
    const other = this.options.workspaces().filter((space) => space.id !== item.tab.workspaceId)
    Menu.buildFromTemplate([
      { label: t(item.tab.pinned ? 'Unpin tab' : 'Pin tab'), click: () => this.pin(id) },
      { label: t(item.tab.muted ? 'Unmute tab' : 'Mute tab'), click: () => this.mute(id) },
      { label: t('Duplicate tab'), click: () => this.duplicate(id) },
      ...(other.length
        ? [
            {
              label: t('Move to workspace'),
              submenu: other.map((space) => ({
                label: space.name,
                click: () => this.move(id, space.id),
              })),
            },
          ]
        : []),
      { type: 'separator' },
      { label: t('Close tab'), click: () => this.close(id) },
    ]).popup({ window: this.options.window })
  }

  async suspendInactive(minutes: number, target: number, downloading: (id: number) => boolean) {
    if ((!minutes && !target) || this.disposed) return
    const now = Date.now()
    const idleCutoff = minutes ? now - minutes * 60_000 : -Infinity
    let excess = target ? Math.max(0, this.liveCount - target) : 0
    const cutoff = excess > 0 ? Math.max(idleCutoff, now - 30_000) : idleCutoff
    const loaded = this.list
      .filter((item) => this.canSuspend(item, cutoff, downloading))
      .sort((a, b) => a.usedAt - b.usedAt)
    let probes = 0
    for (const item of loaded) {
      if (this.disposed || probes >= 8) break
      const cutoff = excess > 0 ? Math.max(idleCutoff, now - 30_000) : idleCutoff
      const view = item.view
      if (!view || (item.probeAfter ?? 0) > now || !this.canSuspend(item, cutoff, downloading))
        continue
      probes++
      const generation = item.pageGeneration
      const contents = view.webContents
      const timeout = new AbortController()
      const safe = await Promise.race([
        contents.executeJavaScriptInIsolatedWorld(1001, [
          {
            code: "!document.querySelector('input:not([type=hidden]), textarea, select, [contenteditable]:not([contenteditable=false]), iframe, frame, object, embed, canvas, form, [role=textbox]') && document.designMode !== 'on'",
          },
        ]),
        deadline(1200, false, { ref: false, signal: timeout.signal }),
      ])
        .catch(() => false)
        .finally(() => timeout.abort())
      if (
        safe === true &&
        !this.disposed &&
        item.pageGeneration === generation &&
        item.view === view &&
        this.canSuspend(item, cutoff, downloading)
      ) {
        item.retiring = 'sleep'
        excess--
        contents.close({ waitForBeforeUnload: true })
      } else if (safe !== true) {
        item.probeAfter = now + 90_000
      }
    }
  }

  dispose() {
    this.disposed = true
    for (const item of this.list) {
      item.view?.webContents.close()
      if (item.localPdf) this.options.releasePDF(item.localPdf)
    }
    this.attached = undefined
  }

  private canSuspend(item: Runtime, cutoff: number, downloading: (id: number) => boolean) {
    const contents = item.view?.webContents
    return (
      contents &&
      !contents.isDestroyed() &&
      !item.retiring &&
      !item.tab.pinned &&
      !item.pdf &&
      !item.localPdf &&
      !item.loading &&
      item !== this.active &&
      item.usedAt <= cutoff &&
      !contents.isCurrentlyAudible() &&
      !downloading(contents.id)
    )
  }

  private get(id: string) {
    return this.list.find((item) => item.tab.id === id)
  }

  private runtime(tab: Tab): Runtime {
    return { tab, loading: false, ready: false, usedAt: Date.now(), pageGeneration: 0 }
  }

  private ensureActive() {
    const current = this.active
    if (current?.tab.workspaceId === this.workspaceId) return
    let fallback = this.list.find(({ tab }) => tab.workspaceId === this.workspaceId)
    if (!fallback && this.list.length < 800) {
      fallback = this.runtime({
        id: randomUUID(),
        workspaceId: this.workspaceId,
        url: '',
        title: 'New tab',
        pinned: false,
        muted: false,
        zoom: 1,
      })
      this.list.push(fallback)
    }
    if (fallback) this.selection.set(this.workspaceId, fallback.tab.id)
  }

  private remove(item: Runtime) {
    const position = this.list.indexOf(item)
    if (position === -1) return
    this.list.splice(position, 1)
    if (item.localPdf) this.options.releasePDF(item.localPdf)
    if (!item.tab.url || webURL(item.tab.url)) this.closed.push(item.tab)
    if (this.closed.length > 30) this.closed.shift()
    if (this.selection.get(item.tab.workspaceId) === item.tab.id) {
      this.selection.delete(item.tab.workspaceId)
      const peer = [...this.list.slice(position), ...this.list.slice(0, position).reverse()].find(
        ({ tab }) => tab.workspaceId === item.tab.workspaceId,
      )
      if (peer) this.selection.set(item.tab.workspaceId, peer.tab.id)
    }
    this.ensureActive()
    this.sync()
    this.publish(true)
  }

  private sync() {
    const win = this.options.window
    if (this.disposed || win.isDestroyed()) return
    const item = this.active
    const { width, height, visible } = this.region
    const shouldShow = !!item?.tab.url && visible && width > 0 && height > 0
    if (item?.tab.url && !item.view && !item.retiring && shouldShow) this.instantiate(item)
    const view = shouldShow ? item?.view : undefined
    if (this.attached && this.attached !== view) {
      this.attached.setVisible(false)
      win.contentView.removeChildView(this.attached)
      this.attached = undefined
    }
    if (view) {
      view.setBounds(this.guestBounds())
      if (view !== this.attached) {
        win.contentView.addChildView(view)
        view.setVisible(true)
        this.attached = view
      }
    }
  }

  get guestVisible() {
    return !!this.attached && this.region.visible
  }

  guestBounds() {
    const { x, y, width, height } = this.region
    const [windowWidth, windowHeight] = this.options.window.getContentSize()
    return {
      x: Math.min(x, windowWidth),
      y: Math.min(y, windowHeight),
      width: Math.max(0, Math.min(width, windowWidth - x)),
      height: Math.max(0, Math.min(height, windowHeight - y)),
    }
  }

  private load(item: Runtime, url: string) {
    item.error = undefined
    const contents = item.view?.webContents
    if (!contents) return
    item.loading = true
    item.ready = false
    void contents.loadURL(url).catch(() => {
      /* did-fail-load reports navigation failures. */
    })
  }

  private publish(save = false) {
    if (this.disposed) return
    if (save) this.options.save(this.session)
    this.options.publish()
  }

  private instantiate(item: Runtime) {
    const view = new WebContentsView({
      webPreferences: {
        ...safePreferences,
        session: this.options.session,
        plugins: true,
        preload:
          this.options.passwordForms && !item.tab.url.startsWith('file:')
            ? join(__dirname, '../preload/credentials.js')
            : undefined,
      },
    })
    view.setBounds(this.guestBounds())
    item.view = view
    const contents = view.webContents
    contents.setAudioMuted(item.tab.muted)
    contents.setZoomFactor(item.tab.zoom)
    const open = (url: string, background: boolean) => {
      if (this.list.length < 800 && this.get(item.tab.id)) {
        this.create(url, background, item.tab.workspaceId)
      }
    }
    this.navigation.configure(contents, (url, background) => {
      if (item === this.active) open(url, background)
    })
    contents.on('context-menu', (_event, info) => {
      const url = webURL(info.linkURL)
      const items: Electron.MenuItemConstructorOptions[] = []
      if (url)
        items.push({
          label: translate(this.options.settings().chrome.language, 'Open link in new tab'),
          click: () => open(url.href, this.options.settings().backgroundTabs),
        })
      if (info.isEditable)
        items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' })
      else if (info.selectionText) items.push({ role: 'copy' })
      if (items.length) Menu.buildFromTemplate(items).popup({ window: this.options.window })
    })
    contents.on('before-input-event', this.options.key)
    contents.on('did-start-loading', () => {
      item.loading = true
      this.publish()
    })
    contents.on('dom-ready', () => {
      item.ready = true
      this.publish()
    })
    contents.on('did-stop-loading', () => {
      item.loading = false
      this.publish()
    })
    contents.on('audio-state-changed', () => this.publish())
    contents.on('did-start-navigation', (event) => {
      if (event.isMainFrame && !event.isSameDocument) {
        item.pageGeneration++
        item.pdf = undefined
        item.ready = false
      }
    })
    contents.on('did-navigate', (_event, url) => this.committed(item, url))
    contents.on('did-navigate-in-page', (_event, url, mainFrame) => {
      if (mainFrame) this.committed(item, url)
    })
    contents.on('page-title-updated', (_event, title) => {
      item.tab.title = title.slice(0, 512) || webURL(item.tab.url)?.hostname || 'Untitled'
      this.options.title(item.tab.url, item.tab.title)
      this.publish(true)
    })
    contents.on('page-favicon-updated', (_event, favicons) => {
      item.favicon = favicons.find(
        (value) =>
          /^data:image\/(?:png|webp|gif|x-icon|jpeg);base64,[a-z\d+/=]+$/i.test(value) &&
          value.length < 64_000,
      )
      // Remote icons are fetched by the guest session, then converted to local image data.
      const candidate = favicons
        .map(webURL)
        .find((url) => url?.origin === webURL(item.tab.url)?.origin)
      const generation = item.pageGeneration
      if (!item.favicon && candidate) void this.favicon(item, candidate, generation)
      this.publish()
    })
    contents.on('found-in-page', (_event, result) => {
      if (result.finalUpdate && item === this.active && result.requestId === item.findRequest) {
        this.options.found({ active: result.activeMatchOrdinal, total: result.matches })
      }
    })
    contents.on('did-fail-load', (_event, code, description, _url, mainFrame) => {
      if (mainFrame && code !== -3) {
        item.loading = false
        item.error = navigationError(code)
        item.errorCode = /^ERR_[A-Z0-9_]{2,64}$/.test(description) ? description : undefined
        this.publish()
      }
    })
    contents.on('render-process-gone', () => {
      item.loading = false
      item.errorCode = undefined
      item.error = 'The page stopped responding.'
      this.publish()
    })
    contents.on('will-prevent-unload', (event) => {
      const retiring = item.retiring
      item.retiring = undefined
      if (retiring === 'sleep') return
      const win = this.options.window
      const language = this.options.settings().chrome.language
      if (
        !win.isDestroyed() &&
        dialog.showMessageBoxSync(win, {
          type: 'warning',
          message: translate(language, 'Leave this page?'),
          detail: translate(language, 'Your changes may not be saved.'),
          buttons: [translate(language, 'Stay'), translate(language, 'Leave')],
          defaultId: 0,
          cancelId: 0,
        }) === 1
      ) {
        item.retiring = retiring
        event.preventDefault()
      }
    })
    contents.once('destroyed', () => {
      if (this.attached === view && !this.options.window.isDestroyed()) {
        this.options.window.contentView.removeChildView(view)
        this.attached = undefined
      }
      item.view = undefined
      item.loading = false
      item.ready = false
      const retiring = item.retiring
      item.retiring = undefined
      if (this.disposed) return
      if (retiring === 'close') this.remove(item)
      else {
        this.sync()
        this.publish()
      }
    })
    this.load(item, item.tab.url)
  }

  private async favicon(item: Runtime, url: URL, generation: number) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2500)
    try {
      const response = await this.options.session.fetch(url.href, {
        redirect: 'error',
        signal: controller.signal,
      })
      const mime = response.headers.get('content-type')?.split(';')[0]
      if (
        !response.ok ||
        !mime ||
        !/^image\/(?:png|gif|webp|jpeg|x-icon|vnd.microsoft.icon)$/.test(mime)
      ) {
        await response.body?.cancel()
        return
      }
      const reader = response.body?.getReader()
      if (!reader) return
      const parts: Uint8Array[] = []
      let size = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > 32_000) {
          await reader.cancel()
          return
        }
        parts.push(value)
      }
      if (!this.disposed && item.view && generation === item.pageGeneration) {
        item.favicon = 'data:' + mime + ';base64,' + Buffer.concat(parts).toString('base64')
        this.publish()
      }
    } catch {
      /* Missing or unusable icons fall back to a glyph. */
    } finally {
      clearTimeout(timer)
    }
  }

  private committed(item: Runtime, url: string) {
    if (item.localPdf && pdfPageURL(url) === item.localPdf.url) {
      item.tab.url = url
      item.tab.title = item.localPdf.name
      item.error = undefined
      this.setPDF(item, item.localPdf)
      return
    }
    const parsed = webURL(url)
    if (!parsed) return
    if (webURL(item.tab.url)?.origin !== parsed.origin) item.favicon = undefined
    const different = item.tab.url !== parsed.href
    item.tab.url = parsed.href
    item.error = undefined
    this.options.visit(parsed.href, different ? parsed.hostname : item.tab.title)
    this.publish(true)
  }
}
