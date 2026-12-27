/// <reference types="vite/client" />

import type { BrowserAPI } from '../../shared/ipc'
declare global {
  const __KRAJ_VERSION__: string
  interface Window {
    browser: BrowserAPI
  }
}
