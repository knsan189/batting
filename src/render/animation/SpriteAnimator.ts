import * as T from 'three'
import { moundHeight } from '../mound'

export type ShadowFactory = (
  radius: number,
  opacity: number,
) => T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>

export function frame(map: T.Texture, x = 0.5, y = 0) {
  return { material: new T.SpriteMaterial({ map, alphaTest: 0.15 }), center: new T.Vector2(x, y) }
}
type Frame = ReturnType<typeof frame>

// Each frame shares the atlas image, but retains its own UVs and foot anchor.
export function sheet(atlas: T.Texture, anchors: [number, number][]) {
  return anchors.map(([x, y], i) => {
    const map = atlas.clone()
    map.repeat.set(1 / 3, 1 / 2)
    map.offset.set((i % 3) / 3, i < 3 ? 0.5 : 0)
    return frame(map, x / 512, 1 - y / 512)
  })
}
// Photographed players stand on the same point of every cell (see art/sprites/player-model).
export const standing = Array.from({ length: 6 }, (): [number, number] => [256, 474])
// Scene modules create their textures synchronously, before boot starts.
export const atlasLoads: Promise<void>[] = []
export function loadAtlas(url: string, onLoad?: (texture: T.Texture<HTMLImageElement>) => void) {
  let atlas!: T.Texture<HTMLImageElement>
  const loaded = new Promise<void>((resolve, reject) => {
    atlas = new T.TextureLoader().load(
      url,
      (texture) => {
        try {
          onLoad?.(texture)
          resolve()
        } catch (error) {
          reject(error)
        }
      },
      undefined,
      reject,
    )
  })
  atlasLoads.push(loaded)
  atlas.colorSpace = T.SRGBColorSpace
  return atlas
}

// Sample from game time or distance, so pausing and seeking never advance a second clock.
export function cycle<T>(frames: readonly T[], phase: number) {
  return frames[Math.floor(phase) % frames.length]
}

export function actor(scene: T.Scene, blob: ShadowFactory, scale: number, first: Frame) {
  const sprite = new T.Sprite(first.material)
  sprite.center.copy(first.center)
  const shadow = blob(1, 0.38)
  function resize(factor: number) {
    sprite.scale.setScalar(scale * factor)
    shadow.scale.set(1.15 * factor, 0.5 * factor, 1)
  }
  resize(1)
  scene.add(sprite)
  function show(pose: Frame) {
    sprite.material = pose.material
    sprite.center.copy(pose.center)
  }
  function place(x: number, y: number, z: number) {
    const ground = moundHeight(x, z)
    shadow.material.opacity = 0.38 + 0.18 * T.MathUtils.smoothstep(ground, 0, 0.12)
    sprite.position.set(x, ground + 0.024 + y, z)
    shadow.position.set(x, ground + 0.03, z + 0.05)
  }
  function visible(value: boolean) {
    sprite.visible = shadow.visible = value
  }
  function move(pose: Frame, x: number, y: number, z: number, camera: T.Vector3, active: boolean) {
    show(pose)
    place(x, y, z)
    visible(active && Math.hypot(camera.x - x, camera.z - z) >= 4.5)
  }
  return { sprite, show, place, visible, move, resize }
}
