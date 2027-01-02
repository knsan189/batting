import { gameUrl, screenshots } from '../paths.mjs'
import { test } from '../browser.mjs'
import assert from 'node:assert/strict'
const capture = screenshots('lobby')
test.use({ isMobile: true, hasTouch: true })
test('lobby', async ({ page: p }) => {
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
    for (const id of ['#start', '#setup', '#bullpen', '#fullGame']) {
      const box = await p.locator(id).boundingBox()
      assert(box.x >= 0 && box.y > 0 && box.y + box.height <= height && box.x + box.width <= width)
    }
    await p.screenshot({ path: capture('title-' + width + '.png') })
  }
})
