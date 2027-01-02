import { expect } from '@playwright/test'
import { test, controlClock } from '../browser.mjs'
import { gameUrl, screenshots } from '../paths.mjs'

const shot = screenshots('bullpen')
test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } })
test('practice pitching directly, repeat a location, pause and exit', async ({ page: p }) => {
  await controlClock(p)
  await p.goto(gameUrl)
  const step = (ms) =>
    p.evaluate(async (ms) => {
      window.clock += ms
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }, ms)
  await p.tap('#bullpen')
  await p.getByRole('button', { name: /커브/ }).tap()
  const corner = p.locator('.pitchGrid button').nth(6)
  await corner.tap()
  await p.tap('#throwPitch')
  await step(700)
  await p.tap('#releasePitch')
  await step(1900)
  await expect(p.locator('.bullpenResult')).toContainText('오차 0cm')
  await expect(p.locator('.bullpenBoard')).toContainText('완벽 1')
  await p.screenshot({ path: shot('result.png') })
  await step(1700)
  await expect(corner).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('#throwPitch')).toContainText('커브')
  await expect(p.locator('.callHead')).toContainText('오차 0cm')
  await p.screenshot({ path: shot('repeat.png') })
  await p.tap('#throwPitch')
  await step(350)
  await p.tap('#pause')
  await step(6000)
  await p.tap('#matchNext')
  await step(350)
  await p.keyboard.press('Space')
  await step(3500)
  await expect(p.locator('.bullpenBoard')).toContainText('완벽 2')
  await p.tap('#pause')
  await p.getByText('메인으로').tap()
  await p.tap('#bullpen')
  await expect(p.locator('.bullpenBoard')).toContainText('완벽 0')
})
