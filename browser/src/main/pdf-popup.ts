import {
  WebContentsView,
  type BrowserWindow,
  type IpcMainInvokeEvent,
  type Rectangle,
} from 'electron'
import { join } from 'node:path'
import { channels } from '../shared/channels'
import type { PdfPopupState } from '../shared/pdf-web'
import { developmentURL, safePreferences, trustedURL } from './chrome'

const url = new URL(trustedURL)
url.searchParams.set('pdf-popup', '1')

export class PdfPopup {
  private view: WebContentsView
  private state: PdfPopupState | undefined
  private signature = ''
  private region?: Rectangle
  private height = 74

  constructor(private readonly window: BrowserWindow) {
    this.view = new WebContentsView({
      webPreferences: {
        ...safePreferences,
        partition: 'kraj-shell',
        preload: join(__dirname, '../preload/index.js'),
        devTools: !!developmentURL,
      },
    })
    this.view.setVisible(false)
    this.view.setBackgroundColor('#00000000')
    const contents = this.view.webContents
    contents.on('will-frame-navigate', (event) => event.preventDefault())
    contents.on('will-redirect', (event) => event.preventDefault())
    contents.on('will-attach-webview', (event) => event.preventDefault())
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    void contents.loadURL(url.href).catch((error) => {
      if (!contents.isDestroyed()) console.error(error)
    })
  }

  owns(event: IpcMainInvokeEvent) {
    return (
      event.sender === this.view.webContents &&
      event.senderFrame === event.sender.mainFrame &&
      event.senderFrame?.url === url.href
    )
  }

  snapshot() {
    if (!this.state) throw new Error('PDF popup is unavailable.')
    return this.state
  }

  update(state: PdfPopupState, region: Rectangle) {
    this.state = state
    this.region = region
    const signature = JSON.stringify(state)
    if (signature !== this.signature && this.view.webContents.getURL() === url.href) {
      this.signature = signature
      this.view.webContents.send(channels.pdfPopupState, state)
    }
    this.place()
  }

  resize(height: number) {
    this.height = height
    this.place()
  }

  private place() {
    if (!this.region) return
    const { x, y, width, height } = this.region
    const inset = 12
    const popupWidth = Math.min(360, width - inset * 2)
    const popupHeight = Math.min(this.height, height - inset * 2)
    if (popupWidth < 240 || popupHeight < 48) {
      this.view.setVisible(false)
      return
    }
    this.view.setBounds({
      x: x + width - popupWidth - inset,
      y: y + height - popupHeight - inset,
      width: popupWidth,
      height: popupHeight,
    })
    const parent = this.window.contentView
    if (parent.children.at(-1) !== this.view) parent.addChildView(this.view)
    this.view.setVisible(true)
  }

  dispose() {
    if (!this.window.isDestroyed()) this.window.contentView.removeChildView(this.view)
    if (!this.view.webContents.isDestroyed()) this.view.webContents.close()
  }
}
