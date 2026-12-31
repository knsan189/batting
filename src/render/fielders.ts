import * as T from 'three'
import { fielders, type Play } from '../game/fielding'

// Sprite frames in the pitcher sheet: gloves up and crouching.
const frames = { catch: [0, 0.5], ready: [2 / 3, 0] }

export function addFielders(
  scene: T.Scene,
  url: string,
  scale: number,
  blob: (radius: number, opacity: number) => T.Mesh,
) {
  const materials = Object.values(frames).map(([x, y]) => {
    const map = new T.TextureLoader().load(url)
    map.colorSpace = T.SRGBColorSpace
    map.repeat.set(1 / 3, 1 / 2)
    map.offset.set(x, y)
    return new T.SpriteMaterial({ map, alphaTest: 0.15 })
  })
  const [caught, ready] = materials
  const team = fielders.map(({ x, z }) => {
    const sprite = new T.Sprite(ready)
    sprite.scale.setScalar(scale)
    const shadow = blob(1, 0.38)
    shadow.scale.set(1.15, 0.5, 1)
    scene.add(sprite)
    return { sprite, shadow, x, z }
  })

  // `time` is in simulated seconds after contact. The pitcher has his own sprite until then.
  return (camera: T.Vector3, showPitcher: boolean, play?: Play, time = 0) => {
    for (const [i, { sprite, shadow, x, z }] of team.entries()) {
      const { react, speed } = fielders[i]
      let run = 0
      let moving = false
      if (play?.fielder === i) {
        const distance = Math.hypot(play.x - x, play.z - z)
        const arrival = Math.min(play.time, react + distance / speed)
        run = Math.min(1, Math.max(0, (time - react) / Math.max(0.01, arrival - react)))
        moving = run > 0 && run < 1
      }
      const has = play?.fielder === i && time >= play.time
      sprite.material = has ? caught : ready
      sprite.center.set(0.5, 1 - (has ? 187 : 185) / 200)
      const px = x + ((play?.x ?? x) - x) * run
      const pz = z + ((play?.z ?? z) - z) * run - (has ? 0.3 : 0)
      const hop = moving ? Math.abs(Math.sin(time * 13)) * 0.22 : 0
      sprite.position.set(px, 0.024 + hop, pz)
      shadow.position.set(px, 0.03, pz + 0.05)
      // Do not let a fielder block the camera as it flies past.
      const near = Math.hypot(camera.x - px, camera.z - pz) < 4.5
      sprite.visible = shadow.visible = !near && (i > 0 || showPitcher)
    }
  }
}
