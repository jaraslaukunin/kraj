import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Storage } from '../src/main/storage'
import { defaultDatabase } from '../src/shared/model'
import { databaseSchema, workspaceSchema } from '../src/shared/schema'
import { shortcutFor } from '../src/main/shortcuts'
import type { Input } from 'electron'

test('atomic storage round-trips settings and session after a flush', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'kraj-store-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'browser-v1.json')
  const store = new Storage(file)
  assert.deepEqual(store.data, defaultDatabase())
  store.data.settings.layout = 'vertical-right'
  store.data.settings.theme.mode = 'dark'
  store.data.session.tabs.push({
    id: 'tab',
    workspaceId: 'personal',
    url: 'https://example.org/',
    pinned: true,
    muted: false,
    zoom: 1.2,
    title: 'Example',
  })
  store.schedule()
  store.flush()
  assert.deepEqual(readdirSync(directory), ['browser-v1.json'])
  assert.deepEqual(new Storage(file).data, store.data)
  assert.ok(databaseSchema.safeParse(JSON.parse(readFileSync(file, 'utf8'))).success)
})

test('incompatible storage and malformed themes are rejected', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'kraj-store-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  t.mock.method(console, 'error', () => undefined)
  const file = join(directory, 'browser-v1.json')
  writeFileSync(file, '{"version":42}')
  assert.deepEqual(new Storage(file).data, defaultDatabase())
  const backup = readdirSync(directory).find((name) =>
    name.startsWith('browser-v1.json.unreadable-'),
  )
  assert.ok(backup)
  assert.equal(readFileSync(join(directory, backup), 'utf8'), '{"version":42}')
  const badTheme = {
    ...defaultDatabase(),
    settings: { ...defaultDatabase().settings, theme: { accent: 'red' } },
  }
  assert.equal(databaseSchema.safeParse(badTheme).success, false)
  assert.equal(
    workspaceSchema.safeParse({ id: 'a', name: '    ', icon: 'circle', color: '#323232' }).success,
    false,
  )
})

test('shortcut resolution respects platform modifiers and composition', () => {
  const event = (fields: Partial<Input>): Input => ({
    type: 'keyDown',
    key: 't',
    code: 'KeyT',
    isAutoRepeat: false,
    isComposing: false,
    shift: false,
    control: false,
    alt: false,
    meta: false,
    location: 0,
    modifiers: [],

    ...fields,
  })
  assert.deepEqual(shortcutFor(event({ meta: true, shift: true, key: 'T' }), true), ['restore'])
  assert.deepEqual(shortcutFor(event({ control: true, key: '9' }), false), ['tabNumber', 9])
  assert.equal(shortcutFor(event({ meta: true, isComposing: true }), true), undefined)
  assert.equal(shortcutFor(event({ meta: true, alt: true }), true), undefined)
})

test('existing profiles keep their layout and skip first-run setup on upgrade', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'kraj-store-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'browser-v1.json')
  const baseline = defaultDatabase()
  const preferences = { ...baseline.settings, layout: 'vertical-right' }
  const oldSettings = Object.fromEntries(
    Object.entries(preferences).filter(
      ([key]) =>
        !['chrome', 'setupComplete', 'profileName', 'appearances', 'liveTabTarget'].includes(key),
    ),
  )
  writeFileSync(file, JSON.stringify({ ...baseline, settings: oldSettings }))
  const { settings } = new Storage(file).data
  assert.equal(settings.layout, 'vertical-right')
  assert.equal(settings.setupComplete, true)
  assert.equal(settings.chrome.style, 'atelier')
  assert.equal(settings.liveTabTarget, 8)
})
