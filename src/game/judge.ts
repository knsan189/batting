import type { Aim } from './session'

export type Tier = 'perfect' | 'good' | 'weak' | 'miss'
export type Grade = { tier: Tier; label: string }

// PCI size and timing window relative to a normal swing, share of the simulated exit speed that is
// kept, and how much of the launch angle is levelled out towards a line drive.
export const swings = {
  normal: { name: '노말', pci: 1, window: 1, power: 0.82, level: 0 },
  contact: { name: '컨택', pci: 1.25, window: 1.25, power: 0.68, level: 0.47 },
  power: { name: '파워', pci: 0.74, window: 0.76, power: 0.9, level: 0 },
}
export type SwingType = keyof typeof swings

// Precision turns into exit speed, so that a perfect swing clearly beats a merely good one.
const precision = { perfect: 0.08, good: 0.03, weak: 0, miss: 0 }
export function exitBonus(timing: Grade, placement: Grade) {
  return 1 + precision[timing.tier] + precision[placement.tier]
}

// Milliseconds of timing error for an 800 ms pitch. Faster pitches leave narrower windows.
// Beyond "good", even a well-aimed ball rarely stays fair.
const timingLimits = { perfect: 12, good: 30, weak: 60 }
const timingScale = (duration: number, window: number) => (duration / 800) ** 0.4 * window
export function timingBands(duration: number, window: number) {
  const scale = timingScale(duration, window)
  return { perfect: timingLimits.perfect * scale, good: timingLimits.good * scale }
}
export function gradeTiming(ms: number, duration: number, window = 1): Grade {
  const error = Math.abs(ms) / timingScale(duration, window)
  if (error <= timingLimits.perfect) return { tier: 'perfect', label: '완벽' }
  if (error <= timingLimits.good) return { tier: 'good', label: '좋음' }
  const side = ms < 0 ? '빠름' : '늦음'
  return error <= timingLimits.weak
    ? { tier: 'weak', label: side }
    : { tier: 'miss', label: '매우 ' + side }
}

// Move the swing towards the ideal moment for a wide window and away from it for a narrow one.
export function timingCorrection(ms: number, window: number) {
  return -Math.max(-60, Math.min(60, ms)) * (1 - 1 / window)
}

// Reduce only the timing-induced turn of the barrel, leaving the pitch location bias intact.
const goodTimingYaw = { perfect: 0.72, good: 0.72, weak: 0.8, miss: 1 }
export function swingYaw(error: number, timing: Tier, placement: Tier, player: boolean) {
  const scale = player && timing === 'good' ? goodTimingYaw[placement] : 1
  return Math.max(-1, Math.min(1, error / 96)) * 1.12 * scale
}

// Inside pitches are met out in front and outside pitches deeper, for a right-handed batter.
export function idealShift(tx: number) {
  return 12 * Math.max(-1, Math.min(1, tx))
}

// Half-extents of the core of the PCI in zone units. Its outer ring lies `reach` times further out
// and only makes weak contact, so it can be widened without changing the better grades.
const pci = { x: 0.72, y: 0.36 }
export const reach = 1.35
// 0 at the center of the PCI, 1 on the edge of the core and `reach` on the outer ring.
function pciDistance(aim: Aim, ball: Aim, size: number) {
  return (((aim.x - ball.x) / pci.x) ** 4 + ((aim.y - ball.y) / pci.y) ** 4) ** 0.25 / size
}
export function gradePci(aim: Aim, ball: Aim, size = 1): Grade {
  const distance = pciDistance(aim, ball, size)
  if (distance <= 0.3) return { tier: 'perfect', label: '완벽' }
  if (distance <= 0.65) return { tier: 'good', label: '좋음' }
  if (distance <= reach) return { tier: 'weak', label: '약함' }
  return { tier: 'miss', label: '벗어남' }
}

// The bat is far thinner than the PCI. Pull the swing towards a ball inside the PCI so that
// its center is forgiving and its edge still makes weak contact. Help fades out just beyond it.
export function assist(aim: Aim, ball: Aim, size = 1, player = false): Aim {
  const distance = pciDistance(aim, ball, size)
  const help = Math.min(1, Math.max(0, (reach + 0.35 - distance) / 0.35))
  // The remaining error at the edge is the same for every PCI size and stays there up to the ring.
  // Sideways it stops growing a little earlier, before the ball gets past the tip of the bat.
  const side = Math.max(0, 1 - 0.6 / (size * Math.max(1, distance / 0.83)))
  const lift = 1 - (0.36 - 0.24 * Math.max(0, 1 - distance)) / (size * Math.max(1, distance))
  // Soften small placement errors for the player, fading to zero at the outer ring.
  const correction = player ? Math.min(1, Math.max(0, (reach - distance) / (reach - 0.65))) : 0
  return {
    x: ball.x + (aim.x - ball.x) * (1 - side * help) * (1 - 0.1 * correction),
    y: ball.y + (aim.y - ball.y) * (1 - lift * help) * (1 - 0.18 * correction),
  }
}
