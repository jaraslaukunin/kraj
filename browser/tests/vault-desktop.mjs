import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

test(
  'password vault is private, encrypted on disk and transfers CSV with explicit confirmation',
  {
    timeout: 50_000,
    skip: !['darwin', 'win32'].includes(process.platform),
  },
  async (t) => {
    const profile = await mkdtemp(join(tmpdir(), 'kraj-vault-desktop-'))
    const importPath = join(profile, 'import.csv')
    const exportPath = join(profile, 'export.csv')
    const vaultPath = join(profile, 'credentials-v1.vault')
    const fixture = 'manual Kraj test password: 928174!'
    await writeFile(
      importPath,
      [
        'name,url,username,password,note',
        'site,https://example.net/import,importer,synthetic transferred secret,',
        'duplicate,https://example.net/another,importer,ignored duplicate secret,',
      ].join('\n'),
    )

    let application
    t.after(async () => {
      if (application) await application.close()
      await rm(profile, { recursive: true, force: true })
    })

    async function launch() {
      application = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] })
      await application.evaluate(
        ({ clipboard, dialog, safeStorage }, args) => {
          let copied = ''
          if (args.mockKeychain) {
            const { createCipheriv, createDecipheriv, randomBytes } =
              process.getBuiltinModule('node:crypto')
            const key = Buffer.alloc(32, 7)
            safeStorage.isAsyncEncryptionAvailable = async () => true
            safeStorage.encryptStringAsync = async (value) => {
              const iv = randomBytes(12)
              const cipher = createCipheriv('aes-256-gcm', key, iv)
              const contents = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
              return Buffer.concat([iv, cipher.getAuthTag(), contents])
            }
            safeStorage.decryptStringAsync = async (value) => {
              const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12))
              decipher.setAuthTag(value.subarray(12, 28))
              const result = Buffer.concat([decipher.update(value.subarray(28)), decipher.final()])
              return { result: result.toString('utf8'), shouldReEncrypt: false }
            }
          }
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [args.importPath] })
          dialog.showSaveDialog = async () => ({ canceled: false, filePath: args.exportPath })
          dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
          clipboard.writeText = (value) => {
            copied = value
          }
          clipboard.readText = () => copied
          clipboard.clear = () => {
            copied = ''
          }
        },
        { importPath, exportPath, mockKeychain: process.env.KRAJ_TEST_MOCK_KEYCHAIN === '1' },
      )
      const page = await application.firstWindow()
      await page.locator('.browser').waitFor()
      return page
    }

    let page = await launch()
    const run = (command) => page.evaluate((input) => window.browser.run(input), command)
    await run({ type: 'settings', value: { setupComplete: true } })
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('button', { name: 'Passwords & Cards', exact: true }).click()
    await page.getByRole('button', { name: 'Add login' }).click()
    await page.getByLabel('Website URL').fill('https://example.com/a')
    await page.getByLabel('Username', { exact: true }).fill('test-user')
    await page.getByLabel('Password', { exact: true }).fill(fixture)
    await page.getByRole('button', { name: 'Save login', exact: true }).click()
    const reveal = page.getByRole('button', { name: 'Reveal password · example.com', exact: true })
    await reveal.waitFor()
    assert.equal(await page.getByText(fixture, { exact: true }).count(), 0)
    assert.equal((await readFile(vaultPath)).includes(fixture), false)
    if (process.platform !== 'win32') assert.equal((await stat(vaultPath)).mode & 0o777, 0o600)

    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus())
    await reveal.click()
    await page.getByText(fixture, { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Hide password · example.com', exact: true }).click()
    assert.equal(await page.getByText(fixture, { exact: true }).count(), 0)
    await page.getByRole('button', { name: 'Copy password · example.com', exact: true }).click()
    await page.getByText('Password copied', { exact: true }).waitFor()
    assert.equal(await application.evaluate(({ clipboard }) => clipboard.readText()), fixture)

    await page.getByRole('button', { name: 'Import passwords', exact: true }).click()
    await page.getByText('Logins imported · 1 · Rows skipped · 1', { exact: true }).waitFor()
    const records = await run({ type: 'listLogins' })
    assert.equal(records.length, 2)
    assert.ok(records.every((record) => !Object.hasOwn(record, 'password')))
    const snapshot = await page.evaluate(() => window.browser.snapshot())
    assert.equal(JSON.stringify(snapshot).includes('test-user'), false)

    await page.getByRole('button', { name: 'Export passwords', exact: true }).click()
    await page.getByText('Passwords exported', { exact: true }).waitFor()
    const exported = await readFile(exportPath, 'utf8')
    assert.match(exported, /^url,username,password\r\n/)
    assert.equal(exported.includes(fixture), true)
    assert.equal(exported.includes('ignored duplicate secret'), false)

    const opened = application.waitForEvent('window')
    await run({ type: 'private' })
    const privatePage = await opened
    await privatePage.locator('.browser').waitFor()
    await assert.rejects(
      () => privatePage.evaluate(() => window.browser.run({ type: 'listLogins' })),
      /unavailable in private windows/i,
    )

    await application.close()
    application = undefined
    page = await launch()
    const persisted = await run({ type: 'listLogins' })
    assert.equal(persisted.length, 2)
    assert.ok(persisted.some((record) => record.username === 'test-user'))
    assert.equal(
      (await readFile(join(profile, 'browser-v1.json'), 'utf8')).includes(fixture),
      false,
    )
  },
)
