import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultSettings, initialWorkspace } from '../src/shared/model'
import { createProfile, decodeProfile, profileSettingsPatch } from '../src/shared/profile-files'

test('profile export contains portable preferences and public bookmark records', () => {
  const settings = structuredClone(defaultSettings)
  settings.theme.css = '.private-style { color: red }'
  settings.profileName = 'Home'
  const snapshot = createProfile(
    settings,
    [
      { id: 'public', title: 'Docs', url: 'https://example.com/docs', at: 5 },
      { id: 'local', title: 'PDF', url: 'kraj-pdf://documents/local.pdf', at: 10 },
    ],
    [initialWorkspace],
  )
  const text = JSON.stringify(snapshot)
  assert.deepEqual(decodeProfile(text), snapshot)
  assert.equal(text.includes('private-style'), false)
  assert.equal(Object.hasOwn(snapshot.settings, 'network'), false)
  assert.equal(Object.hasOwn(snapshot.settings, 'setupComplete'), false)
  assert.deepEqual(snapshot.bookmarks, [{ title: 'Docs', url: 'https://example.com/docs' }])
  assert.equal(Object.hasOwn(snapshot.workspaces[0], 'id'), false)
  assert.equal(decodeProfile(JSON.stringify({ ...snapshot, credentials: [] })), undefined)
  assert.equal(decodeProfile(JSON.stringify({ ...snapshot, version: 2 })), undefined)
  assert.equal(decodeProfile('not JSON'), undefined)
})

test('profile import restores user preferences and preserves local controls by default', () => {
  const origin = structuredClone(defaultSettings)
  origin.layout = 'hybrid'
  origin.chrome = { ...origin.chrome, language: 'be', style: 'studio' }
  origin.theme.accent = '#2244aa'
  const file = createProfile(origin, [], [initialWorkspace])
  const local = structuredClone(defaultSettings)
  local.theme.css = '.local-style { color: blue }'
  const patch = profileSettingsPatch(file, local, false)
  assert.equal(patch.layout, undefined)
  assert.equal(patch.theme?.css, local.theme.css)
  assert.equal(patch.theme?.accent, '#2244aa')
  assert.equal(patch.chrome?.language, 'be')
  assert.equal(patch.chrome?.style, local.chrome.style)
  assert.equal(patch.network, undefined)
  assert.equal(profileSettingsPatch(file, local, true).layout, 'hybrid')
})
