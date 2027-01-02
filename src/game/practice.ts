// Half-widths of the release windows in milliseconds, narrowest first.
export const releaseWindows = [
  { grade: '완벽', ms: 45 },
  { grade: '좋음', ms: 110 },
  { grade: '보통', ms: 190 },
] as const

// Break coefficients are signed in the catcher's view for a right-handed pitcher.
// Left-handers mirror them. Speeds are in km/h.
// Drop is in metres and close to real pitches: gravity plus the lift or push of the spin. `late` moves
// the break towards the plate; much of it makes the height of a pitch impossible to read.
// High targets weaken sinker-like two-seamers, curves and changeups. Other
// breaking pitches only become harder to locate on an imperfect release.
const highBreak = { loss: 0.3, spread: 0.4 }
const highControl = { loss: 0, spread: 0.4 }
export const types = [
  { name: '포심', min: 145, max: 158, run: -0.1, drop: 0.42, late: 0 },
  { name: '투심', min: 138, max: 150, run: -0.48, drop: 0.68, late: 0.05, high: highBreak },
  { name: '커터', min: 140, max: 152, run: 0.15, drop: 0.53, late: 0.08 },
  { name: '슬라이더', min: 128, max: 142, run: 0.53, drop: 0.92, late: 0.15, high: highControl },
  { name: '커브', min: 110, max: 128, run: 0.29, drop: 1.5, late: 0.08, high: highBreak },
  { name: '체인지업', min: 120, max: 135, run: -0.35, drop: 0.88, late: 0.1, high: highBreak },
  { name: '스플리터', min: 130, max: 145, run: -0.12, drop: 0.92, late: 0.2, high: highControl },
  { name: '스위퍼', min: 125, max: 138, run: 0.88, drop: 0.95, late: 0.1, high: highControl },
]
export const profiles = [
  { name: '균형형', mix: [0, 1, 2, 3, 4, 5, 6, 7], scatter: 0.77 },
  { name: '강속구형', mix: [0, 1, 2, 6], scatter: 0.93 },
  { name: '변화구형', mix: [0, 3, 4, 5, 7], scatter: 0.6 },
]
// `pace` stretches the flight of the pitch. PCI and window scale the batter's margins. The rest is
// how well the pitcher uses the count: breaking balls when ahead, chases off the plate, and how often
// he leaves one in the middle.
export const levels = [
  {
    name: '루키',
    hint: '느린 공 · 큰 PCI · 한가운데 공이 많음',
    pace: 2.38,
    pci: 1.2,
    window: 1.25,
    spin: 1,
    chase: 0.2,
    middle: 2,
  },
  {
    name: '프로',
    hint: '보통 속도 · 기본 PCI',
    pace: 1.9,
    pci: 1,
    window: 1,
    spin: 1.4,
    chase: 0.6,
    middle: 1.2,
  },
  {
    name: '올스타',
    hint: '빠른 공 · 작은 PCI · 유인구 승부',
    pace: 1.43,
    pci: 0.92,
    window: 1,
    spin: 1.8,
    chase: 0.85,
    middle: 0.8,
  },
  {
    name: '레전드',
    hint: '실제 구속 · 가장 작은 PCI · 구석을 찌르는 투수',
    pace: 1,
    pci: 0.85,
    window: 1,
    spin: 2.2,
    chase: 1,
    middle: 0.4,
  },
]
export const hands = ['타석마다', '오른손', '왼손']
export const sides = ['우타석', '좌타석']
export const deliveries = [
  { name: '오버핸드', x: 0.62, y: 1.8, tempo: 1 },
  { name: '사이드암', x: 1.19, y: 1.31, tempo: 0.9 },
  { name: '언더핸드', x: 1.31, y: 0.32, tempo: 1.15 },
]
export const lighting = ['노을', '낮', '야간']
export const defaults = {
  delivery: 0,
  light: 0,
  profile: 0,
  hand: 0,
  bats: 0,
  level: 1,
  camera: 4,
  leftSwing: false,
  buttonSize: 100,
  buttonHeight: 3,
  sensitivity: 100,
  vibration: true,
  balls: 30,
  picks: types.map((_, i) => i),
  zones: Array.from({ length: 9 }, (_, i) => i),
}
export type Options = typeof defaults
// Picks the pitcher for a plate appearance.
export function isLeft(o: Options, random = Math.random) {
  return o.hand === 2 || (o.hand === 0 && random() < 0.5)
}
export type Count = { balls: number; strikes: number }
export function choose(o: Options, c: Count, left = false, random = Math.random) {
  const { pace, spin, chase: bait, middle } = levels[o.level]
  const ahead = c.strikes === 2 && c.balls < 3
  const behind = c.balls > c.strikes
  const weights: number[] = o.picks.map((i) =>
    i <= 2 ? (behind ? 2.4 : ahead ? 0.7 : 1.45) : ahead ? spin : 1,
  )
  let draw = random() * weights.reduce((a, b) => a + b)
  const idx = o.picks.findIndex((_, j) => (draw -= weights[j]) <= 0)
  const type = types[o.picks[Math.max(0, idx)]]
  const kmh = Math.round(type.min + random() * (type.max - type.min))
  // Stretch the game clock at casual levels while keeping pitch speed ratios.
  const duration = (61200 / kmh) * pace
  const base = o.balls / 100
  const chase = random() < base + (ahead ? bait : behind ? -0.8 : 0) * base * (1 - base)
  const lane = (zone: number) => (zone === 4 ? middle : 1)
  let spot = random() * o.zones.reduce((sum, zone) => sum + lane(zone), 0)
  const zone = o.zones.find((v) => (spot -= lane(v)) <= 0) ?? o.zones[0]
  const x = (zone % 3) - 1,
    y = Math.floor(zone / 3) - 1
  const scatter = profiles[o.profile].scatter
  const miss = () => (random() + random() - 1) * scatter
  let tx = ((x + miss() * 0.49) * 2) / 3,
    ty = ((y + miss() * 0.49) * 2.6) / 3
  if (chase) {
    // Extend a chosen lane beyond the closest edge. Center-only drills mix all edges.
    const horizontal = (x !== 0 && y === 0) || (Math.abs(x) === Math.abs(y) && random() < 0.5)
    if (horizontal) tx = (x || Math.sign(type.run) * (left ? -1 : 1)) * (1.06 + random() * 0.26)
    else ty = (y || (random() < 0.75 ? 1 : -1)) * (1.36 + random() * 0.31)
  }
  return { type, kmh, duration, pace, tx, ty, left, slot: deliveries[o.delivery] ?? deliveries[0] }
}
// Manual pitches keep the intended height even if the release misses.
export type Pitch = ReturnType<typeof choose> & { aimY?: number }
export function highTarget(y: number) {
  return Math.max(0, Math.min(1, -y / 1.66))
}
export function coordinates(p: Pitch, offset: number) {
  const t = 1 + offset / p.duration
  const slot = p.slot ?? deliveries[0]
  // Share the early fastball path. Fade the correction out before contact so
  // each pitch retains its original location and velocity at the plate.
  const early = Math.max(0, 1 - t)
  const curve = t * (1 - t) * (1 + p.type.late * t)
  const tunnel = (0.42 + p.type.late) * early ** 2
  const loss = (p.type.high?.loss ?? 0) * highTarget(p.aimY ?? p.ty)
  // Retain the four-seam baseline and reduce only the extra vertical break.
  const extra = Math.max(0, p.type.drop - 0.42)
  const drop = p.type.drop - extra * (tunnel + (1 - tunnel) * loss)
  // The release point and the horizontal break both follow the throwing arm.
  const side = p.left ? -1 : 1
  return [
    0.28 * p.tx * t - side * (p.type.run * curve * (1 - tunnel) + slot.x * (1 - t) ** 2),
    slot.y + (0.95 - 0.28 * p.ty - slot.y) * t + drop * curve,
    17 * (t - 1),
  ] as const
}
export function advance(c: Count, result: string) {
  let { balls, strikes } = c
  let end = ''
  switch (result) {
    case '볼':
      if (++balls === 4) end = '볼넷'
      break
    case '파울':
      strikes = Math.min(2, strikes + 1)
      break
    case '파울팁':
    case '헛스윙':
    case '스트라이크':
      if (++strikes === 3) end = '삼진'
      break
    default:
      end = result
  }
  return { balls: end ? 0 : balls, strikes: end ? 0 : strikes, end }
}
