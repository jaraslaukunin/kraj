import './whats-new.css'
import { ArrowRight, Bookmark, Cpu, ShieldCheck, Sparkles, X } from 'lucide-react'
import classicIcon from '../../assets/app-icons/classic.png'
import graphiteIcon from '../../assets/app-icons/graphite.png'
import indigoIcon from '../../assets/app-icons/indigo.png'
import type { AppIcon } from '../../shared/app-icon'
import { showPanel } from './store'
import { useText } from './text'
import { IconButton } from './ui'

const iconAssets: Record<AppIcon, string> = {
  classic: classicIcon,
  indigo: indigoIcon,
  graphite: graphiteIcon,
}

export function AboutHero({
  appIcon,
  onOpenWhatsNew,
  onOpenDiagnostics,
}: {
  appIcon: AppIcon
  onOpenWhatsNew: () => void
  onOpenDiagnostics: () => void
}) {
  const t = useText()
  return (
    <section className="about-hero">
      <div className="about-hero-icon" aria-hidden="true">
        <img src={iconAssets[appIcon]} alt="" width={72} height={72} />
      </div>
      <div className="about-hero-copy">
        <div className="about-hero-title">
          <h2>Kraj</h2>
          <span className="about-version">v{__KRAJ_VERSION__}</span>
        </div>
        <p>{t('Calm, private, open-source Chromium browser.')}</p>
        <div className="about-pills">
          <span>Chromium · Apple Silicon</span>
          <span>{t('Zero trackers')}</span>
          <span>BYOK · Ollama</span>
        </div>
      </div>
      <div className="about-hero-actions">
        <button type="button" className="button primary" onClick={onOpenWhatsNew}>
          <Sparkles size={14} />
          {t("What's new")}
        </button>
        <button type="button" className="button" onClick={onOpenDiagnostics}>
          {t('Open diagnostics')}
        </button>
      </div>
    </section>
  )
}

const highlights = [
  {
    icon: Sparkles,
    title: 'Living ambient aura',
    body: 'A soft, drifting spotlight that breathes across the whole window and pauses when hidden so it uses near-zero CPU.',
  },
  {
    icon: Bookmark,
    title: 'Bookmarks bar & calm chrome',
    body: 'A minimal pill-styled bookmarks bar sits right below the address bar. Toggle anytime with ⌘⇧B.',
  },
  {
    icon: ShieldCheck,
    title: 'Built-in privacy & Touch ID',
    body: 'Ad and tracker blocking, DNS-over-HTTPS, domain proxy routing, WireGuard handoff, and Touch ID protection for saved secrets on macOS.',
  },
  {
    icon: Cpu,
    title: 'Lightweight BYOK AI & Ollama',
    body: 'Open Ask AI with ⌘⇧A whenever you want it. Keys stay encrypted by your OS, and page text is only sent when you opt in.',
  },
] as const

export function WhatsNewPage({ appIcon }: { appIcon: AppIcon }) {
  const t = useText()
  return (
    <main className="whats-new-page">
      <div className="whats-new-inner">
        <header className="whats-new-top">
          <span className="about-version">Kraj {__KRAJ_VERSION__}</span>
          <IconButton label="Close" onClick={() => showPanel(undefined)}>
            <X size={18} />
          </IconButton>
        </header>

        <section className="whats-new-hero">
          <div className="about-hero-icon whats-new-icon" aria-hidden="true">
            <img src={iconAssets[appIcon]} alt="" width={84} height={84} />
          </div>
          <h1>{t("What's new in Kraj")}</h1>
          <p>
            {t(
              'A calmer, faster, more personal browser built around a living aura and local-first privacy.',
            )}
          </p>
        </section>

        <section className="whats-new-grid" aria-label={t("What's new")}>
          {highlights.map(({ icon: Icon, title, body }) => (
            <article className="whats-new-card" key={title}>
              <span className="whats-new-glyph" aria-hidden="true">
                <Icon size={18} />
              </span>
              <h2>{t(title)}</h2>
              <p>{t(body)}</p>
            </article>
          ))}
        </section>

        <div className="whats-new-footer">
          <button
            type="button"
            className="button primary whats-new-cta"
            onClick={() => showPanel(undefined)}
          >
            {t('Start browsing')}
            <ArrowRight size={15} />
          </button>
          <button type="button" className="button" onClick={() => showPanel('settings')}>
            {t('Open settings')}
          </button>
        </div>
      </div>
    </main>
  )
}
