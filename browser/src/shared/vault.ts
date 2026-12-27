import { z } from 'zod'
import { webURL } from './model'
import { maxLoginPassword, maxLoginUrl, maxLoginUsername } from './vault-limits'

export const loginFieldsSchema = z.strictObject({
  url: z
    .string()
    .trim()
    .min(1)
    .max(maxLoginUrl)
    .refine((value) => (webURL(value)?.href.length ?? Infinity) <= maxLoginUrl),
  username: z
    .string()
    .max(maxLoginUsername)
    .refine((value) => !value.includes('\0')),
  password: z
    .string()
    .min(1)
    .max(maxLoginPassword)
    .refine((value) => !value.includes('\0')),
})

export const loginIdSchema = z.uuid()

export type LoginFields = z.infer<typeof loginFieldsSchema>
export type SavedLogin = LoginFields & { id: string }
export type LoginSummary = Omit<SavedLogin, 'password'>
export type VaultImportResult =
  { status: 'cancelled' } | { status: 'imported'; added: number; skipped: number }
