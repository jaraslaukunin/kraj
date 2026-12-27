import { defaultSettings, type Settings, type Theme } from '../../shared/model'

type PresetTheme = Pick<Theme, 'mode' | 'accent' | 'background' | 'gradient' | 'radius'>
type PresetChrome = Pick<Settings['chrome'], 'font' | 'wallpaper'> &
  Partial<
    Pick<
      Settings['chrome'],
      'ambientPalette' | 'ambientScope' | 'ambientIntensity' | 'pulse' | 'effects'
    >
  >

export type ThemePreset = {
  name: string
  description: string
  theme: PresetTheme
  chrome: PresetChrome
}

export const themePresets = [
  {
    name: 'System',
    description: 'Follows your device.',
    theme: {
      mode: 'system',
      accent: defaultSettings.theme.accent,
      background: defaultSettings.theme.background,
      gradient: defaultSettings.theme.gradient,
      radius: defaultSettings.theme.radius,
    },
    chrome: { font: defaultSettings.chrome.font, wallpaper: defaultSettings.chrome.wallpaper },
  },
  {
    name: 'Glacier',
    description: 'Cold blue and soft white.',
    theme: {
      mode: 'light',
      accent: '#2561a8',
      background: '#edf8ff',
      gradient: false,
      radius: 16,
    },
    chrome: { font: 'rounded', wallpaper: 'plain' },
  },
  {
    name: 'After Hours',
    description: 'Lavender against deep violet.',
    theme: {
      mode: 'dark',
      accent: '#a99df5',
      background: '#1b1a21',
      gradient: false,
      radius: 17,
    },
    chrome: { font: 'rounded', wallpaper: 'plain' },
  },
  {
    name: 'Sandstone',
    description: 'Warm paper and clay.',
    theme: {
      mode: 'light',
      accent: '#a04732',
      background: '#f8f0e2',
      gradient: false,
      radius: 8,
    },
    chrome: { font: 'serif', wallpaper: 'plain' },
  },
  {
    name: 'Canopy',
    description: 'Fern green with a hint of mist.',
    theme: {
      mode: 'light',
      accent: '#316d53',
      background: '#edf1e9',
      gradient: false,
      radius: 19,
    },
    chrome: { font: 'system', wallpaper: 'plain' },
  },
  {
    name: 'Terminal',
    description: 'Lime on ink, with a precise grid.',
    theme: {
      mode: 'dark',
      accent: '#b8d779',
      background: '#181d17',
      gradient: false,
      radius: 4,
    },
    chrome: { font: 'mono', wallpaper: 'grid' },
  },
] as const satisfies readonly ThemePreset[]

export function isActivePreset(preset: ThemePreset, settings: Settings) {
  const { theme, chrome } = settings
  return (
    preset.theme.mode === theme.mode &&
    preset.theme.accent === theme.accent.toLowerCase() &&
    preset.theme.background === theme.background.toLowerCase() &&
    preset.theme.gradient === theme.gradient &&
    preset.theme.radius === theme.radius &&
    preset.chrome.font === chrome.font &&
    preset.chrome.wallpaper === chrome.wallpaper &&
    (preset.chrome.ambientPalette === undefined ||
      preset.chrome.ambientPalette === chrome.ambientPalette) &&
    (preset.chrome.ambientScope === undefined ||
      preset.chrome.ambientScope === chrome.ambientScope) &&
    (preset.chrome.pulse === undefined || preset.chrome.pulse === chrome.pulse)
  )
}
