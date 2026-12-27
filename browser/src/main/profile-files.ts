import { dialog, type BrowserWindow } from 'electron'
import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import type { Language } from '../shared/appearance'
import { decodeProfile, type ProfileFile } from '../shared/profile-files'
import { translate } from '../shared/text'
import { atomicWrite } from './storage'

const maxProfileBytes = 48 * 1024 * 1024
const filters = (language: Language) => [
  { name: translate(language, 'Kraj profile'), extensions: ['json'] },
]

export async function exportProfile(
  window: BrowserWindow,
  profile: ProfileFile,
  language: Language,
) {
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    defaultPath: 'kraj-profile.json',
    filters: filters(language),
  })
  if (canceled || !filePath || window.isDestroyed()) return { exported: false }
  try {
    atomicWrite(filePath, profile)
    return { exported: true }
  } catch {
    throw new Error(translate(language, 'Could not save this profile file.'))
  }
}

export async function chooseProfile(window: BrowserWindow, language: Language) {
  const t = (text: string) => translate(language, text)
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    filters: filters(language),
    properties: ['openFile'],
  })
  if (canceled || !filePaths[0] || window.isDestroyed()) return
  let text: string | null
  try {
    text = await readProfile(filePaths[0])
  } catch {
    throw new Error(t('Could not read this profile file.'))
  }
  if (text === null) throw new Error(t('Profile file is larger than 48 MB.'))
  const result = decodeProfile(text)
  if (!result) throw new Error(t('This file is not a valid Kraj profile.'))
  return result
}

async function readProfile(path: string) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile()) throw new Error('Expected a regular file.')
    if (stat.size > maxProfileBytes) return null
    const buffer = Buffer.alloc(stat.size + 1)
    let offset = 0
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    if (offset > maxProfileBytes) return null
    if (offset !== stat.size) throw new Error('File length changed during read.')
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset))
  } finally {
    await file.close()
  }
}
