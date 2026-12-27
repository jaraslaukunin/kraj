import type { WebContents } from 'electron'
import { webURL } from '../shared/model'

export class NavigationManager {
  configure(contents: WebContents, open: (url: string, background: boolean) => void) {
    contents.on('will-frame-navigate', (event) => {
      if (event.isMainFrame && !webURL(event.url)) event.preventDefault()
      if (/^(kraj|kraj-pdf|file|devtools|chrome|chrome-extension):/i.test(event.url))
        event.preventDefault()
    })
    contents.on('will-redirect', (event, url) => {
      if (!webURL(url)) event.preventDefault()
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
    let lastPopup = -Infinity
    contents.setWindowOpenHandler(({ url, disposition, postBody }) => {
      const target = webURL(url)
      const now = performance.now()
      if (target && !postBody && now - lastPopup > 750) {
        lastPopup = now
        queueMicrotask(() => open(target.href, disposition === 'background-tab'))
      }
      return { action: 'deny' }
    })
  }
}
