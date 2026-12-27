import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveAddress } from '../src/shared/navigation'
import { commandSchema } from '../src/shared/ipc'
import { validAIBaseURL } from '../src/shared/ai'

test('omnibox resolves links, loopback and search text', () => {
  assert.equal(resolveAddress('example.org/docs', 'DuckDuckGo'), 'https://example.org/docs')
  assert.equal(resolveAddress('localhost:8080', 'Google'), 'http://localhost:8080/')
  assert.equal(resolveAddress('[::1]:8080', 'Google'), 'http://[::1]:8080/')
  assert.equal(
    resolveAddress('coffee & tea', 'Brave'),
    'https://search.brave.com/search?q=coffee+%26+tea',
  )
  assert.equal(
    resolveAddress('kraj browser', 'DuckDuckGo', true),
    'https://duckduckgo.com/?q=kraj+browser&kae=d',
  )
  assert.equal(
    resolveAddress('kraj browser', 'DuckDuckGo', false),
    'https://duckduckgo.com/?q=kraj+browser&kae=-1',
  )
})

test('AI endpoint validation allows HTTPS and loopback HTTP only', () => {
  assert.equal(validAIBaseURL('https://api.openai.com/v1'), true)
  assert.equal(validAIBaseURL('http://127.0.0.1:11434'), true)
  assert.equal(validAIBaseURL('http://localhost:1234/v1'), true)
  assert.equal(validAIBaseURL('http://[::1]:11434'), true)
  assert.equal(validAIBaseURL('http://example.com/v1'), false)
  assert.equal(validAIBaseURL('https://user:pass@api.openai.com/v1'), false)
  assert.equal(validAIBaseURL('file:///etc/passwd'), false)
  assert.equal(
    commandSchema.safeParse({ type: 'aiAsk', prompt: 'Summarize', includePage: true }).success,
    true,
  )
  assert.equal(
    commandSchema.safeParse({ type: 'aiAsk', prompt: '', includePage: false }).success,
    false,
  )
})

test('navigation and command schemas reject unsafe input', () => {
  for (const value of [
    'javascript:42',
    'file:///tmp/test',
    'https://user:pass@example.org',
    'mailto:hi@example.org',
  ]) {
    assert.equal(resolveAddress(value, 'Google'), undefined)
    assert.equal(commandSchema.safeParse({ type: 'new', url: value }).success, false)
  }
  assert.equal(commandSchema.safeParse({ type: 'reload', extra: true }).success, false)
  assert.equal(
    commandSchema.safeParse({ type: 'settings', value: { sidebarWidth: -10 } }).success,
    false,
  )
})

test('toolbar preferences reject duplicates and old IPC patches remain sparse', () => {
  const command = commandSchema.safeParse({ type: 'settings', value: { layout: 'horizontal' } })
  assert.ok(command.success)
  assert.deepEqual(command.data, { type: 'settings', value: { layout: 'horizontal' } })
  assert.equal(
    commandSchema.safeParse({
      type: 'settings',
      value: {
        chrome: {
          style: 'atelier',
          font: 'system',
          wallpaper: 'plain',
          effects: 'ambient',
          toolbar: ['commands', 'commands'],
          language: 'en',
        },
      },
    }).success,
    false,
  )
})
