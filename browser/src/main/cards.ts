import { safeStorage } from 'electron'
import { open } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { cardValues, type CardValues } from '../shared/cards'
import { atomicWriteFile } from './storage'

const schema = z.array(cardValues.extend({ id: z.uuid() })).max(64)
const maxBytes = 32_768

export class CardVault {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly file: string) {}

  run(command: 'list' | 'add' | 'remove' | 'reveal', value?: CardValues | string) {
    const operation = this.queue.then(async () => {
      if (!['darwin', 'win32'].includes(process.platform))
        throw new Error('Card storage is unavailable.')
      const file = await open(this.file, constants.O_RDONLY | constants.O_NONBLOCK).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error
        },
      )
      let cards: z.infer<typeof schema> = []
      if (file) {
        try {
          const stat = await file.stat()
          if (!stat.isFile() || stat.size > maxBytes) throw new Error('Invalid card vault.')
          const bytes = Buffer.alloc(maxBytes + 1)
          let length = 0
          while (length < bytes.length) {
            const { bytesRead } = await file.read(bytes, length, bytes.length - length, length)
            if (!bytesRead) break
            length += bytesRead
          }
          if (length > maxBytes) throw new Error('Invalid card vault.')
          const { result } = await safeStorage.decryptStringAsync(bytes.subarray(0, length))
          cards = schema.parse(JSON.parse(result))
        } finally {
          await file.close()
        }
      }
      if (command === 'reveal')
        return { number: cards.find((card) => card.id === value)?.number ?? '' }
      if (command === 'remove' || command === 'add') {
        if (command === 'add') {
          const card = cardValues.parse(value)
          cards = cards.filter((previous) => previous.number !== card.number)
          cards.push({ ...card, id: randomUUID() })
        } else cards = cards.filter((card) => card.id !== value)
        if (!(await safeStorage.isAsyncEncryptionAvailable()))
          throw new Error('Card storage is unavailable.')
        atomicWriteFile(
          this.file,
          await safeStorage.encryptStringAsync(JSON.stringify(schema.parse(cards))),
        )
      }
      return cards.map(({ number, ...card }) => ({ ...card, last4: number.slice(-4) }))
    })
    this.queue = operation.catch(() => {})
    return operation
  }
}
