import { useState, type CSSProperties } from 'react'
import { ArrowDown, Check } from 'lucide-react'
import type { Settings } from '../../shared/model'
import { isActivePreset, themePresets, type ThemePreset } from './theme-presets'
import { useText } from './text'
import './theme-catalog.css'

const filters = [
  ['all', 'All'],
  ['light', 'Light themes'],
  ['dark', 'Dark themes'],
] as const
const modes = { light: 'Light', dark: 'Dark' } as const

function ThemePreview({ preset }: { preset: ThemePreset }) {
  const { theme, chrome } = preset
  const colors = {
    '--preview-accent': theme.accent,
    '--preview-paper': theme.background || undefined,
  } as CSSProperties
  return (
    <span
      className="theme-preview"
      style={colors}
      data-mode={theme.mode}
      data-font={chrome.font}
      aria-hidden="true"
    >
      <span className="theme-specimen">Aa</span>
      <span className="theme-preview-swatches">
        <i />
        <i />
        <i />
      </span>
    </span>
  )
}

export function ThemeCatalog({
  settings,
  onApply,
  onOpenLibrary,
}: {
  settings: Settings
  onApply: (value: Partial<Settings>) => void
  onOpenLibrary: () => void
}) {
  const t = useText()
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all')
  const themes = themePresets.filter((preset) => filter === 'all' || preset.theme.mode === filter)

  return (
    <section className="theme-catalog" aria-labelledby="theme-catalog-title">
      <div className="theme-catalog-header">
        <div>
          <h2 id="theme-catalog-title">{t('Theme collection')}</h2>
          <p>{t('Fine-tune a theme’s colors and shape in Appearance.')}</p>
        </div>
        <button
          type="button"
          className="button theme-library-jump"
          aria-controls="theme-library-title"
          onClick={onOpenLibrary}
        >
          <ArrowDown size={15} />
          {t('Your themes')}
        </button>
      </div>
      <div className="theme-catalog-controls">
        <div className="theme-segments theme-filter" role="group" aria-label={t('Theme tone')}>
          {filters.map(([value, name]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {t(name)}
            </button>
          ))}
        </div>
      </div>
      <ul className="theme-catalog-grid">
        {themes.map((preset) => {
          const active = isActivePreset(preset, settings)
          const name = t(preset.name)
          return (
            <li key={preset.name}>
              <button
                type="button"
                className="theme-catalog-card"
                aria-label={t(active ? '{name} active' : 'Apply {name}').replace('{name}', name)}
                aria-describedby={`theme-description-${preset.name.toLowerCase().replaceAll(' ', '-')}`}
                aria-pressed={active}
                onClick={() => {
                  if (active) return
                  onApply({
                    theme: { ...settings.theme, ...preset.theme },
                    chrome: { ...settings.chrome, ...preset.chrome },
                  })
                }}
              >
                <ThemePreview preset={preset} />
                <span className="theme-catalog-copy">
                  <span className="theme-catalog-meta">
                    <strong>{name}</strong>
                    {preset.theme.mode !== 'system' && <small>{t(modes[preset.theme.mode])}</small>}
                  </span>
                  <span
                    className="theme-catalog-description"
                    id={`theme-description-${preset.name.toLowerCase().replaceAll(' ', '-')}`}
                  >
                    {t(preset.description)}
                  </span>
                  <span className="theme-catalog-action" aria-hidden="true">
                    {active ? <Check size={15} /> : t('Apply')}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
