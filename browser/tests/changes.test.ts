import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserChanges } from '../src/shared/changes'
import { defaultDatabase, type Snapshot } from '../src/shared/model'

test('tab updates do not send the library back across IPC', () => {
  const stored = defaultDatabase()
  const previous: Snapshot = {
    ...stored,
    tabs: [],
    activeId: '',
    workspaceId: 'personal',
    private: false,
    downloads: [],
    fullscreen: false,
    platform: 'darwin',
    closedCount: 0,
    bookmarks: [{ id: 'one', title: 'One', url: 'https://example.org', at: 1 }],
  }
  assert.deepEqual(browserChanges(previous, { ...previous, downloads: [], tabs: [] }), {})
  assert.deepEqual(browserChanges(previous, { ...previous, activeId: 'new' }), { activeId: 'new' })
  assert.deepEqual(browserChanges(previous, { ...previous, bookmarks: [] }), { bookmarks: [] })
})
