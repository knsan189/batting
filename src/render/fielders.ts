import * as T from 'three'
import { bases, fielders, firstBase, runStart, type Play } from '../game/fielding'
import { catchSheet, mirrorPitcher, runnerTexture } from './textures'

const { smoothstep } = T.MathUtils
// Row of the soles in each 512 px cell of the pitcher sheet.
const soles = [479, 479, 479, 476, 474, 474]
// Height and sideways offset of the raised glove, in metres at scale 3.2.
const glove = { height: 1.78, side: 0.6 }

export function addFielders(
  scene: T.Scene,
  url: string,
  scale: number,
  blob: (radius: number, opacity: number) => T.Mesh,
) {
  const material = () => new T.SpriteMaterial({ alphaTest: 0.15 })
  const poses = Array.from({ length: 6 }, material)
  const [catching, stride, aiming, throwing, following, ready] = poses
  const otherStride = material()
  const reaching = material()
  new T.TextureLoader().load(url, (sheet) => {
    const cell = (map: T.Texture, i: number) => {
      const texture = map.clone()
      texture.colorSpace = T.SRGBColorSpace
      texture.repeat.set(1 / 3, 1 / 2)
      texture.offset.set((i % 3) / 3, i < 3 ? 0.5 : 0)
      texture.needsUpdate = true
      return texture
    }
    // The mirrored sheet gives the other leg and puts the raised glove on the left hand.
    const mirrored = mirrorPitcher(catchSheet(sheet.image))
    for (const [i, pose] of poses.entries()) pose.map = cell(sheet, i)
    otherStride.map = cell(mirrored, 1)
    reaching.map = cell(mirrored, 3)
    for (const m of [...poses, otherStride, reaching]) m.needsUpdate = true
  })
  const strides = [0, 1].map((leg) => {
    const m = material()
    m.map = runnerTexture(leg === 1)
    return m
  })
  function actor(first: T.SpriteMaterial) {
    const sprite = new T.Sprite(first)
    sprite.scale.setScalar(scale)
    const shadow = blob(1, 0.38)
    shadow.scale.set(1.15, 0.5, 1)
    scene.add(sprite)
    function place(x: number, y: number, z: number, camera: T.Vector3, visible: boolean) {
      sprite.position.set(x, 0.024 + y, z)
      shadow.position.set(x, 0.03, z + 0.05)
      // Do not let anybody block the camera as it flies past.
      const near = Math.hypot(camera.x - x, camera.z - z) < 4.5
      sprite.visible = shadow.visible = visible && !near
    }
    return { sprite, place }
  }
  const team = fielders.map((f) => ({ ...f, ...actor(ready) }))
  const runner = actor(strides[0])
  runner.sprite.center.set(0.5, 0)
  runner.sprite.scale.setScalar(scale * 0.84)

  function moveRunner(camera: T.Vector3, visible: boolean, play: Play | undefined, time: number) {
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
    runner.sprite.material = strides[moving ? Math.floor(time * 8) % 2 : 0]
    const hop = moving ? Math.abs(Math.sin(time * 8 * Math.PI)) * 0.12 : 0
    // Keep to the foul side of the line, next to the bag.
    runner.place(x + 0.35 + past * 0.7, hop, z + 0.35 - past * 0.7, camera, visible && !!play)
  }

  // `time` is in simulated seconds after contact. The pitcher has his own sprite until then.
  return (camera: T.Vector3, active: boolean, play?: Play, time = 0) => {
    moveRunner(camera, active, play, time)
    for (const [i, { sprite, place, x, z, react, speed }] of team.entries()) {
      const has = play?.fielder === i
      const relay = play?.relay
      const covers = !!relay && i === 1 && !has
      let pose = ready
      let px = x
      let pz = z
      let height = 0
      let moving = false
      function run(toX: number, toZ: number, start: number, end: number) {
        const f = Math.min(1, Math.max(0, (time - start) / Math.max(0.01, end - start)))
        px += (toX - px) * f
        pz += (toZ - pz) * f
        moving ||= f > 0 && f < 1
      }
      const byBag = { x: firstBase.x - 0.5, z: firstBase.z - 0.4 }
      if (has) {
        const overhead = play.y > 1.4
        // Stand so that the glove, not the cap, meets the ball.
        const toX = play.x - (overhead ? glove.side : 0)
        const toZ = play.z - 0.3
        const arrival = Math.min(play.time, react + Math.hypot(toX - x, toZ - z) / speed)
        run(toX, toZ, react, arrival)
        const since = time - play.time
        if (overhead && since > -0.5 && since < 0.75) {
          pose = reaching
          moving = false
          const jump = Math.max(0, play.y - glove.height)
          height = jump * Math.max(0, 1 - (since / 0.28) ** 2)
          // Give with the catch.
          if (since > 0) height -= 0.1 * Math.sin(Math.min(1, since / 0.3) * Math.PI)
        } else if (since >= 0) {
          pose = catching
          if (relay?.unassisted) run(byBag.x, byBag.z, relay.release, relay.arrive)
          else if (relay) {
            const wait = time - relay.release
            pose =
              wait < -0.45
                ? ready
                : wait < -0.14
                  ? aiming
                  : wait < 0.12
                    ? throwing
                    : wait < 0.6
                      ? following
                      : ready
          }
        }
      } else if (covers) {
        run(byBag.x, byBag.z, react, react + Math.hypot(byBag.x - x, byBag.z - z) / speed)
        if (time > relay.arrive - 0.4) pose = catching
      }
      if (moving) {
        pose = Math.floor(time * 7) % 2 ? stride : otherStride
        height += Math.abs(Math.sin(time * 7 * Math.PI)) * 0.14
      }
      sprite.material = pose
      const sole = pose === reaching ? soles[3] : (soles[poses.indexOf(pose)] ?? soles[1])
      sprite.center.set(0.5, 1 - sole / 512)
      place(px, height, pz, camera, i > 0 || active)
    }
  }
}
