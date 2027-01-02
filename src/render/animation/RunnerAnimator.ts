import * as T from 'three'
import { bases, runStart, type Play } from '../../game/fielding'
import runnerUrl from '../../assets/runner.png'
import { actor, cycle, loadAtlas, sheet, type ShadowFactory } from './SpriteAnimator'
import type { MatchScore } from '../../game/match'
import type { Flight } from '../../game/flight'
const { smoothstep } = T.MathUtils
// Seen from behind: four running steps, then leading off a base.
function runnerPoses() {
  const frames = sheet(
    loadAtlas(runnerUrl),
    Array.from({ length: 6 }, (): [number, number] => [256, 470]),
  )
  return { steps: frames.slice(0, 4), lead: frames[4] }
}
const route = [...bases, { x: 0, z: 0 }]
export function baseRunners(scene: T.Scene, blob: ShadowFactory) {
  const { steps, lead } = runnerPoses()
  const runners = bases.map(() => actor(scene, blob, 3.2, lead))
  return (
    camera: T.Vector3,
    score: MatchScore | undefined,
    flight: Flight | undefined,
    time: number,
    active: boolean,
    size: number,
  ) => {
    const play = flight?.play
    const mask = score?.phase === 'live' && flight ? score.startingBases : (score?.bases ?? 0)
    runners.forEach((runner, i) => {
      if (!(mask & (1 << i))) {
        runner.visible(false)
        return
      }
      const sac =
        i === 2 && score && score.startingOuts < 2 && play?.label.includes('뜬공') && flight!.carry >= 78
      const ground = i === 0 && play?.label.includes('땅볼')
      const distance = flight?.kind === '홈런' ? 3 : play?.bases || (sac || ground ? 1 : 0)
      const elapsed = Math.max(0, time - (sac ? play!.time : 0))
      const progress = Math.min(i + elapsed / 3.9, i + distance, 3)
      if (progress >= 3 || (ground && time >= (play?.relay?.arrive ?? Infinity))) {
        runner.visible(false)
        return
      }
      const k = Math.floor(progress)
      const from = route[k],
        to = route[k + 1]
      const moving = elapsed > 0 && progress < i + distance
      const x = T.MathUtils.lerp(from.x, to.x, progress - k)
      const z = T.MathUtils.lerp(from.z, to.z, progress - k)
      runner.resize(size)
      runner.move(
        moving ? cycle(steps, elapsed * 16) : lead,
        x - 1.4 * size,
        moving ? 0.1 * Math.abs(Math.sin(elapsed * 25)) : 0,
        z,
        camera,
        active || i !== 1,
      )
    })
  }
}
export function addRunner(scene: T.Scene, scale: number, blob: ShadowFactory) {
  const { steps, lead } = runnerPoses()
  const runner = actor(scene, blob, scale, lead)
  return function moveRunner(
    camera: T.Vector3,
    visible: boolean,
    play: Play | undefined,
    time: number,
    size: number,
  ) {
    runner.resize(size)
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
    const pose = moving ? cycle(steps, time * 16) : lead
    const hop = moving ? Math.abs(Math.sin(time * 8 * Math.PI)) * 0.12 : 0
    // Keep to the foul side of the line, next to the bag.
    runner.move(pose, x + 0.35 + past * 0.7, hop, z + 0.35 - past * 0.7, camera, visible && !!play)
  }
}
