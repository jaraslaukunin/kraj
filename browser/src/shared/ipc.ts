import { z } from 'zod'
import { address, id, networkSchema, settingsSchema, themeName, workspaceSchema } from './schema'
import type { Diagnostics, Snapshot } from './model'
import type { Shortcut } from './bindings'
import {
  loginFieldsSchema,
  loginIdSchema,
  type LoginSummary,
  type VaultImportResult,
} from './vault'
import { maxLoginUsername, maxLoginPassword } from './vault-limits'
import type { PdfPopupState } from './pdf-web'
import { pdfWebTargetFields, validPdfWebTarget } from './pdf-web-schema'
import { cardValues, type CardSummary } from './cards'

const httpsOrigin = z
  .string()
  .max(512)
  .refine((value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && url.origin === value
    } catch {
      return false
    }
  })
export const guestCredentialsSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('fill'),
    origin: httpsOrigin,
    username: z.string().max(maxLoginUsername),
  }),
  z.strictObject({
    type: z.literal('save'),
    origin: httpsOrigin,
    username: z
      .string()
      .min(1)
      .max(maxLoginUsername)
      .refine((value) => !value.includes('\0')),
    password: z
      .string()
      .min(1)
      .max(maxLoginPassword)
      .refine((value) => !value.includes('\0')),
  }),
])

export const viewportSchema = z.strictObject({
  x: z.number().int().min(0).max(32000),
  y: z.number().int().min(0).max(32000),
  width: z.number().int().min(0).max(32000),
  height: z.number().int().min(0).max(32000),
  visible: z.boolean(),
})
export const vaultCommandSchema = z.union([
  z.strictObject({ type: z.enum(['listLogins', 'importLogins', 'exportLogins']) }),
  z.strictObject({ type: z.enum(['revealLogin', 'copyLogin', 'removeLogin']), id: loginIdSchema }),
  z
    .strictObject({
      type: z.literal('saveLogin'),
      id: loginIdSchema.optional(),
      value: loginFieldsSchema.partial({ password: true }),
    })
    .refine((value) => value.id !== undefined || value.value.password !== undefined),
])
export type VaultCommand = z.infer<typeof vaultCommandSchema>

const simple = z.strictObject({
  type: z.enum([
    'restore',
    'back',
    'forward',
    'reload',
    'stop',
    'private',
    'fullscreen',
    'clearHistory',
    'bookmark',
    'resetSettings',
    'exportTheme',
    'exportBookmarks',
    'exportProfile',
    'importTheme',
    'diagnostics',
    'focusPage',
    'closeFind',
    'clearSiteData',
    'pdfOpenLocal',
    'pdfRemoveKey',
    'aiRemoveKey',
    'openWireGuard',
    'listCards',
    'makeDefaultBrowser',
    'googleSignInOptions',
    'pdfWebResume',
    'pdfWebAttach',
    'pdfWebDiscard',
    'pdfWebSaveCopy',
    'dismissPdfPopup',
    'showPdfPopup',
  ]),
})
export const commandSchema = z.union([
  vaultCommandSchema,
  simple,
  z.strictObject({ type: z.literal('saveCard'), value: cardValues }),
  z.strictObject({ type: z.enum(['revealCard', 'deleteCard']), id: z.uuid() }),
  z.strictObject({
    type: z.enum(['saveTheme', 'applySavedTheme', 'exportSavedTheme', 'removeSavedTheme']),
    name: themeName,
  }),
  z.strictObject({ type: z.literal('renameSavedTheme'), name: themeName, nextName: themeName }),
  z.strictObject({ type: z.literal('importBookmarks') }),
  z.strictObject({ type: z.literal('importProfile'), restoreLayout: z.boolean() }),
  z.strictObject({ type: z.literal('pdfSaveKey'), value: z.string().trim().min(1).max(600) }),
  z.strictObject({ type: z.literal('pdfSend'), id, chooseCopy: z.boolean() }),
  z
    .strictObject({
      type: z.literal('pdfWebOpen'),
      id,
      ...pdfWebTargetFields,
    })
    .refine(validPdfWebTarget),
  z.strictObject({ type: z.literal('aiSaveKey'), value: z.string().trim().min(1).max(600) }),
  z.strictObject({
    type: z.literal('aiAsk'),
    prompt: z.string().trim().min(1).max(4000),
    includePage: z.boolean(),
  }),
  z.strictObject({ type: z.literal('new'), url: address.optional() }),
  z.strictObject({ type: z.literal('navigate'), value: z.string().trim().min(1).max(8192) }),
  z.strictObject({
    type: z.enum([
      'select',
      'close',
      'duplicate',
      'pin',
      'mute',
      'workspace',
      'deleteWorkspace',
      'removeBookmark',
      'tabMenu',
      'cancelDownload',
      'pauseDownload',
      'revealDownload',
    ]),
    id,
  }),
  z.strictObject({ type: z.literal('reorder'), id, target: id }),
  z.strictObject({ type: z.literal('move'), id, workspaceId: id }),
  z.strictObject({
    type: z.literal('find'),
    value: z.string().max(1024),
    direction: z.enum(['first', 'next', 'previous']),
  }),
  z.strictObject({ type: z.literal('zoom'), delta: z.enum(['in', 'out', 'reset']) }),
  z.strictObject({
    type: z.literal('settings'),
    value: settingsSchema.omit({ network: true }).partial(),
  }),
  z.strictObject({ type: z.literal('saveNetwork'), value: networkSchema }),
  z.strictObject({
    type: z.literal('saveWorkspace'),
    value: workspaceSchema.partial({ id: true }),
  }),
  z.strictObject({ type: z.literal('resizePdfPopup'), height: z.number().int().min(1).max(600) }),
  z.strictObject({ type: z.literal('viewport'), value: viewportSchema }),
  z.strictObject({
    type: z.literal('addBookmark'),
    url: address,
    title: z.string().trim().min(1).max(512),
  }),
])
export type Command = z.infer<typeof commandSchema>
export type Viewport = z.infer<typeof viewportSchema>
export type ThemeImportResult =
  { status: 'cancelled' } | { status: 'imported'; name: string; cssOmitted: boolean }
export type PdfSendResult =
  { status: 'cancelled' | 'choose-copy' } | { status: 'complete'; summary: string }
export type AIAskResult = { answer: string; pageTitle?: string; pageUrl?: string }
type Results = {
  googleSignInOptions: boolean
  aiAsk: AIAskResult
  exportProfile: { exported: boolean }
  importProfile:
    { status: 'cancelled' } | { status: 'imported'; bookmarks: number; workspaces: number }
  listCards: CardSummary[]
  saveCard: CardSummary[]
  deleteCard: CardSummary[]
  revealCard: { number: string }
  pdfSend: PdfSendResult
  diagnostics: Diagnostics
  saveNetwork: { configured: boolean }
  importBookmarks: { imported: number }
  importTheme: ThemeImportResult
  exportTheme: { exported: boolean }
  exportSavedTheme: { exported: boolean }
  saveTheme: { name: string }
  renameSavedTheme: { name: string }
  applySavedTheme: { name: string }
  removeSavedTheme: { name: string }
  listLogins: LoginSummary[]
  saveLogin: { id: string }
  revealLogin: { password: string }
  copyLogin: { copied: boolean }
  removeLogin: { removed: boolean }
  importLogins: VaultImportResult
  exportLogins: { exported: boolean }
}
export type Result<C extends Command> = C['type'] extends keyof Results ? Results[C['type']] : void
export interface BrowserAPI {
  snapshot(): Promise<Snapshot>
  sync(): Promise<{ revision: number; state: Snapshot }>
  run<C extends Command>(command: C): Promise<Result<C>>
  onSnapshot(listener: (patch: Partial<Snapshot>, revision: number) => void): () => void
  onShortcut(listener: (shortcut: Shortcut, argument?: number) => void): () => void
  pdfPopup(): Promise<PdfPopupState>
  onPdfPopup(listener: (state: PdfPopupState) => void): () => void
  onFind(listener: (result: { active: number; total: number }) => void): () => void
}
