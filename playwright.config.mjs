import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  outputDir: 'artifacts/playwright',
  timeout: 90000,
  workers: 1,
  use: {
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--mute-audio'] },
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'ui', testMatch: ['**/ui/*.mjs', '**/visual/lobby-check.mjs'] },
    { name: 'visual', testMatch: '**/visual/*.mjs', testIgnore: '**/lobby-check.mjs' },
  ],
})
