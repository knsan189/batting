import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('pci')
import { test, controlClock } from '../browser.mjs'
test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 390, height: 844 },
})
test('pci', async ({ page: p }) => {
  await controlClock(p)
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas')
  await p.tap('#start')
  for (const [width, height, time] of [
    [390, 844, 1350],
    [390, 844, 1940],
    [844, 390, 1905],
    [844, 390, 1940],
    [844, 390, 2450],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate((v) => (window.clock = v), time)
    await p.waitForTimeout(220)
    await p.screenshot({ path: capture('pci-' + width + '-' + time + '.png') })
  }
})
