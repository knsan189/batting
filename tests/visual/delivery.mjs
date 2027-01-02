import { expect } from '@playwright/test'
import { test, controlClock } from '../browser.mjs'
import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('delivery')
test('sprite deliveries and stadium lighting on both sides', async ({ page }) => {
  await controlClock(page)
  await page.setViewportSize({ width: 960, height: 540 })
  await page.goto(gameUrl)
  for (const mode of [0, 1, 2]) {
    await page.click('#setup')
    await page.selectOption('#delivery', String(mode))
    await page.selectOption('#light', String(mode))
    await page.selectOption('#bats', String(mode % 2))
    await page.selectOption('#hand', String(1 + (mode % 2)))
    await page.click('#saveOptions')
    await page.click('#start')
    await page.mouse.move(480, 329)
    const frame = async (ms, label) => {
      await page.evaluate((t) => (window.clock = t), mode * 4000 + ms)
      await page.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      await page.screenshot({ path: capture(mode + '-' + label + '.png') })
    }
    await frame(550, 'load')
    await frame(1050, 'release')
    await page.evaluate((t) => (window.clock = t), mode * 4000 + 1821)
    await page.keyboard.press('Space')
    await frame(1911, 'swing')
    await frame(2450, 'flight')
    await expect(page.locator('#analysis')).toBeVisible()
    await page.click('#pause')
    await page.evaluate((t) => (window.clock = t), (mode + 1) * 4000)
  }
})
