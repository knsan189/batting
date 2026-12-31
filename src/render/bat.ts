import * as T from 'three'

import type { Aim } from '../game/session'
import { profile, type Swing } from '../game/bat'
const up = new T.Vector3(0, 1, 0)
const forward = new T.Vector3(0, 0, 1)
const bat = new T.Group()
function part(shape: number[][], color: number) {
  const geo = new T.LatheGeometry(
    shape.map(([r, y]) => new T.Vector2(r, y)),
    32,
  )
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.53 }))
  bat.add(mesh)
}

part(profile, 0xdf9146)
part(
  [
    [0.015, 0.025],
    [0.015, 0.29],
  ],
  0x161b35,
)
for (let i = 0; i < 11; i++)
  part(
    [
      [0.0154, 0.03 + i * 0.023],
      [0.0154, 0.033 + i * 0.023],
    ],
    0x495072,
  )
part(
  [
    [0.015, 0.29],
    [0.015, 0.307],
  ],
  0xb5ee27,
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

export function moveBat(ms: number, path: Swing, aim: Aim, halfWidth: number, elapsed: number) {
  const { pose, point, axis, impact } = path
  // Stand the resting bat upright and slightly inward on narrow screens, so it
  // fits beside the zone. This fades out before contact and returns with the follow-through.
  const narrow = 1 - T.MathUtils.smoothstep(halfWidth, 0.76, 1.27)
  function sample(t: number) {
    pose(t, aim)
    const ready =
      1 -
      T.MathUtils.smoothstep(t, 0, impact * 0.7) +
      T.MathUtils.smoothstep(t, impact + 204, impact + 379)
    point.x += 0.13 * narrow * ready
    axis.applyAxisAngle(forward, -0.27 * narrow * ready)
    // Sample the windup at the same instant as each segment of the trail.
    if (ready && Number.isFinite(elapsed)) {
      const phase = Number.isFinite(ms) ? elapsed - ms + t : elapsed
      const load = T.MathUtils.smoothstep(phase, -710, -95) * (1 - T.MathUtils.smoothstep(phase, 0, 420))
      const waggle = Math.sin(phase * 0.011) * (1 - T.MathUtils.smoothstep(phase, -400, 0))
      point.y += ready * (0.055 * load + 0.012 * waggle)
      point.z += ready * 0.055 * load
      axis.applyAxisAngle(up, ready * 0.18 * load)
      axis.applyAxisAngle(forward, -ready * (0.17 * load + 0.048 * waggle))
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
