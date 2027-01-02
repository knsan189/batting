import { build } from 'esbuild'
import { expect } from '@playwright/test'
import { test } from '../browser.mjs'
import { screenshots } from '../paths.mjs'

const capture = screenshots('focus')
test.use({ hasTouch: true })
test('focus separates high and low fastballs while keeping the plate aligned', async ({ page }) => {
  const bundle = await build({
    stdin: {
      contents: `
      import { Application } from 'pixi.js'
      import { createView } from './src/render/view'
      import { batter } from './src/render/bat'
      import { pitchScreen } from './src/render/field'
      import { focusCamera } from './src/render/cameras'
      import { moundHeight } from './src/render/mound'
      import { fielders } from './src/game/fielding'
      import { Vector3 } from 'three'
      import { project } from './src/render/field'
      import { defaults, types } from './src/game/practice'
      import { Session } from './src/game/session'
      async function setup(){
        const app=new Application()
        await app.init({backgroundAlpha:0,autoStart:false})
        document.body.append(app.canvas)
        const view=createView(app)
        const game=new Session()
        game.start(0,{...defaults,picks:[0],zones:[4],balls:0,hand:1})
        const fastball=game.current.type
        window.stance=(mirror,ms)=>{
          game.mirror=mirror
          const now=game.release+game.current.duration-30
          game.swingAt=ms ? now-game.swing.impact : -Infinity
          view.draw(game,{x:0,y:0},now,defaults.camera)
          app.render()
          game.swingAt=-Infinity
          const {position,center,scale}=batter
          const anchor=mirror===1?center.x:1-center.x
          const shoes=ms?[132,335]:[126,335]
          return {y:position.y,z:position.z,edges:shoes.map(x=>-mirror*position.x-(x/512-anchor)*scale.x)}
        }
        window.sample=(focus,ty,progress,left,tx=0,straight=false,pending=false,type=fastball.name)=>{
          const pitch=game.current
          pitch.type=straight ? {...fastball,run:0,drop:0} : types.find(p=>p.name===type)
          pitch.ty=ty
          pitch.tx=tx
          pitch.left=game.left=left
          if(pending){
            game.flight={}
            game.contactAt=game.plate
          }
          view.draw(game,{x:0,y:0},game.release+pitch.duration*progress,focus?defaults.camera:0)
          if(pending) game.flight=undefined
          app.render()
          const screen=pitchScreen()
          if(!screen) return null
          const {center,radius}=screen
          const {y,u}=view.layout()
          const z=fielders[0].z
          const foot=new Vector3(0,moundHeight(0,z)+0.024,z)
          const footY=(1-project(foot).y)*innerHeight/2
          // The release sprite stands 390 of the 512 px in its cell.
          const top=foot.clone().add(new Vector3(0,3.2*focusCamera.pitcherScale*390/512,0))
          const topY=(1-project(top).y)*innerHeight/2
          const heightRatio=(footY-topY)/(2.6*u)
          const footRatio=0.5+(footY-y)/(2.6*u)
          return {heightRatio,footRatio,x:center.x*innerWidth/2,y:(1-center.y)*innerHeight/2-y,radius,u}
        }
      }
      setup()
    `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    loader: { '.png': 'dataurl' },
  })
  for (const [width, height] of [
    [390, 844],
    [900, 600],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('about:blank')
    await page.setContent('<style>canvas{position:absolute;inset:0}</style><canvas id="park"></canvas>')
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    await page.waitForFunction(() => !!window.sample)
    if (height > width) {
      for (const mirror of [1, -1]) {
        for (const contact of [false, true]) {
          const stance = await page.evaluate(([m, c]) => window.stance(m, c), [mirror, contact])
          expect(stance.y).toBeCloseTo(0)
          expect(Math.abs(stance.z)).toBeLessThan(0.9)
          expect(stance.edges[0]).toBeLessThan(1.53)
          expect(stance.edges[1]).toBeGreaterThan(0.39)
          await page.screenshot({
            path: capture(`stance-${mirror}-${contact ? 'contact' : 'ready'}.png`),
          })
        }
      }
      await page.evaluate(() => window.stance(1, false))
    }
    let originalGap
    for (const focus of [false, true]) {
      const sample = (...args) => page.evaluate((args) => window.sample(...args), [focus, ...args])
      const release = await sample(0, 0)
      if (focus) {
        expect(release.heightRatio).toBeCloseTo(0.35, 2)
        expect(release.footRatio).toBeCloseTo(0.35, 2)
        await page.screenshot({ path: capture(width + '-release.png') })
      }
      const opposite = await sample(0, 0, true)
      if (focus) await page.screenshot({ path: capture(width + '-left-release.png') })
      expect(opposite.x).toBeCloseTo(-release.x)
      const plate = await sample(1, 1)
      if (focus) {
        // A resolved swing must not clear the zone before the bat reaches the ball.
        await sample(-1.1, 0.96, false, 0.78)
        const border = {
          clip: {
            x: Math.floor(width / 2 - plate.u) - 3,
            y: Math.floor(height * 0.55),
            width: 6,
            height: 20,
          },
        }
        const before = await page.screenshot(border)
        await sample(-1.1, 0.96, false, 0.78, false, true)
        expect((await page.screenshot(border)).equals(before)).toBe(true)
        const edge = await sample(-1.1, 1, false, 0.78)
        const past = await sample(-1.1, 1.08, false, 0.78)
        expect(past.x).toBeGreaterThan(edge.x)
        expect(past.x).toBeLessThan(edge.u)
        expect(past.radius).toBeGreaterThan(edge.radius)
        expect(past.radius).toBeLessThan(1.12 * edge.radius)
        await page.screenshot({ path: capture(width + '-zone-crossing.png') })
        expect(await sample(-1.1, 1.1, false, 0.78)).toBeNull()
      }
      expect(plate.x).toBeCloseTo(0)
      if (focus) {
        expect(plate.radius / plate.u).toBeCloseTo(0.118, 3)
        await sample(0, 1)
        await page.screenshot({ path: capture(width + '-plate.png') })
      }
      expect(plate.y).toBeCloseTo(plate.u)
      const low = await sample(2.6 / 3, 0.5)
      await page.screenshot({ path: capture(width + '-' + (focus ? 'focus' : 'original') + '-low.png') })
      const high = await sample(-2.6 / 3, 0.5)
      await page.screenshot({
        path: capture(width + '-' + (focus ? 'focus' : 'original') + '-high.png'),
      })
      if (focus) {
        expect(release.radius * 2).toBeGreaterThan(7)
        expect(low.radius).toBeGreaterThan(release.radius)
        expect(plate.radius).toBeGreaterThan(low.radius)
        if (width === 1920) {
          expect(release.radius * 2).toBeCloseTo(13, 0)
          expect(low.radius * 2).toBeCloseTo(18, 0)
          expect(plate.radius * 2).toBeCloseTo(41, 0)
        }
      }
      if (!focus) originalGap = low.y - high.y
      else expect(low.y - high.y).toBeGreaterThan(originalGap * 1.4)
      if (focus) {
        expect(low.y - high.y).toBeGreaterThan(0.6 * low.u)
        for (const type of ['커브', '스플리터']) {
          const height = async (ty, t) => {
            const point = await sample(ty, t, false, 0, false, false, type)
            return point.y / point.u
          }
          const strike = 2.6 / 3
          const chase = 1.5
          const gap = async (t) =>
            ((await height(chase, t)) - (await height(strike, t))) / (chase - strike)
          expect(await height(chase, 0)).toBeCloseTo(release.y / release.u)
          expect(await gap(0.5)).toBeGreaterThan(0.55)
          expect(await gap(0.75)).toBeGreaterThan(0.7)
          expect(await height(strike, 1)).toBeCloseTo(strike)
          expect(await height(chase, 1)).toBeCloseTo(chase)
        }
        const leftLow = await sample(2.6 / 3, 0.5, true)
        expect(leftLow.x).toBeCloseTo(-low.x)
        const late = await sample(0, 0.75)
        expect(late.radius).toBeGreaterThan(low.radius)
        expect(plate.radius - late.radius).toBeGreaterThan(late.radius - release.radius)
        // With spin removed, neither axis should detour through the zone centre.
        for (const left of [false, true]) {
          const hand = left ? opposite : release
          const tx = left ? 0.8 : -0.8
          const end = await sample(1, 1, left, tx, true)
          expect(end.x).toBeCloseTo(tx * end.u)
          let previous = Math.abs(hand.x)
          for (const t of [0.25, 0.5, 0.75, 0.95]) {
            const point = await sample(1, t, left, tx, true)
            const fraction = (point.y - hand.y) / (end.y - hand.y)
            expect(point.x).toBeCloseTo(hand.x + fraction * (end.x - hand.x))
            const fastball = await sample(1, t, left, tx)
            expect(fastball.x * Math.sign(tx)).toBeGreaterThan(previous)
            previous = Math.abs(fastball.x)
          }
        }
      }
    }
  }
})
