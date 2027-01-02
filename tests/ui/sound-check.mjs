import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { test } from '../browser.mjs'
import assert from 'node:assert/strict'
import { gameUrl } from '../paths.mjs'

const synth = await build({
  entryPoints: [fileURLToPath(new URL('../../src/audio/synth.ts', import.meta.url))],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'synth',
})
test.use({ viewport: { width: 900, height: 600 } })
test('sound', async ({ page: p, context }) => {
  // Render each sound offline and measure it.
  const lab = await context.newPage()
  await lab.addScriptTag({ content: synth.outputFiles[0].text })
  const levels = await lab.evaluate(async () => {
    const result = {}
    for (const [name, play] of Object.entries({
      clean: (a) => synth.crack(a, 0, 1, true),
      weak: (a) => synth.crack(a, 0, 0.1, false),
      whoosh: (a) => synth.whoosh(a, 0),
      pass: (a) => synth.pass(a, 0, 155),
      mitt: (a) => synth.mitt(a, 0),
      cheer: (a) => synth.cheer(a, 0, 1),
      ambience: (a) => synth.ambience(a),
    })) {
      const ctx = new OfflineAudioContext(1, 44100 * 5, 44100)
      play({ ctx, out: ctx.destination, noise: synth.whiteNoise(ctx) })
      const data = (await ctx.startRendering()).getChannelData(0)
      let peak = 0,
        last = 0,
        sum = 0
      data.forEach((v, i) => {
        peak = Math.max(peak, Math.abs(v))
        sum += v * v
        if (Math.abs(v) > 0.01) last = i / 44100
      })
      result[name] = { peak, last, rms: Math.sqrt(sum / data.length) }
    }
    return result
  })
  await lab.close()
  console.table(levels)
  for (const { peak } of Object.values(levels)) assert(peak > 0.01 && peak < 1.7)
  assert(levels.clean.peak > 2 * levels.weak.peak)
  for (const name of ['clean', 'weak', 'whoosh', 'mitt']) assert(levels[name].last < 0.35)
  assert(levels.cheer.last > 2 && levels.ambience.peak < 0.3)

  // Count the sources each game event starts: noise bursts and tones.
  await p.addInitScript(() => {
    window.clock = 0
    performance.now = () => window.clock
    window.started = 0
    for (const type of [AudioBufferSourceNode, OscillatorNode]) {
      const { start } = type.prototype
      type.prototype.start = function (...args) {
        window.started++
        return start.apply(this, args)
      }
    }
    window.contexts = []
    const { AudioContext } = window
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        window.contexts.push(this)
      }
    }
    localStorage.setItem(
      'nightbat.practice.v1',
      JSON.stringify({ profile: 0, level: 1, balls: 0, picks: [0], zones: [4] }),
    )
    Math.random = () => 0.5
  })
  await p.goto(gameUrl)
  await p.click('#start')
  // The middle fastball leaves at 1050 and takes 61200 / 152 * 1.9 ms.
  const plate = 1050 + (61200 / 152) * 1.9
  const at = async (time) => {
    await p.evaluate((t) => (window.clock = t), time)
    await p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    return p.evaluate(() => {
      const n = window.started
      window.started = 0
      return n
    })
  }
  assert.equal(await at(500), 2, 'ambience')
  await p.waitForFunction(() => window.contexts[0].state === 'running', null, { timeout: 4000 })
  assert.equal(await at(plate - 95), 0)
  await p.mouse.move(450, 366)
  await p.evaluate((t) => (window.clock = t), plate - 90)
  await p.keyboard.press('Space')
  assert.equal(await at(plate - 89), 1, 'whoosh on the swing')
  assert((await at(plate + 60)) >= 3, 'crack on contact')
  assert.equal(await at(plate + 95), 0, 'no mitt after contact')

  await p.click('#sound')
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'false')
  await p.click('#pause')
  await p.waitForFunction(() => window.contexts[0].state === 'suspended')
  // A taken pitch reaches the mitt once. Resuming reuses the same context.
  await p.click('#start')
  await at(plate + 100)
  const next = plate + 95 + plate
  assert.equal(await at(next - 65), 1, 'incoming pitch')
  assert.equal(await at(next + 89 - 10), 0)
  assert.equal(await at(next + 100), 3, 'mitt')
  assert.equal(await at(next + 150), 0)
  assert.equal(await p.evaluate(() => window.contexts.length), 1)
  await p.reload()
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'false')
})
