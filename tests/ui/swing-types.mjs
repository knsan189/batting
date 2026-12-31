import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { gameUrl, screenshots } from '../paths.mjs'

const capture = screenshots('swing-types')
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
})
// The middle fastball leaves at 1050 and takes 61200 / 152 * 1.9 ms.
const plate = 1050 + (61200 / 152) * 1.9
async function play(options, swing, expected, name) {
  const p = await b.newPage(options)
  p.on('pageerror', (e) => assert.fail(e))
  await p.addInitScript(() => {
    Math.random = () => 0.5
    window.clock = 0
    performance.now = () => window.clock
    localStorage.setItem(
      'nightbat.practice.v1',
      JSON.stringify({ profile: 0, level: 1, balls: 0, picks: [0], zones: [4] }),
    )
  })
  await p.goto(gameUrl)
  await p.waitForSelector('canvas + canvas')
  // A mouse click would switch a touch page to mouse controls.
  await (options.hasTouch ? p.tap('#start') : p.click('#start'))
  if (!options.hasTouch) await p.mouse.move(450, 366)
  await p.evaluate((t) => (window.clock = t), plate - 90)
  if (name) await p.screenshot({ path: capture(name + '.png') })
  await swing(p)
  await p.waitForFunction(() => document.querySelector('#count')?.textContent === '1')
  await p.evaluate((t) => (window.clock = t), plate + 450)
  const where = await p.locator('#where').innerText()
  assert.equal(where, '퍼펙트-퍼펙트' + expected)
  if (name) await p.screenshot({ path: capture(name + '-report.png') })
  if (options.hasTouch) {
    // Every button has to be large enough, on screen and clear of the others.
    const { width, height } = options.viewport
    const boxes = []
    for (const id of ['#swing', '#contact', '#power', '#pause', 'aside'])
      boxes.push(await p.locator(id).boundingBox())
    for (const box of boxes.slice(1, 3))
      assert(Math.abs(box.width - boxes[0].width) < 0.5 && Math.abs(box.height - boxes[0].height) < 0.5)
    for (const [i, a] of boxes.entries()) {
      assert(a.width >= 44 && a.x >= 0 && a.x + a.width <= width && a.y + a.height <= height)
      for (const c of boxes.slice(i + 1))
        assert(
          a.x + a.width <= c.x || c.x + c.width <= a.x || a.y + a.height <= c.y || c.y + c.height <= a.y,
        )
    }
  }
  await p.close()
}
const desktop = { viewport: { width: 900, height: 600 } }
try {
  const runs = [
    [desktop, (p) => p.keyboard.press('Space'), ''],
    [desktop, (p) => p.keyboard.press('q'), ' · 컨택', 'desktop'],
    [desktop, (p) => p.keyboard.press('e'), ' · 파워'],
    [desktop, (p) => p.mouse.click(450, 366, { button: 'right' }), ' · 파워'],
  ]
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
  ])
    for (const [id, label] of [
      ['contact', ' · 컨택'],
      ['power', ' · 파워'],
    ])
      runs.push([
        { viewport: { width, height }, hasTouch: true, isMobile: true },
        (p) => p.tap('#' + id),
        label,
        id + '-' + width,
      ])
  // Pages are independent, so run a few at a time.
  while (runs.length) await Promise.all(runs.splice(0, 3).map((run) => play(...run)))
} finally {
  await b.close()
}
console.log('Keyboard, mouse and touch swing types passed')
