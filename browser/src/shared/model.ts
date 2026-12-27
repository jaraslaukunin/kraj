import type { PendingPdf } from './pdf-web'
import { defaultNetwork } from './network'
import { defaultAISettings } from './ai'
import type { z } from 'zod'
import { defaultAppIcon } from './app-icon'
import { defaultChrome } from './appearance'
import type {
  databaseSchema,
  entrySchema,
  sessionSchema,
  settingsSchema,
  tabSchema,
  themeSchema,
  workspaceSchema,
} from './schema'

export const maxAddressLength = 16384

export function webURL(value: string): URL | undefined {
  try {
    const url = new URL(value)
    if (
      url.href.length <= maxAddressLength &&
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url
  } catch {
    return undefined
  }
}

export const engines = {
  DuckDuckGo: 'https://duckduckgo.com/?q=',
  Google: 'https://www.google.com/search?q=',
  Bing: 'https://www.bing.com/search?q=',
  Brave: 'https://search.brave.com/search?q=',
} as const
export const layouts = ['horizontal', 'vertical-left', 'vertical-right', 'hybrid'] as const
export const workspaceIcons = ['circle', 'briefcase', 'book', 'code', 'leaf'] as const
export const defaultSettings: Settings = {
  appIcon: defaultAppIcon,
  network: defaultNetwork,
  ai: defaultAISettings,
  chrome: defaultChrome,
  profileName: '',
  setupComplete: false,
  appearances: [],
  theme: {
    mode: 'system',
    accent: '#4962ac',
    background: '',
    gradient: false,
    transparency: false,
    radius: 14,
    fontSize: 13,
    animation: true,
    css: '',
  },
  layout: 'vertical-left',
  addressPosition: 'top',
  sidebarWidth: 232,
  sidebarCollapsed: false,
  compact: false,
  zen: false,
  tabHeight: 34,
  search: 'DuckDuckGo',
  restore: true,
  unloadMinutes: 20,
  liveTabTarget: 4,
  backgroundTabs: true,
  greeting: 'Where to?',
  recent: true,
  askDownloads: true,
  permissionPrompts: true,
  showQuickLinks: true,
  bookmarksBar: true,
  touchIdVault: false,
}

export const initialWorkspace: Workspace = {
  id: 'personal',
  name: 'Personal',
  color: '#a6452f',
  icon: 'circle',
}
export const defaultDatabase = (): Database => ({
  version: 1,
  settings: structuredClone(defaultSettings),
  workspaces: [{ ...initialWorkspace }],
  session: { tabs: [], active: {}, workspaceId: initialWorkspace.id },
  bookmarks: [],
  history: [],
})

export type Settings = z.infer<typeof settingsSchema>
export type Theme = z.infer<typeof themeSchema>
export type Workspace = z.infer<typeof workspaceSchema>
export type Tab = z.infer<typeof tabSchema>
export type BrowserSession = z.infer<typeof sessionSchema>
export type Entry = z.infer<typeof entrySchema>
export type Database = z.infer<typeof databaseSchema>
export type PdfDocument = { id: string; name: string; kind: 'local' | 'web' }
export type TabState = Tab & {
  loading: boolean
  ready: boolean
  audible: boolean
  sleeping: boolean
  canBack: boolean
  canForward: boolean
  favicon?: string
  error?: string
  errorCode?: string
  pdf?: PdfDocument
}
export type Download = {
  id: string
  name: string
  received: number
  active: boolean
  resumable: boolean
  total: number
  status: 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted'
}
export type Snapshot = {
  tabs: TabState[]
  activeId: string
  workspaceId: string
  workspaces: Workspace[]
  private: boolean
  settings: Settings
  bookmarks: Entry[]
  history: Entry[]
  downloads: Download[]
  fullscreen: boolean
  pendingPdf?: PendingPdf
  defaultBrowser?: boolean
  platform: string
  closedCount: number
  pdfAIConfigured?: boolean
  aiConfigured?: boolean
}
export type Diagnostics = {
  processes: { pid: number; type: string; memory: number; cpu: number }[]
  tabs: number
  live: number
  sleeping: number
  startupMs: number
}
