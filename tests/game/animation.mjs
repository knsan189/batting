import { test, expect, vi } from 'vitest'
import { Scene, Mesh, Texture, TextureLoader, Vector3 } from 'three'
import { bases } from '../../src/game/fielding'
import { mound, moundHeight } from '../../src/render/mound'
import { deliveryFrame } from '../../src/render/animation/PitcherAnimator'
import { addFielders, runProgress } from '../../src/render/animation/FielderAnimator'
import { addRunner } from '../../src/render/animation/RunnerAnimator'
import { cycle, sheet } from '../../src/render/animation/SpriteAnimator'

const blob = () => new Mesh()
const camera = new Vector3(0, 3, 7)

test('The pitching rubber is level and the front slope drops one inch per foot', () => {
  expect(moundHeight(0, mound.rubber)).toBeCloseTo(0.254)
  const start = mound.rubber + 0.1524
  for (let feet = 0; feet <= 6; feet++) {
    expect(moundHeight(0, start + feet * 0.3048)).toBeCloseTo(0.254 - feet * 0.0254, 5)
  }
  expect(moundHeight(mound.radius, mound.z)).toBe(0)
  expect(moundHeight(0, 0)).toBe(0)
})

test('Pitch frames change at release-relative boundaries and rewind', () => {
  expect([-Infinity, -720, -360, -85, 65, 420, 0].map(deliveryFrame)).toEqual([0, 2, 4, 6, 8, 10, 7])
})

test('Atlas frames share the image without changing adjacent UVs or foot anchors', () => {
  const atlas = new Texture()
  const frames = sheet(atlas, Array(6).fill([240, 480]))
  expect(frames[0].material.map.source).toBe(frames[5].material.map.source)
  expect(frames[0].material.map.offset.toArray()).toEqual([0, 0.5])
  expect(frames[5].material.map.offset.toArray()).toEqual([2 / 3, 0])
  expect(frames[5].center.toArray()).toEqual([240 / 512, 1 - 480 / 512])
  expect(cycle(frames, 6.5)).toBe(frames[0])
})

test.each([0, 0.12, 3])('Run progress stays monotonic over %s seconds', (duration) => {
  const values = Array.from({ length: 103 }, (_, i) => runProgress(((i - 1) * duration) / 100, duration))
  expect(runProgress(-1, duration)).toBe(0)
  expect(values.at(-1)).toBe(1)
  expect(values.every((v, i) => v >= 0 && v <= 1 && (!i || v >= values[i - 1]))).toBe(true)
})

test.each([
  [-0.5, 1.75, 111, 278],
  [0.5, 2.36, 96, 362],
])('Glove meets the ball at camera angle %s', (angle, y, side, height) => {
  const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
  const scene = new Scene()
  const move = addFielders(scene, new Texture(), 3.2, blob)
  load.mockRestore()
  const play = { fielder: 6, x: 14, y, z: -96, time: 4 }
  const player = scene.children[6]
  move(camera, true, play, 4, angle)
  const offset = (side * 3.2) / 512
  expect(player.position.x + offset * Math.cos(angle)).toBeCloseTo(play.x)
  expect(player.position.z + offset * Math.sin(angle)).toBeCloseTo(play.z)
  expect(player.position.y + (height * 3.2) / 512).toBeCloseTo(y, 1)
  const caught = player.material
  move(camera, true, play, 4.8, angle)
  expect(player.position.y).toBeCloseTo(0.024)
  expect(player.material).not.toBe(caught)
  move(camera, true, play, 4, angle)
  expect(player.material).toBe(caught)
})

test('Runner reaches each bag and disappears when the play ends', () => {
  const scene = new Scene()
  const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
  const move = addRunner(scene, 3.2, blob)
  load.mockRestore()
  const runner = scene.children[0]
  for (const base of bases) {
    move(camera, true, { bases: 3, out: false }, base.time)
    expect(runner.position.x).toBeCloseTo(base.x + 0.35)
    expect(runner.position.z).toBeCloseTo(base.z + 0.35)
    expect(runner.visible).toBe(true)
  }
  move(camera, false, undefined, 0)
  expect(runner.visible).toBe(false)
})
