import * as T from 'three'
import fieldingUrl from '../../assets/fielding.png'
import runUrl from '../../assets/fielder-run.png'

import { fielders, firstBase, type Play } from '../../game/fielding'
import { actor, cycle, sheet, loadAtlas, type ShadowFactory } from './SpriteAnimator'
const { smoothstep } = T.MathUtils
function fielderPoses(atlas: T.Texture) {
  const [catching, , aiming, throwing, following, ready] = sheet(atlas, [
    [269, 479],
    [256, 479],
    [256, 479],
    [256, 476],
    [256, 474],
    [256, 474],
  ])
  const [leftFoot, passing, rightFoot, tracking, lifting, reaching] = sheet(loadAtlas(fieldingUrl), [
    [265, 470],
    [248, 470],
    [235, 468],
    [270, 460],
    [241, 460],
    [232, 434],
  ])
  const [r1, r2, r3, l1, l2, l3] = sheet(loadAtlas(runUrl), [
    [269, 475],
    [244, 475],
    [234, 475],
    [272, 473],
    [235, 473],
    [245, 473],
  ])
  const front = [leftFoot, passing, rightFoot, passing]
  const right = [r1, r2, r3, r2]
  const left = [l1, l2, l3, l2]
  function stride(direction: number, steps: number) {
    const frames = direction > 0.42 ? right : direction < -0.42 ? left : front
    return cycle(frames, steps * 2)
  }
  return { catching, aiming, throwing, following, ready, tracking, lifting, reaching, stride }
}

// Constant cruise speed between short acceleration and braking intervals.
export function runProgress(elapsed: number, duration: number) {
  if (elapsed < 0) return 0
  if (elapsed >= duration) return 1
  const ramp = Math.min(0.18, duration / 3)
  const remaining = duration - elapsed
  if (elapsed < ramp) return elapsed ** 2 / (2 * ramp * (duration - ramp))
  if (remaining < ramp) return 1 - remaining ** 2 / (2 * ramp * (duration - ramp))
  return (elapsed - ramp / 2) / (duration - ramp)
}

export function addFielders(scene: T.Scene, atlas: T.Texture, scale: number, blob: ShadowFactory) {
  const { ready, catching, aiming, throwing, following, tracking, lifting, reaching, stride } =
    fielderPoses(atlas)
  const team = fielders.map((f) => ({ ...f, ...actor(scene, blob, scale, ready) }))
  // Pocket offsets from the foot anchor in each 512 px frame, positive Y up.
  const pockets = new Map([
    [ready, { x: 3, y: 95 }],
    [catching, { x: 1, y: 186 }],
    [lifting, { x: 111, y: 278 }],
    [reaching, { x: 96, y: 362 }],
  ])
  // `time` is in simulated seconds after contact. The pitcher has his own sprite until then.
  return (camera: T.Vector3, active: boolean, play?: Play, time = 0, azimuth = 0, size = 1) => {
    const rightX = Math.cos(azimuth)
    const rightZ = Math.sin(azimuth)
    let contact
    for (const [i, { move, resize, sprite, x, z, react, speed }] of team.entries()) {
      resize(size)
      const has = play?.fielder === i
      const relay = play?.relay
      const covers = !!relay && !relay.unassisted && i === 1 && !has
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
        const high = play.y > (pockets.get(lifting)!.y * sprite.scale.y) / 512 + 0.25
        // The glove pocket sits to screen right of the feet in the two raised poses.
        const receive = overhead ? (high ? reaching : lifting) : play.y < 0.9 ? ready : catching
        const pocket = pockets.get(receive)!
        const side = (pocket.x * sprite.scale.x) / 512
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
            const jump = Math.max(0, play.y - (pocket.y * sprite.scale.y) / 512 - 0.024)
            const takeoff = Math.min(0.19, -lift)
            height = jump * Math.max(0, 1 - (since / (since < 0 ? takeoff : 0.19)) ** 2)
          }
          if (since >= 0.65) pose = catching
        } else if (since >= -0.12 && since < 0.15) {
          pose = receive
          height = 0
        } else if (since >= 0.15) {
          pose = catching
          if (relay?.unassisted) run(byBag.x, byBag.z, relay.release, relay.arrive)
          else if (relay) {
            const wait = time - relay.release
            pose =
              wait < -0.45
                ? catching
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
        if (time >= Math.min(arrival, relay.arrive - 0.12) && time > relay.arrive - 0.4) pose = catching
      }
      move(pose, px, height, pz, camera, i > 0 || active)
      const at = has ? play.time : covers ? relay.arrive : undefined
      const pocket = pockets.get(pose)
      if (sprite.visible && pocket && at !== undefined && time >= at - 0.12 && time < at + 0.13) {
        contact = { sprite, pocket, since: time - at, approach: pose === ready ? 0.12 : 0.065 }
      }
    }
    return contact
  }
}
