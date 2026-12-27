import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aiEndpoint, validAIBaseURL } from '../src/shared/ai'

test('AI credentials for named providers stay on their official endpoint', () => {
  const baseUrl = 'https://other.example/v1'
  assert.equal(
    aiEndpoint({ provider: 'gemini', baseUrl, model: 'test' }),
    'https://generativelanguage.googleapis.com/v1beta',
  )
  assert.equal(aiEndpoint({ provider: 'openai-compatible', baseUrl, model: 'test' }), baseUrl)
  assert.equal(validAIBaseURL('http://127.0.0.1:11434'), true)
  assert.equal(validAIBaseURL('http://example.org'), false)
  assert.equal(validAIBaseURL('https://example.org/v1?destination=other'), false)
})
