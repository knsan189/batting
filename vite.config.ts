import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import sharp from 'sharp'

// Keep source PNGs editable. Preserve the pixel grid and alpha of every atlas.
function inlineArtwork(): Plugin {
  return {
    name: 'inline-artwork',
    apply: 'build',
    enforce: 'pre',
    async load(id) {
      if (!id.includes('/src/assets/') || !id.endsWith('.png')) return
      const image = sharp(id)
      const { width, height } = await image.metadata()
      if (
        /(?:batter(?:-mound)?|pitcher(?:-motion|-slots)?|fielding|fielder-run)\.png$/.test(id) &&
        (width !== 1536 || height !== 1024)
      ) {
        this.error(`Expected six 512px sprite cells in ${id}`)
      }
      const data = await image.webp({ lossless: true }).toBuffer()
      return `export default "data:image/webp;base64,${data.toString('base64')}"`
    },
  }
}

// Moves the bundled JS and CSS into index.html, so the build is one file that also opens over file://.
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      // Run after Vite has replaced its __VITE_PRELOAD__ placeholders in the chunk.
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') return this.error('index.html missing')
        let html = String(page.source)
        const inline = (pattern: RegExp, name: string, content: string) => {
          if (!pattern.test(html)) this.error(`Cannot inline ${name}`)
          html = html.replace(pattern, () => content)
          delete bundle[name]
        }
        for (const [name, file] of Object.entries(bundle)) {
          if (file.type === 'chunk') {
            // Keep string contents from closing the script element early.
            const code = file.code.replace(/<(?=\/script|!--)/gi, '\\x3C')
            inline(
              new RegExp(`<script[^>]*src="[^"]*${file.fileName}"[^>]*></script>`),
              name,
              '',
            )
            // Let the browser parse the loading screen before the embedded artwork.
            html = html.replace('</body>', () => `<script type="module">${code}</script></body>`)
          } else if (name.endsWith('.css')) {
            inline(
              new RegExp(`<link[^>]*href="[^"]*${name}"[^>]*>`),
              name,
              `<style>${file.source}</style>`,
            )
          }
        }
        page.source = html
        const rest = Object.keys(bundle).filter((name) => name !== 'index.html')
        if (rest.length) this.error(`Not inlined: ${rest.join(', ')}`)
      },
    },
  }
}

export default defineConfig({
  plugins: [inlineArtwork(), tailwindcss(), singleFile()],
  build: {
    assetsInlineLimit: () => true,
    chunkSizeWarningLimit: Infinity,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
