import { app, Menu } from 'electron'
import { registerChromeScheme } from './chrome'
import { WindowManager } from './windows'

app.setName('Kraj')
if (process.platform === 'win32') app.setAppUserModelId('dev.kraj.browser')
registerChromeScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let windows: WindowManager | undefined
  app.on('second-instance', () => windows?.open())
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
  })
}
