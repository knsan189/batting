import { expect } from '@playwright/test'
import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('analysis')
import { test, controlClock } from '../browser.mjs'
test.use({ viewport: { width: 900, height: 600 } })
test('analysis', async ({ page: p }) => {
  await controlClock(p)
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas')
  for (const [offset, delay] of [
    [0, 1850],
    [-12, 1850],
    [6, 1850],
    [85, 1850],
    [0, 0],
  ]) {
    await p.evaluate(
      ([offset, delay]) =>
        new Promise((resolve) => {
          document.querySelector('#start').click()

          window.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerType: 'mouse',
              clientX: 450,
              clientY: innerHeight * 0.61 + offset,
            }),
          )
          window.clock += delay
          if (delay) {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
          }
          window.clock += 2550 - delay
          resolve(1)
        }),
      [offset, delay],
    )
    await p.waitForTimeout(220)
    await expect(p.locator('#analysis')).toBeVisible()
    await expect(p.locator('#analysis article small svg')).toHaveCount(3)
    await expect(p.locator('#analysis > svg, #analysis canvas')).toHaveCount(0)
    await expect(p.locator('#analysis output')).toHaveCount(4)
    if (offset === 85) {
      await p.setViewportSize({ width: 390, height: 844 })
      await p.waitForTimeout(100)
      await p.screenshot({ path: capture('analysis-mobile.png') })
    } else if (offset === 0 && delay) await p.screenshot({ path: capture('analysis-hit.png') })
    await p.click('#pause')
  }
})
