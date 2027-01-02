import { expect } from '@playwright/test'
import { test } from '../browser.mjs'
import { gameUrl, screenshots } from '../paths.mjs'

test('waits for artwork before showing the lobby', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode
    const gate = new Promise((resolve) => (window.releaseArt = resolve))
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this)
      await gate
    }
  })
  await page.goto(gameUrl)
  await page.waitForFunction(() => document.querySelector('#loading progress')?.value > 0)
  await expect(page.locator('#start')).toHaveCount(0)
  await page.screenshot({ path: screenshots('loading')('mobile.png') })
  await page.evaluate(() => window.releaseArt())
  await expect(page.locator('#start')).toBeVisible()
  await expect(page.locator('#loading')).toHaveCount(0)
})

test('can retry after image decoding fails', async ({ page }) => {
  await page.addInitScript(() => {
    if (performance.getEntriesByType('navigation')[0]?.type === 'reload') return
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error('Image failed'))
  })
  await page.goto(gameUrl)
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.locator('#start')).toBeVisible()
})
