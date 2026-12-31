import { Vector3 as V } from 'three'
import type { Collision } from './bat'
import { collideFoulWall, fenceRadius, wallHeight, seatHeight } from './boundary'

export function simulateFlight(contact: V, hit: Collision) {
  const velocity = hit.velocity.clone()
  const speed = velocity.length()
  const angle = (Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)) * 180) / Math.PI
  const azimuth = Math.atan2(velocity.x, -velocity.z)
  const foul = Math.abs(azimuth) > Math.PI / 4
  const tip = foul && velocity.z > 0 && speed < 24
  const prev = new V()
  let cleared = false
  const p = contact.clone(),
    origin = p.clone(),
    path = [p.clone()]
  const dt = 1 / 120
  let carry = 0,
    landed = -1
  // SI units, quadratic drag and backspin lift perpendicular to velocity.
  const spin = new V(-Math.cos(azimuth), 0, -Math.sin(azimuth))
  for (let i = 1; i <= 1440; i++) {
    const accel = velocity.clone().multiplyScalar(-0.0048 * velocity.length())
    accel.y -= 9.81
    if (landed < 0) accel.addScaledVector(spin.clone().cross(velocity), -0.045)
    velocity.addScaledVector(accel, dt)
    prev.copy(p)
    p.addScaledVector(velocity, dt)
    if (!cleared) cleared = collideFoulWall(prev, p, velocity) === 'over'
    if (cleared && p.y <= seatHeight(p)) {
      p.y = seatHeight(p)
      carry = Math.hypot(p.x - origin.x, p.z - origin.z)
      path.push(p.clone())
      break
    }
    const radius = Math.hypot(p.x, p.z)
    if (!cleared && radius > fenceRadius - 0.1 && p.y < wallHeight + 0.1) {
      const normal = new V(p.x, 0, p.z).normalize()
      if (velocity.dot(normal) > 0) velocity.reflect(normal).multiplyScalar(0.5)
      p.addScaledVector(normal, fenceRadius - 0.1 - radius)
    }
    if (p.y <= 0.065) {
      if (landed < 0) {
        landed = i
        carry = Math.hypot(p.x - origin.x, p.z - origin.z)
      }
      p.y = 0.065
      velocity.y = velocity.y < -0.7 ? -velocity.y * 0.35 : 0
      const loss = velocity.y > 0 ? 0.78 : 0.995
      velocity.x *= loss
      velocity.z *= loss
    }
    path.push(p.clone())
    if (landed >= 0 && i - landed > 150) break
  }
  const side = azimuth < -0.16 ? '좌측' : azimuth > 0.16 ? '우측' : '중앙'
  const kind = foul
    ? tip
      ? '파울팁'
      : '파울'
    : angle < 7
      ? '땅볼'
      : angle < 25
        ? '라인드라이브'
        : '뜬공'

  return { speed, angle, azimuth, side, kind, carry, path, dt, location: hit.location }
}
export type Flight = ReturnType<typeof simulateFlight>
export const playback = 1.25
export function flightTime(f: Flight) {
  return Math.max(2.6, (f.path.length * f.dt) / playback + 0.4)
}
