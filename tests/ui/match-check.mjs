import { expect } from '@playwright/test'
import { test, controlClock } from '../browser.mjs'
import { gameUrl, screenshots } from '../paths.mjs'
const shot = screenshots('match')
test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
test('play the top, switch to pitching, pause and return to practice', async ({ page: p }) => {
  await controlClock(p)
  await p.goto(gameUrl)
  await p.tap('#fullGame')
  await p.screenshot({ path: shot('intro.png') })
  await p.tap('#matchNext')
  const step = (ms) =>
    p.evaluate(async (ms) => {
      window.clock += ms
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }, ms)
  await step(1200)
  await expect(p.locator('.matchBoard')).toContainText('1회초')
  await p.screenshot({ path: shot('attack.png') })
  await p.tap('#pause')
  await step(30000)
  await p.tap('#matchNext')
  await step(1400)
  for (let i = 0; i < 9; i++) {
    if (i) await step(2600)
    await step(3100)
  }
  await expect(p.locator('#matchNext')).toHaveText('투구 선택')
  await p.screenshot({ path: shot('change.png') })
  await p.tap('#matchNext')
  await p.getByRole('button', { name: /커브/ }).tap()
  await p.locator('.pitchGrid button').first().tap()
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await expect(p.locator('#throwPitch')).toBeInViewport()
    await p.screenshot({ path: shot('pitch-' + width + '.png') })
  }
  await p.tap('#throwPitch')
  await step(1300)
  await expect(p.locator('#swing')).toBeHidden()
  await step(1800)
  await step(3000)
  await expect(p.locator('.callHead')).toContainText('볼')
  await p.tap('#pause')
  await p.getByRole('button', { name: '경기 종료' }).tap()
  await p.tap('#matchNext')
  await p.tap('#start')
  await expect(p.locator('#swing')).toBeVisible()
})
