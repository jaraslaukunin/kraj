import { appIcons, type AppIcon } from '../../shared/app-icon'
import classic from '../../assets/app-icons/classic.png'
import graphite from '../../assets/app-icons/graphite.png'
import indigo from '../../assets/app-icons/indigo.png'
import { useText } from './text'
import './app-icon-settings.css'

const variants = {
  classic: { image: classic, title: 'Classic' },
  indigo: { image: indigo, title: 'Indigo' },
  graphite: { image: graphite, title: 'Graphite' },
} satisfies Record<AppIcon, { image: string; title: string }>

export function AppIconSettings({
  value,
  onChange,
  platform,
}: {
  value: AppIcon
  onChange: (icon: AppIcon) => void
  platform: string
}) {
  const t = useText()
  return (
    <div className="app-icon-settings">
      <div className="app-icon-options" role="group" aria-label={t('App icon')}>
        {appIcons.map((icon) => (
          <button
            type="button"
            className="app-icon-option"
            key={icon}
            aria-pressed={value === icon}
            onClick={() => onChange(icon)}
          >
            <img src={variants[icon].image} width="38" height="38" alt="" />
            <span>{t(variants[icon].title)}</span>
          </button>
        ))}
      </div>
      <small>
        {t(
          platform === 'darwin'
            ? 'Changes the Dock icon while Kraj is running.'
            : 'Changes the icon of open windows. Pinned shortcuts use the installed icon.',
        )}
      </small>
    </div>
  )
}
