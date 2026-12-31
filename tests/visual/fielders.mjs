import { build } from 'esbuild'
import { chromium } from 'playwright'
import { screenshots } from '../paths.mjs'
import { fileURLToPath } from 'node:url'

const bundle = await build({
  stdin: {
    contents: `
    import * as T from 'three'
    import { addFielders } from './fielders'
    import pitcher from '../assets/pitcher.png'
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(34,1,0.02,500)
    const renderer = new T.WebGLRenderer({antialias:true})
    renderer.setSize(220,220)
    renderer.setClearColor(0x267154)
    const move = addFielders(scene,pitcher,3.2,()=>new T.Mesh())
    const actor = scene.children[6]
    const ball = new T.Mesh(new T.SphereGeometry(.07),new T.MeshBasicMaterial())
    scene.add(ball)
    T.DefaultLoadingManager.onLoad = () => {
      for(const x of [-14,14]){
        const angle = x/28
        const play = {fielder:6,x,y:x<0 ? 1.75 : 2.36,z:-96,time:4,out:true}
        for(const t of [1.38,1.5,1.62,3.5,3.8,4,4.24,4.8]){
          const dx = Math.sin(angle), dz = Math.cos(angle)
          camera.position.set(x-7*dx,play.y+1.4,-96+7*dz)
          move(camera.position,true,play,t,angle)
          const target=t<3 ? actor.position : play
          camera.position.set(target.x-7*dx,play.y+1.4,target.z+7*dz)
          camera.lookAt(target.x,1.65,target.z)
          ball.position.set(x,play.y,-96)
          ball.visible=t===4
          renderer.render(scene,camera)
          const frame=document.createElement('canvas')
          frame.width=frame.height=220
          frame.getContext('2d').drawImage(renderer.domElement,0,0)
          document.body.append(frame)
        }
      }
    }`,
    resolveDir: fileURLToPath(new URL('../../src/render/', import.meta.url)),
  },
  loader: { '.png': 'dataurl' },
  bundle: true,
  write: false,
})
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 880 } })
  page.on('pageerror', console.log)
  await page.setContent('<style>body{margin:0;display:flex;flex-wrap:wrap}</style>')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.waitForSelector('canvas:nth-child(16)', { timeout: 6000 })
  await page.screenshot({ path: screenshots('fielders')('motion.png') })
} finally {
  await browser.close()
}
