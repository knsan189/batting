import { build } from 'esbuild'
import { chromium } from 'playwright'
import { screenshots } from '../paths.mjs'
const capture = screenshots('foul-walls')
const js = await build({
  stdin: {
    contents: `
import {render,V,fit} from './src/render/field'
fit(844,390,48.75,230.1)
window.show=(x,y,z)=> render(new V(x,y,z),1,Math.atan2(x,-z))
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  loader: { '.png': 'dataurl' },
})
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 844, height: 390 } })
  await p.setContent('<body style="margin:0"><canvas id="park"></canvas>')
  await p.addScriptTag({ content: js.outputFiles[0].text })
  for (const [name, x, y, z] of [
    ['first', 24, 1, -7],
    ['third', -37, 1.2, -21],
    ['back', 1, 1.5, 10],
    ['high', 23, 8, 0],
  ]) {
    await p.evaluate((v) => window.show(...v), [x, y, z])
    await p.screenshot({ path: capture(name + '.png') })
  }
} finally {
  await b.close()
}
