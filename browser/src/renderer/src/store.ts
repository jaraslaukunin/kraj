import { create } from 'zustand'
import { sameRecord } from '../../shared/changes'
import type { Snapshot } from '../../shared/model'
import type { Command, Result } from '../../shared/ipc'

export type Panel =
  | 'setup'
  | 'settings'
  | 'whats-new'
  | 'history'
  | 'bookmarks'
  | 'downloads'
  | 'diagnostics'
type UI = {
  state?: Snapshot
  panel?: Panel
  palette: boolean
  aiOpen: boolean
  find: boolean
  suggestions: boolean
  error: string
  launch?: { tabId: string; value: string }
  set: (patch: Partial<UI>) => void
}

export const useBrowser = create<UI>((set) => ({
  palette: false,
  aiOpen: false,
  find: false,
  suggestions: false,
  error: '',
  set,
}))

export const run = async <C extends Command>(command: C): Promise<Result<C> | undefined> => {
  try {
    return await window.browser.run(command)
  } catch (error) {
    useBrowser.getState().set({
      error: String(error instanceof Error ? error.message : error).replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        '',
      ),
    })
    return undefined
  }
}

export function receive(next: Snapshot) {
  useBrowser.getState().set({ state: next })
}

export function receivePatch(patch: Partial<Snapshot>) {
  const ui = useBrowser.getState()
  if (!ui.state) return
  const next = { ...ui.state, ...patch }
  if (patch.tabs) {
    const byId = new Map(ui.state.tabs.map((tab) => [tab.id, tab]))
    next.tabs = patch.tabs.map((tab) => {
      const current = byId.get(tab.id)
      return current && sameRecord(current, tab) ? current : tab
    })
  }
  const tab = next.tabs.find(({ id }) => id === next.activeId)
  const launch =
    ui.launch?.tabId === tab?.id && tab && !tab.error && (!tab.url || (tab.loading && !tab.ready))
      ? ui.launch
      : undefined
  ui.set({ state: next, launch })
}

export function showPanel(panel?: Panel) {
  const ui = useBrowser.getState()
  ui.set({ panel: ui.panel === panel ? undefined : panel, palette: false, find: false })
  void run({ type: 'closeFind' })
}

export function focusAddress() {
  const { state } = useBrowser.getState()
  if (state?.settings.zen) {
    void run({ type: 'settings', value: { zen: false } }).then(() => focusWhenReady())
  } else focusWhenReady()
}

function focusWhenReady(attempt = 0) {
  const input = document.querySelector<HTMLInputElement>('#omnibox')
  if (input) {
    input.focus()
    input.select()
  } else if (attempt < 20) requestAnimationFrame(() => focusWhenReady(attempt + 1))
}

export function navigate(value: string) {
  if (!value.trim()) return
  const { state, set } = useBrowser.getState()
  const active = state?.tabs.find(({ id }) => id === state.activeId)
  const launch = active && !active.url ? { tabId: active.id, value: value.trim() } : undefined
  set({ panel: undefined, palette: false, launch })
  void window.browser.run({ type: 'navigate', value }).catch((error: Error) => {
    const current = useBrowser.getState()
    current.set({
      ...(current.launch === launch ? { launch: undefined } : {}),
      error: error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''),
    })
  })
}

export function newTab() {
  useBrowser.getState().set({ panel: undefined, palette: false })
  void run({ type: 'new' }).then(focusAddress)
}
