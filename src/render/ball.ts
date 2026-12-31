import * as T from 'three'
import type { Pitch } from '../game/practice'

export const ballRadius = 0.0366
export const ball = new T.Mesh(
  new T.SphereGeometry(ballRadius, 28, 18),
  new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x999999 }),
)
// One closed seam, as on a real baseball. Its narrow necks lie around the y axis.
class Seam extends T.Curve<T.Vector3> {
  getPoint(share: number, target = new T.Vector3()) {
    const t = share * 4 * Math.PI
    const polar = Math.PI / 2 - (Math.PI / 2 - 0.4) * Math.cos(t)
    return target.setFromSphericalCoords(1, polar, t / 2 + 0.4 * Math.sin(2 * t)).multiplyScalar(0.0358)
  }
}
// Thicker than life, because the ball is only some twenty pixels wide.
ball.add(
  new T.Mesh(
    new T.TubeGeometry(new Seam(), 160, 0.0029, 6, true),
    new T.MeshBasicMaterial({ color: 0xd22b32 }),
  ),
)

// Spin axes for a right-handed pitcher in the catcher's view: x right, y up, z towards the plate.
// Backspin turns around -x and lifts the ball, topspin around +x pulls it down, +y moves it right.
// A spin around z does not bend the pitch and shows the batter a red dot.
// `grip` is the point of the ball on the axis: across the seams, along them or on a seam.
const across = new T.Vector3(0, 1, 0)
const along = new T.Vector3(1, 0, 0)
const onSeam = new T.Vector3().setFromSphericalCoords(1, 0.4, 0)
// At full speed the seam on the axis blurs into the red dot that gives a slider away.
const dot = new T.Mesh(
  new T.SphereGeometry(0.0095, 16, 10),
  new T.MeshBasicMaterial({ color: 0xd22b32 }),
)
dot.position.copy(onSeam).multiplyScalar(0.031)
ball.add(dot)
const spins: Record<string, { axis: number[]; rpm: number; grip: T.Vector3 }> = {
  포심: { axis: [-1, -0.2, 0], rpm: 2300, grip: across },
  투심: { axis: [-0.65, -0.75, 0], rpm: 2150, grip: along },
  커터: { axis: [-0.65, 0.3, 0.7], rpm: 2400, grip: across },
  슬라이더: { axis: [0, 0.3, 0.95], rpm: 2450, grip: onSeam },
  커브: { axis: [0.9, 0.4, 0.15], rpm: 2600, grip: across },
  체인지업: { axis: [-0.6, -0.8, 0], rpm: 1750, grip: across },
  스플리터: { axis: [-0.9, -0.3, 0.3], rpm: 1300, grip: along },
  스위퍼: { axis: [0.15, 0.95, 0.3], rpm: 2550, grip: along },
}
// Real spin is faster than a screen can show, so all pitches are slowed by the same factor.
const slow = 7
const axis = new T.Vector3()
const turn = new T.Quaternion()
export function spinBall(pitch: Pitch, now: number) {
  const { axis: direction, rpm, grip } = spins[pitch.type.name]
  dot.visible = grip === onSeam
  const side = pitch.left ? -1 : 1
  axis.set(direction[0], side * direction[1], side * direction[2]).normalize()
  ball.quaternion.setFromUnitVectors(grip, axis)
  ball.quaternion.premultiply(
    turn.setFromAxisAngle(axis, ((now % 60000) / 60000) * (rpm / slow) * 2 * Math.PI),
  )
}
