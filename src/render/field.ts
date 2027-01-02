import * as T from 'three'
import { deliveries, type Pitch } from '../game/practice'
import { addFoulWalls } from './foulWalls'
import { addGround, addOutfield, addSky } from './stadium'
import { skyTexture } from './textures'
import { addPlayers } from './fielders'
import { baseRunners } from './animation/RunnerAnimator'
import type { MatchScore } from '../game/match'
import type { Flight } from '../game/flight'
import { fielders, held, type Play } from '../game/fielding'
import { moundHeight } from './mound'
import { constrainCamera } from '../game/boundary'
export const V = T.Vector3
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(50, 1, 0.02, 500)
import { batter } from './bat'
import { ball, ballRadius } from './ball'
import { cameras, focusCamera } from './cameras'
scene.add(batter)
const renderer = new T.WebGLRenderer({ canvas: document.querySelector('#park')!, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
scene.background = new T.Color(0x241a44)
scene.fog = new T.Fog(0x796987, 65, 320)
const { dirt, grass } = addGround(scene)
const sky = addSky(scene)
const { fans, sparkle, update } = addOutfield(scene)
addFoulWalls(scene, dirt, fans)
scene.add(ball, new T.HemisphereLight(0xffffff, 0xe1cdd2, 2))
const sun = new T.DirectionalLight(0xffe2c0, 2.3)
sun.position.set(-4, 8, 3)
scene.add(sun)
let lighting = 0
const skies = [sky.material.map]
export function updatePark(
  light: number,
  hits: number,
  atBats: number,
  carry: number,
  now: number,
  celebrate: boolean,
) {
  if (light !== lighting) {
    lighting = light
    sky.material.map = skies[light] ??= skyTexture(light)
    grass.color.setHex([0xffffff, 0xeaffd9, 0x9ab0c9][light])
    dirt.color.setHex([0xffffff, 0xfff4e8, 0xb4afde][light])
    sun.color.setHex([0xffe2c0, 0xfffef5, 0xc5dcff][light])
    scene.fog!.color.setHex([0x796987, 0xa9cfeb, 0x27244c][light])
  }
  update(light, hits, atBats, carry, now, celebrate)
}
function blob(radius: number, opacity: number) {
  const mesh = new T.Mesh(
    new T.CircleGeometry(radius, 48),
    new T.MeshBasicMaterial({ color: 0x1c1030, transparent: true, opacity, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  scene.add(mesh)
  return mesh
}
const shadow = blob(0.105, 0.5)
const base = new V()
let releaseX = 0
let releaseY = 1.8
let focusPlateY: number | undefined
const landingHeight = moundHeight(0, fielders[0].z)
const players = addPlayers(scene, blob)
const runners = baseRunners(scene, blob)
let situation: MatchScore | undefined, batted: Flight | undefined
export function setRunners(score?: MatchScore, flight?: Flight) {
  situation = score
  batted = flight
}
export const { delivery, dimPitcher } = players
// The camera that follows the ball uses the wide lens of a 3 m distance.
const wide = 3
let back = 6
let pitcherScale = 1
let focused = false
let ballPerspective = 4
let horizon = 0.37
let focal = 1
let screen = { width: 1, height: 1, centerY: 0 }
// Pixels per metre at the plate.
let plateScale = 1
function setLens(length: number) {
  focal = length
  camera.fov = (2 * Math.atan(screen.height / (2 * focal)) * 180) / Math.PI
  camera.updateProjectionMatrix()
}
export function fit(width: number, height: number, unit: number, centerY: number) {
  renderer.setSize(width, height, false)
  plateScale = unit / 0.28
  screen = { width, height, centerY }
  camera.aspect = width / height
}
// `mirror` is -1 for a left-handed batter, who stands on the other side.
export function setCamera(mode: number, mirror: number, leftPitcher: boolean, pitch?: Pitch) {
  const { landscape, portrait, side } = cameras[mode]
  focused = cameras[mode] === focusCamera
  const { width, height, centerY } = screen
  back = width > height ? landscape : portrait
  ballPerspective = focused ? focusCamera.ballPerspective : 4
  pitcherScale = focused ? focusCamera.pitcherScale : 1
  if (focused) {
    const slot = pitch?.slot ?? deliveries[0]
    focusPlateY =
      pitch && (pitch.type.name === '커브' || pitch.type.name === '스플리터')
        ? 0.95 - 0.28 * pitch.ty
        : undefined
    // Centre the rubber and place the pitcher's feet in the upper third of the zone.
    base.set(0, focusCamera.eyeHeight, back)
    horizon = (centerY - (base.y - 0.95) * plateScale) / height
    releaseX = leftPitcher ? slot.x : -slot.x
    releaseY = slot.y
    return
  }
  horizon = width > height ? 0.31 : 0.37
  // Reframe the mound around the throwing hand. For a hand 17 m from the
  // plate, moving the camera by back / 17 times the lost height keeps the
  // release pixel fixed while the pitcher's feet stay on the dirt.
  horizon += (landingHeight * back * plateScale) / (17 * height)
  base.set(side * mirror, 0.95 + (centerY - horizon * height) / plateScale, back)
}

// Express the visible hand in the pitch lens once. Project the entire delivery
// through that lens so a pitch without break traces a straight screen line.
function positionPitch(p: T.Vector3) {
  const remaining = -p.z / 17
  if (!focused) {
    ball.position.y += landingHeight * remaining
    return
  }
  const lens = focusCamera.pitchPerspective
  const handScale = (1 + 17 / lens) / (1 + 17 / back)
  const handX = releaseX * pitcherScale * handScale
  const handY = (landingHeight + releaseY * pitcherScale - base.y) * handScale
  // Keep the same lens through the catch so an edge pitch doesn't veer outward.
  const gain = (1 - p.z / back) / (1 - p.z / lens)
  ball.position.x = (p.x - releaseX * remaining ** 2 + handX * remaining) * gain
  ball.position.y = base.y + (p.y - base.y + (handY - (releaseY - base.y)) * remaining) * gain
  // Separate low strikes from chase pitches earlier in the batter's view.
  // Blend at the ball's current depth, fading out at the hand and plate.
  if (focusPlateY !== undefined && remaining > 0 && remaining < 1) {
    const target = base.y + (focusPlateY - base.y) * (1 - p.z / back)
    ball.position.y = T.MathUtils.lerp(ball.position.y, target, 1.4 * remaining * (1 - remaining))
  }
}
// The long lens of the batting camera flattens the growth of an approaching ball. Size a pitch as if
// it were seen from up close, and larger than life at the plate, so that it visibly comes nearer.
// Only the drawing changes, not the collision radius.
function pitchScale(z: number, delivery: boolean) {
  const size = focused
    ? T.MathUtils.lerp(
        focusCamera.releaseSize,
        focusCamera.plateSize,
        T.MathUtils.smoothstep(z, -8.5, 0),
      )
    : 1.4
  if (z >= 0) {
    if (!focused || !delivery) return size
    // Match the incoming growth rate, then ease toward the catcher's mitt.
    const growth = z / (ballPerspective - 1 + 6 * z)
    return size * (1 - z / back) * (1 + growth)
  }
  // Shorten the apparent viewing distance in flight, preserving both endpoint sizes.
  const distance = focused ? ballPerspective - T.MathUtils.clamp(1 + z / 17, 0, 1) : ballPerspective
  const seen = (distance / (distance - z)) * size * ballRadius * plateScale
  // Preserve a readable release on small screens without inflating the ball on desktop.
  const smallest = focused ? 2.7 : 3.4
  const actual = (ballRadius * focal) / (camera.position.z - z)
  return Math.hypot(seen, smallest * Math.min(1, z / -17)) / actual
}
// A visual size floor keeps a distant batted ball readable.
function flightScale(p: T.Vector3) {
  return Math.hypot(1, (3.5 * camera.position.distanceTo(p)) / (ballRadius * focal))
}
export function render(
  p?: T.Vector3,
  followAmount?: number,
  azimuth = 0,
  play?: Play,
  time = 0,
  kind = '',
) {
  const delivery = followAmount === undefined
  // End an unhit pitch at the catcher's mitt, well before the camera.
  if (delivery && p && p.z >= 1.5) p = undefined
  // Cut to the tracking camera on contact instead of crossing the plate backwards.
  const moundView = situation?.bottom && delivery
  const follow = situation?.bottom && !delivery ? 1 : (followAmount ?? 0)
  if (moundView) {
    focused = false
    back = 17
    base.set(0, 2.1, -back)
    horizon = (screen.centerY - (base.y - 0.95) * plateScale) / screen.height
  }
  setLens(plateScale * T.MathUtils.lerp(back, wide, follow))
  camera.projectionMatrix.elements[8] =
    ((-base.x * camera.projectionMatrix.elements[0]) / back) * (1 - follow)
  camera.projectionMatrix.elements[9] = (2 * horizon - 1) * (1 - follow)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  batter.visible = follow < 0.32
  camera.position.copy(base)
  camera.rotation.set(0, moundView ? Math.PI : 0, 0)
  ball.visible = shadow.visible = !!p && !(play && held(play, time))
  if (p) {
    if (follow > 0) {
      const along = new V(Math.sin(azimuth), 0, -Math.cos(azimuth))
      const zoom = play
        ? T.MathUtils.smoothstep(time, play.time - 0.62, play.time) *
          (1 - T.MathUtils.smoothstep(time, play.time, play.time + 0.7))
        : 0
      const homer = kind === '홈런',
        ground = kind === '땅볼',
        foul = kind.startsWith('파울')
      const distance = homer
        ? 10 + 3 * T.MathUtils.smoothstep(time, 0.6, 2.7)
        : foul
          ? 9
          : ground
            ? 6.4
            : 7.5
      const target = p.clone().addScaledVector(along, -distance + zoom * 1.25)
      if (homer)
        target.addScaledVector(new V(along.z, 0, -along.x), 3 * T.MathUtils.smoothstep(time, 0.45, 2.4))
      target.y = Math.max(ground ? 2.2 : 2.6, p.y + (homer ? 3.4 : foul ? 2.3 : 1.4))
      camera.position.lerp(target, follow)
      constrainCamera(camera.position)
      const look = camera.position
        .clone()
        .add(new V(0, 0, -3))
        .lerp(p, follow)
      camera.lookAt(look)
    }
    ball.position.copy(p)
    if (delivery && (focused || p.z < 0)) positionPitch(p)
    if (moundView) ball.scale.setScalar(flightScale(p))
    else ball.scale.setScalar(T.MathUtils.lerp(pitchScale(p.z, delivery), flightScale(p), follow))
    shadow.scale.setScalar(0.58 + 0.42 * follow)
    const ground = moundHeight(ball.position.x, p.z)
    if (follow > 0) ball.position.y += ground * (1 - T.MathUtils.smoothstep(p.y, 0.07, 0.6))
    shadow.position.set(ball.position.x, ground + 0.034, p.z)
  }
  const { contact, size, active } = players.update(
    camera.position,
    follow,
    play,
    time,
    azimuth,
    pitcherScale,
  )
  runners(camera.position, situation, batted, time, active, size)
  let trail = ball.visible ? 1 : 0
  if (p && contact && contact.since >= -contact.approach) {
    const { sprite, pocket, since, approach } = contact
    // Sprites face the camera, including its downward tilt. Move the rendered
    // ball into the pocket in that same plane without changing the flight path.
    const target = new V(pocket.x, pocket.y, 0)
      .multiplyScalar(sprite.scale.x / 512)
      .applyQuaternion(camera.quaternion)
      .add(sprite.position)
    const pull = T.MathUtils.smoothstep(since, -approach, 0)
    ball.position.lerp(target, pull)
    // Stay just in front of the mitt even when a throw approaches from behind.
    const depth = new V(0, 0, 1).applyQuaternion(camera.quaternion)
    const gap = target.sub(ball.position).dot(depth)
    if (gap >= -0.01) ball.position.addScaledVector(depth, gap + 0.01)
    ball.visible = true
    ball.scale.multiplyScalar(1 - T.MathUtils.smoothstep(since, 0.045, 0.13))
    shadow.visible = since < 0
    shadow.scale.multiplyScalar(1 - pull)
    trail = 1 - pull
  }
  // The sky has no parallax.
  sky.position.copy(camera.position)
  sparkle(performance.now())
  renderer.render(scene, camera)
  return trail
}

export function pitchScreen() {
  const depth = -ball.position.clone().applyMatrix4(camera.matrixWorldInverse).z
  if (!ball.visible || depth < 0.15) return
  const center = project(ball.position)
  return { center, radius: (ballRadius * ball.scale.x * focal) / depth }
}

export function project(point: T.Vector3) {
  return point.clone().project(camera)
}
