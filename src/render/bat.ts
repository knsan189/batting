import * as T from 'three'
import url from '../assets/batter.png'
import moundUrl from '../assets/batter-mound.png'
import { loadAtlas, sheet } from './animation/SpriteAnimator'

// Hands, bat and body share one drawing. Both sheets are photographs of the same 3D model
// (art/sprites/player-model), so every pose stands on one fixed point between the feet. PCI and
// collision detection remain independent of the artwork.
const standing = (x: number) => Array.from({ length: 6 }, (): [number, number] => [x, 462])
const right = sheet(loadAtlas(url), standing(212))
const moundRight = sheet(loadAtlas(moundUrl), standing(290))
function flip(poses: typeof right) {
  return poses.map(({ material, center }) => {
    const map = material.map!.clone()
    map.offset.x += map.repeat.x
    map.repeat.x *= -1
    return {
      material: new T.SpriteMaterial({ map, alphaTest: 0.15 }),
      center: new T.Vector2(1 - center.x, center.y),
    }
  })
}
const left = flip(right)
const moundLeft = flip(moundRight)
export const batter = new T.Sprite(right[0].material)
const shade = new T.Mesh(
  new T.CircleGeometry(1, 32),
  new T.MeshBasicMaterial({ color: 0x140f27, transparent: true, opacity: 0.34, depthWrite: false }),
)
shade.position.set(0, 0.003, -0.002)
shade.scale.set(0.29, 0.041, 1)
batter.add(shade)

export function swingFrame(ms: number, impact: number, elapsed: number) {
  if (ms <= 0 || !Number.isFinite(ms)) return elapsed < -470 ? 0 : elapsed < -70 ? 1 : 2
  const after = ms - impact
  if (after < -32) return 2
  if (after < 38) return 3
  if (after < 112) return 4
  if (after < 305) return 5
  return 0
}
export function moveBat(
  ms: number,
  impact: number,
  halfWidth: number,
  elapsed: number,
  mirror: number,
  portrait: boolean,
  pitching = false,
) {
  const frame = swingFrame(ms, impact, elapsed)
  const poses = pitching ? (mirror < 0 ? moundLeft : moundRight) : mirror < 0 ? left : right
  const pose = poses[frame]
  batter.material = pose.material
  batter.center.copy(pose.center)
  if (pitching) {
    batter.scale.set(2, 2, 1)
    batter.position.set(-mirror * 0.91, 0, -0.32)
    return
  }
  if (portrait) {
    batter.scale.set(2.05, 2.05, 1)
    batter.position.set(-mirror * 0.9, 0, -0.32)
    return
  }
  const wide = T.MathUtils.smoothstep(halfWidth, 0.7, 1.26)
  const size = 1.48 + 0.32 * wide
  // Keep the helmet outside the zone and plant the feet lower on the dirt on phones.
  const stance = 0.675 + 0.235 * wide
  batter.scale.set(size, size, 1)
  batter.position.set(-mirror * stance, 0.95 - (size * 210) / 512 - 0.025 * (1 - wide), -0.01)
}
