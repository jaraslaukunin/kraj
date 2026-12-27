import { randomUUID } from 'node:crypto'
import {
  webURL,
  type Entry,
  type Settings,
  type Workspace,
  defaultSettings,
  initialWorkspace,
} from '../shared/model'
import type { Storage } from './storage'

export class HistoryManager {
  constructor(private store: Storage) {}
  get entries() {
    return this.store.data.history
  }
  visit(url: string, title: string) {
    if (!webURL(url)) return
    this.store.data.history = [
      { id: randomUUID(), url, title: title.slice(0, 512), at: Date.now() },
      ...this.entries.filter((entry) => entry.url !== url),
    ].slice(0, 1500)
    this.store.schedule()
  }
  title(url: string, title: string) {
    const entry = this.entries.find((item) => item.url === url)
    if (entry && entry.title !== title) {
      this.store.data.history = this.entries.map((item) =>
        item === entry ? { ...entry, title: title.slice(0, 512) } : item,
      )
      this.store.schedule()
    }
  }
  clear() {
    this.store.data.history = []
    this.store.schedule()
  }
}

export class BookmarkManager {
  constructor(private store: Storage) {}
  get entries() {
    return this.store.data.bookmarks
  }
  add(url: string, title: string) {
    if (this.entries.some((entry) => entry.url === url)) return
    const entry: Entry = { id: randomUUID(), url, title: title.slice(0, 512), at: Date.now() }
    this.store.data.bookmarks = [entry, ...this.entries].slice(0, 2000)
    this.store.schedule()
  }
  import(records: Pick<Entry, 'title' | 'url'>[]) {
    const seen = new Set(this.entries.map(({ url }) => url))
    const added = []
    const at = Date.now()
    for (const record of records) {
      if (seen.size >= 2000) break
      if (seen.has(record.url)) continue
      seen.add(record.url)
      added.push({ ...record, id: randomUUID(), at })
    }
    if (added.length) {
      this.store.data.bookmarks = [...this.entries, ...added]
      this.store.schedule()
    }
    return added.length
  }
  remove(id: string) {
    this.store.data.bookmarks = this.entries.filter((entry) => entry.id !== id)
    this.store.schedule()
  }
  toggle(url: string, title: string) {
    const entry = this.entries.find((item) => item.url === url)
    if (entry) this.remove(entry.id)
    else this.add(url, title)
  }
}

export class SettingsManager {
  constructor(private store: Storage) {}
  get value() {
    return this.store.data.settings
  }
  patch(patch: Partial<Settings>) {
    this.store.data.settings = { ...this.value, ...patch }
    this.store.schedule()
  }
  reset() {
    this.store.data.settings = structuredClone(defaultSettings)
    this.store.schedule()
  }
}

export class WorkspaceManager {
  constructor(private store: Storage) {}
  get entries() {
    return this.store.data.workspaces
  }
  static privateWorkspace = {
    ...initialWorkspace,
    id: 'private',
    name: 'Private',
    color: '#596180',
  }

  save({ id, ...fields }: Omit<Workspace, 'id'> & { id?: string }) {
    if (id) {
      const entry = this.entries.find((item) => item.id === id)
      if (!entry) return
      this.store.data.workspaces = this.entries.map((item) =>
        item === entry ? { id, ...fields } : item,
      )
    } else {
      if (this.entries.length >= 100) throw new Error('You can create up to 100 workspaces.')
      this.store.data.workspaces = [...this.entries, { id: randomUUID(), ...fields }]
    }
    this.store.schedule()
  }
  import(records: Omit<Workspace, 'id'>[]) {
    const key = (name: string) => name.normalize('NFC').toLowerCase()
    const names = new Set(this.entries.map(({ name }) => key(name)))
    const added: Workspace[] = []
    for (const workspace of records) {
      if (this.entries.length + added.length >= 100) break
      const name = key(workspace.name)
      if (names.has(name)) continue
      names.add(name)
      added.push({ ...workspace, id: randomUUID() })
    }
    if (added.length) {
      this.store.data.workspaces = [...this.entries, ...added]
      this.store.schedule()
    }
    return added.length
  }
  remove(id: string) {
    if (this.entries.length <= 1) return
    this.store.data.workspaces = this.entries.filter((item) => item.id !== id)
    this.store.schedule()
  }
}
