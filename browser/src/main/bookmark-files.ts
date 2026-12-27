import { dialog, type BrowserWindow } from 'electron'
import { readFile, stat } from 'node:fs/promises'
import { parse, type DefaultTreeAdapterTypes } from 'parse5'
import { webURL, type Entry } from '../shared/model'
import { translate } from '../shared/text'
import type { Language } from '../shared/appearance'
import { atomicWriteText } from './storage'

type Node = DefaultTreeAdapterTypes.Node

export function readBookmarkHTML(html: string): Pick<Entry, 'title' | 'url'>[] {
  const links: Pick<Entry, 'title' | 'url'>[] = []
  const seen = new Set<string>()
  const pending: Node[] = [parse(html)]
  while (pending.length && links.length < 2000) {
    const node = pending.pop()!
    if ('tagName' in node && node.tagName === 'a') {
      const url = webURL(node.attrs.find(({ name }) => name === 'href')?.value ?? '')
      if (!url || seen.has(url.href)) continue
      seen.add(url.href)
      const text: string[] = []
      const labels: Node[] = [...node.childNodes].reverse()
      while (labels.length) {
        const part = labels.pop()!
        if ('value' in part && part.nodeName === '#text') text.push(part.value)
        if ('childNodes' in part) {
          for (let i = part.childNodes.length - 1; i >= 0; i--) labels.push(part.childNodes[i])
        }
      }
      links.push({ url: url.href, title: text.join('').trim().slice(0, 512) || url.hostname })
    } else if ('childNodes' in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i])
    }
  }
  return links
}

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as const

export function bookmarkHTML(entries: Entry[]) {
  const escape = (text: string) =>
    text.replace(/[&<>"]/g, (entity) => htmlEntities[entity as keyof typeof htmlEntities])
  return [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Kraj Bookmarks</TITLE>',
    '<H1>Kraj Bookmarks</H1>',
    '<DL><p>',
    ...entries.map(
      ({ url, title, at }) =>
        '  <DT><A HREF="' +
        escape(url) +
        '" ADD_DATE="' +
        Math.floor(at / 1000) +
        '">' +
        escape(title) +
        '</A>',
    ),
    '</DL><p>',
    '',
  ].join('\n')
}

export async function chooseBookmarks(window: BrowserWindow, language: Language) {
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    properties: ['openFile'],
    filters: [{ name: translate(language, 'HTML bookmarks'), extensions: ['html', 'htm'] }],
  })
  if (canceled) return undefined
  if ((await stat(filePaths[0])).size > 8 * 1024 * 1024)
    throw new Error(translate(language, 'Bookmark file is too large.'))
  return readBookmarkHTML(await readFile(filePaths[0], 'utf8'))
}

export async function saveBookmarks(window: BrowserWindow, entries: Entry[], language: Language) {
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    defaultPath: 'kraj-bookmarks.html',
    filters: [{ name: translate(language, 'HTML bookmarks'), extensions: ['html'] }],
  })
  if (!canceled && filePath) atomicWriteText(filePath, bookmarkHTML(entries))
}
