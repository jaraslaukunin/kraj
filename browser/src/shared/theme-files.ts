import { z } from 'zod'
import { appearanceSchema, themeName, themeSchema } from './schema'
import { maxThemeNameLength } from './appearance'

const themeFile = z.discriminatedUnion('version', [
  z.strictObject({ version: z.literal(1), theme: themeSchema }),
  z.strictObject({ version: z.literal(2), appearance: appearanceSchema }),
  z.strictObject({ version: z.literal(3), name: themeName, appearance: appearanceSchema }),
])

export function decodeThemeFile(text: string) {
  try {
    const parsed = themeFile.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

export function themeNameKey(name: string) {
  return name.normalize('NFC').toLowerCase()
}

function trimThemeName(name: string, length: number) {
  const truncated = name.slice(0, length)
  const last = truncated.charCodeAt(truncated.length - 1)
  return (last >= 0xd800 && last <= 0xdbff ? truncated.slice(0, -1) : truncated).trimEnd()
}

export function availableThemeName(name: string, names: string[]) {
  const taken = new Set(names.map(themeNameKey))
  const base = trimThemeName(name.trim(), maxThemeNameLength)
  let candidate = base
  for (let count = 2; taken.has(themeNameKey(candidate)); count++) {
    const suffix = ` (${count})`
    candidate = trimThemeName(base, maxThemeNameLength - suffix.length) + suffix
  }
  return candidate
}
