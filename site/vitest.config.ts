import { defineConfig } from 'vitest/config'

// The site's tests: not vite.config.ts (Boiler's plugin builds an app, MDX…), only what they need. The design
// system and the brand kit ship TypeScript source: compiled, not left to Node.
export default defineConfig({
  test: { include: ['test/**/*.test.{ts,tsx}'], server: { deps: { inline: [/@spunto\//] } } },
})
