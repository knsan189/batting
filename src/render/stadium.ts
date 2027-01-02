import * as T from 'three'
import { mound, moundHeight } from './mound'
import { bleachers, fenceRadius, pole, wallHeight } from '../game/boundary'
import {
  chalkTexture,
  crowdTexture,
  dirtTexture,
  fenceTexture,
  glowTexture,
  grassTexture,
  lampTexture,
  randomizer,
  scoreboardTexture,
  skyTexture,
  skyTop,
} from './textures'

const flat = (map: T.Texture, extra: T.MeshBasicMaterialParameters = {}) =>
  new T.MeshBasicMaterial({ map, side: T.DoubleSide, ...extra })

// Ground layers all lie within a few centimetres. Painting them in order instead of
// comparing depth avoids flickering in the distance.
let layer = -50
export function lay(scene: T.Scene, mesh: T.Mesh, tile: number) {
  mesh.updateMatrixWorld()
  const { position, uv } = mesh.geometry.attributes
  const point = new T.Vector3()
  // The offset centers a mowing stripe behind the strike zone.
  // World-space texture coordinates keep the grain continuous between shapes.
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position as T.BufferAttribute, i).applyMatrix4(mesh.matrixWorld)
    ;(uv as T.BufferAttribute).setXY(i, point.x / tile + 0.25, -point.z / tile)
  }
  const material = mesh.material as T.Material
  material.depthWrite = false
  mesh.renderOrder = layer++
  scene.add(mesh)
}

export function addGround(scene: T.Scene) {
  const grass = flat(grassTexture())
  const dirt = flat(dirtTexture())
  const chalk = flat(chalkTexture(), { alphaTest: 0.5 })
  const edge = flat(dirt.map!, { color: 0xb08c92 })
  function add(geometry: T.BufferGeometry, material: T.Material, x: number, z: number, angle = 0) {
    const mesh = new T.Mesh(geometry, material)
    mesh.rotation.set(-Math.PI / 2, 0, angle)
    mesh.position.set(x, 0, z)
    const tile = material === grass ? 11 : material === chalk ? 1.2 : 4.5
    lay(scene, mesh, tile)
  }
  const disk = (radius: number, material: T.Material, z: number) =>
    add(new T.CircleGeometry(radius, 96), material, 0, z)
  const slab = (x: number, z: number, w: number, l: number, material: T.Material, angle = 0) =>
    add(new T.PlaneGeometry(w, l), material, x, z, angle)

  disk(430, new T.MeshBasicMaterial({ color: 0x241a44 }), 0)
  disk(fenceRadius + 1, grass, 0)
  add(new T.RingGeometry(fenceRadius - 4.6, fenceRadius + 0.5, 128), dirt, 0, 0)
  disk(25.25, edge, -25)
  disk(25, dirt, -25)
  slab(0, -19.4, 24, 24, grass, Math.PI / 4)
  disk(4.3, dirt, 0)
  disk(mound.radius + 0.1, edge, mound.z)
  // RingGeometry lies in XY until add() rotates it onto the field.
  const hill = new T.RingGeometry(0, mound.radius, 96, 48)
  const vertices = hill.attributes.position
  const colors = new T.BufferAttribute(new Float32Array(vertices.count * 3), 3)
  const tint = new T.Color()
  const topColor = new T.Color(0xffe2cc)
  for (let i = 0; i < vertices.count; i++) {
    const height = moundHeight(vertices.getX(i), mound.z - vertices.getY(i))
    vertices.setZ(i, height)
    // Warm light from the left, with a darker apron at the foot of the slope.
    const light = 1 - (0.32 * vertices.getX(i)) / mound.radius
    tint
      .set(0x925f61)
      .lerp(topColor, Math.sqrt(height / mound.top))
      .multiplyScalar(light)
    colors.setXYZ(i, tint.r, tint.g, tint.b)
  }
  hill.setAttribute('color', colors)
  add(hill, flat(dirt.map!, { vertexColors: true }), 0, mound.z)
  const white = new T.MeshBasicMaterial({ color: 0xfff6ee })
  add(new T.PlaneGeometry(0.6096, 0.1524).translate(0, 0, mound.top), white, 0, mound.rubber - 0.0762)
  // Start the visible foul lines at the front of the boxes, keeping their interiors clear.
  const front = 0.9
  const mid = (pole + front) / 2
  for (const sign of [-1, 1]) {
    slab(sign * mid, -mid, 0.09, (pole - front) * Math.SQRT2, chalk, (-sign * Math.PI) / 4)
    slab(sign * 19.4, -19.4, 0.45, 0.45, white, Math.PI / 4)
    for (const offset of [0.39, 1.53]) slab(sign * offset, 0, 0.035, 1.8, chalk)
    for (const z of [-front, front]) slab(sign * 0.96, z, 1.16, 0.035, chalk)
  }
  slab(0, -38.8, 0.45, 0.45, white, Math.PI / 4)
  slab(0, 0, 0.43, 0.22, white)
  slab(0, 0.11, 0.304, 0.304, white, Math.PI / 4)
  return { dirt, grass }
}

export function addSky(scene: T.Scene) {
  const top = (skyTop * Math.PI) / 180
  // Start slightly below the horizon, so that high cameras never see a gap.
  const dip = 0.04
  const geometry = new T.SphereGeometry(450, 96, 24, 0, Math.PI * 2, Math.PI / 2 - top, top + dip)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const elevation = Math.asin(T.MathUtils.clamp(position.getY(i) / 450, -1, 1))
    // Seen from inside, the texture runs left to right with center field in the middle.
    uv.setXY(i, 1.25 - uv.getX(i), Math.max(0, elevation / top))
  }
  const sky = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ map: skyTexture(), side: T.BackSide, fog: false, depthWrite: false }),
  )
  sky.renderOrder = -100
  scene.add(sky)
  return sky
}

// A strip that follows the fence. Texture coordinates run left to right as seen from the plate.
const eyeAngle = 7.6
function arc(r0: number, y0: number, r1: number, y1: number, u: number, v: number, center = false) {
  const span = 45.6
  const count = 72
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= count; i++) {
    const angle = ((i / count) * 2 - 1) * ((span * Math.PI) / 180)
    for (const [r, y, side] of [
      [r0, y0, 0],
      [r1, y1, 1],
    ]) {
      positions.push(Math.sin(angle) * r, y, -Math.cos(angle) * r)
      uvs.push((i / count) * u, side * v)
    }
    // Share edges between the batter's eye and stands without overlapping faces.
    const inEye = Math.abs((((i + 0.5) / count) * 2 - 1) * span) < eyeAngle
    if (i < count && inEye === center)
      indices.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

export function addOutfield(scene: T.Scene) {
  const { from, to, slope } = bleachers
  const top = wallHeight + (to - from) * slope
  const add = (geometry: T.BufferGeometry, material: T.Material) =>
    scene.add(new T.Mesh(geometry, material))
  const plain = (color: number) => new T.MeshBasicMaterial({ color, side: T.DoubleSide })

  const length = (fenceRadius * Math.PI * 2 * 91.2) / 360
  add(arc(fenceRadius, 0, fenceRadius, wallHeight, 1, 1), flat(fenceTexture(length)))
  add(arc(fenceRadius - 0.06, wallHeight, fenceRadius - 0.06, wallHeight + 0.26, 1, 1), plain(0xffc93d))
  add(arc(fenceRadius, wallHeight, from, wallHeight, 1, 1), plain(0x2a2558))
  const fans = crowdTexture()
  const seating = flat(fans)
  add(arc(from, wallHeight, to, top, Math.round(length / 15), (to - from) / 16), seating)
  add(arc(to, top, to, top + 1.5, 1, 1), plain(0x2a2050))
  add(arc(to - 0.05, top + 1.25, to - 0.05, top + 1.5, 1, 1), plain(0xffb86a))
  add(arc(to + 0.05, 0, to + 0.05, top + 1.5, 1, 1), plain(0x1d1640))

  // Cover the central ads and seats without placing a new obstacle in a home run's path.
  const eye = plain(0x103d34)
  const trim = plain(0x082c29)
  const screen = (r0: number, y0: number, r1: number, y1: number, material: T.Material) =>
    add(arc(r0, y0, r1, y1, 1, 1, true), material)
  screen(fenceRadius, 0, fenceRadius, wallHeight, eye)
  screen(fenceRadius, wallHeight, from, wallHeight, trim)
  screen(from, wallHeight, to, top, eye)
  screen(to, 0, to, top + 2.8, eye)
  screen(to, top + 2.8, to, top + 3.2, trim)

  for (const sign of [-1, 1]) {
    const foul = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 20), plain(0xffd153))
    foul.position.set(sign * pole, 10, -pole)
    scene.add(foul)
  }

  // Places an object on a circle around the plate, facing it.
  function place(object: T.Object3D, azimuth: number, radius: number, y: number) {
    const angle = (azimuth * Math.PI) / 180
    object.position.set(Math.sin(angle) * radius, y, -Math.cos(angle) * radius)
    object.rotation.y = -angle
    scene.add(object)
  }
  const steel = plain(0x2b2350)
  const board = flat(scoreboardTexture())
  let last = ''
  place(new T.Mesh(new T.PlaneGeometry(24, 10), board), 15, to + 1.5, top + 6)
  for (const offset of [-2.6, 2.6])
    place(new T.Mesh(new T.BoxGeometry(0.8, top + 2, 0.8), steel), 15 + offset, to + 2, (top + 2) / 2)

  const lamps = flat(lampTexture(), { fog: false })
  const glow = new T.SpriteMaterial({
    map: glowTexture(),
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  for (const azimuth of [-39, -22, 23, 39]) {
    const y = 18.6
    place(new T.Mesh(new T.PlaneGeometry(7.6, 5), lamps), azimuth, to + 8, y)
    for (const offset of [-0.8, 0.8])
      place(new T.Mesh(new T.BoxGeometry(0.45, 17, 0.45), steel), azimuth + offset, to + 8.4, 8.5)
    for (const height of [11.5, 14]) {
      const brace = new T.Mesh(new T.BoxGeometry(4.6, 0.3, 0.3), steel)
      place(brace, azimuth, to + 8.4, height)
    }
    const light = new T.Sprite(glow)
    light.scale.set(34, 27, 1)
    place(light, azimuth, to + 7, y)
  }

  // Camera flashes in the bleachers, in groups that take turns.
  const random = randomizer(907)
  const flashes = Array.from({ length: 6 }, () => {
    const points: number[] = []
    for (let i = 0; i < 5; i++) {
      const angle = (random() * 2 - 1) * 0.76
      const r = from + 1 + random() * (to - from - 2)
      if (Math.abs(angle) < T.MathUtils.degToRad(eyeAngle)) continue
      points.push(Math.sin(angle) * r, wallHeight + (r - from) * slope + 0.7, -Math.cos(angle) * r)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const material = new T.PointsMaterial({
      color: 0xffffff,
      size: 4,
      sizeAttenuation: false,
      transparent: true,
      fog: false,
    })
    const group = new T.Points(geometry, material)
    scene.add(group)
    return group
  })
  const crowd = [fans, crowdTexture(2), crowdTexture(0, true), crowdTexture(2, true)]
  return {
    fans,
    update(light: number, hits: number, atBats: number, carry: number, now: number, celebrate: boolean) {
      const key = hits + '/' + atBats + '/' + carry
      if (last !== key) {
        last = key
        board.map?.dispose()
        board.map = scoreboardTexture(
          'HITS  ' + hits + ' / ' + atBats,
          carry ? carry + ' M' : 'NIGHT BAT',
        )
      }
      glow.opacity = light === 1 ? 0.06 : light === 2 ? 1 : 0.62
      lamps.color.setHex(light === 1 ? 0x989db5 : 0xffffff)
      seating.map = crowd[(celebrate ? 2 : 0) + (Math.floor(now / (celebrate ? 150 : 570)) % 2)]
    },
    sparkle(now: number) {
      flashes.forEach((group, i) => {
        const phase = (now / 1900 + i / flashes.length) % 1
        group.visible = phase < 0.06
      })
    },
  }
}
