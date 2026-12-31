import { gameUrl, screenshots } from '../paths.mjs'
const capture = screenshots('touch')
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ hasTouch: true, viewport: { width: 844, height: 390 } })
  p.on('pageerror', console.log)
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas', { timeout: 5000 })
  await p.tap('#start')
  const s = await p.context().newCDPSession(p)
  const send = (type, ...touchPoints) => s.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', { x: 90, y: 300, id: 1 })
  await send('touchMove', { x: 110, y: 280, id: 1 })
  await p.waitForTimeout(1400)
  await send('touchStart', { x: 110, y: 280, id: 1 }, { x: 750, y: 320, id: 2 })
  await p.waitForFunction(() => document.querySelector('#count').textContent === '1', null, {
    timeout: 1500,
  })
  await send('touchEnd')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForSelector('#analysis', { timeout: 3500 })
  await p.screenshot({ path: capture('portrait-after-rotation.png') })
  await p.waitForSelector('#analysis', { state: 'hidden', timeout: 6000 })
  await p.waitForTimeout(1400)
  await p.mouse.click(195, 500)
  console.log(await p.innerText('body'))
} finally {
  await browser.close()
}
