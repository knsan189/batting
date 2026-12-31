import { gameUrl, screenshots } from '../paths.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const capture = screenshots('lobby')
try {
  const p = await b.newPage({ isMobile: true, hasTouch: true })
  await p.goto(gameUrl)
  await p.waitForSelector('#start')
  await p.locator('.key-art').evaluate((img) => img.decode())
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [568, 320],
    [1024, 660],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(100)
    for (const id of ['#start', '#setup']) {
      const box = await p.locator(id).boundingBox()
      assert(box.x >= 0 && box.y > 0 && box.y + box.height <= height && box.x + box.width <= width)
    }
    await p.screenshot({ path: capture('title-' + width + '.png') })
  }
} finally {
  await b.close()
}
