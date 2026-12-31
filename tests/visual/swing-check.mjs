import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('swing')
import { test, controlClock } from '../browser.mjs'
test.use({ viewport: { width: 900, height: 600 } })
test('swing', async ({ page: p }) => {
  await controlClock(p)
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

          window.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerType: 'mouse',
              clientX: 450,
              clientY: 354 + offset,
            }),
          )
          window.clock += delay
          {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
            window.clock += 1940 - delay + Math.max(-1, Math.min(1, (delay - 1850) / 90)) * 10 + 1
            resolve(1)
          }
        }),
      [offset, delay],
    )
    await p.waitForTimeout(220)
    console.log(await p.innerText('section'))
    await p.screenshot({ path: capture('swing' + offset + '.png') })
    await p.click('#pause')
  }
})
