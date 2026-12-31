import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('sd')
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ hasTouch: true, viewport: { width: 844, height: 390 } })
  p.on('pageerror', console.log)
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
} finally {
  await browser.close()
}
