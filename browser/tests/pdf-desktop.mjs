import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

function samplePDF() {
  const objects = [
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Count 1 /Kids [3 0 R]>>',
    '<</Type /Page /Parent 2 0 R /MediaBox [0 0 300 300]>>',
  ]
  let text = '%PDF-1.4\n'
  const offsets = [0]
  for (const [index, object] of objects.entries()) {
    offsets.push(text.length)
    text += `${index + 1} 0 obj\n${object}\nendobj\n`
  }
  const xref = text.length
  text += 'xref\n0 4\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) text += String(offset).padStart(10, '0') + ' 00000 n \n'
  return text + 'trailer\n<</Size 4 /Root 1 0 R>>\nstartxref\n' + xref + '\n%%EOF\n'
}

test('PDF viewer and explicit OpenAI handoff', { timeout: 55000 }, async (t) => {
  const pdf = samplePDF()
  const profile = await mkdtemp(join(tmpdir(), 'kraj-pdf-desktop-'))
  const local = join(profile, 'Homework.pdf')
  await writeFile(local, pdf)
  const server = createServer((request, response) => {
    if (request.url === '/document') {
      response.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Cache-Control': 'max-age=300',
        ETag: '"fixture"',
      })
      response.end(pdf)
    } else {
      response.writeHead(200, { 'Content-Type': 'text/html' })
      response.end('<title>Regular page</title> regular page')
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const desktop = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] })
  t.after(async () => {
    await desktop.close()
    await new Promise((done) => server.close(done))
    await rm(profile, { recursive: true, force: true })
  })
  const fixtureKey = 'sk-pdf-desktop-fixture'
  await desktop.evaluate(({ dialog, safeStorage }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
    safeStorage.isAsyncEncryptionAvailable = async () => true
    safeStorage.getSelectedStorageBackend = () => 'kwallet6'
    safeStorage.encryptStringAsync = async (value) =>
      Buffer.from(value.split('').reverse().join(''))
    safeStorage.decryptStringAsync = async (bytes) => ({
      result: bytes.toString().split('').reverse().join(''),
      shouldReEncrypt: false,
    })
    globalThis.pdfRequests = []
    const fetch = globalThis.fetch
    globalThis.fetch = async (url, options) => {
      if (url !== 'https://api.openai.com/v1/responses') return fetch(url, options)
      globalThis.pdfRequests.push({
        bearer: options.headers.Authorization,
        body: JSON.parse(options.body),
      })
      return Response.json({
        output: [
          { type: 'message', content: [{ type: 'output_text', text: 'Homework summary.' }] },
        ],
      })
    }
  }, local)
  const requests = () => desktop.evaluate(() => globalThis.pdfRequests)
  const page = await desktop.firstWindow()
  await page.locator('.browser').waitFor()
  const run = (input) => page.evaluate((command) => window.browser.run(command), input)
  const popupPage = async (name) => {
    const isPopup = (candidate) => candidate.url().includes('pdf-popup=1')
    for (let attempt = 0; attempt < 100; attempt++) {
      const popup = desktop.context().pages().find(isPopup)
      if (
        popup &&
        (!name ||
          (await popup
            .getByText(name, { exact: true })
            .isVisible()
            .catch(() => false)))
      ) {
        return popup
      }
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    throw new Error('PDF popup did not open')
  }
  const viewBounds = () =>
    desktop.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]
        .contentView.children.filter((view) => view.webContents?.getURL())
        .map((view) => ({ url: view.webContents.getURL(), bounds: view.getBounds() })),
    )

  await run({ type: 'settings', value: { setupComplete: true } })
  await run({ type: 'navigate', value: origin + '/not-a-document.pdf' })
  const slot = page.locator('.site-background')
  await slot.waitFor()
  assert.equal(
    desktop
      .context()
      .pages()
      .some((candidate) => candidate.url().includes('pdf-popup=1')),
    false,
  )
  await run({ type: 'navigate', value: origin + '/document' })
  let popup = await popupPage()
  await popup.getByRole('button', { name: 'Web chat', exact: true }).waitFor()
  const bounds = await viewBounds()
  const guest = bounds.find((entry) => entry.url === origin + '/document').bounds
  const overlay = bounds.find((entry) => entry.url.includes('pdf-popup=1')).bounds
  assert.ok(overlay.width < guest.width && overlay.height < 100)
  assert.ok(overlay.x > guest.x && overlay.y > guest.y)
  assert.ok(overlay.x + overlay.width < guest.x + guest.width)
  assert.ok(overlay.y + overlay.height < guest.y + guest.height)
  await popup.getByRole('button', { name: 'Dismiss PDF actions' }).click()
  await page.getByRole('button', { name: 'PDF actions', exact: true }).click()
  popup = await popupPage()
  await popup.getByRole('button', { name: 'Web chat', exact: true }).click()
  await popup.getByRole('button', { name: 'Open web chat and attach PDF', exact: true }).waitFor()
  assert.deepEqual(
    (await viewBounds()).find((entry) => entry.url === origin + '/document').bounds,
    guest,
  )
  assert.equal(await popup.getByRole('button', { name: 'Connect OpenAI', exact: true }).count(), 0)
  await popup.getByRole('button', { name: 'Via OpenAI API', exact: true }).click()
  await popup.getByRole('button', { name: 'Connect OpenAI', exact: true }).waitFor()
  assert.deepEqual(await requests(), [])

  await run({ type: 'pdfSaveKey', value: fixtureKey })
  const send = () => popup.getByRole('button', { name: 'Send to OpenAI', exact: true })
  await send().waitFor()
  assert.deepEqual(await requests(), [])
  const encrypted = await readFile(join(profile, 'openai-pdf-credential.enc'), 'utf8')
  assert.equal(encrypted.includes(fixtureKey), false)
  assert.equal((await page.evaluate(() => window.browser.snapshot())).pdfAIConfigured, true)
  assert.equal(
    JSON.stringify(await page.evaluate(() => window.browser.snapshot())).includes(fixtureKey),
    false,
  )

  // Loopback documents never get forwarded from an opened web tab. The user can choose a local copy.
  await send().click()
  await popup.getByRole('button', { name: 'Choose saved PDF…', exact: true }).waitFor()
  assert.deepEqual(await requests(), [])

  await run({ type: 'pdfOpenLocal' })
  popup = await popupPage('Homework.pdf')
  assert.deepEqual(await requests(), [])
  const active = await page.evaluate(async () => {
    const state = await window.browser.snapshot()
    return state.tabs.find(({ id }) => id === state.activeId)
  })
  assert.equal(active.pdf.kind, 'local')
  assert.equal(active.url.startsWith('kraj-pdf:'), true)
  assert.equal(active.url.includes(profile), false)

  await popup.getByRole('button', { name: 'Web chat', exact: true }).click()
  await popup.getByRole('button', { name: 'Via OpenAI API', exact: true }).click()
  await send().click()
  await popup.getByText('Homework summary.', { exact: true }).waitFor()
  const [submitted] = await requests()
  assert.equal((await requests()).length, 1)
  assert.equal(submitted.bearer, 'Bearer ' + fixtureKey)
  assert.equal(submitted.body.store, false)
  assert.equal(
    submitted.body.input[0].content[0].file_data,
    'data:application/pdf;base64,' + Buffer.from(pdf).toString('base64'),
  )

  await run({ type: 'navigate', value: origin + '/away' })
  await assert.rejects(
    run({ type: 'pdfSend', id: active.pdf.id, chooseCopy: false }),
    /open PDF has changed/i,
  )
  assert.equal((await requests()).length, 1)
  await run({ type: 'new', url: origin + '/readable' })
  await page.waitForFunction(async (url) => {
    const state = await window.browser.snapshot()
    return state.tabs.some(
      (tab) =>
        tab.id === state.activeId && tab.url === url && tab.ready && tab.title === 'Regular page',
    )
  }, origin + '/readable')
  await desktop.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false })
    const fetch = globalThis.fetch
    globalThis.fetch = async (url, options) => {
      if (!String(url).endsWith('/api/chat')) return fetch(url, options)
      const message = JSON.parse(options.body).messages.at(-1).content
      return Response.json({
        message: {
          content: message.includes('regular page') ? 'Text received' : 'Missing context',
        },
      })
    }
  })
  for (let attempt = 0; attempt < 40; attempt++) {
    if (
      await desktop.evaluate(
        ({ webContents }, url) =>
          webContents
            .getAllWebContents()
            .some((contents) => contents.getURL() === url && !contents.isLoadingMainFrame()),
        origin + '/readable',
      )
    )
      break
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  const answer = await run({ type: 'aiAsk', prompt: 'Summarize', includePage: true })
  assert.equal(answer.answer, 'Text received')

  await desktop.evaluate(({ app }, file) => {
    app.emit('second-instance', {}, ['Kraj', file])
  }, local)
  popup = await popupPage('Homework.pdf')

  const newWindow = desktop.waitForEvent('window')
  await run({ type: 'private' })
  const privatePage = await newWindow
  await privatePage.locator('.browser').waitFor()
  await assert.rejects(
    privatePage.evaluate(() => window.browser.run({ type: 'pdfOpenLocal' })),
    /regular windows only/i,
  )
  await privatePage.close()

  await desktop.evaluate(({ session }) => {
    globalThis.signedIntoPdfFixture = false
    session.fromPartition('persist:kraj-web').protocol.handle('https', (request) => {
      const url = new URL(request.url)
      if (url.href === 'https://other-chat.example/workspace') {
        return Response.redirect('https://login.example/')
      }
      if (
        url.href === 'https://login.example/' ||
        url.href === 'https://other-chat.example/composer'
      ) {
        return new Response(
          '<title>Upload fixture</title><input type="file" accept=".pdf" onchange="document.title = this.files[0].name">',
          { headers: { 'Content-Type': 'text/html' } },
        )
      }
      if (url.origin !== 'https://chatgpt.com') return new Response(null, { status: 404 })
      return new Response(
        globalThis.signedIntoPdfFixture
          ? '<title>Composer</title><input type="file" accept=".pdf" onchange="document.title = this.files[0].name">'
          : '<title>Sign in</title>',
        { headers: { 'Content-Type': 'text/html' } },
      )
    })
  })
  const pdfId = await page.evaluate(async () => {
    const state = await window.browser.snapshot()
    return state.tabs.find((tab) => tab.id === state.activeId)?.pdf?.id
  })
  assert.ok(pdfId)
  await run({ type: 'pdfWebOpen', id: pdfId, provider: 'chatgpt' })
  await page.waitForFunction(() =>
    window.browser.snapshot().then((state) => state.pendingPdf?.name === 'Homework.pdf'),
  )
  const saved = await readFile(join(profile, 'pending-web-pdf.enc'), 'utf8')
  assert.ok(!saved.includes(Buffer.from(pdf).toString('base64')))
  await page.waitForFunction(() =>
    window.browser
      .snapshot()
      .then((state) =>
        state.tabs.some(
          (tab) => tab.id === state.activeId && tab.title === 'Sign in' && !tab.loading,
        ),
      ),
  )
  // The signed-out page has already used its attachment attempts.
  await new Promise((resolve) => setTimeout(resolve, 3400))
  await desktop.evaluate(() => {
    globalThis.signedIntoPdfFixture = true
  })
  await run({ type: 'reload' })
  await page.waitForFunction(() =>
    window.browser
      .snapshot()
      .then(
        (state) =>
          state.pendingPdf?.attached &&
          state.tabs.some(
            (tab) => tab.title === 'Homework.pdf' && tab.url === 'https://chatgpt.com/',
          ),
      ),
  )
  await run({ type: 'pdfWebDiscard' })
  assert.equal((await page.evaluate(() => window.browser.snapshot())).pendingPdf, undefined)

  await desktop.evaluate(({ app }, file) => {
    app.emit('second-instance', {}, ['Kraj', file])
  }, local)
  popup = await popupPage('Homework.pdf')
  await popup.getByRole('button', { name: 'Web chat', exact: true }).click()
  const panel = popup.locator('.pdf-handoff')
  await panel.getByText('Homework.pdf', { exact: true }).waitFor()
  await panel.getByRole('combobox', { name: 'Web chat' }).selectOption('custom')
  const address = panel.getByRole('textbox', { name: 'HTTPS address of the web chat' })
  const open = panel.getByRole('button', { name: 'Open web chat and attach PDF' })
  await address.fill('http://other-chat.example/workspace')
  assert.equal(await open.isEnabled(), false)
  await address.fill('https://other-chat.example/workspace')
  await open.click()
  await page.waitForFunction(async () => {
    const state = await window.browser.snapshot()
    return state.tabs.some(
      (tab) => tab.id === state.activeId && tab.url === 'https://login.example/' && tab.ready,
    )
  })
  await run({ type: 'pdfWebAttach' })
  assert.equal((await page.evaluate(() => window.browser.snapshot())).pendingPdf.attached, false)
  const manualCopy = join(profile, 'Manual.pdf')
  await desktop.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, manualCopy)
  await run({ type: 'pdfWebSaveCopy' })
  assert.deepEqual(await readFile(manualCopy), Buffer.from(pdf))
  await run({ type: 'navigate', value: 'https://other-chat.example/composer' })
  await page.waitForFunction(async () => {
    const state = await window.browser.snapshot()
    return (
      state.pendingPdf?.attached &&
      state.tabs.some((tab) => tab.id === state.activeId && tab.title === 'Homework.pdf')
    )
  })
  await run({ type: 'pdfWebDiscard' })
})
