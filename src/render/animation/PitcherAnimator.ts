import * as T from 'three'
import motionUrl from '../../assets/pitcher-motion.png'
import slotsUrl from '../../assets/pitcher-slots.png'
import { mound } from '../mound'
import { fielders } from '../../game/fielding'
import { deliveries } from '../../game/practice'
import { mirrorPitcher } from '../textures'
import { actor, loadAtlas, sheet, type ShadowFactory } from './SpriteAnimator'

// Milliseconds relative to release, independent of the display refresh rate.
const changes = [-850, -720, -545, -385, -270, -165, -55, 46, 106, 310, 495]
export function deliveryFrame(elapsed: number) {
  const next = changes.findIndex((t) => elapsed < t)
  return next < 0 ? changes.length : next
}
function poses(url: string, feet: number[], letters?: number[][]) {
  const anchors = feet.map((y): [number, number] => [256, y])
  let left: ReturnType<typeof sheet> | undefined
  const atlas = loadAtlas(url, ({ image }) => {
    left = sheet(mirrorPitcher(image, letters), anchors)
  })
  const right = sheet(atlas, anchors)
  return { atlas, get: (mirrored: boolean) => (mirrored && left ? left : right) }
}
export function addPitcher(scene: T.Scene, url: string, scale: number, blob: ShadowFactory) {
  const main = poses(url, [479, 479, 479, 476, 474, 474])
  const motion = poses(
    motionUrl,
    [480, 480, 480, 475, 475, 475],
    [
      [250, 86, 281, 119],
      [265, 53, 296, 88],
      [231, 102, 261, 136],
      [261, 86, 294, 119],
      [296, 109, 327, 143],
      [232, 111, 263, 146],
    ],
  )
  const slots = poses(
    slotsUrl,
    [483, 483, 483, 473, 473, 473],
    [
      [246, 85, 276, 118],
      [254, 103, 285, 137],
      [256, 85, 287, 120],
      [270, 133, 304, 167],
      [200, 150, 235, 185],
      [157, 102, 190, 141],
    ],
  )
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
