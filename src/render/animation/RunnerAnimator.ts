import * as T from 'three'
import { bases, runStart, type Play } from '../../game/fielding'
import { runnerTexture } from '../textures'
import { actor, frame, cycle, type ShadowFactory } from './SpriteAnimator'
const { smoothstep } = T.MathUtils
export function addRunner(scene: T.Scene, scale: number, blob: ShadowFactory) {
  const strides = [frame(runnerTexture(false)), frame(runnerTexture(true))]
  const runner = actor(scene, blob, scale * 0.84, strides[0])
  return function moveRunner(camera: T.Vector3, visible: boolean, play: Play | undefined, time: number) {
    const last = play && !play.out ? play.bases : 1
    let from = { x: 0.9, z: -0.3, time: runStart }
    let x = from.x
    let z = from.z
    let moving = false
    for (const base of bases.slice(0, last)) {
      const f = Math.min(1, Math.max(0, (time - from.time) / (base.time - from.time)))
      if (f > 0) {
        x = from.x + (base.x - from.x) * f
        z = from.z + (base.z - from.z) * f
        moving = f < 1
      }
      from = base
    }
    // Run through first base.
    const past = last === 1 ? 4 * smoothstep(time, bases[0].time, bases[0].time + 1.2) : 0
    moving ||= past > 0 && past < 4
    const pose = cycle(strides, moving ? time * 8 : 0)
    const hop = moving ? Math.abs(Math.sin(time * 8 * Math.PI)) * 0.12 : 0
    // Keep to the foul side of the line, next to the bag.
    runner.move(pose, x + 0.35 + past * 0.7, hop, z + 0.35 - past * 0.7, camera, visible && !!play)
  }
}
