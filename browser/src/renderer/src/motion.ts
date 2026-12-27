import { useEffect, useState, type MouseEvent, type PointerEvent } from 'react'

const running = new WeakMap<HTMLElement, Animation>()

export function feedback(event: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>) {
  const keyboard = event.type === 'click'
  if ((keyboard && event.detail !== 0) || (!keyboard && event.button !== 0)) return
  const root = event.currentTarget
  if (
    root.dataset.motion === 'false' ||
    root.dataset.effects === 'off' ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return

  const target =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('button:not(:disabled)')
      : null
  if (!target || !root.contains(target)) return

  const { x, y, width, height } = target.getBoundingClientRect()
  if (!width || !height) return
  target.style.setProperty('--press-x', (keyboard ? width / 2 : event.clientX - x) + 'px')
  target.style.setProperty('--press-y', (keyboard ? height / 2 : event.clientY - y) + 'px')
  target.dataset.pulse = 'true'
  running.get(target)?.cancel()

  const effect = new KeyframeEffect(
    target,
    [
      { opacity: 0, scale: '.25', offset: 0 },
      { opacity: 1, offset: 0.23 },
      { opacity: 0, scale: '1.8', offset: 1 },
    ],
    {
      duration: root.dataset.effects === 'vivid' ? 385 : 280,
      easing: 'cubic-bezier(.15,.55,.3,1)',
      pseudoElement: '::after',
    },
  )
  const animation = new Animation(effect, document.timeline)
  running.set(target, animation)
  animation.onfinish = () => {
    if (running.get(target) === animation) {
      running.delete(target)
      delete target.dataset.pulse
      target.style.removeProperty('--press-x')
      target.style.removeProperty('--press-y')
    }
  }
  animation.play()
}

export function useExit(open: boolean, enabled: boolean) {
  const [present, setPresent] = useState(open)
  useEffect(() => {
    if (open) {
      if (!present) setPresent(true)
      return
    }
    if (!present) return
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!enabled || reduceMotion) {
      setPresent(false)
      return
    }
    const timer = setTimeout(() => setPresent(false), 155)
    return () => clearTimeout(timer)
  }, [open, enabled, present])
  return { visible: open || (enabled && present), closing: !open }
}
