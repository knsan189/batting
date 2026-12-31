import * as T from 'three'
import fieldingUrl from '../assets/fielding.png'
import runUrl from '../assets/fielder-run.png'

// Anchor each 512 px cell at the player's hips horizontally and the soles vertically.
function sheet(url: string, anchors: [number, number][]) {
  const atlas = new T.TextureLoader().load(url)
  atlas.colorSpace = T.SRGBColorSpace
  return anchors.map(([x, y], i) => {
    const map = atlas.clone()
    map.repeat.set(1 / 3, 1 / 2)
    map.offset.set((i % 3) / 3, i < 3 ? 0.5 : 0)
    return {
      material: new T.SpriteMaterial({ map, alphaTest: 0.15 }),
      center: new T.Vector2(x / 512, 1 - y / 512),
    }
  })
}

export function fielderPoses(pitcherUrl: string) {
  const [catching, , aiming, throwing, following, ready] = sheet(pitcherUrl, [
    [269, 479],
    [256, 479],
    [256, 479],
    [256, 476],
    [256, 474],
    [256, 474],
  ])
  const [leftFoot, passing, rightFoot, tracking, lifting, reaching] = sheet(fieldingUrl, [
    [265, 470],
    [248, 470],
    [235, 468],
    [270, 460],
    [241, 460],
    [232, 434],
  ])
  const [r1, r2, r3, l1, l2, l3] = sheet(runUrl, [
    [269, 475],
    [244, 475],
    [234, 475],
    [272, 473],
    [235, 473],
    [245, 473],
  ])
  const front = [leftFoot, passing, rightFoot, passing]
  const right = [r1, r2, r3, r2]
  const left = [l1, l2, l3, l2]
  function stride(direction: number, steps: number) {
    const cycle = direction > 0.42 ? right : direction < -0.42 ? left : front
    return cycle[Math.floor(steps * 2) % cycle.length]
  }
  return { catching, aiming, throwing, following, ready, tracking, lifting, reaching, stride }
}

// Constant cruise speed between short acceleration and braking intervals.
export function runProgress(elapsed: number, duration: number) {
  if (elapsed < 0) return 0
  if (elapsed >= duration) return 1
  const ramp = Math.min(0.18, duration / 3)
  const remaining = duration - elapsed
  if (elapsed < ramp) return elapsed ** 2 / (2 * ramp * (duration - ramp))
  if (remaining < ramp) return 1 - remaining ** 2 / (2 * ramp * (duration - ramp))
  return (elapsed - ramp / 2) / (duration - ramp)
}
