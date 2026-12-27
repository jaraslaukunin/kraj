import { test } from 'node:test'
import assert from 'node:assert/strict'
import { commandSchema } from '../src/shared/ipc'
import {
  exportPasswordCsv,
  importPasswordCsv,
  maxPasswordCsvBytes,
  PasswordCsvError,
} from '../src/main/vault-csv'

test('password import accepts Chrome header sets and preserves quoted credentials', () => {
  const csv =
    '\uFEFFname,url,username,password,note\r\n"work","https://example.com/a"," Alice ","one,""two""\nthree","ignore"\r\n'
  assert.deepEqual(importPasswordCsv(csv), {
    logins: [{ url: 'https://example.com/a', username: ' Alice ', password: 'one,"two"\nthree' }],
    skipped: 0,
  })
})

test('password import accepts Firefox header sets and ignores invalid or unsupported rows', () => {
  const csv = [
    '"url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"',
    '"https://example.com","","secret","","https://example.com","id","1","2","3"',
    '"javascript:alert(1)","bad","secret","","","id","1","2","3"',
    '"https://example.net","missing",""',
  ].join('\n')
  assert.deepEqual(importPasswordCsv(csv), {
    logins: [{ url: 'https://example.com', username: '', password: 'secret' }],
    skipped: 2,
  })
})

test('password export to CSV round trips values without changing meaningful characters', () => {
  const logins = [
    {
      url: 'https://example.com',
      username: '=preserve-literal',
      password: ' utf8 ✶ ,"\r\nsecond line ',
    },
    { url: 'https://example.org/a', username: '', password: 'secret' },
  ]
  assert.deepEqual(importPasswordCsv(exportPasswordCsv(logins)), { logins, skipped: 0 })
})

test('oversized and malformed credential CSV files do not produce partial import input', () => {
  for (const csv of [
    'url,username,password\nhttps://deliberately.invalid,U,"unclosed',
    'url,username,password\nhttps://deliberately.invalid,U,"bad"extra',
    'username,password\nU,p',
    'url,username,password,password\nhttps://deliberately.invalid,U,p,p',
  ]) {
    assert.throws(() => importPasswordCsv(csv), { name: 'Error', kind: 'format' })
  }
  assert.throws(
    () => importPasswordCsv('x'.repeat(maxPasswordCsvBytes + 1)),
    (error) => error instanceof PasswordCsvError && error.kind === 'size',
  )
})

test('password IPC requires validated lengths, URLs, IDs and explicit secret commands', () => {
  const value = { url: 'https://example.com', username: '', password: 'secret' }
  const id = 'aefa2dfa-fda1-4bf8-ac14-95ff037f8720'
  assert.equal(commandSchema.safeParse({ type: 'saveLogin', value }).success, true)
  assert.equal(
    commandSchema.safeParse({ type: 'saveLogin', value: { ...value, password: undefined } })
      .success,
    false,
  )
  assert.equal(
    commandSchema.safeParse({ type: 'saveLogin', id, value: { ...value, password: undefined } })
      .success,
    true,
  )
  for (const url of [
    'file:///tmp/x',
    'https://bob:bad@example.com',
    'https://example.com/' + '🪐'.repeat(500),
  ]) {
    assert.equal(
      commandSchema.safeParse({ type: 'saveLogin', value: { ...value, url } }).success,
      false,
    )
  }
  assert.equal(
    commandSchema.safeParse({ type: 'revealLogin', id: '../../credentials-v1.vault' }).success,
    false,
  )
  assert.equal(
    commandSchema.safeParse({ type: 'listLogins', includePasswords: true }).success,
    false,
  )
  assert.equal(
    commandSchema.safeParse({ type: 'importLogins', filePath: '/private/passwords.csv' }).success,
    false,
  )
})
