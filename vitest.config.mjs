import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { include: ['tests/game/*.mjs'], testTimeout: 30000 } })
