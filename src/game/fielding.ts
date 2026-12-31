import type { Vector3 } from 'three'

// Metres and seconds. Fielders cover ground at a constant speed after a reaction delay.
const infield = { speed: 6.2, react: 0.4, transfer: 0.9 }
const outfield = { speed: 7.2, react: 0.8, transfer: 1.1 }
export const fielders = [
  { name: '투수', x: 0, z: -17.2, ...infield, speed: 4, react: 0.5 },
  { name: '1루수', x: 18, z: -25, ...infield },
  { name: '2루수', x: 10, z: -38, ...infield },
  { name: '유격수', x: -10, z: -38, ...infield },
  { name: '3루수', x: -18, z: -25, ...infield },
  { name: '좌익수', x: -41, z: -78, ...outfield },
  { name: '중견수', x: 0, z: -96, ...outfield },
  { name: '우익수', x: 41, z: -78, ...outfield },
]
const reach = 1.1
const throwSpeed = 34
// Bases and the time the batter needs to get there.
const bases = [
  { x: 19.4, z: -19.4, time: 4.3 },
  { x: 0, z: -38.8, time: 8.4 },
  { x: -19.4, z: -19.4, time: 11 },
]
export type Play = {
  out: boolean
  label: string
  fielder: number
  // Path index and place where the ball is fielded.
  index: number
  // Seconds from contact until then.
  time: number
  x: number
  z: number
}

// Decides a fair ball that stayed in the park. `airborne` is the path index of its first
// touch of the ground or the fence.
export function field(path: Vector3[], dt: number, airborne: number, liner: boolean): Play {
  let index = path.length - 1
  let fielder = 0
  let best = Infinity
  search: for (let i = 1; i < path.length; i++) {
    const { x, y, z } = path[i]
    if (y > 2.4) continue
    for (const [j, f] of fielders.entries()) {
      const range = reach + f.speed * Math.max(0, i * dt - f.react)
      const distance = Math.hypot(x - f.x, z - f.z)
      if (distance <= range) {
        index = i
        fielder = j
        best = i * dt
        break search
      }
      // Nobody may reach the ball before it stops, so remember who would get there first.
      if (i === path.length - 1) {
        const time = f.react + (distance - reach) / f.speed
        if (time < best) {
          best = time
          fielder = j
        }
      }
    }
  }
  const { x, z } = path[index]
  const { name, transfer } = fielders[fielder]
  const play = { fielder, index, time: index * dt, x, z }
  if (index < airborne)
    return { ...play, out: true, label: name + (liner ? ' 직선타 아웃' : ' 뜬공 아웃') }
  // The ball is down: compare the throw to each base with the runner.
  const safe = bases.filter((base) => {
    const distance = Math.hypot(x - base.x, z - base.z)
    // Long throws need a relay.
    const relay = distance > 65 ? 0.7 : 0
    return base.time < best + transfer + relay + distance / throwSpeed
  })
  // A runner only advances one base at a time.
  let reached = 0
  while (reached < bases.length && safe.includes(bases[reached])) reached++
  if (!reached) return { ...play, out: true, label: name + ' 땅볼 아웃' }
  return { ...play, out: false, label: ['안타', '2루타', '3루타'][reached - 1] }
}
