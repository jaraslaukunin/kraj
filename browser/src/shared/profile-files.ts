import { z } from 'zod'
import { maxSavedThemes } from './appearance'
import { webURL, type Entry, type Settings, type Workspace } from './model'
import {
  appearanceSchema,
  entrySchema,
  savedThemeSchema,
  settingsSchema,
  themeSchema,
  workspaceSchema,
} from './schema'
import { themeNameKey } from './theme-files'

const portableTheme = themeSchema.omit({ css: true })
const portableAppearance = appearanceSchema.extend({ theme: portableTheme })
const portableSavedTheme = savedThemeSchema.extend({ value: portableAppearance })
const windowLayout = settingsSchema.pick({
  layout: true,
  addressPosition: true,
  sidebarWidth: true,
  compact: true,
  tabHeight: true,
})
const portableSettings = settingsSchema
  .pick({
    profileName: true,
    chrome: true,
    search: true,
    restore: true,
    unloadMinutes: true,
    liveTabTarget: true,
    backgroundTabs: true,
    greeting: true,
    recent: true,
    showQuickLinks: true,
  })
  .extend({
    appIcon: settingsSchema.shape.appIcon.optional(),
    theme: portableTheme,
    windowLayout,
    appearances: z.array(portableSavedTheme).max(maxSavedThemes),
  })
const profileFile = z.strictObject({
  format: z.literal('kraj-profile'),
  version: z.literal(1),
  settings: portableSettings,
  bookmarks: z.array(entrySchema.pick({ url: true, title: true })).max(2000),
  workspaces: z.array(workspaceSchema.omit({ id: true })).max(100),
})

export type ProfileFile = z.infer<typeof profileFile>
const portableSettingsValues = z.object(portableSettings.shape)
const windowLayoutValues = z.object(windowLayout.shape)
const portableThemeValues = z.object(portableTheme.shape)

export function createProfile(
  settings: Settings,
  bookmarks: Entry[],
  workspaces: Workspace[],
): ProfileFile {
  return {
    format: 'kraj-profile',
    version: 1,
    settings: portableSettingsValues.parse({
      ...settings,
      theme: portableThemeValues.parse(settings.theme),
      windowLayout: windowLayoutValues.parse(settings),
      appearances: settings.appearances.map(({ name, value }) => ({
        name,
        value: { ...value, theme: portableThemeValues.parse(value.theme) },
      })),
    }),
    bookmarks: bookmarks.flatMap(({ url, title }) => {
      const parsed = webURL(url)
      return parsed ? [{ url: parsed.href, title }] : []
    }),
    workspaces: workspaces.map(({ name, icon, color }) => ({ name, icon, color })),
  }
}

export function decodeProfile(text: string) {
  try {
    const parsed = profileFile.safeParse(JSON.parse(text))
    if (parsed.success) return parsed.data
  } catch {
    // Invalid JSON must not change the open profile.
  }
}

export function profileSettingsPatch(
  profile: ProfileFile,
  current: Settings,
  restoreLayout: boolean,
): Partial<Settings> {
  const { theme, windowLayout, chrome, appearances, ...preferences } = profile.settings
  const names = new Set(current.appearances.map(({ name }) => themeNameKey(name)))
  const added: Settings['appearances'] = []
  for (const { name, value } of appearances) {
    if (current.appearances.length + added.length >= maxSavedThemes) break
    const key = themeNameKey(name)
    if (names.has(key)) continue
    names.add(key)
    added.push({ name, value: { ...value, theme: { ...value.theme, css: '' } } })
  }
  return {
    ...preferences,
    ...(restoreLayout ? windowLayout : {}),
    chrome: restoreLayout
      ? chrome
      : { ...chrome, style: current.chrome.style, toolbar: current.chrome.toolbar },
    theme: { ...theme, css: current.theme.css },
    appearances: [...current.appearances, ...added],
  }
}
