import * as T from 'three'
import { foulWalls, wallHeight, standSlope } from '../game/boundary'

export function addFoulWalls(scene: T.Scene) {
  // Bake seams, highlights, kick plate and safety stripe into a shared padding texture.
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const band = (y: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(0, y, 256, h)
  }
  band(0, 256, '#112d4b')
  band(19, 7, '#254865')
  band(26, 184, '#173857')
  band(210, 4, '#1e4465')
  band(236, 20, '#091d33')
  ctx.fillStyle = '#081c32'
  ctx.fillRect(0, 0, 4, 256)
  ctx.fillStyle = '#30536d'
  ctx.fillRect(4, 0, 2, 236)
  band(0, 16, '#ffb433')
  band(0, 4, '#ffdc69')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = T.RepeatWrapping
  texture.anisotropy = 4
  const pads = new T.MeshBasicMaterial({ map: texture })
  const track = new T.MeshBasicMaterial({ color: 0x945638 })
  const crowd = document.createElement('canvas')
  crowd.width = 512
  crowd.height = 512
  const seats = crowd.getContext('2d')!
  let seed = 153
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const shirts = ['#91b5cb', '#345d87', '#e57749', '#f3e5dc', '#4b6890', '#1a3967']
  seats.fillStyle = '#121f39'
  seats.fillRect(0, 0, 512, 512)
  for (let row = 0; row < 20; row++) {
    const y = row * 25.6
    seats.fillStyle = '#364a63'
    seats.fillRect(0, y + 22, 512, 3)
    seats.fillStyle = '#6c7e87'
    seats.fillRect(0, y, 34, 22)
    for (let col = 2; col < 25; col++) {
      const x = col * 20.4
      seats.fillStyle = '#263d71'
      seats.fillRect(x, y + 9, 18, 12)
      if (random() < 0.15) continue
      seats.fillStyle = shirts[Math.floor(random() * shirts.length)]
      seats.fillRect(x + 2, y + 8, 14, 11)
      seats.fillStyle = '#edac81'
      seats.fillRect(x + 5, y + 2, 8, 7)
      seats.fillStyle = '#141d38'
      seats.fillRect(x + 4, y, 10, 4)
    }
  }
  const fans = new T.CanvasTexture(crowd)
  fans.wrapS = fans.wrapT = T.RepeatWrapping
  fans.colorSpace = T.SRGBColorSpace
  const seating = new T.MeshBasicMaterial({ map: fans, side: T.DoubleSide })
  // Overlap the sloping sections at corners. Their upper envelope matches seatHeight.
  for (const { a, b, length, outward } of foulWalls) {
    const mid = a.clone().lerp(b, 0.5)
    const angle = Math.atan2(outward.x, outward.z)
    const geo = new T.BoxGeometry(length + 0.06, wallHeight, 0.22)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.round(length / 2.4))
    const wall = new T.Mesh(geo, pads)
    wall.rotation.y = angle
    wall.position.copy(mid).addScaledVector(outward, 0.11)
    wall.position.y = wallHeight / 2
    scene.add(wall)
    const dirt = new T.Mesh(new T.BoxGeometry(length, 0.012, 2.4), track)
    dirt.rotation.y = angle
    dirt.position.copy(mid).addScaledVector(outward, -1.1)
    scene.add(dirt)
    const depth = 110
    const stands = new T.PlaneGeometry(length + depth, depth * Math.hypot(1, standSlope))
    const coords = stands.attributes.uv
    for (let i = 0; i < coords.count; i++)
      coords.setXY(i, (coords.getX(i) * (length + depth)) / 15, (coords.getY(i) * depth) / 16)
    const bank = new T.Mesh(stands, seating)
    bank.rotation.order = 'YXZ'
    bank.rotation.y = angle
    bank.rotation.x = Math.atan2(1, standSlope)
    bank.position.copy(mid).addScaledVector(outward, depth / 2 + 0.2)
    bank.position.y = wallHeight + (standSlope * depth) / 2
    scene.add(bank)
  }
}
