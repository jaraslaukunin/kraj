import { aiEndpoint } from '../shared/ai'
import {
  app,
  screen,
  shell,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  session,
  systemPreferences,
  type IpcMainInvokeEvent,
  type Input,
} from 'electron'
import { pathToFileURL } from 'node:url'
import { basename, join } from 'node:path'
import { setAppIcon, windowIcon } from './app-icon'
import { configureChrome, developmentURL, safePreferences, trustedURL } from './chrome'
import { channels } from '../shared/channels'
import {
  commandSchema,
  guestCredentialsSchema,
  type Command,
  type ThemeImportResult,
} from '../shared/ipc'
import { guestCredentialsChannel } from '../shared/guest-credentials'
import { isGooglePasskeyPage, resolveAddress } from '../shared/navigation'
import { translate } from '../shared/text'
import { browserChanges } from '../shared/changes'
import { webURL, type Snapshot } from '../shared/model'
import { appearanceOf, appearancePatch, maxSavedThemes } from '../shared/appearance'
import { availableThemeName, themeNameKey } from '../shared/theme-files'
import { Storage } from './storage'
import { BookmarkManager, HistoryManager, SettingsManager, WorkspaceManager } from './records'
import { SessionManager } from './session'
import { PermissionManager } from './permissions'
import { DownloadManager } from './downloads'
import { TabManager } from './tabs'
import { ThemeManager } from './theme'
import { PdfAI } from './pdf-ai'
import { PdfWebDraft } from './pdf-web'
import { PdfPopup } from './pdf-popup'
import { recentPdfProvider } from '../shared/pdf-web'
import { AICoordinator, extractPageContext } from './ai'
import { NetworkManager, openWireGuard } from './network'
import type { Vault } from './vault'
import type { CardVault } from './cards'
import { MemoryManager } from './memory'
import { shortcutFor } from './shortcuts'

const emptyEntries: [] = []
const privateWorkspaces = [WorkspaceManager.privateWorkspace]

type BrowserContext = {
  pdfPopup?: PdfPopup
  dismissedPdfPopup?: string
  openedForSetup: boolean
  previous?: Snapshot
  revision: number
  window: BrowserWindow
  tabs: TabManager
  downloads: DownloadManager
  permissions: PermissionManager
  partition: Electron.Session
  privateWindow: boolean
  change: () => void
}

export class WindowManager {
  private windows = new Map<number, BrowserContext>()
  private storage = new Storage(join(app.getPath('userData'), 'browser-v1.json'))
  private settings = new SettingsManager(this.storage)
  private history = new HistoryManager(this.storage)
  private bookmarks = new BookmarkManager(this.storage)
  private workspaces = new WorkspaceManager(this.storage)
  private sessions = new SessionManager(this.storage)
  private theme = new ThemeManager()
  private pdfWeb = new PdfWebDraft(join(app.getPath('userData'), 'pending-web-pdf.enc'))
  private pdfWebTab?: string
  private pdfWebPage?: string
  private pdf = new PdfAI(join(app.getPath('userData'), 'openai-pdf-credential.enc'))
  private ai = new AICoordinator(join(app.getPath('userData'), 'ai-keys-v1.enc'))
  private network = new NetworkManager()
  private vault?: Vault
  private credentialPrompt = false
  private cards?: CardVault
  private startupMs = 0
  private defaultBrowser = this.readDefaultBrowser()

  private readDefaultBrowser() {
    return (
      app.isPackaged && ['http', 'https'].every((scheme) => app.isDefaultProtocolClient(scheme))
    )
  }

  private nativeAppearance = ''
  private nativeAppIcon = this.settings.value.appIcon

  constructor() {
    setAppIcon(this.nativeAppIcon)
    void this.pdfWeb.ready().then(() => this.refresh())
    configureChrome(session.fromPartition('kraj-shell'))
    ipcMain.handle(channels.snapshot, (event) => this.snapshot(this.validate(event)))
    ipcMain.handle(channels.sync, (event) => {
      const context = this.validate(event)
      const state = this.snapshot(context)
      context.previous = state
      return { revision: context.revision, state }
    })
    ipcMain.handle(channels.pdfPopup, (event) => {
      const popup = this.popupContext(event)?.pdfPopup
      if (!popup) throw new Error('Untrusted PDF popup sender.')
      return popup.snapshot()
    })
    ipcMain.handle(channels.command, async (event, input: unknown) => {
      const popupContext = this.popupContext(event)
      const context = popupContext ?? this.validate(event)
      const parsed = commandSchema.safeParse(input)
      if (!parsed.success)
        throw new Error(translate(this.settings.value.chrome.language, 'Invalid browser command.'))
      const command = parsed.data
      if (
        popupContext &&
        ![
          'dismissPdfPopup',
          'resizePdfPopup',
          'pdfWebOpen',
          'pdfWebResume',
          'pdfWebAttach',
          'pdfWebSaveCopy',
          'pdfWebDiscard',
          'pdfSaveKey',
          'pdfSend',
        ].includes(command.type)
      )
        throw new Error('Invalid PDF popup command.')
      return this.command(context, command)
    })
    ipcMain.handle(guestCredentialsChannel, (event, input: unknown) =>
      this.websiteCredentials(event, input),
    )
  }

  open(privateWindow = false) {
    if (!privateWindow) {
      const current = Array.from(this.windows.values()).find((value) => !value.privateWindow)
      if (current) {
        current.window.show()
        current.window.focus()
        return
      }
    }
    const mac = process.platform === 'darwin'
    const openedForSetup = !privateWindow && !this.settings.value.setupComplete
    const t = (text: string) => translate(this.settings.value.chrome.language, text)
    const win = new BrowserWindow({
      width: openedForSetup ? 560 : 1220,
      height: openedForSetup ? 490 : 820,
      minWidth: openedForSetup ? 460 : 720,
      minHeight: openedForSetup ? 420 : 480,
      show: false,
      title: privateWindow ? 'Kraj — ' + t('Private') : 'Kraj',
      icon: windowIcon(this.settings.value.appIcon),
      titleBarStyle: mac ? 'hiddenInset' : 'default',
      autoHideMenuBar: !mac,
      trafficLightPosition: mac ? { x: 17, y: 16 } : undefined,
      backgroundColor: '#eef0f5',
      webPreferences: {
        ...safePreferences,
        partition: 'kraj-shell',
        preload: join(__dirname, '../preload/index.js'),
        devTools: !!developmentURL,
        backgroundThrottling: true,
      },
    })
    win.on('focus', () => {
      this.defaultBrowser = this.readDefaultBrowser()
      publish()
    })
    const renderer = win.webContents
    const rendererId = renderer.id
    const publish = () => {
      if (publishTimer || win.isDestroyed()) return
      publishTimer = setTimeout(() => {
        publishTimer = undefined
        if (
          !context.previous ||
          win.isDestroyed() ||
          renderer.isDestroyed() ||
          renderer.getURL() !== trustedURL
        )
          return
        this.maybeAttachWebPDF(context)
        this.updatePdfPopup(context)
        const next = this.snapshot(context)
        const patch = browserChanges(context.previous, next)
        context.previous = next
        if (Object.keys(patch).length) renderer.send(channels.state, patch, ++context.revision)
      }, 24)
    }
    let publishTimer: ReturnType<typeof setTimeout> | undefined
    const workspaces = () => (privateWindow ? privateWorkspaces : this.workspaces.entries)
    const partition = this.sessions.partition(privateWindow)
    partition.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = { ...details.requestHeaders }
      if (details.url.startsWith('https://')) {
        headers['Sec-CH-Prefers-Color-Scheme'] = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
      }
      callback({ requestHeaders: headers })
    })
    void this.network.configure(partition, this.settings.value.network)
    const key = (event: Electron.Event, input: Input) => {
      const action = shortcutFor(input, mac)
      if (!action || renderer.isDestroyed()) return
      if (action[0] !== 'escape') event.preventDefault()
      renderer.send(channels.shortcut, ...action)
    }
    const tabs = new TabManager({
      window: win,
      session: partition,
      passwordForms: !privateWindow,
      initial: this.sessions.restore(workspaces(), privateWindow),
      workspaces,
      settings: () => this.settings.value,
      publish,
      key,
      releasePDF: (pdf) => this.pdf.release(pdf),
      save: (state) => this.sessions.save(state, privateWindow),
      visit: (url, title) => {
        if (!privateWindow) this.history.visit(url, title)
      },
      title: (url, title) => {
        if (!privateWindow) this.history.title(url, title)
      },
      found: (result) => {
        if (!renderer.isDestroyed()) renderer.send(channels.find, result)
      },
    })
    if (!privateWindow) this.pdf.track(partition, (id, source) => tabs.rememberPDF(id, source))
    const permissions = new PermissionManager(
      partition,
      win,
      () => this.settings.value.permissionPrompts,
      (contents) => tabs.contents === contents,
      () => this.settings.value.chrome.language,
    )
    const downloads = new DownloadManager(
      partition,
      win,
      () => this.settings.value.askDownloads,
      (contents) => tabs.owns(contents),
      publish,
    )
    const memory = new MemoryManager(
      tabs,
      () => this.settings.value,
      (id) => downloads.busy(id),
    )
    const context: BrowserContext = {
      openedForSetup,
      revision: 0,
      window: win,
      tabs,
      downloads,
      permissions,
      partition,
      privateWindow,
      change: publish,
    }
    this.windows.set(rendererId, context)
    this.theme.apply(this.settings.value.theme, win)

    renderer.on('will-frame-navigate', (event) => {
      if (!developmentURL || !event.isMainFrame || event.url !== trustedURL) event.preventDefault()
    })
    renderer.on('will-redirect', (event) => event.preventDefault())
    renderer.on('will-attach-webview', (event) => event.preventDefault())
    renderer.setWindowOpenHandler(() => ({ action: 'deny' }))
    renderer.on('before-input-event', key)
    win.on('enter-full-screen', publish)
    win.on('leave-full-screen', publish)
    win.once('ready-to-show', () => {
      this.startupMs ||= Math.round(process.uptime() * 1000)
      win.show()
    })
    win.on('close', (event) => {
      if (
        downloads.entries.some(({ active }) => active) &&
        dialog.showMessageBoxSync(win, {
          type: 'warning',
          message: t('Cancel active downloads and close this window?'),
          buttons: [t('Keep window open'), t('Close window')],
          defaultId: 0,
          cancelId: 0,
        }) !== 1
      ) {
        event.preventDefault()
        return
      }
      this.sessions.save(tabs.session, privateWindow)
      this.flush()
    })
    win.once('closed', () => {
      if (publishTimer) clearTimeout(publishTimer)
      context.pdfPopup?.dispose()
      this.windows.delete(rendererId)
      memory.dispose()
      downloads.dispose()
      tabs.dispose()
      if (!privateWindow) this.pdf.untrack(partition)
      permissions.dispose()
      if (privateWindow) {
        void partition.clearStorageData().catch(console.error)
        void partition.clearCache().catch(console.error)
      }
    })
    void win.loadURL(trustedURL).catch(console.error)
  }

  flush() {
    try {
      this.storage.flush()
    } catch (error) {
      console.error('Unable to write browser data:', error)
    }
  }

  openExternalURL(url: string) {
    if (!webURL(url)) return
    this.open()
    const context = Array.from(this.windows.values()).find(({ privateWindow }) => !privateWindow)
    context?.tabs.create(url)
  }

  openExternalFile(file: string) {
    this.open()
    const context = Array.from(this.windows.values()).find(({ privateWindow }) => !privateWindow)
    if (!context) return
    if (/\.pdf$/i.test(file)) {
      void this.openPDF(context, file).catch((error: unknown) => {
        if (!context.window.isDestroyed()) dialog.showErrorBox('Kraj', String(error))
      })
      return
    }
    context?.tabs.create(
      pathToFileURL(file).href,
      false,
      undefined,
      undefined,
      undefined,
      basename(file),
    )
  }

  async openPDFDialog() {
    const focused = BrowserWindow.getFocusedWindow()
    if (!focused) this.open()
    const context = [...this.windows.values()].find(({ window, privateWindow }) =>
      focused ? window === focused && !privateWindow : !privateWindow,
    )
    if (!context) return
    try {
      await this.openPDF(context)
    } catch (error) {
      if (!context.window.isDestroyed()) {
        await dialog.showMessageBox(context.window, {
          type: 'error',
          message: String(error instanceof Error ? error.message : error),
        })
      }
    }
  }

  private async openPDF(context: BrowserContext, file?: string) {
    const pdf = await this.pdf.open(
      context.window,
      context.partition,
      this.settings.value.chrome.language,
      file,
    )
    if (!pdf) return
    try {
      context.tabs.openPDF(pdf)
    } catch (error) {
      this.pdf.release(pdf)
      throw error
    }
  }

  private popupContext(event: IpcMainInvokeEvent) {
    return [...this.windows.values()].find((context) => context.pdfPopup?.owns(event))
  }

  private updatePdfPopup(context: BrowserContext) {
    const { tabs, privateWindow } = context
    const document = tabs.activePDFLabel
    const pending = this.pdfWeb.status
    const key = pending?.destination ?? document?.id
    if (privateWindow || !tabs.guestVisible || !key || key === context.dismissedPdfPopup) {
      context.pdfPopup?.dispose()
      context.pdfPopup = undefined
      return
    }
    const { chrome, theme } = this.settings.value
    context.pdfPopup ??= new PdfPopup(context.window)
    context.pdfPopup.update(
      {
        language: chrome.language,
        dark: theme.mode === 'dark' || (theme.mode === 'system' && nativeTheme.shouldUseDarkColors),
        accent: theme.accent,
        document,
        provider: recentPdfProvider(this.history.entries),
        configured: this.pdf.configured,
        pending,
        onDestination:
          !!pending &&
          webURL(tabs.active?.tab.url ?? '')?.origin === new URL(pending.destination).origin,
      },
      tabs.guestBounds(),
    )
  }

  private validate(event: IpcMainInvokeEvent) {
    const context = this.windows.get(event.sender.id)
    if (
      !context ||
      context.window.webContents !== event.sender ||
      !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame.url !== trustedURL
    ) {
      throw new Error('Untrusted browser command sender.')
    }
    return context
  }

  private async passwordVault() {
    if (!this.vault) {
      const { Vault } = await import('./vault')
      this.vault ??= new Vault(join(app.getPath('userData'), 'credentials-v1.vault'))
    }
    return this.vault
  }

  private async websiteCredentials(event: IpcMainInvokeEvent, input: unknown) {
    if (this.credentialPrompt || (process.platform !== 'win32' && process.platform !== 'darwin'))
      return
    const request = guestCredentialsSchema.safeParse(input)
    if (!request.success) return
    const { data } = request
    const frame = event.senderFrame
    const context = Array.from(this.windows.values()).find(
      (candidate) => !candidate.privateWindow && candidate.tabs.contents === event.sender,
    )
    if (!context || !frame) return
    const { window } = context
    const initialAddress = frame.url
    const valid = () =>
      !window.isDestroyed() &&
      !event.sender.isDestroyed() &&
      context.tabs.contents === event.sender &&
      event.sender.session === context.partition &&
      event.sender.mainFrame === frame &&
      new URL(frame.url).origin === data.origin &&
      (data.type !== 'fill' || frame.url === initialAddress)
    const t = (text: string) => translate(this.settings.value.chrome.language, text)
    this.credentialPrompt = true
    try {
      if (!window.isFocused() || !valid()) return
      const vault = await this.passwordVault()
      const accounts = (await vault.websiteAccounts(data.origin)).filter(
        (account) => !data.username || account.username === data.username,
      )
      if (!valid()) return
      if (data.type === 'save') {
        const account = accounts[0]
        if (
          account &&
          (await vault.websiteLogin(data.origin, account.id))?.password === data.password
        )
          return
        if (!valid()) return
        const choice = await dialog.showMessageBox(window, {
          type: 'question',
          message: t(account ? 'Update saved login?' : 'Save login for this site?'),
          detail: data.origin,
          buttons: [t('Cancel'), t(account ? 'Update login' : 'Save login')],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        if (choice.response !== 1 || !valid()) return
        await vault.run(
          {
            type: 'saveLogin',
            id: account?.id,
            value: { url: data.origin, username: data.username, password: data.password },
          },
          window,
          this.settings.value.chrome.language,
        )
        return
      }

      const choices = accounts.slice(0, 7)
      if (!choices.length) return
      const choice = await dialog.showMessageBox(window, {
        type: 'question',
        message: t('Choose a saved login'),
        detail: data.origin,
        buttons: [
          t('Cancel'),
          ...choices.map(
            ({ username }) =>
              username
                .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ')
                .trim()
                .slice(0, 64) || t('No username'),
          ),
        ],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      })
      const account = choices[choice.response - 1]
      if (!account || !valid()) return
      const login = await vault.websiteLogin(data.origin, account.id)
      if (valid() && login?.username === account.username) return login
    } catch {
      // Guest pages receive no vault errors or key-store information.
    } finally {
      this.credentialPrompt = false
    }
  }

  private maybeAttachWebPDF(context: BrowserContext) {
    const { tabs, privateWindow } = context
    const draft = this.pdfWeb.status
    const contents = tabs.contents
    const tab = tabs.active
    if (
      privateWindow ||
      !draft ||
      draft.attached ||
      !contents ||
      contents.isDestroyed() ||
      !tab ||
      tab.tab.id !== this.pdfWebTab ||
      contents.isLoadingMainFrame()
    )
      return
    const url = webURL(contents.mainFrame.url)
    if (url?.origin !== new URL(draft.destination).origin) {
      this.pdfWebPage = undefined
      return
    }
    const generation = tab.pageGeneration
    const page = JSON.stringify([tab.tab.id, generation, url.href])
    if (this.pdfWebPage === page) return
    this.pdfWebPage = page
    let attempts = 0
    const attempt = async () => {
      if (
        context.window.isDestroyed() ||
        contents.isDestroyed() ||
        tabs.contents !== contents ||
        this.pdfWebPage !== page ||
        tab.pageGeneration !== generation ||
        this.pdfWebTab !== tabs.active?.tab.id ||
        contents.mainFrame.url !== url.href ||
        !this.pdfWeb.status
      )
        return
      const attached = await this.pdfWeb.attach(contents).catch(() => false)
      if (attached) this.refresh()
      else if (++attempts < 5) setTimeout(() => void attempt(), 750).unref()
    }
    void attempt()
  }

  private openWebPDF(tabs: TabManager) {
    const pending = this.pdfWeb.status
    if (!pending || pending.attached) return
    this.pdfWebPage = undefined
    this.pdfWebTab = tabs.create(pending.destination)
  }

  private snapshot(context: BrowserContext): Snapshot {
    const { tabs, privateWindow, window, downloads } = context
    return {
      tabs: tabs.states,
      activeId: tabs.active?.tab.id ?? '',
      workspaceId: tabs.workspaceId,
      workspaces: privateWindow ? privateWorkspaces : this.workspaces.entries,
      settings: this.settings.value,
      private: privateWindow,
      bookmarks: privateWindow ? emptyEntries : this.bookmarks.entries,
      history: privateWindow ? emptyEntries : this.history.entries,
      downloads: downloads.entries,
      fullscreen: window.isFullScreen(),
      platform: process.platform,
      pendingPdf: privateWindow ? undefined : this.pdfWeb.status,
      defaultBrowser: this.defaultBrowser,
      closedCount: tabs.closedCount,
      pdfAIConfigured: !privateWindow && this.pdf.configured,
      aiConfigured: !privateWindow && this.ai.isConfigured(this.settings.value.ai.provider),
    }
  }

  private refresh() {
    const appIcon = this.settings.value.appIcon
    if (appIcon !== this.nativeAppIcon) {
      this.nativeAppIcon = appIcon
      setAppIcon(
        appIcon,
        Array.from(this.windows.values(), (context) => context.window),
      )
    }
    const theme = this.settings.value.theme
    const appearance = theme.mode + ':' + theme.background + ':' + theme.transparency
    const nativeChanged = this.nativeAppearance !== appearance
    this.nativeAppearance = appearance
    for (const context of this.windows.values()) {
      if (nativeChanged) this.theme.apply(theme, context.window)
      context.change()
    }
  }

  private async verifyTouchID(reason: string) {
    if (!this.settings.value.touchIdVault || process.platform !== 'darwin') return
    if (!systemPreferences.canPromptTouchID()) return
    try {
      await systemPreferences.promptTouchID(reason)
    } catch {
      throw new Error(
        translate(this.settings.value.chrome.language, 'Touch ID verification was cancelled.'),
      )
    }
  }

  private async command(context: BrowserContext, command: Command) {
    const { tabs, window, privateWindow, downloads } = context
    const t = (text: string) => translate(this.settings.value.chrome.language, text)
    switch (command.type) {
      case 'makeDefaultBrowser': {
        if (!app.isPackaged) return
        if (process.platform === 'win32') {
          await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Kraj')
        } else if (process.platform === 'darwin') {
          for (const scheme of ['http', 'https']) {
            if (!app.isDefaultProtocolClient(scheme)) app.setAsDefaultProtocolClient(scheme)
          }
          this.defaultBrowser = this.readDefaultBrowser()
          this.refresh()
        }
        return
      }
      case 'googleSignInOptions': {
        const contents = tabs.contents
        if (!contents || !isGooglePasskeyPage(contents.mainFrame.url)) return false
        return contents.executeJavaScriptInIsolatedWorld(151, [
          {
            code: String.raw`
          (() => {
            if (location.origin !== 'https://accounts.google.com' ||
                !/^\/v3\/signin\/challenge\/pk(?:\/|$)/.test(location.pathname)) return false
            const labels = ['Try another way', 'Другой способ', 'Іншы спосаб']
            for (const button of document.querySelectorAll('button, a, [role=button]')) {
              if (labels.includes(button.textContent.trim()) && button.getClientRects().length) {
                button.click()
                return true
              }
            }
            return false
          })()
        `,
          },
        ])
      }
      case 'pdfWebOpen':
      case 'pdfWebResume':
      case 'pdfWebAttach':
      case 'pdfWebDiscard':
      case 'pdfWebSaveCopy': {
        if (privateWindow) return
        await this.pdfWeb.ready()
        switch (command.type) {
          case 'pdfWebOpen': {
            if (this.pdfWeb.status)
              throw new Error(t('Discard the pending PDF before choosing another.'))
            const picked = await this.pdf.prepareWeb(
              window,
              () => tabs.activePDF(command.id),
              this.settings.value.chrome.language,
            )
            if (picked) {
              await this.pdfWeb.prepare(picked, command)
              context.dismissedPdfPopup = undefined
              this.openWebPDF(tabs)
            }
            break
          }
          case 'pdfWebResume':
            this.openWebPDF(tabs)
            break
          case 'pdfWebAttach': {
            const contents = tabs.contents
            const draft = this.pdfWeb.status
            const url = contents && webURL(contents.mainFrame.url)
            if (!contents || !draft || url?.origin !== new URL(draft.destination).origin) return
            if (!(await this.pdfWeb.attach(contents)) && !this.pdfWeb.status?.attached) {
              throw new Error(t('Open the file upload control in the chat and try again.'))
            }
            break
          }
          case 'pdfWebSaveCopy':
            await this.pdfWeb.saveCopy(async (name) => {
              const result = await dialog.showSaveDialog(window, {
                title: t('Save PDF for manual upload'),
                defaultPath: name,
                filters: [{ name: 'PDF', extensions: ['pdf'] }],
              })
              return result.canceled ? undefined : result.filePath
            })
            break
          case 'pdfWebDiscard':
            await this.pdfWeb.discard()
            this.pdfWebTab = undefined
            break
        }
        this.refresh()
        return
      }
      case 'pdfOpenLocal':
      case 'pdfSaveKey':
      case 'pdfRemoveKey':
      case 'pdfSend': {
        if (privateWindow) throw new Error(t('PDF is available in regular windows only.'))
        const language = this.settings.value.chrome.language
        if (command.type === 'pdfOpenLocal') return this.openPDF(context)
        if (command.type === 'pdfSaveKey') {
          await this.pdf.saveKey(command.value, language)
          this.refresh()
          return
        }
        if (command.type === 'pdfRemoveKey') {
          await this.pdf.removeKey()
          this.refresh()
          return
        }
        if (command.type === 'pdfSend')
          return this.pdf.send(
            window,
            () => tabs.activePDF(command.id),
            language,
            command.chooseCopy,
          )
        return
      }
      case 'aiSaveKey':
      case 'aiRemoveKey': {
        if (privateWindow) throw new Error(t('AI keys are managed from a regular window.'))
        const language = this.settings.value.chrome.language
        if (command.type === 'aiSaveKey')
          await this.ai.saveKey(this.settings.value.ai.provider, command.value, language)
        else await this.ai.removeKey(this.settings.value.ai.provider, language)
        this.refresh()
        return
      }
      case 'aiAsk': {
        if (privateWindow) throw new Error(t('Private pages are never sent.'))
        const language = this.settings.value.chrome.language
        const ai = this.settings.value.ai
        let page
        if (command.includePage) {
          const contents = tabs.contents
          const tab = tabs.active
          if (!contents || !tab || !webURL(contents.mainFrame.url))
            throw new Error(t('Page text is unavailable.'))
          const url = contents.mainFrame.url
          const choice = await dialog.showMessageBox(window, {
            type: 'question',
            message: t('Send page text?'),
            detail: new URL(url).origin + ' → ' + new URL(aiEndpoint(ai)).origin,
            buttons: [t('Cancel'), t('Send')],
            cancelId: 0,
            defaultId: 0,
          })
          if (
            choice.response !== 1 ||
            contents.isDestroyed() ||
            tabs.contents !== contents ||
            contents.mainFrame.url !== url ||
            this.settings.value.ai !== ai
          )
            return
          page = await extractPageContext(tab.tab.id, contents)
          if (tabs.contents !== contents || this.settings.value.ai !== ai) return
          if (!page) throw new Error(t('Page text is unavailable.'))
        }
        return this.ai.ask(ai, command.prompt, page, language)
      }
      case 'resizePdfPopup':
        context.pdfPopup?.resize(command.height)
        return
      case 'showPdfPopup':
        context.dismissedPdfPopup = undefined
        this.updatePdfPopup(context)
        return
      case 'dismissPdfPopup':
        context.dismissedPdfPopup = this.pdfWeb.status?.destination ?? tabs.activePDFLabel?.id
        this.updatePdfPopup(context)
        return
      case 'viewport':
        tabs.viewport(command.value)
        this.updatePdfPopup(context)
        break
      case 'new':
        tabs.create(command.url)
        break
      case 'select':
        tabs.select(command.id)
        break
      case 'close':
        tabs.close(command.id)
        break
      case 'duplicate':
        tabs.duplicate(command.id)
        break
      case 'restore':
        tabs.restore()
        break
      case 'pin':
        tabs.pin(command.id)
        break
      case 'mute':
        tabs.mute(command.id)
        break
      case 'reorder':
        tabs.reorder(command.id, command.target)
        break
      case 'tabMenu':
        tabs.contextMenu(command.id)
        break
      case 'move':
        if (!privateWindow) tabs.move(command.id, command.workspaceId)
        break
      case 'workspace':
        tabs.workspace(command.id)
        break
      case 'saveWorkspace':
        if (!privateWindow) {
          this.workspaces.save(command.value)
          context.change()
        }
        break
      case 'deleteWorkspace': {
        if (privateWindow) break
        const destination = this.workspaces.entries.find(({ id }) => id !== command.id)
        if (!destination || !this.workspaces.entries.some(({ id }) => id === command.id)) break
        const { response } = await dialog.showMessageBox(window, {
          type: 'warning',
          buttons: [t('Cancel'), t('Delete workspace')],
          defaultId: 0,
          cancelId: 0,
          message: t('Delete this workspace?'),
          detail: t('Its tabs will move to') + ' ' + destination.name + '.',
        })
        if (
          response === 1 &&
          !window.isDestroyed() &&
          this.workspaces.entries.some(({ id }) => id === destination.id)
        ) {
          this.workspaces.remove(command.id)
          tabs.removeWorkspace(command.id, destination.id)
        }
        break
      }
      case 'navigate': {
        const url = resolveAddress(
          command.value,
          this.settings.value.search,
          nativeTheme.shouldUseDarkColors,
        )
        if (!url)
          throw new Error(
            translate(
              this.settings.value.chrome.language,
              'Enter a website address using HTTP or HTTPS, or a search query.',
            ),
          )
        tabs.navigate(url)
        break
      }
      case 'back':
        if (tabs.contents?.navigationHistory.canGoBack()) tabs.contents.navigationHistory.goBack()
        break
      case 'forward':
        if (tabs.contents?.navigationHistory.canGoForward())
          tabs.contents.navigationHistory.goForward()
        break
      case 'reload':
        tabs.reload()
        break
      case 'stop':
        tabs.contents?.stop()
        break
      case 'find':
        tabs.find(command.value, command.direction)
        break
      case 'closeFind':
        tabs.closeFind()
        break
      case 'focusPage':
        tabs.contents?.focus()
        break
      case 'zoom':
        tabs.zoom(command.delta)
        break
      case 'private':
        this.open(true)
        break
      case 'fullscreen':
        window.setFullScreen(!window.isFullScreen())
        break
      case 'bookmark': {
        const tab = tabs.active?.tab
        if (!privateWindow && tab && webURL(tab.url)) {
          this.bookmarks.toggle(tab.url, tab.title)
          context.change()
        }
        break
      }
      case 'addBookmark':
        if (!privateWindow) {
          this.bookmarks.add(command.url, command.title)
          context.change()
        }
        break
      case 'removeBookmark':
        if (!privateWindow) {
          this.bookmarks.remove(command.id)
          context.change()
        }
        break
      case 'clearHistory':
        if (!privateWindow) {
          this.history.clear()
          context.change()
        }
        break
      case 'clearSiteData':
        await context.partition.clearStorageData()
        await context.partition.clearCache()
        context.permissions.clear()
        break
      case 'cancelDownload':
        downloads.cancel(command.id)
        break
      case 'pauseDownload':
        downloads.pause(command.id)
        break
      case 'revealDownload':
        downloads.reveal(command.id)
        break
      case 'settings':
        if (command.value.permissionPrompts === false) {
          for (const browser of this.windows.values()) browser.permissions.clear()
        }
        this.settings.patch(command.value)
        if (context.openedForSetup && command.value.setupComplete === true) {
          context.openedForSetup = false
          const { width, height } = screen.getDisplayMatching(window.getBounds()).workAreaSize
          window.setMinimumSize(720, 480)
          window.setSize(Math.min(width, 1220), Math.min(height, 820))
          window.center()
        }
        this.refresh()
        break
      case 'resetSettings':
        this.settings.reset()
        for (const browser of this.windows.values()) {
          void this.network.configure(browser.partition, this.settings.value.network)
        }
        this.refresh()
        break
      case 'saveNetwork': {
        if (privateWindow) return { configured: false }
        this.settings.patch({ network: command.value })
        const results = await Promise.all(
          [...this.windows.values()].map(({ partition }) =>
            this.network.configure(partition, command.value),
          ),
        )
        this.refresh()
        return { configured: results.every(Boolean) }
      }
      case 'openWireGuard':
        if (!(await openWireGuard()))
          throw new Error(t('Could not open WireGuard. Install the official app first.'))
        break
      case 'listCards':
      case 'saveCard':
      case 'deleteCard':
      case 'revealCard': {
        if (privateWindow) throw new Error(t('Cards are unavailable in private windows.'))
        if (command.type === 'revealCard' && !window.isFocused())
          throw new Error(t('Card storage is unavailable.'))
        try {
          if (!this.cards) {
            const { CardVault } = await import('./cards')
            this.cards ??= new CardVault(join(app.getPath('userData'), 'cards-v1.vault'))
          }
          if (command.type === 'saveCard') return await this.cards.run('add', command.value)
          if (command.type === 'deleteCard') return await this.cards.run('remove', command.id)
          if (command.type === 'revealCard') {
            await this.verifyTouchID(t('Unlock your saved card'))
            return await this.cards.run('reveal', command.id)
          }
          return await this.cards.run('list')
        } catch {
          throw new Error(t('Card storage is unavailable.'))
        }
      }
      case 'importBookmarks': {
        if (privateWindow) return { imported: 0 }
        const { chooseBookmarks } = await import('./bookmark-files')
        const records = await chooseBookmarks(window, this.settings.value.chrome.language)
        if (!records || window.isDestroyed()) return undefined
        const imported = this.bookmarks.import(records)
        context.change()
        return { imported }
      }
      case 'exportProfile':
      case 'importProfile': {
        if (privateWindow)
          throw new Error(t('Profile transfer is available in regular windows only.'))
        const { chooseProfile, exportProfile } = await import('./profile-files')
        const { createProfile, profileSettingsPatch } = await import('../shared/profile-files')
        const language = this.settings.value.chrome.language
        if (command.type === 'exportProfile') {
          return exportProfile(
            window,
            createProfile(this.settings.value, this.bookmarks.entries, this.workspaces.entries),
            language,
          )
        }
        if (command.type !== 'importProfile') return
        const profile = await chooseProfile(window, language)
        if (!profile || window.isDestroyed()) return { status: 'cancelled' }
        this.settings.patch(
          profileSettingsPatch(profile, this.settings.value, command.restoreLayout),
        )
        const bookmarks = this.bookmarks.import(
          profile.bookmarks.map(({ url, title }) => ({ url: new URL(url).href, title })),
        )
        const workspaces = this.workspaces.import(profile.workspaces)
        this.refresh()
        return { status: 'imported', bookmarks, workspaces }
      }
      case 'exportBookmarks': {
        if (privateWindow) break
        const { saveBookmarks } = await import('./bookmark-files')
        await saveBookmarks(window, this.bookmarks.entries, this.settings.value.chrome.language)
        break
      }
      case 'saveTheme': {
        const settings = this.settings.value
        const { name } = command
        const exists = settings.appearances.some((theme) => theme.name === name)
        const saved = { name, value: appearanceOf(settings) }
        if (!exists) {
          if (settings.appearances.length >= maxSavedThemes)
            throw new Error(t('Your theme library is full.'))
          if (settings.appearances.some((theme) => themeNameKey(theme.name) === themeNameKey(name)))
            throw new Error(t('A theme with this name already exists.'))
        }
        this.settings.patch({
          appearances: exists
            ? settings.appearances.map((theme) => (theme.name === name ? saved : theme))
            : [...settings.appearances, saved],
        })
        this.refresh()
        return { name }
      }
      case 'applySavedTheme':
      case 'exportSavedTheme':
      case 'removeSavedTheme':
      case 'renameSavedTheme': {
        const settings = this.settings.value
        const { name } = command
        const saved = settings.appearances.find((theme) => theme.name === name)
        if (!saved) throw new Error(t('This saved theme could not be found.'))
        if (command.type === 'exportSavedTheme')
          return this.theme.export(window, saved, settings.chrome.language)

        if (command.type === 'applySavedTheme') {
          this.settings.patch({ ...appearancePatch(saved.value, settings), zen: false })
        } else if (command.type === 'removeSavedTheme') {
          this.settings.patch({
            appearances: settings.appearances.filter((theme) => theme !== saved),
          })
        } else if (command.type === 'renameSavedTheme') {
          const { nextName } = command
          const duplicate = settings.appearances.some(
            (theme) => theme !== saved && themeNameKey(theme.name) === themeNameKey(nextName),
          )
          if (duplicate) throw new Error(t('A theme with this name already exists.'))
          this.settings.patch({
            appearances: settings.appearances.map((theme) =>
              theme === saved ? { ...theme, name: nextName } : theme,
            ),
          })
          this.refresh()
          return { name: nextName }
        }
        this.refresh()
        return { name }
      }
      case 'exportTheme': {
        const settings = this.settings.value
        return this.theme.export(
          window,
          { name: t('Current theme'), value: appearanceOf(settings) },
          settings.chrome.language,
        )
      }
      case 'importTheme': {
        if (this.settings.value.appearances.length >= maxSavedThemes)
          throw new Error(t('Your theme library is full.'))
        const imported = await this.theme.import(window, this.settings.value.chrome.language)
        if (!imported || window.isDestroyed())
          return { status: 'cancelled' } satisfies ThemeImportResult
        const settings = this.settings.value
        if (settings.appearances.length >= maxSavedThemes)
          throw new Error(t('Your theme library is full.'))
        const { file, cssOmitted } = imported
        const name = availableThemeName(
          imported.name,
          settings.appearances.map((theme) => theme.name),
        )
        const value =
          file.version === 1 ? { ...appearanceOf(settings), theme: file.theme } : file.appearance
        this.settings.patch({
          ...appearancePatch(value, settings),
          appearances: [...settings.appearances, { name, value }],
        })
        this.refresh()
        return { status: 'imported', name, cssOmitted } satisfies ThemeImportResult
      }
      case 'listLogins':
      case 'saveLogin':
      case 'revealLogin':
      case 'copyLogin':
      case 'removeLogin':
      case 'importLogins':
      case 'exportLogins': {
        if (privateWindow) throw new Error(t('Passwords are unavailable in private windows.'))
        if (
          command.type === 'revealLogin' ||
          command.type === 'copyLogin' ||
          command.type === 'exportLogins'
        )
          await this.verifyTouchID(t('Unlock your saved password'))
        const vault = await this.passwordVault()
        return vault.run(command, window, this.settings.value.chrome.language)
      }
      case 'diagnostics':
        return MemoryManager.diagnostics(tabs, this.startupMs)
    }
  }
}
