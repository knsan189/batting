import * as T from 'three'
import { addFoulWalls } from './foulWalls'
import { constrainCamera, pole, fenceRadius } from '../game/boundary'
import pitcherUrl from '../assets/pitcher.png'
export const V = T.Vector3
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(50, 1, 0.02, 500)
import { swingGroup } from './bat'
scene.add(swingGroup)
const renderer = new T.WebGLRenderer({ canvas: document.querySelector('#park')!, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
scene.background = new T.Color(0x101f42)
scene.fog = new T.Fog(0x49567b, 80, 330)
function mesh(geo: T.BufferGeometry, color: number, x: number, y: number, z: number) {
  const obj = new T.Mesh(geo, new T.MeshBasicMaterial({ color, side: T.DoubleSide }))
  obj.position.set(x, y, z)
  scene.add(obj)
  return obj
}
function slab(x: number, y: number, z: number, width: number, length: number, color: number, angle = 0) {
  const m = mesh(new T.PlaneGeometry(width, length), color, x, y, z)
  m.rotation.x = -Math.PI / 2
  m.rotation.z = angle
  return m
}
function disk(x: number, y: number, z: number, r: number, color: number) {
  const m = mesh(new T.CircleGeometry(r, 64), color, x, y, z)
  m.rotation.x = -Math.PI / 2
  return m
}
for (let i = -15; i < 16; i++) slab(i * 10, 0, -55, 10, 260, i % 2 ? 0x226550 : 0x287357)
disk(0, 0.005, -25, 25, 0xad6944)
slab(0, 0.012, -19.4, 24, 24, 0x287353, Math.PI / 4)
disk(0, 0.016, 0, 4.3, 0x995639)
disk(0, 0.02, -18.44, 2.7, 0xb4774b)
slab(0, 0.03, -18.44, 0.61, 0.15, 0xffffff)
for (const sign of [-1, 1]) {
  slab((sign * pole) / 2, 0.026, -pole / 2, 0.09, fenceRadius, 0xfff3db, (-sign * Math.PI) / 4)
  slab(sign * 19.4, 0.03, -19.4, 0.45, 0.45, 0xffffff, Math.PI / 4)
  for (const offset of [0.39, 1.53]) slab(sign * offset, 0.025, 0, 0.028, 1.8, 0xeee9de)
  for (const z of [-0.9, 0.9]) slab(sign * 0.96, 0.025, z, 1.16, 0.028, 0xeee9de)
  mesh(new T.CylinderGeometry(0.14, 0.14, 20), 0xffd153, sign * pole, 10, -pole)
}
slab(0, 0.03, -38.8, 0.45, 0.45, 0xffffff, Math.PI / 4)
slab(0, 0.03, 0, 0.43, 0.22, 0xffffff)
slab(0, 0.029, 0.11, 0.304, 0.304, 0xffffff, Math.PI / 4)
mesh(new T.CylinderGeometry(120, 120, 3, 128, 1, true), 0x10334a, 0, 1.5, 0)
mesh(new T.CylinderGeometry(120, 120, 0.23, 128, 1, true), 0xffb637, 0, 3, 0)
addFoulWalls(scene)
const sky = document.createElement('canvas'),
  c = sky.getContext('2d')!
const w = 2048,
  h = 2048,
  x = w / 2
sky.width = w
sky.height = h * 0.4
function rect(a: number, b: number, d: number, e: number, color: string) {
  c.fillStyle = color
  c.fillRect(a, b, d, e)
}
function gradient(a: number, b: number, ...colors: string[]) {
  const grad = c.createLinearGradient(0, a, 0, b)
  colors.forEach((v, i) => grad.addColorStop(i / (colors.length - 1), v))
  c.fillStyle = grad
  c.fillRect(0, a, w, b - a)
}
gradient(0, h * 0.33, '#091734', '#344885', '#ce7482', '#ffbf78')
let seed = 83
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (let i = 0; i < w; i += 18) {
  let top = h * (0.21 + rand() * 0.09)
  rect(i, top, 19, h * 0.13, '#303455')
  for (let j = top + 4; j < h * 0.3; j += 6) if (rand() > 0.5) rect(i + 4, j, 7, 2, '#ffc68288')
}
for (const a of [w * 0.12, w * 0.88]) {
  rect(a - 3, h * 0.17, 6, h * 0.14, '#192440')
  c.shadowBlur = 22
  c.shadowColor = '#fff'
  for (let i = -5; i <= 5; i++)
    for (let j = 0; j < 3; j++)
      rect(a + i * h * 0.009, h * (0.145 + j * 0.01), h * 0.007, h * 0.007, '#fffde6')
  c.shadowBlur = 0
}
for (let i = 0; i < w; i += 3) {
  let top = h * (0.304 - 0.07 * ((i - x) / x) ** 2)
  rect(i, top, 3, h * 0.4 - top, '#122641')
  rect(i, top, 3, 2, '#6199bb')
  for (let j = top + 4; j < h * 0.36; j += 4)
    rect(i, j, 2, 2, ['#568099', '#ec996e', '#25496c', '#ffffff77'][Math.floor(rand() * 4)])
  rect(i, h * 0.36, 3, 3, '#f6b453')
}
const texture = new T.CanvasTexture(sky)
texture.colorSpace = T.SRGBColorSpace
texture.wrapS = T.RepeatWrapping
texture.repeat.x = 5
const stadium = mesh(new T.CylinderGeometry(155, 155, 52, 128, 1, true), 0xffffff, 0, 26, 0)
stadium.material.map = texture
stadium.material.fog = false
const ball = new T.Mesh(
  new T.SphereGeometry(0.0366, 28, 18),
  new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x999999 }),
)
scene.add(ball, new T.HemisphereLight(0xffffff, 0xe1cdd2, 2))
const sun = new T.DirectionalLight(0xfff4df, 2.1)
sun.position.set(-4, 8, 3)
scene.add(sun)
for (const side of [-1, 1]) {
  const seam = mesh(new T.TorusGeometry(0.031, 0.0016, 6, 48), 0xd22b32, side * 0.019, 0, 0)
  seam.rotation.y = Math.PI / 2
  ball.add(seam)
}
const shadow = disk(0, 0.034, 0, 0.105, 0x102126)
shadow.material.transparent = true
shadow.material.opacity = 0.48
const base = new V()
const atlas = new T.TextureLoader().load(pitcherUrl)
atlas.colorSpace = T.SRGBColorSpace
atlas.repeat.set(1 / 3, 1 / 2)
const pitcher = new T.Sprite(new T.SpriteMaterial({ map: atlas, alphaTest: 0.15 }))
pitcher.scale.setScalar(3.2)
pitcher.position.set(0, 0.024, -17.2)
scene.add(pitcher)
export function delivery(frame: number) {
  atlas.offset.set((frame % 3) / 3, frame < 3 ? 0.5 : 0)
  pitcher.center.set(0.5, 1 - [187, 187, 187, 186, 185, 185][frame] / 200)
}
let focal = 1
let horizon = 0.305
export function fit(width: number, height: number, unit: number, centerY: number) {
  renderer.setSize(width, height, false)
  focal = (unit * 3) / 0.28
  camera.fov = (2 * Math.atan(height / (2 * focal)) * 180) / Math.PI
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  // Match the off-axis projection to the PCI center at the plate.
  horizon = width > height ? 0.25 : 0.305
  base.set(0, 0.95 + ((centerY - horizon * height) * 3) / focal, 3)
}
export function render(p?: T.Vector3, follow = 0, azimuth = 0) {
  camera.projectionMatrix.elements[9] = (2 * horizon - 1) * (1 - follow)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  swingGroup.visible = follow < 0.32
  pitcher.visible = follow < 0.55
  camera.position.copy(base)
  camera.rotation.set(0, 0, 0)
  ball.visible = shadow.visible = !!p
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
    ball.rotation.z = performance.now() * 0.008
    // A visual size floor keeps the released ball readable without changing its collision radius.
    const minPx = 5.2 - 1.7 * follow
    ball.scale.setScalar(Math.hypot(1, (minPx * camera.position.distanceTo(p)) / (0.0366 * focal)))
    shadow.scale.setScalar(0.58 + 0.42 * follow)
    shadow.position.set(p.x, 0.034, p.z)
  }
  renderer.render(scene, camera)
}

export function pitchScreen() {
  const depth = camera.position.z - ball.position.z
  if (!ball.visible || depth < 0.15) return
  const center = project(ball.position)
  return { center, radius: (0.0366 * ball.scale.x * focal) / depth }
}

export function project(point: T.Vector3) {
  return point.clone().project(camera)
}
