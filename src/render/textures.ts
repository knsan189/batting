import * as T from 'three'

// Pixel-art textures painted at load time. They follow the palette of the title artwork.
export function randomizer(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}
function painter(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  return { canvas, ctx, rect }
}
// Crisp pixels up close, smooth in the distance.
function finish(canvas: HTMLCanvasElement) {
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.NearestFilter
  texture.anisotropy = 8
  return texture
}
type RGB = [number, number, number]
const rgb = (hex: number): RGB => [hex >> 16, (hex >> 8) & 255, hex & 255]
const mix = (a: RGB, b: RGB, f: number) => a.map((v, i) => v + (b[i] - v) * f) as RGB

// Fills a square tile pixel by pixel.
function grain(size: number, color: (x: number, y: number, random: () => number) => RGB, alpha = 0) {
  const { canvas, ctx } = painter(size, size)
  const image = ctx.createImageData(size, size)
  const random = randomizer(size * 31 + 7)
  for (let i = 0; i < size * size; i++) {
    image.data.set(color(i % size, Math.floor(i / size), random), i * 4)
    image.data[i * 4 + 3] = random() < alpha ? 0 : 255
  }
  ctx.putImageData(image, 0, 0)
  return finish(canvas)
}
// Two mowing stripes per tile, running towards the outfield.
export const grassTexture = () =>
  grain(512, (x, _, random) => {
    const light = x < 256
    const r = random()
    const base = rgb(light ? 0x3f9a3c : 0x2a7a3a)
    return r < 0.16 ? mix(base, rgb(0x155432), 0.45) : r > 0.86 ? mix(base, rgb(0x8bd052), 0.4) : base
  })
export const dirtTexture = () =>
  grain(512, (_x, _y, random) => {
    const r = random()
    const base = mix(rgb(0xa94b30), rgb(0xb4552f), random())
    return r < 0.14 ? mix(base, rgb(0x6b2527), 0.5) : r > 0.93 ? mix(base, rgb(0xf0a063), 0.5) : base
  })
export const chalkTexture = () =>
  grain(128, (_x, _y, random) => mix(rgb(0xfff7ec), rgb(0xf0c9bd), random() < 0.25 ? 1 : 0), 0.035)

// Wraps around the bat: across is the circumference, down runs from the barrel to the knob.
export function batTexture(length: number) {
  const width = 48,
    height = 192
  const { canvas, rect } = painter(width, height)
  const random = randomizer(4127)
  const row = (metres: number) => Math.round((1 - metres / length) * height)
  rect(0, 0, width, height, '#e0913f')
  // Long grain streaks along the barrel.
  for (let i = 0; i < 90; i++) {
    const color = ['#c97630', '#c97630', '#f3b45f', '#b5642b'][Math.floor(random() * 4)]
    rect(random() * width, random() * height, 1, 8 + random() * 34, color)
  }
  rect(0, 0, width, 3, '#c97630')
  // Branding on two sides. The second one is drawn twice because it crosses the seam.
  for (const x of [21, 45, -3]) {
    rect(x, row(0.64), 11, 20, '#7d3a24')
    rect(x + 1, row(0.64) + 1, 9, 18, '#c8f53c')
    for (let y = 3; y < 17; y += 5) rect(x + 3, row(0.64) + y, 5, 3, '#1b2a68')
  }
  rect(0, row(0.32), width, 3, '#c8f53c')
  // Grip tape with diagonal wraps.
  const top = row(0.307)
  const bottom = row(0.022)
  rect(0, top, width, bottom - top, '#262b60')
  for (let y = top; y < bottom; y++)
    for (let x = 0; x < width; x++) {
      const wrap = (y + Math.floor(x / 8)) % 6
      if (wrap === 0) rect(x, y, 1, 1, '#4f58a8')
      if (wrap === 5) rect(x, y, 1, 1, '#151839')
    }
  return finish(canvas)
}
// Left-handed copy of the pitcher sheet: 3 x 2 cells of 512 px. The cap letter is pasted back
// unmirrored, using its left, top, right and bottom edges in each cell.
const capLetters = [
  [256, 88, 287, 121],
  [247, 72, 278, 104],
  [245, 110, 277, 144],
  [305, 78, 339, 114],
  [310, 113, 344, 152],
  [248, 107, 279, 142],
]
export function mirrorPitcher(sheet: CanvasImageSource) {
  const cell = 512
  const pad = 6
  const canvas = document.createElement('canvas')
  canvas.width = cell * 3
  canvas.height = cell * 2
  const c = canvas.getContext('2d')!
  for (const [i, [left, top, right, bottom]] of capLetters.entries()) {
    const x = (i % 3) * cell
    const y = Math.floor(i / 3) * cell
    c.save()
    c.translate(x + cell, y)
    c.scale(-1, 1)
    c.drawImage(sheet, x, y, cell, cell, 0, 0, cell, cell)
    c.restore()
    const w = right - left + 1 + 2 * pad
    const h = bottom - top + 1 + 2 * pad
    const to = x + cell - (right + 1 + pad)
    c.drawImage(sheet, x + left - pad, y + top - pad, w, h, to, y + top - pad, w, h)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
// Copy of the pitcher sheet whose fourth cell reaches up for a fly ball. The glove moves from the
// chest to the raised hand, and a copy of that hand takes its place.
export function catchSheet(sheet: CanvasImageSource) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.drawImage(sheet, 0, 0)
  const top = 512
  const cut = (points: number[][]) => {
    c.beginPath()
    for (const [x, y] of points) c.lineTo(x, y)
    c.closePath()
  }
  const glove = [
    [291, 318],
    [299, 298],
    [313, 279],
    [335, 268],
    [358, 270],
    [374, 285],
    [384, 303],
    [382, 330],
    [368, 351],
    [346, 363],
    [322, 364],
    [301, 353],
    [291, 338],
  ]
  const fist = [
    [122, 185],
    [130, 168],
    [150, 157],
    [172, 158],
    [190, 170],
    [196, 190],
    [188, 212],
    [168, 219],
    [142, 219],
    [125, 206],
  ]
  // Copies a piece of the original cell, moved and turned around its centre.
  const paste = (shape: number[][], [x, y]: number[], [toX, toY]: number[], angle: number, size = 1) => {
    c.save()
    c.translate(toX, top + toY)
    c.rotate(angle)
    c.scale(size, size)
    cut(shape.map(([px, py]) => [px - x, py - y]))
    c.clip()
    c.drawImage(sheet, 0, top, 512, 512, -x, -y, 512, 512)
    c.restore()
  }
  c.save()
  cut(glove.map(([x, y]) => [338 + (x - 338) * 1.05, top + 316 + (y - 316) * 1.05]))
  c.clip()
  c.clearRect(280, top + 250, 120, 130)
  // The side of the body that the glove was hiding.
  for (const [x, y, w, h, color] of [
    [280, 262, 36, 78, '#0b0b16'],
    [280, 262, 31, 76, '#2c3b9c'],
    [300, 262, 11, 76, '#222d7d'],
    [280, 336, 36, 8, '#0b0b16'],
    [280, 344, 32, 26, '#0b0b16'],
    [280, 346, 27, 24, '#e8dcdc'],
  ] as const) {
    c.fillStyle = color
    c.fillRect(x, top + y, w, h)
  }
  c.restore()
  paste(fist, [159, 188], [322, 312], Math.PI, 0.9)
  paste(glove, [338, 316], [156, 180], -0.5, 1.12)
  return canvas
}
// The batter running away from the camera, on a grid of 96 x 96 blocks with an outline.
export function runnerTexture(other: boolean) {
  const size = 96
  const block = 4
  const colors = {
    red: ['#a52a3c', '#d8413a', '#f0675a'],
    white: ['#bfb0c6', '#f0e6e6', '#ffffff'],
    skin: ['#d5835a', '#f2a878', '#ffc79b'],
    shoe: ['#5d1a2c', '#8e2438', '#c4495a'],
    hair: ['#2c1822', '#432630', '#5a3840'],
  }
  const ink = '#0e0a16'
  const grid = Array.from({ length: size }, () => Array<string>(size).fill(''))
  // A tilted ellipse, lit from the upper left. Each part draws its own outline.
  function part(cx: number, cy: number, rx: number, ry: number, name: keyof typeof colors, tilt = 0) {
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)]
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy]
        const [u, v] = [dx * cos + dy * sin, dy * cos - dx * sin]
        const edge = Math.hypot(u / (rx + 1.8), v / (ry + 1.8))
        if (edge > 1) continue
        const inside = Math.hypot(u / rx, v / ry) <= 1
        const light = -dx / rx - dy / ry
        const tone = light > 0.95 ? 2 : light < -0.6 ? 0 : 1
        grid[y][other ? size - 1 - x : x] = inside ? colors[name][tone] : ink
      }
  }
  // Legs: one kicked up behind, one planted.
  part(56, 71, 6, 8, 'white', -0.3)
  part(61, 80, 8, 5.5, 'shoe', 0.5)
  part(39, 75, 6.5, 11, 'white', 0.1)
  part(38, 89, 8, 4.8, 'shoe')
  // Arms swing against the legs.
  part(25, 57, 7, 5.5, 'red', -0.5)
  part(19, 64, 5.5, 5.5, 'skin')
  part(70, 55, 7, 5.5, 'red', -0.5)
  part(76, 47, 5.5, 5.5, 'skin')
  // Body, hair and helmet.
  part(48, 57, 17, 14, 'red')
  part(48, 37, 19, 9, 'hair')
  part(26, 34, 4, 5, 'skin')
  part(70, 34, 4, 5, 'skin')
  part(48, 22, 24, 19, 'red')
  const { canvas, rect } = painter(size * block, size * block)
  grid.forEach((row, y) =>
    row.forEach((color, x) => color && rect(x * block, y * block, block, block, color)),
  )
  // The number reads the same way on both strides.
  const digit = (x: number, rows: string[]) =>
    rows.forEach((row, j) =>
      [...row].forEach(
        (v, i) =>
          v === '#' && rect((x + i * 2) * block, (51 + j * 2) * block, 2 * block, 2 * block, '#fff'),
      ),
    )
  digit(38, ['####', '...#', '...#', '####', '#...', '####'])
  digit(49, ['####', '...#', '..#.', '..#.', '.#..', '.#..'])
  return finish(canvas)
}
// Hard steps from shadow to light.
export function toonRamp() {
  const texture = new T.DataTexture(new Uint8Array([120, 185, 235, 255]), 4, 1, T.RedFormat)
  texture.minFilter = texture.magFilter = T.NearestFilter
  texture.needsUpdate = true
  return texture
}

export function crowdTexture() {
  const { canvas, rect } = painter(512, 512)
  const random = randomizer(153)
  const shirts = ['#f4e9e4', '#f4e9e4', '#c9d4ee', '#3a4fae', '#28357f', '#e8604b', '#f0a45c', '#8d5bb5']
  const skin = ['#f0b48a', '#e29f78', '#c98560']
  const hats = ['#1c2050', '#1c2050', '#3b2234', '#2e3d9c', '#d8dcf0']
  rect(0, 0, 512, 512, '#1a1840')
  for (let row = 0; row < 20; row++) {
    const y = row * 25.6
    rect(0, y + 21, 512, 4, '#3a3468')
    rect(0, y + 21, 512, 1, '#6a5a92')
    rect(0, y, 34, 25, '#443d72')
    rect(0, y + 12, 34, 3, '#3f3a6c')
    for (let col = 2; col < 25; col++) {
      const x = col * 20.4
      rect(x, y + 10, 18, 11, '#2b2c6e')
      if (random() < 0.08) continue
      // Small offsets keep the rows from reading as a grid.
      const dx = Math.floor(random() * 4) - 1,
        dy = Math.floor(random() * 4)
      const shirt = shirts[Math.floor(random() * shirts.length)]
      rect(x + 1 + dx, y + 9 + dy, 16, 12 - dy, shirt)
      rect(x + 5 + dx, y + 2 + dy, 8, 8, skin[Math.floor(random() * 3)])
      rect(x + 4 + dx, y + dy, 10, 4, hats[Math.floor(random() * hats.length)])
      // Some fans have their arms up.
      if (random() < 0.13) {
        rect(x + dx, y + 1, 3, 11, shirt)
        rect(x + 15 + dx, y + 1, 3, 11, shirt)
      }
    }
  }
  return finish(canvas)
}

// The whole outfield fence, left to right, 20 pixels per metre.
export function fenceTexture(length: number) {
  const { canvas, ctx, rect } = painter(Math.min(4096, Math.round(length * 20)), 64)
  const w = canvas.width
  rect(0, 0, w, 64, '#1b2a68')
  rect(0, 0, w, 5, '#3a4a94')
  rect(0, 52, w, 12, '#111a49')
  for (let x = 0; x < w; x += 48) {
    rect(x, 0, 2, 64, '#0f1743')
    rect(x + 2, 5, 1, 47, '#33428a')
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = (at: number, text: string, color: string, width: number, fill?: string) => {
    if (fill) rect(at * w - width / 2, 8, width, 42, fill)
    ctx.font = 'italic 900 34px Arial'
    ctx.fillStyle = color
    ctx.fillText(text, at * w, 30)
  }
  for (const at of [0.04, 0.27, 0.5, 0.73, 0.96]) label(at, '120', '#ffe9a8', 0)
  for (const at of [0.155, 0.62]) label(at, 'NIGHT BAT', '#14204f', 250, '#c8f53c')
  for (const at of [0.385, 0.845]) label(at, 'PLAY BALL', '#fff4e4', 250, '#d2453f')
  return finish(canvas)
}

export function scoreboardTexture() {
  const { canvas, ctx, rect } = painter(384, 160)
  rect(0, 0, 384, 160, '#2b2a5e')
  rect(0, 0, 384, 3, '#8f7fc4')
  rect(8, 8, 368, 144, '#0a0d24')
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const text = (value: string, x: number, y: number, size: number, color: string) => {
    ctx.font = `900 ${size}px Arial`
    ctx.fillStyle = color
    ctx.fillText(value, x, y)
  }
  rect(8, 8, 368, 40, '#c8f53c')
  text('NIGHT BAT', 192, 29, 32, '#101a3e')
  text('BATTER UP', 192, 84, 54, '#ffc65c')
  text('120 M', 192, 130, 30, '#ff7a5a')
  for (const x of [40, 64, 88, 296, 320, 344]) rect(x - 7, 123, 14, 14, '#c8f53c')
  // Dark rows between the LED lines.
  for (let y = 8; y < 152; y += 3) rect(8, y, 368, 1, '#0a0d2466')
  return finish(canvas)
}

export function lampTexture() {
  const { canvas, ctx, rect } = painter(96, 64)
  rect(0, 0, 96, 64, '#2c2550')
  rect(0, 0, 96, 2, '#7d6bb0')
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 6; col++) {
      const x = 4 + col * 15,
        y = 4 + row * 15
      rect(x, y, 13, 13, '#ffcf87')
      rect(x + 1, y + 1, 11, 11, '#fff6da')
      rect(x + 3, y + 3, 7, 7, '#ffffff')
    }
  ctx.globalAlpha = 1
  return finish(canvas)
}
export function glowTexture() {
  const { canvas, ctx } = painter(128, 128)
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#fff3d0cc')
  gradient.addColorStop(0.25, '#ffd9a055')
  gradient.addColorStop(0.6, '#ff9f8018')
  gradient.addColorStop(1, '#ff9f8000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const texture = finish(canvas)
  texture.magFilter = T.LinearFilter
  return texture
}

// A panorama. Azimuth 0 is center field, in the middle of the canvas.
export const skyWidth = 2048
export const skyTop = 60
const perDegree = skyWidth / 360
export function skyTexture() {
  const height = Math.round(skyTop * perDegree)
  const { canvas, ctx, rect } = painter(skyWidth, height)
  const image = ctx.createImageData(skyWidth, height)
  const stops: [number, RGB][] = [
    [0, rgb(0xffc65c)],
    [2.6, rgb(0xff9348)],
    [4.6, rgb(0xf8615a)],
    [7, rgb(0xc9437f)],
    [10.5, rgb(0x83319a)],
    [17, rgb(0x442789)],
    [30, rgb(0x1d1b67)],
    [skyTop, rgb(0x0b1040)],
  ]
  function gradient(elevation: number) {
    const i = Math.max(
      1,
      Math.min(
        stops.length - 1,
        stops.findIndex(([e]) => e >= elevation),
      ),
    )
    const [a, from] = stops[i - 1],
      [b, to] = stops[i]
    return mix(from, to, Math.min(1, Math.max(0, (elevation - a) / (b - a))))
  }
  const random = randomizer(71)
  // Value noise that wraps around the panorama.
  const lattice = Float32Array.from({ length: 256 * 64 }, random)
  function noise(x: number, y: number, period: number) {
    const xi = Math.floor(x),
      yi = Math.floor(y)
    const fx = (x - xi) ** 2 * (3 - 2 * (x - xi)),
      fy = (y - yi) ** 2 * (3 - 2 * (y - yi))
    const at = (i: number, j: number) => lattice[(((i % period) + period) % period) + 256 * (j & 63)]
    const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx
    const low = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx
    return top + (low - top) * fy
  }
  function cloud(x: number, elevation: number) {
    let sum = 0,
      weight = 0.5
    // Clouds flatten towards the horizon.
    const y = 14 * Math.log(elevation + 3)
    for (let octave = 0, period = 32; octave < 4; octave++, period *= 2) {
      sum += weight * noise((x / skyWidth) * period, (y * period) / 128 + octave * 9, period)
      weight /= 2
    }
    return sum
  }
  // Sample the clouds once, then compare each pixel with the one below it for lighting.
  const field = new Float32Array(skyWidth * height)
  for (let py = 0; py < height; py++)
    for (let px = 0; px < skyWidth; px++)
      field[py * skyWidth + px] = cloud(px, (height - py) / perDegree)
  const steps = 5
  for (let py = 0; py < height; py++) {
    const elevation = (height - py) / perDegree
    const under = Math.min(height - 1, py + Math.round((0.7 + elevation / 30) * perDegree))
    for (let px = 0; px < skyWidth; px++) {
      // Ordered dithering between neighbouring gradient bands.
      const dither = (((px ^ py) & 1) * 2 + (py & 1) - 1.5) / 4
      let color = gradient(Math.max(0, elevation + dither * (0.3 + elevation / 14)))
      const here = field[py * skyWidth + px]
      if (here > 0.485) {
        // Lit from the setting sun below: bright undersides, purple tops.
        const below = field[under * skyWidth + px]
        const lit = Math.min(1, Math.max(0, 0.45 + (here - below) * 6))
        const high = Math.min(1, elevation / 26)
        const shade = mix(rgb(0xa8387f), rgb(0x3a2580), high)
        const bright = mix(rgb(0xffb35a), rgb(0xe0559a), high)
        const cover = here > 0.515 ? 1 : 0.6
        color = mix(color, mix(shade, bright, Math.round(lit * steps) / steps), cover)
      }
      image.data.set(color, (py * skyWidth + px) * 4)
      image.data[(py * skyWidth + px) * 4 + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)

  const X = (azimuth: number) => skyWidth / 2 + azimuth * perDegree
  const Y = (elevation: number) => height - elevation * perDegree
  for (let i = 0; i < 260; i++) {
    const elevation = 20 + random() * 38
    rect(random() * skyWidth, Y(elevation), 1, 1, random() < 0.3 ? '#ffffff' : '#b9b4ff99')
  }
  // The sun sits just left of the pitcher, cut by thin bands of haze.
  const sun = { x: X(-6.2), y: Y(4), r: 1.75 * perDegree }
  const halo = ctx.createRadialGradient(sun.x, sun.y, sun.r, sun.x, sun.y, sun.r * 5)
  halo.addColorStop(0, '#ffe07a88')
  halo.addColorStop(1, '#ffb04a00')
  ctx.fillStyle = halo
  ctx.fillRect(sun.x - 60, sun.y - 60, 120, 120)
  for (let dy = -Math.floor(sun.r); dy <= sun.r; dy++) {
    if (dy > 0 && dy % 3 === 2) continue
    const half = Math.sqrt(sun.r ** 2 - dy ** 2)
    rect(sun.x - half, sun.y + dy, half * 2, 1, dy < -2 ? '#fff0a0' : dy < 4 ? '#ffe070' : '#ffc850')
  }
  // Distant ridge all around, then a hill with the tower.
  for (let px = 0; px < skyWidth; px++) {
    const ridge =
      2.4 + 2.2 * noise((px / skyWidth) * 64, 3, 64) + 0.5 * noise((px / skyWidth) * 256, 8, 256)
    rect(px, Y(ridge), 1, ridge * perDegree + 1, '#8a3a80')
    const azimuth = (px - skyWidth / 2) / perDegree
    const hill = 5.3 * Math.exp(-(((azimuth - 6) / 4.6) ** 2)) + 0.3 * noise(px / 3, 5, 256)
    if (hill > 0.5) rect(px, Y(hill), 1, hill * perDegree + 1, '#5b2c74')
  }
  const tower = X(6)
  rect(tower - 1, Y(7.4), 2, 13, '#3d2164')
  rect(tower - 3, Y(6.9), 6, 3, '#3d2164')
  rect(tower - 2, Y(7.15), 4, 2, '#4d2a74')
  rect(tower - 2, Y(6.8), 4, 1, '#ffd37a')
  rect(tower, Y(8.5), 1, 7, '#3d2164')
  rect(tower, Y(8.55), 1, 1, '#ff6a5a')
  // Two layers of buildings, lower around the sun and the hill.
  for (const [color, windows, low, range, density] of [
    ['#5a2a72', '#ffb46a99', 2.4, 2, 0.24],
    ['#331f5c', '#ffcf7a', 1.8, 2.6, 0.32],
  ] as const) {
    for (let px = 0; px < skyWidth;) {
      const width = 5 + Math.floor(random() * 8)
      const azimuth = (px - skyWidth / 2) / perDegree
      const open = Math.abs(azimuth) < 12 ? 0.45 : 1
      const top = Y(low + random() ** 2 * range * open + (random() < 0.08 ? 1.2 * open : 0))
      rect(px, top, width, height - top, color)
      if (random() < 0.3) rect(px + width / 2, top - 3, 1, 3, color)
      for (let y = top + 2; y < height - 3; y += 3)
        for (let x = px + 1; x < px + width - 1; x += 2)
          if (random() < density) rect(x, y, 1, 1, windows)
      px += width + (random() < 0.25 ? Math.floor(random() * 5) : 0)
    }
  }
  const texture = finish(canvas)
  texture.wrapT = T.ClampToEdgeWrapping
  return texture
}
