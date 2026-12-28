import { z } from 'zod'
import { pdfChatURL, pdfWebProviders, type PdfWebProvider, type PdfWebTarget } from './pdf-web'

export const pdfWebTargetFields = {
  provider: z.enum([...(Object.keys(pdfWebProviders) as PdfWebProvider[]), 'custom']),
  url: z
    .string()
    .trim()
    .refine((value) => Boolean(pdfChatURL(value)))
    .optional(),
}

export function validPdfWebTarget(target: PdfWebTarget): boolean {
  return (target.provider === 'custom') === (target.url !== undefined)
}
