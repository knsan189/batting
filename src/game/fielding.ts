import { Vector3 } from 'three'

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
export const bases = [
  { x: 19.4, z: -19.4, time: 4.3 },
  { x: 0, z: -38.8, time: 8.4 },
  { x: -19.4, z: -19.4, time: 11 },
]
export const [firstBase] = bases
// The batter drops the bat before running.
export const runStart = 0.35
// Overall time from fielding the ball to the step on or the throw to first base.
type Relay = { release: number; arrive: number; unassisted: boolean }
export type Play = {
  out: boolean
  label: string
  // Bases the batter reaches.
  bases: number
  // The play at first base after a ground ball.
  relay?: Relay
  fielder: number
  // Path index and place where the ball is fielded.
  index: number
  // Seconds from contact until then.
  time: number
  x: number
  y: number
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
    // Flies are caught overhead. Grounders are scooped up once they come down.
    if (y > (i < airborne ? 2.4 : 1.4)) continue
    for (const [j, f] of fielders.entries()) {
      // Line drives give infielders less time to read the ball than a bounce does.
      const react = i < airborne && liner ? f.react + 0.2 : f.react
      const range = reach + f.speed * Math.max(0, i * dt - react)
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
  const { x, y, z } = path[index]
  const { name, transfer, speed, react } = fielders[fielder]
  const play = { fielder, index, time: index * dt, x, y, z, bases: 0 }
  if (index < airborne)
    return { ...play, out: true, label: name + (liner ? ' 직선타 아웃' : ' 뜬공 아웃') }
  // The first baseman steps on the bag himself. Everybody else throws to him there.
  const toFirst = Math.hypot(x - firstBase.x, z - firstBase.z)
  const unassisted = fielder === 1
  const release = best + (unassisted ? 0.25 : transfer + (toFirst > 65 ? 0.7 : 0))
  const cover = fielders[1]
  const covered = cover.react + Math.hypot(cover.x - firstBase.x, cover.z - firstBase.z) / cover.speed
  const arrive = unassisted
    ? Math.max(release, react) + toFirst / speed
    : Math.max(covered, release + toFirst / throwSpeed)
  const relay = { release, arrive, unassisted }
  // The ball is down: compare the throw to each base with the runner.
  const safe = bases.filter((base) => {
    if (base === firstBase) return base.time < arrive
    const distance = Math.hypot(x - base.x, z - base.z)
    // Long throws need a relay.
    const relay = distance > 65 ? 0.7 : 0
    return base.time < best + transfer + relay + distance / throwSpeed
  })
  // A runner only advances one base at a time.
  let reached = 0
  while (reached < bases.length && safe.includes(bases[reached])) reached++
  if (!reached) return { ...play, relay, out: true, label: name + ' 땅볼 아웃' }
  const infieldHit = reached === 1 && fielder < 5
  return {
    ...play,
    out: false,
    bases: reached,
    // Infielders only try it when it is close.
    relay: infieldHit && arrive < firstBase.time + 1 ? relay : undefined,
    label: infieldHit ? '내야안타' : ['안타', '2루타', '3루타'][reached - 1],
  }
}

// Where the ball goes after it is fielded, one point per time step.
export function relayPath({ time, x, y, z, relay }: Play, dt: number) {
  const points: Vector3[] = []
  if (!relay) return points
  const { release, arrive } = relay
  const chest = 1.35
  const arc = relay.unassisted ? 0 : 0.03 * Math.hypot(firstBase.x - x, firstBase.z - z)
  for (let t = time + dt; t < arrive + dt; t += dt) {
    const f = Math.min(1, Math.max(0, (t - release) / (arrive - release)))
    const lift = Math.min(1, (t - time) / 0.3)
    points.push(
      new Vector3(
        x + (firstBase.x - x) * f,
        y + (chest - y) * lift + 4 * arc * f * (1 - f),
        z + (firstBase.z - z) * f,
      ),
    )
  }
  return points
}
// The ball is out of sight in a glove or a hand.
export function held({ time, relay }: Play, now: number) {
  if (now < time) return false
  return !relay || relay.unassisted || now < relay.release || now >= relay.arrive
}
