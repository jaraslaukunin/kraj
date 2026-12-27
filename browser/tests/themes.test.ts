import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appearanceOf, appearancePatch, maxThemeNameLength } from '../src/shared/appearance'
import { defaultDatabase } from '../src/shared/model'
import { availableThemeName, decodeThemeFile } from '../src/shared/theme-files'

test('theme files decode for all versions and preserve v2 appearance defaults', () => {
  const settings = defaultDatabase().settings
  const appearance = appearanceOf(settings)
  const { effects, ambientPalette, ambientScope, ambientIntensity, pulse, ...legacyChrome } =
    appearance.chrome
  assert.deepEqual(decodeThemeFile(JSON.stringify({ version: 1, theme: settings.theme })), {
    version: 1,
    theme: settings.theme,
  })
  assert.deepEqual(
    decodeThemeFile(
      JSON.stringify({
        version: 2,
        appearance: { ...appearance, chrome: legacyChrome },
      }),
    ),
    {
      version: 2,
      appearance: {
        ...appearance,
        chrome: {
          ...legacyChrome,
          effects,
          ambientPalette,
          ambientScope,
          ambientIntensity,
          pulse,
        },
      },
    },
  )
  const named = { version: 3, name: 'Лёд', appearance }
  assert.deepEqual(decodeThemeFile(JSON.stringify(named)), named)
})

test('theme files reject malformed data and carry only appearance preferences', () => {
  const settings = defaultDatabase().settings
  const appearance = appearanceOf(settings)
  assert.equal(decodeThemeFile('{'), undefined)
  assert.equal(decodeThemeFile(JSON.stringify({ version: 99, appearance })), undefined)
  assert.equal(
    decodeThemeFile(
      JSON.stringify({ version: 3, name: 'A', appearance: { ...appearance, search: 'Google' } }),
    ),
    undefined,
  )
  assert.equal(
    decodeThemeFile(
      JSON.stringify({
        version: 3,
        name: 'A',
        appearance: { ...appearance, chrome: { ...appearance.chrome, language: 'en' } },
      }),
    ),
    undefined,
  )
  const local = {
    ...settings,
    profileName: 'Ada',
    chrome: { ...settings.chrome, language: 'ru' as const },
  }
  const patch = appearancePatch(appearance, local)
  assert.equal(patch.chrome?.language, 'ru')
  assert.equal(Object.hasOwn(patch, 'profileName'), false)
  assert.equal(Object.hasOwn(patch, 'search'), false)
})

test('imports keep existing names without collisions or overflowing the saved name limit', () => {
  assert.equal(availableThemeName('  Review  ', ['review', 'Review (2)']), 'Review (3)')
  assert.equal(availableThemeName('Café', ['CAFE\u0301']), 'Café (2)')
  const longName = 'я'.repeat(maxThemeNameLength)
  const unique = availableThemeName(longName, [longName])
  assert.equal(unique.length, maxThemeNameLength)
  assert.ok(unique.endsWith(' (2)'))
  assert.equal(availableThemeName('x'.repeat(39) + ' from file', []), 'x'.repeat(39))
  assert.equal(availableThemeName('x'.repeat(39) + '🌙', []), 'x'.repeat(39))
})
