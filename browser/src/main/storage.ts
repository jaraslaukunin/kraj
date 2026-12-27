import {
  mkdirSync,
  openSync,
  writeFileSync,
  fsyncSync,
  closeSync,
  renameSync,
  readFileSync,
  unlinkSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { defaultDatabase, type Database } from '../shared/model'
import { databaseSchema } from '../shared/schema'

export function atomicWrite(file: string, value: unknown) {
  atomicWriteText(file, JSON.stringify(value, null, 2) + '\n')
}

export function atomicWriteText(file: string, contents: string) {
  atomicWriteFile(file, contents)
}

export function atomicWriteFile(file: string, contents: string | Buffer) {
  const temp = file + '.' + randomUUID() + '.tmp'
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const fd = openSync(temp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, contents)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(temp, file)
  } catch (error) {
    try {
      unlinkSync(temp)
    } catch {
      /* The temporary file may already be gone. */
    }
    throw error
  }
}

export class Storage {
  readonly data: Database
  private timer?: ReturnType<typeof setTimeout>
  private dirty = false
  private writable = true

  constructor(readonly file: string) {
    try {
      this.data = databaseSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
    } catch (error) {
      this.data = defaultDatabase()
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        try {
          renameSync(file, file + '.unreadable-' + randomUUID())
        } catch {
          this.writable = false
        }
        console.error('Unable to read Kraj storage:', error)
      }
    }
  }

  schedule() {
    this.dirty = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      try {
        this.flush()
      } catch (error) {
        console.error('Unable to save Kraj storage:', error)
      }
    }, 350)
  }

  flush() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
    if (this.dirty && this.writable) {
      atomicWrite(this.file, this.data)
      this.dirty = false
    }
  }
}
