import { safeStorage, type WebContents } from 'electron'
import { readFile, unlink } from 'node:fs/promises'
import { basename } from 'node:path'
import { z } from 'zod'
import { atomicWriteFile } from './storage'
import { maxPdfBytes } from './pdf-ai'
import { pdfChatURL, pdfWebProviders, type PdfWebTarget, type PendingPdf } from '../shared/pdf-web'
import { pdfWebTargetFields, validPdfWebTarget } from '../shared/pdf-web-schema'

const storedDraft = z
  .strictObject({
    name: z.string().min(1).max(255),
    ...pdfWebTargetFields,
    data: z.base64().max(Math.ceil(maxPdfBytes / 3) * 4),
  })
  .refine(validPdfWebTarget)

export class PdfWebDraft {
  private draft?: z.infer<typeof storedDraft>
  private attached = false
  private writing = false
  private restore: Promise<void>

  constructor(private readonly file: string) {
    this.restore = this.read()
  }

  get status(): PendingPdf | undefined {
    if (this.draft) {
      const { name, provider, url } = this.draft
      const custom = url && pdfChatURL(url)
      const option = provider === 'custom' ? undefined : pdfWebProviders[provider]
      const destination = custom ? custom.href : option?.origin
      if (destination) {
        return {
          name,
          destination,
          label: (custom ? custom.host : option?.name) ?? destination,
          attached: this.attached,
        }
      }
    }
  }

  ready() {
    return this.restore
  }

  private async read() {
    try {
      const bytes = await readFile(this.file)
      const { result } = await safeStorage.decryptStringAsync(bytes)
      this.draft = storedDraft.parse(JSON.parse(result))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        console.error('Unable to read the pending PDF:', error)
    }
  }

  async prepare(file: { name: string; bytes: Buffer }, target: PdfWebTarget) {
    await this.restore
    if (this.draft || this.writing)
      throw new Error('Discard the pending PDF before choosing another.')
    this.writing = true
    try {
      if (
        !(await safeStorage.isAsyncEncryptionAvailable()) ||
        (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
      )
        throw new Error('System encryption is unavailable for the pending PDF.')
      const draft = storedDraft.parse({
        name: file.name,
        provider: target.provider,
        url: target.url,
        data: file.bytes.toString('base64'),
      })
      const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(draft))
      atomicWriteFile(this.file, encrypted)
      this.draft = draft
      this.attached = false
    } finally {
      this.writing = false
    }
  }

  async discard() {
    await this.restore
    if (this.writing) return
    this.writing = true
    try {
      await unlink(this.file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error
      })
      this.draft = undefined
      this.attached = false
    } finally {
      this.writing = false
    }
  }

  async saveCopy(choosePath: (name: string) => Promise<string | undefined>) {
    const draft = this.draft
    if (!draft) return
    const file = await choosePath(basename(draft.name.replaceAll('\\', '/')) || 'Document.pdf')
    if (file && this.draft === draft) {
      atomicWriteFile(file, Buffer.from(draft.data, 'base64'))
    }
  }

  async attach(contents: WebContents) {
    const draft = this.draft
    if (!draft || this.attached || this.writing || contents.isDestroyed()) return false
    const destination = this.status?.destination
    if (!destination) return false
    const origin = new URL(destination).origin
    if (pdfChatURL(contents.mainFrame.url)?.origin !== origin) return false
    this.writing = true
    try {
      const name = JSON.stringify(draft.name)
      const data = JSON.stringify(draft.data)
      const result: unknown = await contents.executeJavaScriptInIsolatedWorld(151, [
        {
          code: `
        (() => {
          if (location.origin !== ${JSON.stringify(origin)}) return false
          const inputs = [...document.querySelectorAll('input[type=file]:not(:disabled)')]
            .filter(input => !input.files.length && (!input.accept || input.accept.toLowerCase().split(',').some(value =>
              ['.pdf', 'application/pdf', 'application/*', '*/*', '*'].includes(value.trim())
            )))
          const input = inputs.length === 1 ? inputs[0] : undefined
          if (!input) return false
          const bytes = Uint8Array.from(atob(${data}), c => c.charCodeAt(0))
          const transfer = new DataTransfer()
          transfer.items.add(new File([bytes], ${name}, { type: 'application/pdf' }))
          input.files = transfer.files
          input.dispatchEvent(new Event('input', { bubbles: true }))
          input.dispatchEvent(new Event('change', { bubbles: true }))
          return true
        })()
      `,
        },
      ])
      this.attached = result === true
      return this.attached
    } finally {
      this.writing = false
    }
  }
}
