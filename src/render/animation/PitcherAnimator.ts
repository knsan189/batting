import * as T from 'three'
import { mound } from '../mound'
import { fielders } from '../../game/fielding'
import { mirrorPitcher } from '../textures'
import { actor, loadAtlas, sheet, type ShadowFactory } from './SpriteAnimator'

// Milliseconds relative to release.
const changes = [-720, -360, -85, 65, 420]
export function deliveryFrame(elapsed: number) {
  const next = changes.findIndex((t) => elapsed < t)
  return next < 0 ? changes.length : next
}

function deliveryPoses(atlas: T.Texture) {
  return sheet(
    atlas,
    [187, 187, 187, 186, 185, 185].map((y) => [256, (512 * y) / 200]),
  )
}

export function addPitcher(scene: T.Scene, url: string, scale: number, blob: ShadowFactory) {
  let left: ReturnType<typeof deliveryPoses> | undefined
  const atlas = loadAtlas(url, ({ image }) => {
    left = deliveryPoses(mirrorPitcher(image))
  })
  const right = deliveryPoses(atlas)
  const pitcher = actor(scene, blob, scale, right[0])
  pitcher.place(0, 0, mound.rubber)
  const lit = new T.Color(0xffffff)
  const dimmed = new T.Color(0x747a9c)
  function delivery(elapsed: number, leftHanded: boolean) {
    const poses = leftHanded && left ? left : right
    pitcher.show(poses[deliveryFrame(elapsed)])
    const stride = T.MathUtils.smoothstep(elapsed, -360, 0)
    pitcher.place(0, 0, T.MathUtils.lerp(mound.rubber, fielders[0].z, stride))
  }
  function dimPitcher(amount: number) {
    pitcher.sprite.material.color.lerpColors(lit, dimmed, amount)
  }
  return { atlas, delivery, dimPitcher, visible: pitcher.visible, resize: pitcher.resize }
}
