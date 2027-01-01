import { expect } from '@playwright/test'
import { gameUrl, screenshots } from '../paths.mjs'
import { test, controlClock } from '../browser.mjs'

const capture = screenshots('hud')
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
test('mirrored controls, pitch focus and timing feedback', async ({ page }) => {
  await controlClock(page)
  await page.addInitScript(() => {
    navigator.vibrate = (ms) => {
      window.pulse = ms
      return true
    }
  })
  await page.goto(gameUrl)
  await page.tap('#setup')
  await page.tap('#touchSettings summary')
  await page.selectOption('#leftSwing', '1')
  await page.selectOption('#buttonHeight', '7')
  await page.selectOption('#buttonSize', '115')
  await page.locator('#sensitivity').fill('150')
  await page.locator('#touchSettings').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: capture('controls.png') })
  await page.tap('#saveOptions')
  await page.reload()
  await page.tap('#start')
  const clock = (ms) => page.evaluate((t) => (window.clock = t), ms)
  const swing = page.locator('#swing')
  await clock(1300)
  await expect(swing).toHaveCSS('opacity', '0.5')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const pad = await page.locator('aside').boundingBox()
    const contact = await page.locator('#contact').boundingBox()
    expect(contact.x + contact.width).toBeLessThan(pad.x)
    expect(pad.x).toBeGreaterThan(width / 2)
  }
  expect((await swing.boundingBox()).width).toBeGreaterThan(90)
  await page.screenshot({ path: capture('left.png') })
  const session = await page.context().newCDPSession(page)
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  await touch('touchStart', { x: 310, y: 730 })
  await touch('touchMove', { x: 330, y: 730 })
  await expect
    .poll(() => page.locator('aside').evaluate((el) => parseFloat(el.style.getPropertyValue('--dx'))))
    .toBeCloseTo(19.5)
  await touch('touchEnd')
  await session.detach()
  await clock(1821)
  await swing.tap()
  expect(await page.evaluate(() => window.pulse)).toBe(12)
  await clock(2000)
  await expect(page.locator('.impact')).toContainText('PERFECT PERFECT')
  await expect(page.locator('.impact')).toContainText('HOME RUN')
  await expect(swing).toHaveCSS('opacity', '1')
  await expect(page.locator('#meter .good')).toBeVisible()
  await page.screenshot({ path: capture('impact.png') })
  await page.setViewportSize({ width: 568, height: 320 })
  const report = await page.locator('#analysis').boundingBox()
  const power = await page.locator('#power').boundingBox()
  expect(report.x).toBeGreaterThan(power.x + power.width)
  await page.screenshot({ path: capture('wide.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await clock(20000)
  await expect(page.locator('#previousPitch')).toContainText('슬라이더 · 135 km/h')
  await page.screenshot({ path: capture('previous.png') })
  await clock(21200)
  await expect(page.locator('#previousPitch')).toHaveCount(0)
})
