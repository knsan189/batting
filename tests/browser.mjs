import { test as base, expect } from '@playwright/test'
export const test = base.extend({
  page: async ({ page }, use) => {
    await use(page)
    expect(await page.pageErrors()).toEqual([])
  },
})

export function controlClock(page) {
  return page.addInitScript(() => {
    Math.random = () => 0.5
    window.clock = 0
    performance.now = () => window.clock
  })
}
