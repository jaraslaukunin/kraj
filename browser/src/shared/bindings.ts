export const shortcuts = [
  ['new', 'New tab', 'T'],
  ['close', 'Close tab', 'W'],
  ['restore', 'Reopen closed tab', '⇧ T'],
  ['address', 'Focus address bar', 'L'],
  ['reload', 'Reload page', 'R'],
  ['find', 'Find on page', 'F'],
  ['palette', 'Command palette', 'K'],
  ['tabNumber', 'Switch to tab', '1–9'],
  ['settings', 'Settings', ','],
  ['private', 'Private window', '⇧ N'],
  ['sidebar', 'Toggle sidebar', '⇧ S'],
  ['bookmarksBar', 'Toggle bookmarks bar', '⇧ B'],
  ['ai', 'Ask AI', '⇧ A'],
] as const
export type Shortcut = (typeof shortcuts)[number][0] | 'escape' | 'zoomIn' | 'zoomOut' | 'zoomReset'
