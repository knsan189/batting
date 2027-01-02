import * as T from 'three'
import pitcherUrl from '../assets/pitcher.png'
import type { Play } from '../game/fielding'
import { addFielders } from './animation/FielderAnimator'
import { addPitcher } from './animation/PitcherAnimator'
import { addRunner } from './animation/RunnerAnimator'
import type { ShadowFactory } from './animation/SpriteAnimator'
export const fieldScale = 0.78
export function addPlayers(scene: T.Scene, blob: ShadowFactory) {
  const scale = 3.2
  const pitcher = addPitcher(scene, pitcherUrl, scale, blob)
  const team = addFielders(scene, pitcher.atlas, scale, blob)
  const runner = addRunner(scene, scale, blob)
  function update(
    camera: T.Vector3,
    follow: number,
    play: Play | undefined,
    time: number,
    azimuth: number,
    pitcherScale: number,
  ) {
    const active = follow >= 0.55
    // Match the fielding sprite by the time the tracking camera takes over.
    const transition = T.MathUtils.smoothstep(follow, 0, 0.55)
    const size = fieldScale * T.MathUtils.lerp(pitcherScale, 1, transition)
    pitcher.resize(T.MathUtils.lerp(pitcherScale, fieldScale, transition))
    pitcher.visible(!active)
    runner(camera, active, play, time, size)
    return { contact: team(camera, active, play, time, azimuth, size), size, active }
  }
  return {
    update,
    delivery: pitcher.delivery,
    dimPitcher: pitcher.dimPitcher,
  }
}
