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
      import { pitchScreen } from './src/render/field'
      import { focusCamera } from './src/render/cameras'
      import { moundHeight } from './src/render/mound'
      import { fielders } from './src/game/fielding'
      import { Vector3 } from 'three'
      import { project } from './src/render/field'
      import { defaults } from './src/game/practice'
      import { Session } from './src/game/session'
      async function setup(){
        const app=new Application()
        await app.init({backgroundAlpha:0,autoStart:false})
        document.body.append(app.canvas)
        const view=createView(app)
        const game=new Session()
        game.start(0,{...defaults,picks:[0],zones:[4],balls:0,hand:1})
        window.sample=(focus,ty,progress,left)=>{
          const pitch=game.current
          pitch.ty=ty
          pitch.tx=0
          pitch.left=game.left=left
          view.draw(game,{x:0,y:0},game.release+pitch.duration*progress,focus?defaults.camera:0)
          app.render()
          const {center,radius}=pitchScreen()
          const {y,u}=view.layout()
          const z=fielders[0].z
          const foot=new Vector3(0,moundHeight(0,z)+0.024,z)
          const footY=(1-project(foot).y)*innerHeight/2
          // The release sprite spans rows 56 to 476 of its 512 px cell.
          const top=foot.clone().add(new Vector3(0,3.2*focusCamera.pitcherScale*420/512,0))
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
    let originalGap
    for (const focus of [false, true]) {
      const sample = (ty, progress, left = false) =>
        page.evaluate((args) => window.sample(...args), [focus, ty, progress, left])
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
      expect(plate.x).toBeCloseTo(0)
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
          expect(low.radius * 2).toBeCloseTo(20, 0)
          expect(plate.radius * 2).toBeCloseTo(53, 0)
        }
      }
      if (!focus) originalGap = low.y - high.y
      else expect(low.y - high.y).toBeGreaterThan(originalGap * 1.4)
      if (focus) expect(low.y - high.y).toBeGreaterThan(width === 390 ? 35 : 45)
    }
  }
})
