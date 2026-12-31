import * as T from 'three'

import type { Aim } from '../game/session'
import { profile, type Swing } from '../game/bat'
import { batTexture, toonRamp } from './textures'
const up = new T.Vector3(0, 1, 0)
const forward = new T.Vector3(0, 0, 1)
const bat = new T.Group()
const length = profile[profile.length - 1][1]
function lathe(shape: number[][]) {
  const geometry = new T.LatheGeometry(
    shape.map(([r, y]) => new T.Vector2(r, y)),
    32,
  )
  // LatheGeometry spaces V by point. Use the distance along the bat instead.
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) uv.setY(i, position.getY(i) / length)
  return geometry
}
bat.add(
  new T.Mesh(
    lathe(profile),
    new T.MeshToonMaterial({ map: batTexture(length), gradientMap: toonRamp() }),
  ),
)
// An enlarged shell seen from the inside draws a dark outline like the one on the pitcher.
const outline = 0.0055
bat.add(
  new T.Mesh(
    lathe(
      profile.map(([r, y], i) => [
        r && r + outline,
        y + (i < 2 ? -outline : i > profile.length - 3 ? outline : 0),
      ]),
    ),
    new T.MeshBasicMaterial({ color: 0x1d1024, side: T.BackSide, fog: false }),
  ),
)

// World-space ribbon between successive barrel positions.
const count = 14
const positions = new T.BufferAttribute(new Float32Array(count * 6), 3)
const geometry = new T.BufferGeometry()
geometry.setAttribute('position', positions)
const indices: number[] = []
for (let i = 2; i < count * 2; i += 2) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
geometry.setIndex(indices)
const ribbon = new T.Mesh(
  geometry,
  new T.MeshBasicMaterial({
    color: 0xffeeba,
    transparent: true,
    opacity: 0.21,
    side: T.DoubleSide,
    depthWrite: false,
  }),
)
ribbon.frustumCulled = false
export const swingGroup = new T.Group()
swingGroup.add(bat, ribbon)

export function moveBat(
  ms: number,
  path: Swing,
  { x, y }: Aim,
  halfWidth: number,
  elapsed: number,
  mirror: number,
) {
  // Everything below works on a right-handed swing. The group flips it for left-handers.
  swingGroup.scale.x = mirror
  const aim = { x: x * mirror, y }
  const { pose, point, axis, impact } = path
  // Leave room beside the zone even when aiming across the plate. On phones,
  // limit lateral hand travel and stand the barrel up to clear the screen edge.
  const narrow = 1 - T.MathUtils.smoothstep(halfWidth, 0.76, 1.27)
  function sample(t: number) {
    pose(t, aim)
    const ready =
      1 -
      T.MathUtils.smoothstep(t, 0, impact * 0.7) +
      T.MathUtils.smoothstep(t, impact + 204, impact + 379)
    point.x += ready * (-0.08 + narrow * (0.12 - 0.032 * aim.x))
    point.z -= ready * narrow * 0.16
    axis.applyAxisAngle(forward, -ready * narrow * (0.36 - 0.023 * aim.x))
    // Sample the windup at the same instant as each segment of the trail.
    if (ready && Number.isFinite(elapsed)) {
      const phase = Number.isFinite(ms) ? elapsed - ms + t : elapsed
      const load = T.MathUtils.smoothstep(phase, -710, -95) * (1 - T.MathUtils.smoothstep(phase, 0, 420))
      const waggle = Math.sin(phase * 0.011) * (1 - T.MathUtils.smoothstep(phase, -400, 0))
      point.y += ready * (0.055 * load + 0.012 * waggle)
      point.z += ready * 0.055 * load
      axis.applyAxisAngle(up, ready * 0.18 * load)
      axis.applyAxisAngle(forward, -ready * (1 - 0.7 * narrow) * (0.17 * load + 0.048 * waggle))
    }
  }
  sample(ms)
  bat.position.copy(point)
  bat.quaternion.setFromUnitVectors(up, axis)
  ribbon.visible = ms > impact * 0.42 && ms < impact + 154
  if (!ribbon.visible) return
  ribbon.material.opacity = 0.24 * (1 - T.MathUtils.smoothstep(ms, impact + 18, impact + 154))
  for (let i = 0; i < count; i++) {
    const f = i / (count - 1)
    sample(ms - 46 * f)
    for (let k = 0; k < 2; k++) {
      const r = 0.72 + (k - 0.5) * 0.21 * (1 - f)
      positions.setXYZ(i * 2 + k, point.x + r * axis.x, point.y + r * axis.y, point.z + r * axis.z)
    }
  }
  positions.needsUpdate = true
}
