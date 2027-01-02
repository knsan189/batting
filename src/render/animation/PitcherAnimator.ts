import * as T from 'three'
import leftUrl from '../../assets/pitcher-left.png'
import motionUrl from '../../assets/pitcher-motion.png'
import motionLeftUrl from '../../assets/pitcher-motion-left.png'
import slotsUrl from '../../assets/pitcher-slots.png'
import slotsLeftUrl from '../../assets/pitcher-slots-left.png'
import { mound } from '../mound'
import { fielders } from '../../game/fielding'
import { deliveries } from '../../game/practice'
import { actor, loadAtlas, sheet, standing, type ShadowFactory } from './SpriteAnimator'

// Milliseconds relative to release, independent of the display refresh rate.
const changes = [-850, -720, -545, -385, -270, -165, -55, 46, 106, 310, 495]
export function deliveryFrame(elapsed: number) {
  const next = changes.findIndex((t) => elapsed < t)
  return next < 0 ? changes.length : next
}
// Left-handers have their own sheets, so that the cap letter still reads the right way round.
function poses(url: string, otherUrl: string) {
  const atlas = loadAtlas(url)
  const right = sheet(atlas, standing)
  const left = sheet(loadAtlas(otherUrl), standing)
  return { atlas, get: (mirrored: boolean) => (mirrored ? left : right) }
}
export function addPitcher(scene: T.Scene, url: string, scale: number, blob: ShadowFactory) {
  const main = poses(url, leftUrl)
  const motion = poses(motionUrl, motionLeftUrl)
  const slots = poses(slotsUrl, slotsLeftUrl)
  const pitcher = actor(scene, blob, scale, main.get(false)[0])
  const lit = new T.Color(0xffffff),
    dimmed = new T.Color(0x747a9c)
  function delivery(elapsed: number, left: boolean, slot = deliveries[0], set = false) {
    const t = elapsed * slot.tempo
    const a = main.get(left),
      b = motion.get(left),
      c = slots.get(left)
    const i = deliveryFrame(t)
    const frames = [a[0], b[0], a[1], b[1], b[2], a[2], b[3], a[3], b[4], a[4], b[5], a[5]]
    const variant = deliveries.indexOf(slot)
    if (variant > 0 && i >= 6 && i <= 8) pitcher.show(c[(variant - 1) * 3 + i - 6])
    else pitcher.show(frames[set && i < 4 ? Math.min(1, i) : i])
    const stride = T.MathUtils.smoothstep(t, -360, 0)
    pitcher.place(0, 0, T.MathUtils.lerp(mound.rubber, fielders[0].z, stride))
  }
  function dimPitcher(amount: number) {
    pitcher.sprite.material.color.lerpColors(lit, dimmed, amount)
  }
  return { atlas: main.atlas, delivery, dimPitcher, visible: pitcher.visible, resize: pitcher.resize }
}
