import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { _electron } from 'playwright-core'

async function waitFor(reader, predicate, label, timeout = 10000) {
  const end = Date.now() + timeout
  let value
  while (Date.now() < end) {
    value = await reader()
    if (predicate(value)) return value
    await delay(65)
  }
  assert.fail(label + ': ' + JSON.stringify(value))
}

test(
  'native browsing, layouts, downloads, workspaces, persistence and private sessions',
  { timeout: 85000 },
  async (t) => {
    const profile = await mkdtemp(join(tmpdir(), 'kraj-desktop-'))
    const downloads = join(profile, 'test-downloads')
    await mkdir(downloads)
    const importPath = join(profile, 'import.html')
    const exportPath = join(profile, 'export.html')
    await writeFile(
      importPath,
      '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><A HREF="https://example.org/a?x=1&amp;y=2">Imported bookmark</A><DT><A HREF="javascript:0">Ignored bookmark</A></DL>',
    )

    let slowFixture = true
    let slowNext = true
    const server = createServer((request, response) => {
      response.setHeader('content-type', 'text/html; charset=utf-8')
      if (request.url === '/download') {
        response.setHeader('content-type', 'application/octet-stream')
        response.setHeader('content-disposition', 'attachment; filename="fixture.txt"')
        response.write('Kraj desktop ')
        setTimeout(() => response.end('download fixture'), 1200)
      } else if (request.url === '/draft') {
        response.end('<title>Draft fixture</title><textarea aria-label="Draft"></textarea>')
      } else if (request.url === '/fixture') {
        response.setHeader('set-cookie', 'fixture=regular; Path=/; SameSite=Lax; Max-Age=86400')
        const deliver = () =>
          response.end(
            '<title>Desktop fixture</title><h1>Desktop fixture</h1><p>needle needle</p><a id="next" href="/next">Next</a> <a id="popup" href="/next" target="_blank">Open in tab</a> <a id="download" href="/download">Download</a>',
          )
        if (slowFixture) {
          slowFixture = false
          setTimeout(deliver, 850)
        } else deliver()
      } else if (request.url === '/next' && slowNext) {
        slowNext = false
        setTimeout(() => response.end('<title>Second page</title><h1>Second page</h1>'), 800)
      } else {
        response.end('<title>Second page</title><h1>Second page</h1>')
      }
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    let app

    t.after(async () => {
      if (app) await app.close()
      await new Promise((resolve) => server.close(resolve))
      await rm(profile, { recursive: true, force: true })
    })
    const launch = async () => {
      app = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] })
      app.process().stderr?.on('data', (data) => {
        if (process.env.KRAJ_TEST_VERBOSE) process.stderr.write(data)
      })
      await app.evaluate(({ app }, directory) => app.setPath('downloads', directory), downloads)
      await app.evaluate(
        ({ dialog }, { importPath, exportPath }) => {
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [importPath] })
          dialog.showSaveDialogSync = () => exportPath
          dialog.showSaveDialog = async () => ({ canceled: false, filePath: exportPath })
        },
        { importPath, exportPath },
      )
      const page = await app.firstWindow()
      page.on('pageerror', (error) => {
        if (process.env.KRAJ_TEST_VERBOSE) console.error(error)
      })
      await page.locator('.browser').waitFor({ timeout: 10000 })
      return page
    }
    let page = await launch()
    const run = (input) => page.evaluate((command) => window.browser.run(command), input)
    const snapshot = () => page.evaluate(() => window.browser.snapshot())
    const active = (state) => state.tabs.find((tab) => tab.id === state.activeId)
    const guest = (path) =>
      app.evaluate(({ webContents }, url) => {
        return webContents.getAllWebContents().find((contents) => contents.getURL() === url)?.id
      }, base + path)
    const evalGuest = (id, expression) =>
      app.evaluate(
        ({ webContents }, { id, expression }) =>
          webContents.fromId(id).executeJavaScript(expression),
        { id, expression },
      )
    const clickGuest = (id, selector) =>
      app.evaluate(
        async ({ webContents }, { id, selector }) => {
          const contents = webContents.fromId(id)
          const point = await contents.executeJavaScript(`(() => {
      const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
      return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }
    })()`)
          contents.focus()
          contents.sendInputEvent({ ...point, type: 'mouseDown', button: 'left', clickCount: 1 })
          contents.sendInputEvent({ ...point, type: 'mouseUp', button: 'left', clickCount: 1 })
        },
        { id, selector },
      )
    const bounds = (id) =>
      app.evaluate(({ BrowserWindow }, id) => {
        const view = BrowserWindow.getAllWindows()
          .flatMap((win) => win.contentView.children)
          .find((child) => child.webContents?.id === id)
        return view?.getBounds()
      }, id)

    await page.getByRole('heading', { name: 'Make Kraj yours' }).waitFor()
    await page.getByLabel('Language').selectOption('ru')
    await page.getByRole('heading', { name: 'Настройте Kraj под себя' }).waitFor()
    assert.equal(await page.locator('.titlebar .mark').count(), 0)
    await page.getByLabel('Ваше имя').fill('Ada')
    await page.getByRole('button', { name: 'Продолжить' }).click()
    await page.getByRole('heading', { name: 'Обустройте своё пространство' }).waitFor()
    await page.getByRole('button', { name: 'Классика' }).click()
    await waitFor(
      snapshot,
      (state) =>
        state.settings.chrome.style === 'classic' && state.settings.layout === 'horizontal',
      'classic appearance',
    )
    await page.getByRole('button', { name: 'Ателье' }).click()
    await page.getByRole('button', { name: 'Импортировать', exact: true }).click()
    await page.getByRole('button', { name: 'Начать работу' }).click()
    await page.getByRole('heading', { name: 'Куда отправимся, Ada?' }).waitFor()
    assert.equal(await page.locator('.mark').count(), 0)
    assert.equal((await snapshot()).bookmarks[0].url, 'https://example.org/a?x=1&y=2')
    await run({ type: 'exportBookmarks' })
    assert.match(await readFile(exportPath, 'utf8'), /Imported bookmark/)
    assert.doesNotMatch(await readFile(exportPath, 'utf8'), /Ignored bookmark/)
    const localized = await snapshot()
    await run({
      type: 'settings',
      value: { chrome: { ...localized.settings.chrome, language: 'en' } },
    })
    await page.getByRole('heading', { name: 'Where to, Ada?' }).waitFor()
    const commands = page.getByRole('button', { name: 'Commands' })
    const commandBounds = await commands.boundingBox()
    assert.ok(commandBounds)
    const clickX = commandBounds.x + commandBounds.width / 2
    const clickY = commandBounds.y + commandBounds.height / 2
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.mouse.move(clickX, clickY)
    await page.mouse.down()
    assert.equal(await commands.getAttribute('data-pulse'), null)
    await page.mouse.move(clickX, clickY + 45)
    await page.mouse.up()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.mouse.move(clickX, clickY)
    await page.mouse.down()
    assert.equal(await commands.getAttribute('data-pulse'), 'true')
    assert.equal(
      await commands.evaluate((element) =>
        element
          .getAnimations({ subtree: true })
          .some((animation) => animation.effect?.pseudoElement === '::after'),
      ),
      true,
    )
    await page.mouse.move(clickX, clickY + 45)
    await page.mouse.up()
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('button', { name: 'Appearance', exact: true }).click()
    await page.getByLabel('Typeface').selectOption('serif')
    await page.getByRole('combobox', { name: /Interface motion/ }).selectOption('vivid')
    await page.getByRole('button', { name: 'Layout & Tabs', exact: true }).click()
    await page.getByRole('checkbox', { name: 'Downloads', exact: true }).check()
    await page.getByRole('button', { name: 'Move up · Downloads', exact: true }).click()
    await page.getByRole('button', { name: 'Appearance', exact: true }).click()
    await page.getByLabel('Theme name').fill('Review')
    await page.getByRole('button', { name: 'Save theme', exact: true }).click()
    await waitFor(
      snapshot,
      (state) => state.settings.appearances.some(({ name }) => name === 'Review'),
      'appearance saved',
    )
    await page.getByLabel('Typeface').selectOption('mono')
    await page.getByRole('button', { name: 'Apply theme · Review', exact: true }).click()
    const withAppearance = await waitFor(
      snapshot,
      (state) => state.settings.chrome.font === 'serif',
      'appearance reapplied',
    )
    assert.equal(withAppearance.settings.chrome.effects, 'vivid')
    assert.deepEqual(withAppearance.settings.chrome.toolbar, [
      'sidebar',
      'commands',
      'downloads',
      'fullscreen',
    ])
    if (process.env.KRAJ_TEST_SETTINGS_SCREENSHOT) {
      await page.screenshot({ path: process.env.KRAJ_TEST_SETTINGS_SCREENSHOT })
    }
    await page.getByRole('button', { name: 'Appearance', exact: true }).click()
    await page.getByRole('button', { name: 'Teal', exact: true }).click()
    await waitFor(
      snapshot,
      (state) => state.settings.theme.accent === '#26776f',
      'accent swatch applies',
    )
    const accent = page.getByLabel('Accent color HEX', { exact: true })
    await accent.fill('banana')
    await accent.press('Enter')
    await page.getByText('Enter 3 or 6 hex digits.', { exact: true }).waitFor()
    assert.equal((await snapshot()).settings.theme.accent, '#26776f')
    await accent.fill('24a')
    await accent.press('Enter')
    await waitFor(
      snapshot,
      (state) => state.settings.theme.accent === '#2244aa',
      'shorthand hex color applies',
    )
    await page.getByRole('button', { name: 'Clay', exact: true }).click()
    await waitFor(snapshot, (state) => state.settings.theme.accent === '#a6452f', 'restored accent')
    const settingsSize = await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      const original = window.getSize()
      window.setSize(760, 550)
      return original
    })
    await waitFor(
      () => page.evaluate(() => innerWidth),
      (width) => width <= 760,
      'narrow settings viewport',
    )
    assert.equal(
      await page
        .locator('.settings-view')
        .evaluate((view) => view.scrollWidth <= view.clientWidth + 2),
      true,
    )
    await app.evaluate(
      ({ BrowserWindow }, [width, height]) =>
        BrowserWindow.getAllWindows()[0].setSize(width, height),
      settingsSize,
    )
    await waitFor(
      () => page.evaluate(() => innerWidth),
      (width) => width > 760,
      'restored window size',
    )
    await page.getByRole('button', { name: 'Close settings' }).click()
    if (process.env.KRAJ_TEST_SCREENSHOT)
      await page.screenshot({ path: process.env.KRAJ_TEST_SCREENSHOT })
    const startField = page.getByLabel('Search the web')
    await startField.click()
    await page.waitForFunction(() => {
      const content = document.querySelector('.start-focus')
      return content && getComputedStyle(content, '::before').opacity === '1'
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(
      await page
        .locator('.start-focus')
        .evaluate((node) => getComputedStyle(node, '::before').transitionDuration),
      '0s',
    )
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.getByLabel('Search the web').fill(base + '/fixture')
    await page.getByLabel('Search the web').press('Enter')
    await page.locator('.start-search[aria-busy=true]').waitFor()
    assert.equal(
      await page
        .locator('.start-focus')
        .evaluate((focus) => getComputedStyle(focus, '::before').animationName),
      'submit-aura',
    )
    await waitFor(
      snapshot,
      (state) => active(state)?.loading === true,
      'real navigation is loading',
    )
    if (process.env.KRAJ_TEST_SEARCH_SCREENSHOT)
      await page.screenshot({ path: process.env.KRAJ_TEST_SEARCH_SCREENSHOT })
    const fixture = await waitFor(
      snapshot,
      (state) => active(state)?.title === 'Desktop fixture' && !active(state)?.loading,
      'fixture title',
    )
    await page.locator('.tab-list .tab-light:not([hidden])').first().waitFor()
    await page.locator('.start-search').waitFor({ state: 'detached' })
    const fixtureId = fixture.activeId
    const guestId = await waitFor(() => guest('/fixture'), Boolean, 'native guest created')
    assert.deepEqual(
      await evalGuest(guestId, '[typeof window.browser, typeof require, typeof process]'),
      ['undefined', 'undefined', 'undefined'],
    )
    await assert.rejects(run({ type: 'viewport', value: { x: -1 } }), /Invalid browser command/)
    await run({ type: 'bookmark' })
    assert.equal((await snapshot()).bookmarks[0].url, base + '/fixture')
    await evalGuest(guestId, 'window.layoutSentinel = 42')
    const left = await waitFor(
      () => bounds(guestId),
      (rect) => rect?.x > 150,
      'left viewport',
    )
    await run({ type: 'settings', value: { layout: 'vertical-right', addressPosition: 'bottom' } })
    const right = await waitFor(
      () => bounds(guestId),
      (rect) => rect?.x === 0,
      'right viewport',
    )
    assert.ok(right.width >= left.width - 2)
    await run({ type: 'settings', value: { layout: 'horizontal', addressPosition: 'top' } })
    await waitFor(
      () => bounds(guestId),
      (rect) => rect?.width > right.width,
      'horizontal viewport',
    )
    await run({ type: 'settings', value: { layout: 'hybrid', addressPosition: 'side' } })
    await waitFor(
      () => bounds(guestId),
      (rect) => rect?.x > 150,
      'hybrid viewport',
    )
    assert.equal(await evalGuest(guestId, 'window.layoutSentinel'), 42)

    await run({ type: 'focusPage' })
    await app.evaluate(({ webContents }, id) => {
      const contents = webContents.fromId(id)
      const modifiers = [process.platform === 'darwin' ? 'meta' : 'control']
      contents.sendInputEvent({ type: 'keyDown', keyCode: 'F', modifiers })
      contents.sendInputEvent({ type: 'keyUp', keyCode: 'F', modifiers })
    }, guestId)
    const find = page.getByRole('textbox', { name: 'Find on page' })
    await find.waitFor({ timeout: 8000 })
    await find.fill('needle')
    await page.getByText('1 / 2', { exact: true }).waitFor({ timeout: 8000 })
    await page.getByLabel('Close find bar').click()
    await clickGuest(guestId, '#next')
    const progress = page.getByRole('progressbar', { name: 'Opening page…' })
    await progress.waitFor()
    assert.equal(
      await progress.evaluate((bar) => {
        const area = bar.parentElement.getBoundingClientRect()
        const track = bar.getBoundingClientRect()
        return (
          bar.parentElement.classList.contains('address-field') &&
          Math.abs(track.left - area.left) < 2 &&
          Math.abs(track.width - area.width) < 3 &&
          getComputedStyle(bar).overflow === 'hidden' &&
          getComputedStyle(bar, '::before').transformOrigin.startsWith('0px')
        )
      }),
      true,
    )
    if (process.env.KRAJ_TEST_PROGRESS_SCREENSHOT)
      await progress.screenshot({ path: process.env.KRAJ_TEST_PROGRESS_SCREENSHOT })
    await progress.waitFor({ state: 'detached' })
    await waitFor(
      snapshot,
      (state) => active(state)?.url === base + '/next' && active(state)?.canBack,
      'link and back history',
    )
    await run({ type: 'back' })
    await waitFor(
      snapshot,
      (state) => active(state)?.url === base + '/fixture' && active(state)?.canForward,
      'back and forward history',
    )
    await run({ type: 'settings', value: { askDownloads: false } })
    await clickGuest(guestId, '#download')
    await waitFor(
      async () => {
        const [folder] = await readdir(downloads)
        return folder ? readdir(join(downloads, folder)) : []
      },
      (files) => files.some((file) => file.includes('.krdownload')),
      'temporary download file',
    )
    const downloaded = await waitFor(
      snapshot,
      (state) => state.downloads.some(({ status }) => status === 'completed'),
      'finished attachment',
    )
    assert.equal(downloaded.downloads[0].name, 'fixture.txt')
    const [downloadFolder] = await readdir(downloads)
    assert.equal(
      await readFile(join(downloads, downloadFolder, 'fixture.txt'), 'utf8'),
      'Kraj desktop download fixture',
    )
    await run({ type: 'settings', value: { askDownloads: true } })
    await clickGuest(guestId, '#download')
    await waitFor(
      snapshot,
      (state) => state.downloads.filter((entry) => entry.status === 'completed').length === 2,
      'chosen destination',
    )
    assert.equal(await readFile(exportPath, 'utf8'), 'Kraj desktop download fixture')
    await run({ type: 'settings', value: { askDownloads: false } })
    await clickGuest(guestId, '#popup')
    const popupState = await waitFor(
      snapshot,
      (state) => state.tabs.some((tab) => tab.id !== fixtureId && tab.url === base + '/next'),
      'popup tab',
    )
    const popup = popupState.tabs.find((tab) => tab.id !== fixtureId && tab.url === base + '/next')
    await page.getByRole('button', { name: 'Commands' }).click()
    await page.getByLabel('Search commands and sites').fill('dark theme')
    await page.getByLabel('Search commands and sites').press('ArrowDown')
    await page.getByLabel('Search commands and sites').press('Enter')
    await waitFor(
      snapshot,
      (state) => state.settings.theme.mode === 'dark',
      'palette theme command',
    )

    await run({
      type: 'saveWorkspace',
      value: { name: 'Research', color: '#555599', icon: 'book' },
    })
    const work = (await snapshot()).workspaces.find((space) => space.name === 'Research')
    assert.ok(work)
    await run({ type: 'move', id: popup.id, workspaceId: work.id })
    await run({ type: 'workspace', id: work.id })
    await run({ type: 'select', id: popup.id })
    await run({ type: 'pin', id: popup.id })
    await run({ type: 'mute', id: popup.id })
    await run({ type: 'close', id: popup.id })
    await waitFor(
      snapshot,
      (state) => !state.tabs.some(({ id }) => id === popup.id),
      'close native tab',
    )
    await run({ type: 'restore' })
    const restored = await waitFor(
      snapshot,
      (state) => active(state)?.url === base + '/next',
      'restore closed tab',
    )
    assert.equal(active(restored).pinned, true)
    assert.equal(active(restored).muted, true)
    const workGuest = await waitFor(() => guest('/next'), Boolean, 'second workspace guest active')
    assert.equal(await evalGuest(workGuest, 'document.cookie'), 'fixture=regular')
    const metrics = await run({ type: 'diagnostics' })
    assert.ok(metrics.startupMs > 0 && metrics.processes.some(({ memory }) => memory > 0))

    if (process.env.KRAJ_TEST_MEMORY) {
      await run({ type: 'new', url: base + '/draft' })
      const draft = await waitFor(() => guest('/draft'), Boolean, 'editable draft guest created')
      await evalGuest(draft, 'document.querySelector("textarea").value = "unsaved draft"')
      await run({ type: 'select', id: restored.activeId })
      await run({ type: 'settings', value: { unloadMinutes: 0, liveTabTarget: 1 } })
      await app.evaluate(() => {
        const original = Date.now
        Date.now = () => original() + 120000
      })
      const sleeping = await waitFor(
        snapshot,
        (state) => state.tabs.some((tab) => tab.id === fixtureId && tab.sleeping),
        'idle tab suspended',
        40000,
      )
      assert.equal(sleeping.tabs.find((tab) => tab.url === base + '/draft').sleeping, false)
      assert.equal(
        await evalGuest(draft, 'document.querySelector("textarea").value'),
        'unsaved draft',
      )
      assert.equal(await guest('/fixture'), undefined)
      await run({ type: 'select', id: fixtureId })
      assert.notEqual(
        await waitFor(() => guest('/fixture'), Boolean, 'suspended tab reactivated'),
        guestId,
      )
      await run({ type: 'select', id: restored.activeId })
    }

    await run({ type: 'private' })
    const privatePage = await waitFor(
      async () => {
        const pages = app
          .windows()
          .filter((candidate) => candidate !== page && candidate.url() === page.url())
        for (const candidate of pages) {
          candidate.on('pageerror', (error) => {
            if (process.env.KRAJ_TEST_VERBOSE) console.error(error)
          })
          const state = await candidate
            .evaluate(() => window.browser?.snapshot())
            .catch(() => undefined)
          if (state?.private) return candidate
        }
        return undefined
      },
      Boolean,
      'private chrome loaded',
    )
    await privatePage
      .getByRole('heading', { name: 'Private browsing' })
      .waitFor({ timeout: 5000 })
      .catch(async (error) => {
        console.error(await privatePage.locator('#root').innerText())
        throw error
      })
    await privatePage.evaluate(
      (value) => window.browser.run({ type: 'navigate', value }),
      base + '/private',
    )
    const privateContents = await waitFor(() => guest('/private'), Boolean, 'private guest created')
    assert.equal(await evalGuest(privateContents, 'document.cookie'), '')
    const privateState = await privatePage.evaluate(() => window.browser.snapshot())
    assert.equal(privateState.private, true)
    assert.deepEqual(privateState.history, [])
    assert.deepEqual(privateState.bookmarks, [])
    assert.ok(!(await snapshot()).history.some(({ url }) => url.endsWith('/private')))
    await app.close()
    app = undefined

    page = await launch()
    const persisted = await waitFor(
      snapshot,
      (state) => active(state)?.url === base + '/next',
      'restored active tab',
    )
    assert.equal(persisted.workspaceId, work.id)
    assert.equal(persisted.bookmarks[0].url, base + '/fixture')
    assert.equal(persisted.settings.layout, 'hybrid')
    assert.equal(persisted.settings.profileName, 'Ada')
    assert.equal(persisted.settings.setupComplete, true)
    const persistedGuest = await waitFor(
      () => guest('/next'),
      Boolean,
      'persisted workspace guest active',
    )
    assert.equal(await evalGuest(persistedGuest, 'document.cookie'), 'fixture=regular')
    const idle = persisted.tabs.find(({ id }) => id === fixtureId)
    assert.equal(idle?.sleeping, true)
    assert.equal(await guest('/fixture'), undefined)

    const unused = createServer()
    unused.listen(0, '127.0.0.1')
    await once(unused, 'listening')
    const unavailable = 'http://127.0.0.1:' + unused.address().port
    await new Promise((resolve) => unused.close(resolve))
    await run({ type: 'new', url: unavailable })
    const failure = page.getByRole('heading', { name: 'The site refused the connection' })
    await failure.waitFor()
    await page.getByRole('button', { name: 'Try again' }).waitFor()
    if (process.env.KRAJ_TEST_ERROR_SCREENSHOT)
      await page.screenshot({
        path: process.env.KRAJ_TEST_ERROR_SCREENSHOT,
        animations: 'disabled',
        scale: 'css',
      })
  },
)

test('theme catalog and local theme files', { timeout: 45000 }, async (t) => {
  const profile = await mkdtemp(join(tmpdir(), 'kraj-themes-'))
  const themePath = join(profile, 'preview.json')
  let app

  t.after(async () => {
    if (app) await app.close()
    await rm(profile, { recursive: true, force: true })
  })

  const launch = async () => {
    app = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] })
    const page = await app.firstWindow()
    await page.locator('.browser').waitFor({ timeout: 10000 })
    return page
  }
  let page = await launch()
  const run = (input) => page.evaluate((command) => window.browser.run(command), input)
  const snapshot = () => page.evaluate(() => window.browser.snapshot())
  const openThemes = async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('button', { name: 'Appearance', exact: true }).click()
    await page.getByRole('heading', { name: 'Theme collection', exact: true }).waitFor()
  }
  const chooseThemeFile = async (path) => {
    await app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () => ({
        canceled: selected === null,
        filePaths: selected === null ? [] : [selected],
      })
    }, path)
  }

  const initial = await snapshot()
  await run({
    type: 'settings',
    value: {
      profileName: 'Ada',
      setupComplete: true,
      chrome: { ...initial.settings.chrome, font: 'serif', effects: 'off' },
      theme: { ...initial.settings.theme, fontSize: 16 },
    },
  })
  await page.getByRole('heading', { name: 'Where to, Ada?' }).waitFor()
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await openThemes()
  assert.equal(
    await page.locator('.browser').evaluate((node) => getComputedStyle(node).colorScheme),
    'dark',
  )
  const before = (await snapshot()).settings
  const catalog = page.locator('.theme-catalog')
  const normalSize = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    const size = window.getSize()
    window.setSize(740, 540)
    return size
  })
  await waitFor(
    () => page.evaluate(() => innerWidth),
    (width) => width <= 740,
    'narrow theme collection',
  )
  assert.equal(
    await page
      .locator('.settings-view')
      .evaluate((view) => view.scrollWidth <= view.clientWidth + 2),
    true,
  )
  await app.evaluate(({ BrowserWindow }, [width, height]) => {
    BrowserWindow.getAllWindows()[0].setSize(width, height)
  }, normalSize)
  await waitFor(
    () => page.evaluate(() => innerWidth),
    (width) => width > 740,
    'restored theme collection viewport',
  )
  if (process.env.KRAJ_TEST_THEMES_SCREENSHOT)
    await page.screenshot({ path: process.env.KRAJ_TEST_THEMES_SCREENSHOT })

  await catalog.getByRole('button', { name: 'Your themes', exact: true }).press('Enter')
  await page
    .getByRole('heading', { name: 'Your themes', exact: true })
    .and(page.locator(':focus'))
    .waitFor()
  const glacier = catalog.getByRole('button', { name: 'Apply Glacier', exact: true })
  await catalog.getByRole('button', { name: 'Dark themes', exact: true }).click()
  const midnight = catalog.getByRole('button', { name: 'Apply After Hours', exact: true })
  await midnight.waitFor()
  assert.equal(await glacier.count(), 0)
  assert.deepEqual((await snapshot()).settings, before)
  await midnight.click()
  await waitFor(
    snapshot,
    ({ settings }) => settings.theme.mode === 'dark',
    'dark catalog theme selected',
  )

  await catalog.getByRole('button', { name: 'Light themes', exact: true }).click()
  await glacier.focus()
  await glacier.press('Enter')
  const light = await waitFor(
    snapshot,
    ({ settings }) => settings.theme.mode === 'light' && settings.theme.accent === '#2561a8',
    'catalog theme selected',
  )
  assert.equal(light.settings.theme.fontSize, 16)
  assert.equal(light.settings.profileName, 'Ada')
  assert.equal(light.settings.layout, before.layout)
  assert.equal(light.settings.chrome.effects, 'off')
  assert.equal(light.settings.chrome.font, 'rounded')
  assert.deepEqual(light.settings.chrome.toolbar, before.chrome.toolbar)
  await catalog.getByRole('button', { name: 'Glacier active', exact: true }).waitFor()
  assert.equal(
    await page.locator('.browser').evaluate((node) => getComputedStyle(node).colorScheme),
    'light',
  )

  await page.getByLabel('Theme name').fill('Review')
  await page.getByRole('button', { name: 'Save theme', exact: true }).click()
  const saved = await waitFor(
    snapshot,
    ({ settings }) => settings.appearances.some(({ name }) => name === 'Review'),
    'catalog theme saved',
  )
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, themePath)
  await page.getByRole('button', { name: 'Export theme · Review', exact: true }).click()
  const exportedText = await waitFor(
    () => readFile(themePath, 'utf8').catch(() => undefined),
    Boolean,
    'saved theme export',
  )
  const exported = JSON.parse(exportedText)
  assert.equal(exported.version, 3)
  assert.equal(exported.name, 'Review')
  assert.equal(exported.appearance.theme.accent, '#2561a8')
  assert.equal(Object.hasOwn(exported.appearance, 'profileName'), false)
  assert.equal(Object.hasOwn(exported.appearance.chrome, 'language'), false)

  await chooseThemeFile(null)
  assert.equal((await run({ type: 'importTheme' })).status, 'cancelled')
  assert.deepEqual((await snapshot()).settings, saved.settings)
  await chooseThemeFile(themePath)
  await writeFile(themePath, '{ broken JSON')
  await assert.rejects(run({ type: 'importTheme' }), /valid Kraj theme/i)
  assert.deepEqual((await snapshot()).settings, saved.settings)
  await writeFile(themePath, ' '.repeat(160000))
  await assert.rejects(run({ type: 'importTheme' }), /too large/i)
  assert.deepEqual((await snapshot()).settings, saved.settings)

  const legacy = { ...before.theme, accent: '#92512d', transparency: true }
  await writeFile(themePath, JSON.stringify({ version: 1, theme: legacy }))
  await page.getByRole('button', { name: 'Import theme', exact: true }).click()
  const imported = await waitFor(
    snapshot,
    ({ settings }) =>
      settings.theme.accent === legacy.accent &&
      settings.appearances.some(({ value }) => value.theme.accent === legacy.accent),
    'legacy theme imported and saved',
  )
  assert.equal(imported.settings.layout, before.layout)
  assert.equal(imported.settings.chrome.language, before.chrome.language)
  await waitFor(
    () => page.locator('.browser').getAttribute('data-vibrancy'),
    (value) => value === String(process.platform === 'darwin'),
    'native sidebar vibrancy platform preference',
  )

  const versionTwo = { ...exported.appearance, theme: { ...legacy, accent: '#395e83' } }
  await writeFile(themePath, JSON.stringify({ version: 2, appearance: versionTwo }))
  assert.equal((await run({ type: 'importTheme' })).status, 'imported')
  assert.equal((await snapshot()).settings.theme.accent, '#395e83')

  const chooseCss = async (choice) =>
    app.evaluate(({ dialog }, response) => {
      dialog.showMessageBox = async () => ({ response, checkboxChecked: false })
    }, choice)
  const css = '.browser { --kraj-test-theme: verified; }'
  const cssAppearance = { ...versionTwo, theme: { ...versionTwo.theme, css } }
  await writeFile(
    themePath,
    JSON.stringify({ version: 3, name: 'With CSS', appearance: cssAppearance }),
  )
  const beforeCss = (await snapshot()).settings
  await chooseCss(2)
  assert.equal((await run({ type: 'importTheme' })).status, 'cancelled')
  assert.deepEqual((await snapshot()).settings, beforeCss)
  await chooseCss(0)
  assert.equal((await run({ type: 'importTheme' })).cssOmitted, true)
  assert.equal((await snapshot()).settings.theme.css, '')
  await chooseCss(1)
  assert.equal((await run({ type: 'importTheme' })).cssOmitted, false)
  assert.equal((await snapshot()).settings.theme.css, css)
  await waitFor(
    () =>
      page
        .locator('.browser')
        .evaluate((node) => getComputedStyle(node).getPropertyValue('--kraj-test-theme').trim()),
    (value) => value === 'verified',
    'explicitly imported CSS applied',
  )

  await writeFile(themePath, exportedText)
  await page.getByRole('button', { name: 'Import theme', exact: true }).click()
  await waitFor(
    snapshot,
    ({ settings }) =>
      settings.theme.accent === '#2561a8' &&
      settings.appearances.some(({ name }) => name === 'Review (2)'),
    'theme export and import round trip',
  )
  await page.getByRole('button', { name: 'Apply theme · Review', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Rename theme · Review (2)', exact: true }).click()
  await page.getByLabel('New theme name').fill('Review copy')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await page
    .getByRole('button', { name: 'Rename theme · Review copy', exact: true })
    .and(page.locator(':focus'))
    .waitFor()
  await page.getByRole('button', { name: 'Remove theme · Review', exact: true }).click()
  await page.getByText('Remove this saved theme?', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await waitFor(
    snapshot,
    ({ settings }) => settings.appearances.every(({ name }) => name !== 'Review'),
    'saved theme removed',
  )
  await page.getByLabel('Theme name').and(page.locator(':focus')).waitFor()

  await app.close()
  app = undefined
  page = await launch()
  const persisted = await snapshot()
  assert.equal(persisted.settings.theme.accent, '#2561a8')
  assert.ok(persisted.settings.appearances.some(({ name }) => name === 'Review copy'))
  assert.ok(persisted.settings.appearances.every(({ name }) => name !== 'Review'))
  assert.equal(persisted.settings.theme.css, '')
  assert.equal(persisted.settings.profileName, 'Ada')
})
