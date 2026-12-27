import { z } from 'zod'

export const cardValues = z.strictObject({
  label: z.string().trim().min(1).max(64),
  number: z.string().regex(/^\d{12,19}$/),
  expiration: z.string().regex(/^(0[1-9]|1[0-2])\/\d{2}$/),
})
export type CardValues = z.infer<typeof cardValues>
export type CardSummary = Omit<CardValues, 'number'> & { id: string; last4: string }
