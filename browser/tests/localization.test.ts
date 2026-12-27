import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isLanguage, languages } from '../src/shared/appearance'
import { commandSchema } from '../src/shared/ipc'
import { defaultDatabase } from '../src/shared/model'
import { defaultAppIcon } from '../src/shared/app-icon'
import { databaseSchema } from '../src/shared/schema'
import { translate } from '../src/shared/text'

test('English, Russian and Belarusian remain valid in saved profiles and settings commands', () => {
  for (const language of languages) {
    const profile = defaultDatabase()
    profile.settings.chrome.language = language
    const persisted = databaseSchema.parse(JSON.parse(JSON.stringify(profile)))
    assert.equal(persisted.settings.chrome.language, language)
    assert.equal(isLanguage(language), true)
    assert.equal(
      commandSchema.safeParse({
        type: 'settings',
        value: { chrome: persisted.settings.chrome },
      }).success,
      true,
    )
  }
  assert.equal(isLanguage('by'), false)
  assert.deepEqual(languages, ['en', 'ru', 'be'])
})

test('Belarusian covers onboarding, browser settings, passwords, networking and PDF actions', () => {
  assert.equal(translate('be', 'Make Kraj yours'), 'Наладзьце Kraj пад сябе')
  assert.equal(translate('be', 'Where to, {name}?'), 'Куды рушым, {name}?')
  assert.equal(translate('be', 'Settings'), 'Налады')
  assert.equal(translate('be', 'Save login'), 'Захаваць уліковы запіс')
  assert.equal(translate('be', 'Block ads and trackers'), 'Блакаваць рэкламу і трэкеры')
  assert.equal(translate('be', 'Open PDF…'), 'Адкрыць PDF…')
  assert.equal(translate('be', 'Ambient palette'), 'Палітра свячэння')
  assert.equal(translate('be', 'Pulsation'), 'Пульсацыя')
  assert.equal(translate('ru', 'Ambient palette'), 'Палитра свечения')
  assert.equal(translate('ru', 'Gemini Glow'), 'Сияние Gemini')
  assert.equal(translate('ru', 'Bookmarks bar'), 'Панель закладок')
  assert.equal(translate('ru', 'Ask AI'), 'Спросить ИИ')
  assert.equal(translate('be', 'Bookmarks bar'), 'Панэль закладак')
  assert.equal(translate('be', 'Ask AI'), 'Спытаць ШІ')
  assert.equal(translate('ru', 'Settings'), 'Настройки')
  assert.equal(translate('en', 'Settings'), 'Settings')
  assert.equal(translate('be', 'unknown label'), 'unknown label')
  assert.equal(translate('be', 'toString'), 'toString')
})

test('old profiles default to the classic icon and new icon preferences are validated', () => {
  const profile = defaultDatabase()
  const { appIcon, ...legacySettings } = profile.settings
  assert.equal(appIcon, defaultAppIcon)
  assert.equal(
    databaseSchema.parse({ ...profile, settings: legacySettings }).settings.appIcon,
    defaultAppIcon,
  )
  for (const [value, valid] of [
    ['indigo', true],
    ['graphite', true],
    ['../other', false],
  ] as const) {
    assert.equal(
      commandSchema.safeParse({ type: 'settings', value: { appIcon: value } }).success,
      valid,
    )
  }
})
