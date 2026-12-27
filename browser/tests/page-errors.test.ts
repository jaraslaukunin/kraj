import { test } from 'node:test'
import assert from 'node:assert/strict'
import { navigationError } from '../src/shared/page-errors'

test('navigation failures distinguish offline, DNS, timeout, proxy and trust errors', () => {
  assert.equal(navigationError(-106), 'No internet connection')
  assert.equal(navigationError(-105), 'Site address could not be resolved')
  assert.equal(navigationError(-118), 'The site took too long to respond')
  assert.equal(navigationError(-130), 'The proxy could not connect')
  assert.equal(navigationError(-207), 'The site’s certificate could not be verified.')
  assert.equal(navigationError(-999), 'The page could not be loaded.')
})
