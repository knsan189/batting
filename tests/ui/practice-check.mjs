import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('practice')
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  p.on('pageerror', console.error)
  p.setDefaultTimeout(3500)
  await p.addInitScript(() => {
    Math.random = () => 0.5
    window.clock = 0
    performance.now = () => window.clock
  })
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas')
  await p.screenshot({ path: capture('practice-start.png') })
  await p.tap('#setup')
  await p.selectOption('#level', { index: 3 })
  await p.tap('#cancelOptions')
  await p.tap('#setup')
  assert.equal(await p.inputValue('#level'), '1')
  await p.screenshot({ path: capture('options.png') })
  await p.selectOption('#profile', { index: 1 })
  await p.selectOption('#camera', { index: 1 })
  await p.locator('#picks button[aria-pressed=true]').first().tap()
  await p.locator('#ratio').evaluate((e) => {
    e.value = 0
    e.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await p.tap('#saveOptions')
  await p.tap('#start')
  const tick = async (ms) => {
    await p.evaluate((n) => (window.clock += n), ms)
    await p.waitForTimeout(160)
  }
  for (let i = 0; i < 3; i++) {
    await tick(2250)
    console.log(await p.innerText('#score'), await p.innerText('section'))
    if (i === 1) await p.screenshot({ path: capture('practice-game.png') })
    await tick(2900)
  }
  assert.equal(await p.innerText('#ab'), '2')
  await p.tap('#pause')
  await p.tap('#setup')
  assert.equal(await p.inputValue('#ratio'), '0')
  assert.equal(await p.inputValue('#camera'), '1')
  await p.setViewportSize({ width: 568, height: 320 })
  await p.locator('summary').tap()
  console.log(await p.innerText('#history'))
  await p.tap('#saveOptions')
  await p.tap('#start')
  await p.screenshot({ path: capture('practice-wide.png') })
} finally {
  await b.close()
}
