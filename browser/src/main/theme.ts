import { nativeTheme, dialog, type BrowserWindow } from 'electron'
import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { basename } from 'node:path'
import type { Language } from '../shared/appearance'
import { translate } from '../shared/text'
import type { Settings, Theme } from '../shared/model'
import { decodeThemeFile } from '../shared/theme-files'
import { atomicWrite } from './storage'

const maxThemeFileBytes = 150_000
type SavedTheme = Settings['appearances'][number]
const filters = (language: Language) => [
  { name: translate(language, 'Kraj theme'), extensions: ['json'] },
]

async function readThemeFile(path: string) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile()) throw new Error('Expected a regular file.')
    if (stat.size > maxThemeFileBytes) return null
    const buffer = Buffer.alloc(maxThemeFileBytes + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, length)
      if (!bytesRead) break
      length += bytesRead
    }
    return length > maxThemeFileBytes
      ? null
      : new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length))
  } finally {
    await file.close()
  }
}

export function isDarkHex(hex: string) {
  const clean = hex.trim().replace(/^#/, '')
  const expanded =
    clean.length === 3 ? [...clean].map((c) => c + c).join('') : clean
  if (!/^[0-9a-f]{6}$/i.test(expanded)) return undefined
  const r = parseInt(expanded.slice(0, 2), 16)
  const g = parseInt(expanded.slice(2, 4), 16)
  const b = parseInt(expanded.slice(4, 6), 16)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140
}

export function resolvedThemeMode(theme: Theme): 'light' | 'dark' | 'system' {
  if (theme.mode === 'dark' || theme.mode === 'light') return theme.mode
  if (theme.background) {
    const dark = isDarkHex(theme.background)
    if (dark !== undefined) return dark ? 'dark' : 'light'
  }
  return 'system'
}

export class ThemeManager {
  apply(theme: Theme, win: BrowserWindow) {
    nativeTheme.themeSource = resolvedThemeMode(theme)
    if (process.platform === 'darwin') {
      win.setVibrancy(theme.transparency ? 'sidebar' : null)
    }
    win.setBackgroundColor(
      process.platform === 'darwin' && theme.transparency
        ? '#00000000'
        : nativeTheme.shouldUseDarkColors
          ? '#0b0c10'
          : '#f8f9fb',
    )
  }

  async export(win: BrowserWindow, theme: SavedTheme, language: Language) {
    const filename = theme.name.replace(/[^\p{L}\p{N}\p{M} -]+/gu, '-').trim()
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: filename ? `kraj-${filename}.kraj-theme.json` : 'kraj-theme.json',
      filters: filters(language),
    })
    if (canceled || !filePath || win.isDestroyed()) return { exported: false }
    try {
      atomicWrite(filePath, { version: 3, name: theme.name, appearance: theme.value })
    } catch {
      throw new Error(translate(language, 'Could not save this theme file.'))
    }
    return { exported: true }
  }

  async import(win: BrowserWindow, language: Language) {
    const t = (text: string) => translate(language, text)
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: filters(language),
    })
    const path = filePaths[0]
    if (canceled || !path || win.isDestroyed()) return undefined
    let text
    try {
      text = await readThemeFile(path)
    } catch {
      throw new Error(t('Could not read this theme file.'))
    }
    if (text === null) throw new Error(t('Theme file is too large.'))
    const file = decodeThemeFile(text)
    if (!file) throw new Error(t('This file is not a valid Kraj theme.'))
    if (win.isDestroyed()) return undefined

    const theme = file.version === 1 ? file.theme : file.appearance.theme
    const name =
      file.version === 3 ? file.name : basename(path).replace(/(?:\.kraj-theme)?\.json$/i, '')
    let cssOmitted = false
    if (theme.css) {
      const choice = await dialog.showMessageBox(win, {
        type: 'warning',
        message: t('This theme includes custom CSS.'),
        detail: t(
          'Custom CSS can change or hide browser controls. Enable it only for themes you trust.',
        ),
        buttons: [t('Import without CSS'), t('Import with CSS'), t('Cancel')],
        defaultId: 0,
        cancelId: 2,
      })
      if (choice.response === 2 || win.isDestroyed()) return undefined
      if (choice.response !== 1) {
        theme.css = ''
        cssOmitted = true
      }
    }
    return { file, name: name.trim() || t('Imported theme'), cssOmitted }
  }
}
