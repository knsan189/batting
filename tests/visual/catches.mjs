import { build } from 'esbuild'
import { test } from '../browser.mjs'
import { screenshots } from '../paths.mjs'
import { expect } from '@playwright/test'

test.use({ viewport: { width: 1120, height: 840 } })
test('ball enters the glove on a fly, grounder and throw to first', async ({ page }) => {
  const bundle = await build({
    stdin: {
      contents: `
        import { DefaultLoadingManager, MathUtils } from 'three'
        import { fit, render, V, project } from './src/render/field'
        import { ball } from './src/render/ball'
        import { simulateFlight } from './src/game/flight'
        const park = document.querySelector('#park')
        fit(460,380,46,190)
        function launch(speed, angle, direction) {
          const a=angle*Math.PI/180, z=direction*Math.PI/180
          const velocity=new V(Math.sin(z)*Math.cos(a),Math.sin(a),-Math.cos(z)*Math.cos(a))
          return simulateFlight(new V(0,1,0),{velocity:velocity.multiplyScalar(speed)})
        }
        DefaultLoadingManager.onLoad=()=>{
          const fly=launch(33,38,0)
          const ground=launch(30,-3,-15)
          window.samples=[]
          for(const [flight,at] of [[fly,fly.play.time],[ground,ground.play.time],[ground,ground.play.relay.arrive]]){
            const {play,azimuth,dt,path}=flight
            for(const delta of [-0.08,-0.02,0.04,0.15]){
              const t=at+delta
              const index=Math.min(path.length-1,t/dt)
              const i=Math.floor(index)
              const pos=path[i].clone().lerp(path[Math.min(path.length-1,i+1)],index-i)
              const turn=play.relay?MathUtils.smoothstep(t,play.time,play.relay.release+0.3):0
              const trail=render(pos,1,azimuth+(-0.45-azimuth)*turn,play,t)
              const frame=document.createElement('canvas')
              frame.width=frame.height=280
              frame.getContext('2d').drawImage(park,-90,-50)
              document.body.append(frame)
              const pt=project(ball.position)
              const x=Math.round(140+230*pt.x), y=Math.round(140-190*pt.y)
              const pixel=(dx,dy)=>frame.getContext('2d').getImageData(x+dx,y+dy,1,1).data
              const inGlove = [[-10,0],[10,0],[0,-10],[0,10]].every(([dx,dy])=>{
                const [r,g,b]=pixel(dx,dy)
                return b>r && b>g
              })
              window.samples.push({visible:ball.visible,trail,inGlove,white:pixel(0,0)[0]>190})
            }
          }
        }`,
      resolveDir: process.cwd(),
    },
    loader: { '.png': 'dataurl' },
    bundle: true,
    write: false,
  })
  await page.setContent(
    '<style>body{margin:0;display:flex;flex-wrap:wrap}#park{display:none}</style><canvas id="park"></canvas>',
  )
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.waitForSelector('canvas:nth-child(13)', { timeout: 12000 })
  await page.screenshot({ path: screenshots('fielders')('contact.png') })
  const samples = await page.evaluate(() => window.samples)
  expect(samples).toHaveLength(12)
  for (const row of [0, 4, 8]) {
    expect(samples[row].visible).toBe(true)
    expect(samples[row + 2]).toMatchObject({ visible: true, white: true, inGlove: true, trail: 0 })
    expect(samples[row + 3]).toMatchObject({ visible: false, trail: 0 })
  }
})
