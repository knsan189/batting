import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('sd')
import { test } from '../browser.mjs'
test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })
test('sd', async ({ page: p }) => {
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas', { timeout: 5000 })
  await p.waitForTimeout(500)
  await p.screenshot({ path: capture('sd-ready.png') })
  await p.tap('#start')
  await p.waitForTimeout(1060)
  await p.screenshot({ path: capture('sd-release.png') })
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(280)
  await p.screenshot({ path: capture('sd-tall.png') })
})
