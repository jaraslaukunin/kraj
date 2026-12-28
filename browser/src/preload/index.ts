import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { BrowserAPI } from '../shared/ipc'
import { channels } from '../shared/channels'

function subscribe<T extends unknown[]>(channel: string, listener: (...args: T) => void) {
  const wrapper = (_event: IpcRendererEvent, ...args: T) => listener(...args)
  ipcRenderer.on(channel, wrapper)
  return () => {
    ipcRenderer.removeListener(channel, wrapper)
  }
}

const browser: BrowserAPI = {
  sync: () => ipcRenderer.invoke(channels.sync),
  snapshot: () => ipcRenderer.invoke(channels.snapshot),
  run: (command) => ipcRenderer.invoke(channels.command, command),
  onSnapshot: (listener) => subscribe(channels.state, listener),
  onShortcut: (listener) => subscribe(channels.shortcut, listener),
  pdfPopup: () => ipcRenderer.invoke(channels.pdfPopup),
  onPdfPopup: (listener) => subscribe(channels.pdfPopupState, listener),
  onFind: (listener) => subscribe(channels.find, listener),
}
contextBridge.exposeInMainWorld('browser', browser)
