import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('mobile')
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ hasTouch: true, isMobile: true })
  p.on('pageerror', console.error)
  await p.addInitScript(() => {
    Math.random = () => 0.5
    window.clock = 0
    performance.now = () => window.clock
  })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
    [568, 320],
    [360, 740],
    [667, 375],
  ]) {
    await p.setViewportSize({ width, height })
    await p.goto(gameUrl)
    await p.waitForSelector('canvas + canvas')
    await p.tap('#start')
    await p.evaluate(() => (window.clock = 1300))
    await p.waitForTimeout(150)
    await p.screenshot({ path: capture('phone-' + width + '.png') })
    const rect = await p.locator('#swing').boundingBox()
    assert(rect.x + rect.width <= width && rect.width >= 75)
    await p.evaluate(() => (window.clock = 1850))

    const s = await p.context().newCDPSession(p)
    const send = (type, ...touchPoints) => s.send('Input.dispatchTouchEvent', { type, touchPoints })
    const pad = await p.locator('aside').boundingBox()
    const finger = { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2, id: 1 }
    await send('touchStart', finger)
    await send('touchMove', { ...finger, x: finger.x + 18, y: finger.y - 12 })
    await p.waitForSelector('aside.moving')
    assert(
      await p.evaluate(
        () => parseFloat(document.querySelector('aside').style.getPropertyValue('--dx')) > 0,
      ),
    )
    await send('touchMove', finger)
    await send('touchStart', finger, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, id: 2 })
    await send('touchEnd')
    await s.detach()
    assert.equal(await p.locator('aside.moving').count(), 0)
    await p.waitForFunction(() => document.querySelector('#count')?.textContent === '1', null, {
      timeout: 1500,
    })

    await p.evaluate(() => (window.clock = 2700))
    await p.waitForSelector('#analysis', { timeout: 3000 })
    await p.screenshot({ path: capture('report-' + width + '.png') })
    const box = await p.locator('#analysis').boundingBox()
    console.log(width, box.y + box.height, rect.y)
    await p.tap('#pause')
    await p.waitForSelector('#start')
  }
} finally {
  await b.close()
}
