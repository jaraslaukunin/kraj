import { useText } from './text'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { BookOpen, Briefcase, Circle, CodeXml, Globe2, Leaf, PanelTop } from 'lucide-react'
import type { TabState, Workspace } from '../../shared/model'

export const workspaceGlyphs = {
  circle: Circle,
  briefcase: Briefcase,
  book: BookOpen,
  code: CodeXml,
  leaf: Leaf,
}

export function WorkspaceGlyph({ workspace }: { workspace: Workspace }) {
  const Icon = workspaceGlyphs[workspace.icon]
  return <Icon size={15} style={{ color: workspace.color }} />
}

export function Mark({ className = '' }: { className?: string }) {
  return <span className={'mark ' + className} aria-hidden="true" />
}

export function EntryMark() {
  return (
    <span className="entry-mark" aria-hidden="true">
      <Mark />
      <Mark />
    </span>
  )
}

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string }
>(function IconButton({ label, className = '', children, ...props }, ref) {
  const t = useText()
  return (
    <button
      type="button"
      ref={ref}
      title={t(label)}
      aria-label={t(label)}
      className={'icon-button ' + className}
      {...props}
    >
      {children}
    </button>
  )
})

export function SiteIcon({ tab, size = 15 }: { tab?: TabState; size?: number }) {
  if (tab?.favicon)
    return <img src={tab.favicon} width={size} height={size} alt="" draggable={false} />
  return tab?.url ? <Globe2 size={size} /> : <PanelTop size={size} />
}

export function humanAddress(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(1) + ' MB'
  return (bytes / 1024 ** 3).toFixed(2) + ' GB'
}
