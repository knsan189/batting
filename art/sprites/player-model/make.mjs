// Draws the players in src/assets: node art/sprites/player-model/make.mjs [folder] [sheet ...]
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { sheets } from './poses.js'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const out = process.argv[2] ?? here('../../../src/assets')
// Art pixels per cell, drawn `block` screen pixels wide. The model is photographed 4x larger.
const cell = 256
const block = 512 / cell
const code = await build({
  entryPoints: [here('model.js')],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'model',
})
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error))
  await page.addScriptTag({ content: code.outputFiles[0].text })
  const only = process.argv.slice(3)
  for (const [name, sheet] of Object.entries(sheets)) {
    if (only.length && !only.includes(name)) continue
    const photo = async (size, parts) => {
      const url = await page.evaluate(
        ([sheet, size, parts]) => window.model.photograph(sheet, size, parts),
        [sheet, size, parts],
      )
      return sharp(Buffer.from(url.split(',')[1], 'base64')).ensureAlpha()
    }
    const small = await (
      await photo(cell * 4, false)
    )
      .resize(cell * 3, cell * 2, { kernel: 'cubic' })
      .raw()
      .toBuffer({ resolveWithObject: true })
    const { data, info } = small
    // Hard edges, as in the other sprites.
    for (let i = 3; i < data.length; i += 4) data[i] = data[i] > 110 ? 255 : 0
    const parts = await (await photo(cell, true)).raw().toBuffer()
    const depth = (i) => parts[i + 1] + parts[i + 2] / 255
    for (let y = 2; y < info.height - 2; y++)
      for (let x = 2; x < info.width - 2; x++) {
        const i = (y * info.width + x) * 4
        if (!parts[i + 3]) continue
        // Darken the pixel that lies behind. The belt already separates the legs from the shirt.
        const covered = [-8, -4, 4, 8, ...[-2, -1, 1, 2].map((v) => v * info.width * 4)].some((step) => {
          const [a, b] = [parts[i], parts[i + step]].map((v) => Math.round((v / 255) * 40))
          if (!parts[i + step + 3] || a === b || (Math.min(a, b) < 3 && Math.max(a, b) === 3))
            return false
          return depth(i) - depth(i + step) > 0.3
        })
        if (covered) for (const c of [0, 1, 2]) data[i + c] *= 0.3
      }
    const big = await sharp(data, { raw: info })
      .resize(cell * 3 * block, cell * 2 * block, { kernel: 'nearest' })
      .png({ palette: true, colours: 128, dither: 0, compressionLevel: 9 })
      .toFile(join(out, name + '.png'))
    console.log(name, big.size)
  }
} finally {
  await browser.close()
}
