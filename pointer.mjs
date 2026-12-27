const root = document.documentElement
const pointerEffects = matchMedia(
  '(any-pointer: fine) and (any-hover: hover) and (prefers-reduced-motion: no-preference) and (forced-colors: none)',
)

if (CSS.supports('backdrop-filter', 'invert(1)')) {
  const cursor = document.createElement('span')
  cursor.className = 'inverse-pointer'
  cursor.setAttribute('aria-hidden', 'true')
  document.body.append(cursor)

  const targets = [...document.querySelectorAll('[data-pointer-target]')]
  let frame = 0
  let nearest = null
  let current = null
  let intended = null
  let lastFrameTime = 0

  function highlight(target) {
    if (nearest === target) return
    nearest?.removeAttribute('data-pointer-near')
    nearest = target
    nearest?.setAttribute('data-pointer-near', '')
    cursor.toggleAttribute('data-near', Boolean(target))
  }

  function reset() {
    cancelAnimationFrame(frame)
    frame = 0
    current = null
    intended = null
    lastFrameTime = 0
    root.classList.remove('has-inverse-pointer')
    highlight(null)
  }

  function draw(time) {
    frame = 0
    if (!intended) return
    const elapsed = lastFrameTime ? Math.min(time - lastFrameTime, 32) : 16
    lastFrameTime = time
    const ease = 1 - Math.exp(-elapsed / 34)
    current.x += (intended.x - current.x) * ease
    current.y += (intended.y - current.y) * ease
    const settled = Math.hypot(intended.x - current.x, intended.y - current.y) < 0.4
    if (settled) current = { ...intended }
    cursor.style.transform = `translate3d(${current.x}px, ${current.y}px, 0)`
    root.classList.add('has-inverse-pointer')
    if (!settled) frame = requestAnimationFrame(draw)
  }

  function findTarget({ x, y }) {
    let closest = null
    let minDistance = Infinity
    for (const target of targets) {
      const rect = target.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      const dx = Math.max(rect.left - x, 0, x - rect.right)
      const dy = Math.max(rect.top - y, 0, y - rect.bottom)
      const distance = Math.hypot(dx, dy)
      const threshold = target === nearest ? 18 : 12
      if (distance <= threshold && distance < minDistance) {
        closest = target
        minDistance = distance
      }
    }
    highlight(closest)
  }

  function move(event) {
    if (!pointerEffects.matches || event.pointerType !== 'mouse') {
      reset()
      return
    }
    intended = { x: event.clientX, y: event.clientY }
    current ??= { ...intended }
    findTarget(intended)
    if (!frame) frame = requestAnimationFrame(draw)
  }

  window.addEventListener('pointermove', move, { passive: true })
  root.addEventListener('pointerleave', reset)
  window.addEventListener('blur', reset)
  window.addEventListener(
    'scroll',
    () => {
      if (intended) findTarget(intended)
    },
    { passive: true },
  )
  pointerEffects.addEventListener('change', reset)
}
