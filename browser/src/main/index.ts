import { app, Menu } from 'electron'
import { registerChromeScheme } from './chrome'
import { WindowManager } from './windows'
import { isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { statSync } from 'node:fs'
import { webURL } from '../shared/model'

app.setName('Kraj')
if (process.platform === 'win32') app.setAppUserModelId('dev.kraj.browser')
registerChromeScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let windows: WindowManager | undefined
  const pendingURLs: string[] = []
  const openURL = (value: string) => {
    const url = webURL(value)
    if (!url) return
    if (windows) windows.openExternalURL(url.href)
    else pendingURLs.push(url.href)
  }
  const pendingFiles: string[] = []
  const openFile = (value: string) => {
    try {
      const file = value.startsWith('file:') ? fileURLToPath(value) : value
      if (!isAbsolute(file) || !/\.(?:html?|pdf)$/i.test(file) || !statSync(file).isFile())
        return false
      if (windows) windows.openExternalFile(file)
      else pendingFiles.push(file)
      return true
    } catch {
      return false
    }
  }
  app.on('open-file', (event, file) => {
    event.preventDefault()
    openFile(file)
  })
  app.on('open-url', (event, url) => {
    event.preventDefault()
    openURL(url)
  })
  app.on('second-instance', (_event, argv) => {
    let handled = false
    for (const arg of argv.slice(1)) {
      if (webURL(arg)) {
        openURL(arg)
        handled = true
      } else if (openFile(arg)) handled = true
    }
    if (!handled) windows?.open()
  })
  app.on('activate', () => windows?.open())
  app.on('before-quit', () => windows?.flush())
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
        {
          label: 'File',
          submenu: [
            {
              label: 'Open PDF…',
              accelerator: 'CmdOrCtrl+O',
              click: () => void windows?.openPDFDialog(),
            },
          ],
        },
        { role: 'editMenu' },
        {
          role: 'window',
          submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }],
        },
      ]),
    )
    windows = new WindowManager()
    windows.open()
    for (const arg of process.argv.slice(1)) {
      if (webURL(arg)) openURL(arg)
      else openFile(arg)
    }
    for (const file of pendingFiles.splice(0)) openFile(file)
    for (const url of pendingURLs.splice(0)) openURL(url)
  })
}
