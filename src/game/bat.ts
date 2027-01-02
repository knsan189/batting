import * as T from 'three'
const sweet = 0.69
export const profile = [
  [0, 0],
  [0.023, 0],
  [0.025, 0.008],
  [0.023, 0.016],
  [0.014, 0.022],
  [0.014, 0.31],
  [0.018, 0.42],
  [0.028, 0.56],
  [0.034, 0.67],
  [0.034, 0.83],
  [0.032, 0.845],
  [0.026, 0.85],
  [0, 0.85],
]
const smooth = (v: number) => {
  const f = T.MathUtils.clamp(v, 0, 1)
  return f * f * (3 - 2 * f)
}

// Right-handed stance seen from behind the plate: hands by the back shoulder,
// barrel up and tipped back over it, clear of the strike zone.
export function readyPose(x: number, y: number, point: T.Vector3, axis: T.Vector3) {
  point.set(-0.5 + 0.05 * x, 1.02 - 0.06 * y, 0.3 - 0.04 * x)
  const lean = 0.47 - 0.043 * x
  axis.set(-Math.sin(lean), Math.cos(lean), 0.25 + y * 0.04).normalize()
}

export function swingPath(x: number, y: number, yaw: number, impact: number, depth: number) {
  const point = new T.Vector3(),
    axis = new T.Vector3()
  const ready = new T.Vector3()
  const resting = new T.Vector3()
  readyPose(x, y, ready, resting)
  const pitch = -0.24 - 0.215 * y
  const target = new T.Vector3(0.28 * x, 0.95 - 0.28 * y, depth)
  function orientation(a: number, b: number) {
    axis.set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b))
  }
  orientation(yaw, pitch)
  // Keep the barrel surface behind the incoming ball.
  const normal = new T.Vector3(-Math.sin(yaw), -0.32, Math.cos(yaw))
  normal.addScaledVector(axis, -normal.dot(axis)).normalize()
  const grip = target.addScaledVector(normal, 0.069).addScaledVector(axis, -sweet)
  const returnPoint = new T.Vector3(),
    returnAxis = new T.Vector3()
  function pose(t: number, liveAim?: { x: number; y: number }) {
    // Only the recovery may track a new input. Collision samples use the original aim.
    if (liveAim && t >= impact + 379) return readyPose(liveAim.x, liveAim.y, point, axis)
    if (t <= 0 || t >= 510) {
      point.copy(ready)
      axis.copy(resting)
      return
    }
    const before = t < impact
    const f = before ? t / impact : Math.min(1, (t - impact) / 184)
    if (before) {
      // Keep angular speed at impact independent of the load duration.
      const turn = f ** ((impact * 0.044) / 1.72)
      orientation(yaw + (1 - turn) * 1.72, pitch + 0.22 * (1 - f))
      axis.lerp(resting, 1 - smooth(f * 1.42)).normalize()
      point.copy(ready).lerp(grip, smooth(f))
      point.z += 0.14 * Math.sin(f * Math.PI)
    } else {
      const sweep = 1 - (1 - f) ** 3
      orientation(yaw - 2.68 * sweep, pitch + (0.94 - pitch) * smooth(f * 1.35))
      point.copy(grip).lerp(new T.Vector3(-0.45, 1.33, -0.17), smooth(f))
      point.z -= 0.23 * Math.sin(Math.PI * f)
      const recovery = smooth((t - impact - 204) / 175)
      if (liveAim && recovery > 0) {
        readyPose(liveAim.x, liveAim.y, returnPoint, returnAxis)
        point.lerp(returnPoint, recovery)
        axis.lerp(returnAxis, recovery).normalize()
      } else {
        point.lerp(ready, recovery)
        axis.lerp(resting, recovery).normalize()
      }
    }
  }
  return { pose, point, axis, impact }
}
export type Swing = ReturnType<typeof swingPath>
// Closest point on the revolved bat profile in axial/radial coordinates.
const outline = profile.map(([r, z]) => [z > 0 && z < 0.31 ? Math.max(r, 0.015) : r, z])
// `pace` is how much slower than reality the pitch is shown. The bat always moves at full speed, so
// the impact uses the real speed of the pitch. Otherwise slow settings would also weaken the hit.
export function collide(path: Swing, offset: number, pitch: (ms: number) => T.Vector3, pace = 1) {
  const { pose, point, axis } = path
  function sample(t: number) {
    pose(t)
    const delta = pitch(offset + t).sub(point)
    const along = delta.dot(axis)
    const radial = delta.addScaledVector(axis, -along)
    const r = radial.length()
    let distance = Infinity,
      height = 0,
      radius = 0
    for (let i = 1; i < outline.length; i++) {
      const [a, b] = outline[i - 1],
        dr = outline[i][0] - a,
        dz = outline[i][1] - b
      const f = T.MathUtils.clamp(((r - a) * dr + (along - b) * dz) / (dr * dr + dz * dz), 0, 1)
      const d = (r - a - dr * f) ** 2 + (along - b - dz * f) ** 2
      if (d < distance) {
        distance = d
        height = b + dz * f
        radius = a + dr * f
      }
    }
    return { gap: Math.sqrt(distance) - 0.0366, height, radius, radial: radial.normalize() }
  }
  function impact(t: number, margin: number) {
    let lo = Math.max(0, t - 0.5),
      hi = t
    for (let j = 0; j < 12; j++) {
      const mid = (lo + hi) / 2
      if (sample(mid).gap > margin) lo = mid
      else hi = mid
    }
    const { height, radius, radial } = sample(hi)
    const ms = offset + hi
    const surface = point.clone().addScaledVector(axis, height).addScaledVector(radial, radius)
    const normal = pitch(ms).sub(surface).normalize()
    const at = (time: number) => {
      pose(time)
      return point.clone().addScaledVector(axis, height)
    }
    const batV = at(hi + 0.25)
      .sub(at(hi - 0.25))
      .multiplyScalar(2000)
    const incoming = pitch(ms + 0.25)
      .sub(pitch(ms - 0.25))
      .multiplyScalar(2000 * pace)
    const closing = batV.clone().sub(incoming).dot(normal)
    if (closing <= 0) return
    // Effective mass and restitution fall off away from the sweet spot.
    const quality = Math.exp(-((height - sweet) ** 2) / 0.023)
    const mass = 0.18 + 0.55 * quality
    const impulse = ((1.22 + 0.3 * quality) * closing) / (1 + 0.145 / mass)
    const velocity = incoming.clone().addScaledVector(normal, impulse)
    velocity.lerp(batV, 0.055).clampLength(0, 55)
    const location =
      height < 0.31 ? '손잡이' : height < 0.59 ? '배트 안쪽' : height > 0.78 ? '배트 끝' : '스윗스팟'
    // Glancing impacts transfer less energy and add lateral spin. The sign
    // reverses for the other batter along with the exit velocity.
    const offsetFromSweet = T.MathUtils.clamp((height - sweet) / 0.19, -1, 1)
    const sidespin = offsetFromSweet * (1 - quality) * 0.085
    velocity.multiplyScalar(1 - 0.09 * (1 - quality))
    return { ms, velocity, location, height, quality, sidespin }
  }
  // Real contact always wins. Only rescue a near miss if it deflects into foul territory.
  const margin = 0.004
  let graze: number | undefined
  const end = Math.min(300, 85 - offset)
  for (let t = Math.max(0, -offset - 85); t <= end; t += 0.5) {
    const { gap } = sample(t)
    if (gap <= 0) return impact(t, 0)
    if (gap <= margin) graze ??= t
  }
  if (graze === undefined) return
  const hit = impact(graze, margin)
  if (hit && Math.abs(hit.velocity.x) > -hit.velocity.z) return hit
}
export type Collision = NonNullable<ReturnType<typeof collide>>
