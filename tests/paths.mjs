import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const gameUrl = new URL('../dist/index.html', import.meta.url).href

export function screenshots(suite) {
  const dir = new URL('../artifacts/screenshots/' + suite + '/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  return (name) => fileURLToPath(new URL(name, dir))
}
