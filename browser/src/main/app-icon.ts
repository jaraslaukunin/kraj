import { app, nativeImage, type BrowserWindow, type NativeImage } from 'electron'
import { join } from 'node:path'
import type { AppIcon } from '../shared/app-icon'

const icons = new Map<AppIcon, NativeImage>()

function getIcon(icon: AppIcon) {
  const cached = icons.get(icon)
  if (cached) return cached
  const directory = app.isPackaged
    ? join(process.resourcesPath, 'app-icons')
    : join(app.getAppPath(), 'src', 'assets', 'app-icons')
  const image = nativeImage.createFromPath(join(directory, `${icon}.png`))
  if (!image.isEmpty()) {
    icons.set(icon, image)
    return image
  }
}

export function windowIcon(icon: AppIcon) {
  if (process.platform === 'win32') return getIcon(icon)
}

export function setAppIcon(icon: AppIcon, windows: Iterable<BrowserWindow> = []) {
  const dock = app.dock
  if (!dock && process.platform !== 'win32') return
  const image = getIcon(icon)
  if (!image) return
  if (dock) dock.setIcon(image)
  else for (const window of windows) window.setIcon(image)
}
