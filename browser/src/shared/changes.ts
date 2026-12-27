import type { Snapshot } from './model'

export function sameRecord<T extends object>(left: T, right: T) {
  const keys = Object.keys(left) as (keyof T)[]
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key])
}

function equalRows<T extends object>(previous: T[], next: T[]) {
  return previous.length === next.length && previous.every((row, i) => sameRecord(row, next[i]))
}

export function browserChanges(previous: Snapshot, next: Snapshot): Partial<Snapshot> {
  const patch: Partial<Snapshot> = {}
  for (const key of Object.keys(next) as (keyof Snapshot)[]) {
    if (previous[key] === next[key]) continue
    if (key === 'tabs' && equalRows(previous.tabs, next.tabs)) continue
    if (key === 'downloads' && equalRows(previous.downloads, next.downloads)) continue
    Object.assign(patch, { [key]: next[key] })
  }
  return patch
}
