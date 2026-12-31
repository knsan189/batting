import { Vector3 } from 'three'

// Metres from home plate. The field is the intersection of the inside half-planes.
export const fenceRadius = 120
export const pole = fenceRadius / Math.SQRT2
export const wallHeight = 3
// Rows of seats behind the outfield fence.
export const bleachers = { from: fenceRadius + 1.5, to: fenceRadius + 24, slope: 0.3 }
export function bleacherHeight(radius: number) {
  const { from, to, slope } = bleachers
  if (radius > to) return 0
  return wallHeight + Math.max(0, radius - from) * slope
}
const right = [
  [0, 12],
  [7, 12],
  [15, 5],
  [65, -50],
  [pole, -pole],
]
export const foulWalls = [-1, 1].flatMap((side) =>
  right.slice(1).map(([x, z], i) => {
    const a = new Vector3(side * right[i][0], 0, right[i][1])
    const b = new Vector3(side * x, 0, z)
    const delta = b.clone().sub(a)
    const outward = new Vector3(-side * delta.z, 0, side * delta.x).normalize()
    return { a, b, outward, length: delta.length(), limit: a.dot(outward) }
  }),
)

export function constrainCamera(position: Vector3) {
  // Watch home runs from inside the park instead of flying into the seats.
  const radius = Math.hypot(position.x, position.z)
  const limit = fenceRadius - 12
  if (radius > limit) {
    position.x *= limit / radius
    position.z *= limit / radius
  }
  for (const { outward, limit } of foulWalls) {
    const over = position.dot(outward) - limit + 0.45
    if (over > 0) position.addScaledVector(outward, -over)
  }
}

// Resolve the first crossing within a physics step, including the height at crossing.
// Balls that clear the padding must never be pulled back inside on descent.
export function collideFoulWall(prev: Vector3, pos: Vector3, v: Vector3) {
  const radius = 0.0366
  let first = Infinity
  let normal: Vector3 | undefined
  for (const { outward, limit } of foulWalls) {
    const start = limit - radius - prev.dot(outward)
    const end = limit - radius - pos.dot(outward)
    if (end >= 0 || end >= start) continue
    const t = Math.max(0, start / (start - end))
    if (t < first) {
      first = t
      normal = outward
    }
  }
  if (!normal) return 'inside'
  if (prev.y + (pos.y - prev.y) * first > wallHeight + radius) return 'over'
  const remaining = pos
    .clone()
    .sub(prev)
    .multiplyScalar(1 - first)
  pos.lerpVectors(prev, pos, first)
  // Padding absorbs most of the normal component and less of the tangential one.
  for (const vector of [remaining, v]) {
    const outwardSpeed = vector.dot(normal)
    vector.multiplyScalar(0.78).addScaledVector(normal, -1.13 * outwardSpeed)
  }
  pos.add(remaining)
  for (const wall of foulWalls) {
    const excess = pos.dot(wall.outward) - wall.limit + radius
    if (excess > 0) pos.addScaledVector(wall.outward, -excess)
  }
  return 'bounce'
}
export const standSlope = 0.48
export function seatHeight(p: Vector3) {
  let distance = 0
  for (const wall of foulWalls) distance = Math.max(distance, p.dot(wall.outward) - wall.limit)
  return wallHeight + distance * standSlope
}
