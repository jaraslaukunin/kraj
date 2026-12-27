import type { Input } from 'electron'
import type { Shortcut } from '../shared/bindings'

const keys: Record<string, Shortcut> = {
  t: 'new',
  w: 'close',
  l: 'address',
  r: 'reload',
  f: 'find',
  k: 'palette',
  ',': 'settings',
  '=': 'zoomIn',
  '+': 'zoomIn',
  '-': 'zoomOut',
  '0': 'zoomReset',
}
const shifted: Record<string, Shortcut> = {
  t: 'restore',
  n: 'private',
  s: 'sidebar',
  b: 'bookmarksBar',
  a: 'ai',
  '+': 'zoomIn',
}

export function shortcutFor(input: Input, mac: boolean): [Shortcut, number?] | undefined {
  if (input.type !== 'keyDown' || input.isAutoRepeat || input.isComposing) return
  const modifier = mac ? input.meta : input.control
  if (input.key === 'Escape' && !modifier && !input.alt && !input.shift) return ['escape']
  if (!modifier || input.alt || (mac ? input.control : input.meta)) return
  const key = input.key.toLowerCase()
  if (!input.shift && /^[1-9]$/.test(key)) return ['tabNumber', Number(key)]
  const command = (input.shift ? shifted : keys)[key]
  return command ? [command] : undefined
}
