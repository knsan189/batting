import type { Aim } from '../game/session'
export function bindControls(
  aim: Aim,
  layout: () => { x: number; y: number; u: number },
  playing: () => boolean,
  hit: () => void,
  mode: (touch: boolean) => void,
) {
  const swing = document.querySelector('#swing')!
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  let touch = navigator.maxTouchPoints > 0,
    id = -1,
    ox = 0,
    oy = 0,
    dx = 0,
    dy = 0
  const stick = document.querySelector('aside')!
  let radius = 42
  function releaseStick() {
    if (id === -1) return
    id = -1
    aim.x = aim.y = 0
    stick.removeAttribute('style')
    stick.classList.remove('moving')
  }
  addEventListener('resize', releaseStick)
  addEventListener('blur', releaseStick)
  function move(e: PointerEvent) {
    const { x, y, u } = layout()
    if (e.pointerType === 'mouse' && id === -1) {
      if (touch) mode((touch = false))
      aim.x = 1.35 * clamp((e.clientX - x) / (1.35 * u))
      aim.y = 1.7 * clamp((e.clientY - y) / (1.7 * u))
    } else if (e.pointerId === id) {
      dx = e.clientX - ox
      dy = e.clientY - oy
      const r = Math.hypot(dx, dy),
        m = Math.max(Math.abs(dx), Math.abs(dy), 0.001)
      const power = Math.min(1, r / radius)
      aim.x = (1.35 * power * dx) / m
      aim.y = (1.7 * power * dy) / m
      if (r) {
        dx *= power / r
        dy *= power / r
      }
      stick.style.setProperty('--dx', dx * radius * 0.65 + 'px')
      stick.style.setProperty('--dy', dy * radius * 0.65 + 'px')
    }
  }

  addEventListener('pointermove', move)
  addEventListener('pointerdown', (e) => {
    if (document.querySelector('[role=dialog]')) return
    if (e.pointerType !== 'mouse' && !touch) mode((touch = true))
    if ((e.target as Element).closest('#swing') === swing) {
      e.preventDefault()
      hit()
      return
    }
    if ((e.target as HTMLElement).closest('button')) return
    if (e.pointerType === 'mouse') {
      move(e)
      if (e.button === 0) hit()
    } else if (e.clientX < layout().x && id === -1 && playing()) {
      id = e.pointerId
      ox = e.clientX
      oy = e.clientY
      dx = dy = aim.x = aim.y = 0
      if (document.body.hasPointerCapture(id) === false && e.isTrusted)
        document.body.setPointerCapture(id)
      const half = stick.offsetWidth / 2
      radius = Math.min(54, half * 0.79)
      stick.style.left = ox - half + 'px'
      stick.style.top = oy - half + 'px'
      stick.classList.add('moving')
    }
  })
  for (const name of ['pointerup', 'pointercancel'] as const)
    addEventListener(name, (e) => {
      if (e.pointerId === id) releaseStick()
    })
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !document.querySelector('[role=dialog]') && playing()) {
      e.preventDefault()
      if (!e.repeat) hit()
    }
  })

  mode(touch)
  return releaseStick
}
