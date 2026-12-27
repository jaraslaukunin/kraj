import {
  app,
  dialog,
  shell,
  type BrowserWindow,
  type DownloadItem,
  type Session,
  type WebContents,
} from 'electron'
import { randomUUID } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { existsSync, linkSync, mkdtempSync, renameSync, rmSync, unlinkSync } from 'node:fs'
import { webURL, type Download } from '../shared/model'

type Task = { state: Download; item?: DownloadItem; contentsId: number; path?: string }

export class DownloadManager {
  private tasks = new Map<string, Task>()

  constructor(
    private session: Session,
    private window: BrowserWindow,
    private ask: () => boolean,
    private owns: (contents: WebContents) => boolean,
    private changed: () => void,
  ) {
    session.on('will-download', this.accept)
  }

  get entries() {
    return Array.from(this.tasks.values(), ({ state }) => ({ ...state })).reverse()
  }
  busy(contentsId: number) {
    return Array.from(this.tasks.values()).some(
      (task) => task.contentsId === contentsId && task.item,
    )
  }
  cancel(id: string) {
    this.tasks.get(id)?.item?.cancel()
  }
  pause(id: string) {
    const task = this.tasks.get(id)
    if (!task?.item) return
    if (task.state.resumable) task.item.resume()
    else if (task.state.status === 'progressing') task.item.pause()
    this.update(task)
  }
  reveal(id: string) {
    const task = this.tasks.get(id)
    if (task?.state.status === 'completed' && task.path) shell.showItemInFolder(task.path)
  }
  dispose() {
    this.session.removeListener('will-download', this.accept)
    for (const task of this.tasks.values()) task.item?.cancel()
  }

  private accept = (event: Electron.Event, item: DownloadItem, contents: WebContents) => {
    if (!contents || !this.owns(contents)) {
      event.preventDefault()
      return
    }
    const source = item.getURL()
    if (!webURL(source) && !/^blob:https?:\/\//i.test(source)) {
      event.preventDefault()
      return
    }
    const id = randomUUID()
    const filename = basename(item.getFilename().replaceAll('\\', '/'))
      .replace(/[\x00-\x1f\x7f]/g, '')
      .slice(0, 180)
    const name = filename && filename !== '.' && filename !== '..' ? filename : 'download'
    const directory = app.getPath('downloads')
    let staging: string | undefined
    let finalPath: string
    let replaceExisting = false
    try {
      if (this.ask()) {
        const chosen = dialog.showSaveDialogSync(this.window, {
          defaultPath: join(directory, name),
        })
        if (!chosen || this.window.isDestroyed()) {
          event.preventDefault()
          return
        }
        finalPath = chosen
        replaceExisting = existsSync(chosen)
      } else {
        staging = mkdtempSync(join(directory, 'Kraj-'))
        finalPath = join(staging, name)
      }
      staging ??= mkdtempSync(join(dirname(finalPath), 'Kraj-'))
      item.setSavePath(join(staging, basename(finalPath) + '.krdownload'))
    } catch (error) {
      if (staging) removeStaging(staging)
      console.error('Unable to prepare download:', error)
      event.preventDefault()
      return
    }
    const task: Task = {
      state: {
        id,
        name: basename(finalPath),
        received: 0,
        total: item.getTotalBytes(),
        status: 'progressing',
        active: true,
        resumable: false,
      },
      item,
      contentsId: contents.id,
    }
    this.tasks.set(id, task)
    item.on('updated', (_event, state) => this.update(task, state))
    item.once('done', (_event, state) => {
      task.path = item.getSavePath()
      task.state.received = item.getReceivedBytes()
      task.state.total = item.getTotalBytes()
      task.state.status = state
      if (state === 'completed') {
        try {
          if (replaceExisting) renameSync(task.path, finalPath)
          else {
            linkSync(task.path, finalPath)
            try {
              unlinkSync(task.path)
            } catch (error) {
              console.error('Unable to remove temporary download:', error)
            }
          }
          task.path = finalPath
        } catch (error) {
          console.error('Unable to finalize download:', error)
          task.state.status = 'interrupted'
        }
      }
      if (task.state.status === 'cancelled' || state === 'interrupted') removeStaging(staging)
      if (task.state.status === 'completed' && staging !== dirname(finalPath))
        removeStaging(staging)
      task.state.active = false
      task.state.resumable = false
      task.item = undefined
      if (this.tasks.size > 200) {
        const oldest = Array.from(this.tasks.values()).find((entry) => !entry.item)
        if (oldest) this.tasks.delete(oldest.state.id)
      }
      this.changed()
    })
    this.changed()
  }

  private update(task: Task, state: 'progressing' | 'interrupted' = 'progressing') {
    if (!task.item) return
    task.state.received = task.item.getReceivedBytes()
    task.state.total = task.item.getTotalBytes()
    task.state.status = task.item.isPaused() ? 'paused' : state
    task.state.resumable = task.state.status !== 'progressing' && task.item.canResume()
    this.changed()
  }
}

function removeStaging(directory: string) {
  try {
    rmSync(directory, { recursive: true, force: true })
  } catch (error) {
    console.error('Unable to clean download staging:', error)
  }
}
