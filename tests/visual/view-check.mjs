import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('view')
import { chromium } from 'playwright'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 900, height: 600 } })
  p.on('pageerror', console.log)
  await p.addInitScript(() => {
    Math.random = () => 0.5
  })
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas')
  for (const [offset, delay] of [
    [0, 1850],
    [-19, 1790],
    [18, 1900],
  ]) {
    await p.evaluate(
      ([offset, delay]) =>
        new Promise((resolve) => {
          document.querySelector('#start').click()
          setTimeout(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
            resolve(1)
          }, delay)
          window.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerType: 'mouse',
              clientX: 450,
              clientY: 354 + offset,
            }),
          )
        }),
      [offset, delay],
    )
    await p.waitForTimeout(220)
    console.log(await p.innerText('section'))
    await p.waitForTimeout(600)
    await p.screenshot({ path: capture('shot' + offset + '.png') })
    await p.click('#pause')
  }
} finally {
  await b.close()
}
