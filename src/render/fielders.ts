import * as T from 'three'
import { bases, fielders, firstBase, runStart, type Play } from '../game/fielding'
import { runnerTexture } from './textures'
import { fielderPoses, runProgress } from './fielderMotion'

const { smoothstep } = T.MathUtils
export function addFielders(
  scene: T.Scene,
  url: string,
  scale: number,
  blob: (radius: number, opacity: number) => T.Mesh,
) {
  const material = () => new T.SpriteMaterial({ alphaTest: 0.15 })
  const { ready, catching, aiming, throwing, following, tracking, lifting, reaching, stride } =
    fielderPoses(url)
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
  const team = fielders.map((f) => ({ ...f, ...actor(ready.material) }))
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
  return (camera: T.Vector3, active: boolean, play?: Play, time = 0, azimuth = 0) => {
    moveRunner(camera, active, play, time)
    const rightX = Math.cos(azimuth)
    const rightZ = Math.sin(azimuth)
    for (const [i, { sprite, place, x, z, react, speed }] of team.entries()) {
      const has = play?.fielder === i
      const relay = play?.relay
      const covers = !!relay && i === 1 && !has
      let pose = ready
      let px = x
      let pz = z
      let height = 0
      function run(toX: number, toZ: number, start: number, end: number) {
        const dx = toX - px
        const dz = toZ - pz
        const distance = Math.hypot(dx, dz)
        const f = runProgress(time - start, end - start)
        px += dx * f
        pz += dz * f
        if (f > 0 && f < 1 && distance > 0.1) {
          const steps = (distance * f) / 1.65
          pose = stride((dx * rightX + dz * rightZ) / distance, steps)
          height = 0.075 * Math.cos(steps * Math.PI) ** 2 * smoothstep(distance * (1 - f), 0, 0.5)
        }
      }
      const byBag = { x: firstBase.x - 0.5, z: firstBase.z - 0.4 }
      if (has) {
        const overhead = play.y > 1.4
        const high = play.y > 2
        // The glove pocket sits to screen right of the feet in the two raised poses.
        const side = overhead ? ((high ? 96 : 111) * scale) / 512 : 0
        const toX = play.x - side * rightX
        const toZ = play.z - side * rightZ - (overhead ? 0 : 0.3)
        const travel = Math.hypot(toX - x, toZ - z) / speed
        const arrival = Math.min(play.time, react + travel + Math.min(0.18, travel / 2))
        run(toX, toZ, Math.min(react, arrival - 0.12), arrival)
        const since = time - play.time
        if (overhead) {
          if (time >= arrival) pose = tracking
          const lift = Math.max(-0.36, arrival - play.time - 0.11)
          if (since >= lift && since < 0.38) {
            pose = high && since >= Math.max(-0.1, lift + 0.045) && since < 0.16 ? reaching : lifting
            const pocket = ((high ? 362 : 278) * scale) / 512
            const jump = Math.max(0, play.y - pocket - 0.024)
            const takeoff = Math.min(0.19, -lift)
            height = jump * Math.max(0, 1 - (since / (since < 0 ? takeoff : 0.19)) ** 2)
          }
          if (since >= 0.65) pose = catching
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
        const arrival = react + Math.hypot(byBag.x - x, byBag.z - z) / speed
        run(byBag.x, byBag.z, react, arrival)
        if (time >= arrival && time > relay.arrive - 0.4) pose = catching
      }
      sprite.material = pose.material
      sprite.center.copy(pose.center)
      place(px, height, pz, camera, i > 0 || active)
    }
  }
}
