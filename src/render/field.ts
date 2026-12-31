import * as T from 'three'
import { addFoulWalls } from './foulWalls'
import { addGround, addOutfield, addSky } from './stadium'
import { mirrorPitcher } from './textures'
import { addFielders } from './fielders'
import { held, type Play } from '../game/fielding'
import { constrainCamera } from '../game/boundary'
import pitcherUrl from '../assets/pitcher.png'
export const V = T.Vector3
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(50, 1, 0.02, 500)
import { swingGroup } from './bat'
import { ball, ballRadius } from './ball'
import { cameras } from './cameras'
scene.add(swingGroup)
const renderer = new T.WebGLRenderer({ canvas: document.querySelector('#park')!, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
scene.background = new T.Color(0x241a44)
scene.fog = new T.Fog(0x6a3a72, 70, 420)
const { dirt } = addGround(scene)
const sky = addSky(scene)
const { fans, sparkle } = addOutfield(scene)
addFoulWalls(scene, dirt, fans)
scene.add(ball, new T.HemisphereLight(0xffffff, 0xe1cdd2, 2))
const sun = new T.DirectionalLight(0xffe2c0, 2.3)
sun.position.set(-4, 8, 3)
scene.add(sun)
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
let leftAtlas: T.Texture | undefined
const atlas = new T.TextureLoader().load(pitcherUrl, ({ image }) => {
  leftAtlas = mirrorPitcher(image)
  leftAtlas.repeat.copy(atlas.repeat)
})
atlas.colorSpace = T.SRGBColorSpace
atlas.repeat.set(1 / 3, 1 / 2)
const pitcher = new T.Sprite(new T.SpriteMaterial({ map: atlas, alphaTest: 0.15 }))
pitcher.scale.setScalar(3.2)
pitcher.position.set(0, 0.024, -17.2)
scene.add(pitcher)
const pitcherShadow = blob(1, 0.38)
pitcherShadow.scale.set(1.15, 0.5, 1)
pitcherShadow.position.set(0, 0.03, -17.15)
const moveFielders = addFielders(scene, pitcherUrl, 3.2, blob)
export function delivery(frame: number, left: boolean) {
  const sheet = (left && leftAtlas) || atlas
  pitcher.material.map = sheet
  sheet.offset.set((frame % 3) / 3, frame < 3 ? 0.5 : 0)
  pitcher.center.set(0.5, 1 - [187, 187, 187, 186, 185, 185][frame] / 200)
}
// The ball flies in front of the pitcher, whose white trousers, number and face hide it.
// Darken him while the pitch is on its way.
const lit = new T.Color(0xffffff)
const dimmed = new T.Color(0x747a9c)
export function dimPitcher(amount: number) {
  pitcher.material.color.lerpColors(lit, dimmed, amount)
}
// The camera that follows the ball uses the wide lens of a 3 m distance.
const wide = 3
let back = 6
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
export function setCamera(mode: number, mirror: number) {
  const { landscape, portrait, side } = cameras[mode]
  const { width, height, centerY } = screen
  back = width > height ? landscape : portrait
  horizon = width > height ? 0.31 : 0.37
  // Match the off-axis projection to the PCI center at the plate.
  base.set(side * mirror, 0.95 + (centerY - horizon * height) / plateScale, back)
}
// The long lens of the batting camera flattens the growth of an approaching ball. Size a pitch as if
// it were seen from up close, and larger than life at the plate, so that it visibly comes nearer.
// Only the drawing changes, not the collision radius.
const near = 4
const plateSize = 1.4
function pitchScale(z: number) {
  if (z >= 0) return plateSize
  const seen = (near / (near - z)) * plateSize * ballRadius * plateScale
  const smallest = 3.4
  const actual = (ballRadius * focal) / (camera.position.z - z)
  return Math.hypot(seen, smallest * Math.min(1, z / -17)) / actual
}
// A visual size floor keeps a distant batted ball readable.
function flightScale(p: T.Vector3) {
  return Math.hypot(1, (3.5 * camera.position.distanceTo(p)) / (ballRadius * focal))
}
export function render(p?: T.Vector3, follow = 0, azimuth = 0, play?: Play, time = 0) {
  setLens(plateScale * T.MathUtils.lerp(back, wide, follow))
  camera.projectionMatrix.elements[8] =
    ((-base.x * camera.projectionMatrix.elements[0]) / back) * (1 - follow)
  camera.projectionMatrix.elements[9] = (2 * horizon - 1) * (1 - follow)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  swingGroup.visible = follow < 0.32
  pitcher.visible = pitcherShadow.visible = follow < 0.55
  camera.position.copy(base)
  camera.rotation.set(0, 0, 0)
  ball.visible = shadow.visible = !!p && !(play && held(play, time))
  if (p) {
    if (follow > 0) {
      const along = new V(Math.sin(azimuth), 0, -Math.cos(azimuth))
      const target = p.clone().addScaledVector(along, -7)
      target.y = Math.max(2.6, p.y + 1.4)
      camera.position.lerp(target, follow)
      constrainCamera(camera.position)
      const look = camera.position
        .clone()
        .add(new V(0, 0, -3))
        .lerp(p, follow)
      camera.lookAt(look)
    }
    ball.position.copy(p)
    ball.scale.setScalar(T.MathUtils.lerp(pitchScale(p.z), flightScale(p), follow))
    shadow.scale.setScalar(0.58 + 0.42 * follow)
    shadow.position.set(p.x, 0.034, p.z)
  }
  moveFielders(camera.position, follow >= 0.55, play, time, azimuth)
  // The sky has no parallax.
  sky.position.copy(camera.position)
  sparkle(performance.now())
  renderer.render(scene, camera)
}

export function pitchScreen() {
  const depth = camera.position.z - ball.position.z
  if (!ball.visible || depth < 0.15) return
  const center = project(ball.position)
  return { center, radius: (ballRadius * ball.scale.x * focal) / depth }
}

export function project(point: T.Vector3) {
  return point.clone().project(camera)
}
