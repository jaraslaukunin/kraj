import { useText } from './text'
import { memo, useLayoutEffect, useRef } from 'react'
import { Pin, Plus, Volume2, VolumeX, X } from 'lucide-react'
import type { TabState } from '../../shared/model'
import { IconButton, SiteIcon } from './ui'
import { newTab, run, useBrowser } from './store'

export const TabRow = memo(function TabRow({ tab, active }: { tab: TabState; active: boolean }) {
  const t = useText()
  const title = tab.url || tab.title !== 'New tab' ? tab.title : t('New tab')
  return (
    <div
      className={'tab-row' + (active ? ' is-active' : '')}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('application/x-kraj-tab', tab.id)
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('application/x-kraj-tab')) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
        }
      }}
      onDrop={(event) => {
        event.preventDefault()
        const id = event.dataTransfer.getData('application/x-kraj-tab')
        if (id && id !== tab.id) void run({ type: 'reorder', id, target: tab.id })
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        void run({ type: 'tabMenu', id: tab.id })
      }}
      onAuxClick={(event) => {
        if (event.button === 1) void run({ type: 'close', id: tab.id })
      }}
    >
      <button
        className="tab-hit"
        type="button"
        role="tab"
        aria-selected={active}
        title={title}
        onClick={() => {
          useBrowser.getState().set({ panel: undefined })
          void run({ type: 'select', id: tab.id })
        }}
      >
        <span className="tab-icon">
          {tab.loading ? <span className="spinner" /> : <SiteIcon tab={tab} />}
        </span>
        <span className="tab-title">{title}</span>
        {tab.sleeping && <span className="sleep-dot" title={t('Sleeping tab')} />}
        {tab.pinned && <Pin size={11} className="pin-icon" />}
      </button>
      {(tab.audible || tab.muted) && (
        <IconButton
          label={tab.muted ? 'Unmute tab' : 'Mute tab'}
          className="audio-button"
          onClick={() => void run({ type: 'mute', id: tab.id })}
        >
          {tab.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </IconButton>
      )}
      <IconButton
        className="tab-close"
        label={t('Close') + ' · ' + title}
        onClick={() => void run({ type: 'close', id: tab.id })}
      >
        <X size={13} />
      </IconButton>
    </div>
  )
})

export function TabList({
  tabs,
  active,
  horizontal = false,
}: {
  tabs: TabState[]
  active: string
  horizontal?: boolean
}) {
  const t = useText()
  const ref = useRef<HTMLDivElement>(null)
  const sorted = [...tabs.filter(({ pinned }) => pinned), ...tabs.filter(({ pinned }) => !pinned)]
  const indicator = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = ref.current
    const light = indicator.current
    const row = list?.querySelector<HTMLElement>('.is-active')
    if (!list || !light) return
    if (!row) {
      light.hidden = true
      return
    }
    const update = () => {
      light.hidden = false
      light.style.setProperty('--active-x', row.offsetLeft + 'px')
      light.style.setProperty('--active-y', row.offsetTop + 'px')
      light.style.width = row.offsetWidth + 'px'
      light.style.height = row.offsetHeight + 'px'
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(list)
    observer.observe(row)
    return () => observer.disconnect()
  }, [active, sorted.length])
  return (
    <div className={horizontal ? 'horizontal-strip' : 'vertical-strip'}>
      <div
        className="tab-list"
        role="tablist"
        aria-label={t('Tabs')}
        aria-orientation={horizontal ? 'horizontal' : 'vertical'}
        ref={ref}
        onKeyDown={(event) => {
          const previous = horizontal ? 'ArrowLeft' : 'ArrowUp'
          const next = horizontal ? 'ArrowRight' : 'ArrowDown'
          if (![previous, next, 'Home', 'End'].includes(event.key)) return
          const buttons = Array.from(
            ref.current?.querySelectorAll<HTMLButtonElement>('[role=tab]') ?? [],
          )
          if (!buttons.length) return
          event.preventDefault()
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const target =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (index + (event.key === previous ? -1 : 1) + buttons.length) % buttons.length
          buttons[target].focus()
          buttons[target].click()
        }}
      >
        <div className="tab-light" ref={indicator} hidden aria-hidden="true" />
        {sorted.map((tab) => (
          <TabRow key={tab.id} tab={tab} active={tab.id === active} />
        ))}
      </div>
      {horizontal && (
        <IconButton label="New tab" onClick={newTab}>
          <Plus size={16} />
        </IconButton>
      )}
    </div>
  )
}
