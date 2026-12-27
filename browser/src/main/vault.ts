import { app, clipboard, dialog, safeStorage, type BrowserWindow } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { access, open } from 'node:fs/promises'
import { z } from 'zod'
import type { Language } from '../shared/appearance'
import type { VaultCommand } from '../shared/ipc'
import { translate } from '../shared/text'
import {
  loginFieldsSchema,
  loginIdSchema,
  type LoginFields,
  type SavedLogin,
  type VaultImportResult,
} from '../shared/vault'
import { maxLogins } from '../shared/vault-limits'
import { atomicWriteFile, atomicWriteText } from './storage'
import {
  exportPasswordCsv,
  importPasswordCsv,
  maxPasswordCsvBytes,
  PasswordCsvError,
} from './vault-csv'

const maxVaultBytes = 16 * 1024 * 1024
const csvFilters = (language: Language) => [
  { name: translate(language, 'Password CSV'), extensions: ['csv'] },
]
const vaultSchema = z.strictObject({
  version: z.literal(1),
  logins: z.array(loginFieldsSchema.extend({ id: loginIdSchema })).max(maxLogins),
})

class VaultError extends Error {}

async function readFileBounded(path: string, limit: number) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile()) throw new Error('Expected a regular file.')
    if (stat.size > limit) return null

    const chunks: Buffer[] = []
    let size = 0
    while (size <= limit) {
      const buffer = Buffer.allocUnsafe(Math.min(64 * 1024, limit + 1 - size))
      const { bytesRead } = await file.read(buffer, 0, buffer.length, size)
      if (!bytesRead) break
      chunks.push(buffer.subarray(0, bytesRead))
      size += bytesRead
    }
    return size > limit ? null : Buffer.concat(chunks, size)
  } finally {
    await file.close()
  }
}

function loginKey({ url, username }: LoginFields) {
  return JSON.stringify([new URL(url).origin, username])
}

function digest(text: string) {
  return createHash('sha256').update(text).digest('base64')
}

export class Vault {
  private work: Promise<unknown> = Promise.resolve()
  private clipboardTimer?: ReturnType<typeof setTimeout>
  private clipboardDigest?: string

  constructor(private readonly file: string) {
    app.once('will-quit', () => void this.clearCopiedPassword())
  }

  private async clearCopiedPassword() {
    clearTimeout(this.clipboardTimer)
    const copied = this.clipboardDigest
    if (!copied) return
    try {
      const current = digest(await clipboard.readText())
      if (current === copied && this.clipboardDigest === copied) await clipboard.clear()
    } catch {
      // The OS may deny access to the clipboard. Never change it blindly.
    } finally {
      if (this.clipboardDigest === copied) this.clipboardDigest = undefined
    }
  }

  private async copyPassword(password: string) {
    clearTimeout(this.clipboardTimer)
    await clipboard.writeText(password)
    this.clipboardDigest = digest(password)
    this.clipboardTimer = setTimeout(() => void this.clearCopiedPassword(), 45_000)
    this.clipboardTimer.unref()
  }

  private queue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.work.then(task)
    this.work = result.catch(() => {})
    return result
  }

  private async ensureProtected() {
    // The async Linux API does not expose whether it selected a fallback provider.
    // The browser targets macOS Keychain and Windows DPAPI for password storage.
    if (process.platform !== 'darwin' && process.platform !== 'win32')
      throw new VaultError('Secure password storage is unavailable.')
    let ready = false
    try {
      ready = await safeStorage.isAsyncEncryptionAvailable()
    } catch {
      // Do not surface platform internals or key-store errors in IPC or logs.
    }
    if (!ready) throw new VaultError('Secure password storage is unavailable.')
  }

  private async read(): Promise<SavedLogin[]> {
    await this.ensureProtected()
    let bytes
    try {
      bytes = await readFileBounded(this.file, maxVaultBytes + 4096)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw new VaultError('The password vault could not be opened.')
    }
    if (!bytes) throw new VaultError('The password vault could not be opened.')
    let logins
    let rotate
    try {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(bytes)
      logins = vaultSchema.parse(JSON.parse(result)).logins
      rotate = shouldReEncrypt
    } catch {
      throw new VaultError('The password vault could not be opened.')
    }
    if (rotate) await this.write(logins)
    return logins
  }

  private async write(logins: SavedLogin[]) {
    const text = JSON.stringify({ version: 1, logins })
    if (Buffer.byteLength(text) > maxVaultBytes)
      throw new VaultError('Your password vault is full.')
    try {
      const encrypted = await safeStorage.encryptStringAsync(text)
      if (!encrypted.byteLength) throw new Error('Empty encrypted data.')
      atomicWriteFile(this.file, encrypted)
    } catch {
      throw new VaultError('The password vault could not be saved.')
    }
  }

  async websiteAccounts(origin: string) {
    try {
      await access(this.file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    return this.queue(async () =>
      (await this.read())
        .filter((entry) => new URL(entry.url).origin === origin)
        .map(({ id, username }) => ({ id, username })),
    )
  }

  async websiteLogin(origin: string, id: string) {
    return this.queue(async () => {
      const current = (await this.read()).find(
        (entry) => entry.id === id && new URL(entry.url).origin === origin,
      )
      return current && { username: current.username, password: current.password }
    })
  }

  private async import(window: BrowserWindow, language: Language): Promise<VaultImportResult> {
    await this.ensureProtected()
    if (window.isDestroyed()) return { status: 'cancelled' }
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      filters: csvFilters(language),
      properties: ['openFile'],
    })
    if (canceled || !filePaths[0] || window.isDestroyed()) return { status: 'cancelled' }

    let text
    try {
      const file = await readFileBounded(filePaths[0], maxPasswordCsvBytes)
      text = file && new TextDecoder('utf-8', { fatal: true }).decode(file)
    } catch {
      throw new VaultError('The password CSV could not be read.')
    }
    if (text === null) throw new PasswordCsvError('size')
    const imported = importPasswordCsv(text)

    return this.queue(async () => {
      if (window.isDestroyed()) return { status: 'cancelled' }
      const logins = await this.read()
      if (window.isDestroyed()) return { status: 'cancelled' }
      const keys = new Set(logins.map(loginKey))
      let added = 0
      let skipped = imported.skipped
      for (const login of imported.logins) {
        const key = loginKey(login)
        if (keys.has(key) || logins.length >= maxLogins) {
          skipped++
          continue
        }
        keys.add(key)
        logins.push({ ...login, id: randomUUID() })
        added++
      }
      if (added) await this.write(logins)
      return { status: 'imported', added, skipped }
    })
  }

  private async export(window: BrowserWindow, language: Language) {
    await this.ensureProtected()
    if (window.isDestroyed()) return { exported: false }
    const t = (text: string) => translate(language, text)
    const warning = await dialog.showMessageBox(window, {
      type: 'warning',
      message: t('Export passwords as readable text?'),
      detail: t(
        'Anyone who can open the CSV can read the passwords. Delete it after transferring your logins and avoid opening it in a spreadsheet.',
      ),
      buttons: [t('Cancel'), t('Export CSV')],
      defaultId: 0,
      cancelId: 0,
    })
    if (warning.response !== 1 || window.isDestroyed()) return { exported: false }
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      filters: csvFilters(language),
      defaultPath: 'kraj-passwords.csv',
    })
    if (canceled || !filePath || window.isDestroyed()) return { exported: false }

    return this.queue(async () => {
      const logins = await this.read()
      if (window.isDestroyed()) return { exported: false }
      try {
        atomicWriteText(filePath, exportPasswordCsv(logins))
      } catch {
        throw new VaultError('The password CSV could not be saved.')
      }
      return { exported: true }
    })
  }

  async run(command: VaultCommand, window: BrowserWindow, language: Language) {
    try {
      if (command.type === 'importLogins') return await this.import(window, language)
      if (command.type === 'exportLogins') return await this.export(window, language)

      return await this.queue(async () => {
        if (window.isDestroyed()) throw new VaultError('The password vault could not be opened.')
        const logins = await this.read()
        if (window.isDestroyed()) throw new VaultError('The password vault could not be opened.')
        if (command.type === 'listLogins')
          return logins.map(({ id, url, username }) => ({ id, url, username }))

        if (command.type === 'saveLogin') {
          const index = logins.findIndex(({ id }) => id === command.id)
          if (command.id && index === -1) throw new VaultError('This login could not be found.')
          if (!command.id && logins.length >= maxLogins)
            throw new VaultError('Your password vault is full.')
          const { username, url: input, password = logins[index]?.password } = command.value
          if (!password) throw new VaultError('The password vault could not be saved.')
          const login = {
            id: command.id ?? randomUUID(),
            url: new URL(input).href,
            username,
            password,
          }
          if (logins.some((entry) => entry.id !== login.id && loginKey(entry) === loginKey(login)))
            throw new VaultError('A login for this site and username already exists.')
          if (index < 0) logins.push(login)
          else logins[index] = login
          await this.write(logins)
          return { id: login.id }
        }

        if (!('id' in command)) throw new VaultError('The password vault could not be opened.')
        const index = logins.findIndex(({ id }) => id === command.id)
        if (index === -1) throw new VaultError('This login could not be found.')
        if (command.type === 'removeLogin') {
          logins.splice(index, 1)
          await this.write(logins)
          return { removed: true }
        }
        if (!window.isFocused()) throw new VaultError('Focus Kraj to reveal or copy a password.')
        const { password } = logins[index]
        if (command.type === 'copyLogin') {
          await this.copyPassword(password)
          return { copied: true }
        }
        return { password }
      })
    } catch (error) {
      const message =
        error instanceof VaultError || error instanceof PasswordCsvError
          ? error.message
          : 'The password vault could not be opened.'
      throw new Error(translate(language, message))
    }
  }
}
