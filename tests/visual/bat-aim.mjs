import { gameUrl, screenshots } from '../paths.mjs'
import { test } from '../browser.mjs'
const capture = screenshots('bat-aim')
test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
test('bat aim', async ({ page: p }) => {
  await p.addInitScript(() => {
    performance.now = () => 100
  })
  await p.goto(gameUrl)
  await p.tap('#start')
  const s = await p.context().newCDPSession(p)
  const send = (type, x, y) =>
    s.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y, id: 1 }] : [] })
  await send('touchStart', 90, 700)
  for (const [label, x, y] of [
    ['low', 53, 737],
    ['high', 127, 663],
    ['middle', 90, 700],
  ]) {
    await send('touchMove', x, y)
    await p.waitForTimeout(150)
    await p.screenshot({ path: capture(label + '.png') })
  }
  await send('touchEnd')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.mouse.move(475, 175)
  await p.waitForTimeout(150)
  await p.screenshot({ path: capture('mouse.png') })
})
