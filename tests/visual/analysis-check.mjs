import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('analysis')
import { chromium } from 'playwright'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 900, height: 600 } })
  p.on('pageerror', console.log)
  await p.addInitScript(() => {
    Math.random = () => 0.5
    window.clock = 0
    performance.now = () => window.clock
  })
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
    console.log(await p.innerText('#analysis'))
    if (offset === 85) {
      await p.setViewportSize({ width: 390, height: 844 })
      await p.waitForTimeout(100)
      await p.screenshot({ path: capture('analysis-mobile.png') })
    } else if (offset === 0 && delay) await p.screenshot({ path: capture('analysis-hit.png') })
    await p.click('#pause')
  }
} finally {
  await b.close()
}
