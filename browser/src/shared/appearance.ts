import type { Settings } from './model'

export const styles = ['atelier', 'studio', 'classic', 'focus'] as const
export const fonts = ['system', 'rounded', 'serif', 'mono'] as const
export const effects = ['off', 'ambient', 'vivid'] as const
export const ambientPalettes = ['gemini', 'aurora', 'sunset', 'accent'] as const
export const ambientScopes = ['start', 'chrome', 'focus'] as const
export const pulseModes = ['off', 'subtle', 'lively'] as const
export const wallpapers = ['plain', 'horizon', 'dusk', 'grid'] as const
export const toolbarItems = [
  'sidebar',
  'commands',
  'ai',
  'settings',
  'downloads',
  'fullscreen',
] as const
export const languages = ['en', 'ru', 'be'] as const
export const maxSavedThemes = 48
export const maxThemeNameLength = 40
export type Language = (typeof languages)[number]
export type ToolbarItem = (typeof toolbarItems)[number]
export type AmbientPalette = (typeof ambientPalettes)[number]
export type AmbientScope = (typeof ambientScopes)[number]
export type PulseMode = (typeof pulseModes)[number]
export const languageNames = {
  en: 'English',
  ru: 'Русский',
  be: 'Беларуская',
} as const satisfies Record<Language, string>

export function isLanguage(value: string): value is Language {
  return languages.some((language) => language === value)
}

export const defaultChrome = {
  style: 'atelier',
  font: 'system',
  wallpaper: 'plain',
  effects: 'ambient',
  ambientPalette: 'gemini',
  ambientScope: 'start',
  ambientIntensity: 62,
  pulse: 'subtle',
  toolbar: ['sidebar', 'commands', 'fullscreen'] as ToolbarItem[],
  language: 'en',
} as const

export const presetLayouts = {
  atelier: {
    layout: 'vertical-left',
    addressPosition: 'top',
    compact: false,
    sidebarWidth: 232,
    tabHeight: 34,
  },
  studio: {
    layout: 'hybrid',
    addressPosition: 'side',
    compact: false,
    sidebarWidth: 260,
    tabHeight: 36,
  },
  classic: {
    layout: 'horizontal',
    addressPosition: 'top',
    compact: true,
    sidebarWidth: 232,
    tabHeight: 32,
  },
  focus: {
    layout: 'horizontal',
    addressPosition: 'bottom',
    compact: true,
    sidebarWidth: 200,
    tabHeight: 30,
  },
} satisfies Record<(typeof styles)[number], Partial<Settings>>

export function appearanceOf(settings: Settings): Settings['appearances'][number]['value'] {
  const { theme, layout, addressPosition, compact, sidebarWidth, tabHeight, sidebarCollapsed } =
    settings
  const {
    style,
    font,
    wallpaper,
    effects,
    ambientPalette,
    ambientScope,
    ambientIntensity,
    pulse,
    toolbar,
  } = settings.chrome
  return {
    theme,
    layout,
    addressPosition,
    compact,
    sidebarWidth,
    tabHeight,
    sidebarCollapsed,
    chrome: {
      style,
      font,
      wallpaper,
      effects,
      ambientPalette,
      ambientScope,
      ambientIntensity,
      pulse,
      toolbar,
    },
  }
}

export function appearancePatch(
  appearance: Settings['appearances'][number]['value'],
  settings: Settings,
): Partial<Settings> {
  return { ...appearance, chrome: { ...settings.chrome, ...appearance.chrome } }
}
