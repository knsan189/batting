import { build as buildCss } from 'vite'
import { build } from 'esbuild'
import fs from 'node:fs'

const [styles, code] = await Promise.all([
  buildCss({
    logLevel: 'error',
    build: {
      write: false,
      rollupOptions: { input: 'src/ui/theme.css' },
    },
  }),
  build({
    entryPoints: ['main.ts'],
    loader: { '.png': 'dataurl' },
    bundle: true,
    write: false,
    minify: true,
    format: 'esm',
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
])
const js = code.outputFiles[0].text
const css = styles.output.find((f) => f.fileName.endsWith('.css')).source
const page = fs
  .readFileSync('index.html', 'utf8')
  .replace(
    /<link rel="stylesheet" href="(\.\/src\/ui\/[\w-]+\.css)"\s*\/?>/g,
    (_, path) =>
      '<style>' + (path.endsWith('theme.css') ? css : fs.readFileSync(path, 'utf8')) + '</style>',
  )
  .replace(
    '<script type="module" src="/main.ts"></script>',
    () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>',
  )
if (
  page.slice(0, page.indexOf('<body>')).includes('rel="stylesheet"') ||
  page.includes('src="/main.ts"') ||
  !js.includes('data:image/png')
)
  throw Error('Standalone asset missing')
fs.writeFileSync('play.html', page)
