import { session } from 'electron'
import { randomUUID } from 'node:crypto'
import type { Storage } from './storage'
import type { BrowserSession, Workspace } from '../shared/model'

export class SessionManager {
  constructor(private store: Storage) {}

  partition(privateWindow: boolean) {
    return session.fromPartition(privateWindow ? 'private-' + randomUUID() : 'persist:kraj-web', {
      cache: !privateWindow,
    })
  }
  restore(workspaces: Workspace[], privateWindow: boolean): BrowserSession {
    if (!privateWindow && this.store.data.settings.restore)
      return structuredClone(this.store.data.session)
    return { tabs: [], workspaceId: workspaces[0].id, active: {} }
  }
  save(value: BrowserSession, privateWindow: boolean) {
    if (privateWindow) return
    this.store.data.session = value
    this.store.schedule()
  }
}
