import './personalize.css'
import { ArrowDown, ArrowUp, Check } from 'lucide-react'
import {
  ambientPalettes,
  ambientScopes,
  effects,
  fonts,
  presetLayouts,
  pulseModes,
  styles,
  toolbarItems,
  wallpapers,
  type AmbientPalette,
  type AmbientScope,
  type PulseMode,
  type ToolbarItem,
} from '../../shared/appearance'
import type { Settings } from '../../shared/model'
import { useText } from './text'
import { IconButton } from './ui'

export const styleNames = {
  atelier: 'Atelier',
  studio: 'Studio',
  classic: 'Classic',
  focus: 'Focus',
}
const fontNames = { system: 'Onest', rounded: 'Rounded', serif: 'Serif', mono: 'Monospace' }
const wallpaperNames = { plain: 'Plain', horizon: 'Horizon', dusk: 'Dusk', grid: 'Grid' }
const ambientPaletteNames: Record<AmbientPalette, string> = {
  gemini: 'Gemini',
  aurora: 'Aurora',
  sunset: 'Sunset',
  accent: 'Accent color',
}
const ambientScopeNames: Record<AmbientScope, string> = {
  start: 'New tab and palette',
  chrome: 'Entire window',
  focus: 'Focus and loading',
}
const pulseModeNames: Record<PulseMode, string> = {
  off: 'Off',
  subtle: 'Subtle',
  lively: 'Lively',
}
export const toolbarNames = {
  sidebar: 'Sidebar',
  commands: 'Commands',
  ai: 'Ask AI',
  settings: 'Settings',
  downloads: 'Downloads',
  fullscreen: 'Full screen',
}

export function ToolbarEditor({
  settings,
  patch,
}: {
  settings: Settings
  patch: (change: Partial<Settings>) => void
}) {
  const t = useText()
  const chrome = settings.chrome
  const toolbar = chrome.toolbar
  const move = (item: ToolbarItem, direction: -1 | 1) => {
    const next = [...toolbar]
    const from = next.indexOf(item)
    const to = from + direction
    if (from < 0 || to < 0 || to >= next.length) return
    ;[next[from], next[to]] = [next[to], next[from]]
    patch({ chrome: { ...chrome, toolbar: next } })
  }
  return (
    <div className="toolbar-editor">
      {[...toolbar, ...toolbarItems.filter((item) => !toolbar.includes(item))].map((item) => {
        const index = toolbar.indexOf(item)
        return (
          <div className="toolbar-option" key={item}>
            <label>
              <input
                type="checkbox"
                className="switch"
                checked={index >= 0}
                onChange={(event) =>
                  patch({
                    chrome: {
                      ...chrome,
                      toolbar: event.target.checked
                        ? [...toolbar, item]
                        : toolbar.filter((entry) => entry !== item),
                    },
                  })
                }
              />
              <span>{t(toolbarNames[item])}</span>
            </label>
            {index >= 0 && (
              <span className="toolbar-order">
                <IconButton
                  label={t('Move up') + ' · ' + t(toolbarNames[item])}
                  disabled={index === 0}
                  onClick={() => move(item, -1)}
                >
                  <ArrowUp size={14} />
                </IconButton>
                <IconButton
                  label={t('Move down') + ' · ' + t(toolbarNames[item])}
                  disabled={index === toolbar.length - 1}
                  onClick={() => move(item, 1)}
                >
                  <ArrowDown size={14} />
                </IconButton>
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function InterfaceSettings({
  settings,
  patch,
}: {
  settings: Settings
  patch: (change: Partial<Settings>) => void
}) {
  const t = useText()
  const chrome = settings.chrome
  const edit = (value: Partial<Settings['chrome']>) => patch({ chrome: { ...chrome, ...value } })
  return (
    <div className="personalize">
      <div className="settings-intro">
        <h2>{t('Interface styles')}</h2>
        <p>{t('Start with a layout, then make it yours.')}</p>
      </div>
      <div className="style-tiles">
        {styles.map((style) => (
          <button
            key={style}
            className="style-tile"
            type="button"
            aria-pressed={chrome.style === style}
            onClick={() =>
              patch({
                ...presetLayouts[style],
                zen: false,
                sidebarCollapsed: false,
                chrome: { ...chrome, style, wallpaper: style === 'studio' ? 'horizon' : 'plain' },
              })
            }
          >
            <span className={'style-mini mini-' + style} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>
              {t(styleNames[style])}
              {chrome.style === style && <Check size={14} />}
            </span>
          </button>
        ))}
      </div>
      <div className="settings-card">
        <label className="setting-row">
          <strong>{t('Typeface')}</strong>
          <span className="setting-control">
            <select
              value={chrome.font}
              onChange={(event) => edit({ font: event.target.value as typeof chrome.font })}
            >
              {fonts.map((font) => (
                <option value={font} key={font}>
                  {t(fontNames[font])}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="setting-row">
          <strong>{t('New tab background')}</strong>
          <span className="setting-control">
            <select
              value={chrome.wallpaper}
              onChange={(event) =>
                edit({ wallpaper: event.target.value as typeof chrome.wallpaper })
              }
            >
              {wallpapers.map((wallpaper) => (
                <option value={wallpaper} key={wallpaper}>
                  {t(wallpaperNames[wallpaper])}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="setting-row">
          <span>
            <strong>{t('Interface motion')}</strong>
            <small>{t('Responsive light, loading and transitions across Kraj.')}</small>
          </span>
          <span className="setting-control">
            <select
              value={chrome.effects}
              onChange={(event) => edit({ effects: event.target.value as typeof chrome.effects })}
            >
              {effects.map((effect) => (
                <option value={effect} key={effect}>
                  {t({ off: 'Off', ambient: 'Ambient', vivid: 'Vivid' }[effect])}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="setting-row">
          <span>
            <strong>{t('Ambient palette')}</strong>
            <small>{t('Color blend for the breathing glow across Kraj.')}</small>
          </span>
          <span className="setting-control">
            <select
              value={chrome.ambientPalette}
              disabled={chrome.effects === 'off'}
              onChange={(event) => edit({ ambientPalette: event.target.value as AmbientPalette })}
            >
              {ambientPalettes.map((palette) => (
                <option value={palette} key={palette}>
                  {t(ambientPaletteNames[palette])}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="setting-row">
          <span>
            <strong>{t('Ambient reach')}</strong>
            <small>{t('Where the ambient gradient appears.')}</small>
          </span>
          <span className="setting-control">
            <select
              value={chrome.ambientScope}
              disabled={chrome.effects === 'off'}
              onChange={(event) => edit({ ambientScope: event.target.value as AmbientScope })}
            >
              {ambientScopes.map((scope) => (
                <option value={scope} key={scope}>
                  {t(ambientScopeNames[scope])}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="setting-row">
          <span>
            <strong>{t('Ambient intensity')}</strong>
            <small>{t('Controls the softness and richness of the glow.')}</small>
          </span>
          <span className="setting-control">
            <input
              type="range"
              min={0}
              max={100}
              disabled={chrome.effects === 'off'}
              value={chrome.ambientIntensity}
              onChange={(event) => edit({ ambientIntensity: event.target.valueAsNumber })}
            />
            <output>{chrome.ambientIntensity}%</output>
          </span>
        </label>
        <label className="setting-row">
          <span>
            <strong>{t('Pulsation')}</strong>
            <small>{t('Gentle breathing aura and live focus ring.')}</small>
          </span>
          <span className="setting-control">
            <select
              value={chrome.pulse}
              disabled={chrome.effects === 'off'}
              onChange={(event) => edit({ pulse: event.target.value as PulseMode })}
            >
              {pulseModes.map((mode) => (
                <option value={mode} key={mode}>
                  {t(pulseModeNames[mode])}
                </option>
              ))}
            </select>
          </span>
        </label>
      </div>
    </div>
  )
}
