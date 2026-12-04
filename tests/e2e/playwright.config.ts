import { defineConfig } from '@playwright/test'

// The builds of the fixture and of the examples, served by `boiler start`, and the static export of examples/docs
// (`npm run build` first). The fixture is built to `build/` (`vite build --outDir build`).
const start = (dir: string, port: number, outDir = '') => ({
  command: `node ${new URL('../../packages/boiler/dist/bin/boiler.js', import.meta.url).pathname} start ${outDir}`,
  cwd: new URL(dir, import.meta.url).pathname,
  env: { PORT: String(port) },
  url: `http://127.0.0.1:${port}/healthz`,
  reuseExistingServer: false,
})

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: { browserName: 'chromium' },
  webServer: [
    start('fixture/', 4310, 'build'),
    start('../../examples/carnet/', 4311),
    start('../../examples/store/', 4312),
    start('../../examples/dashboard/', 4313),
    start('../../examples/kanban/', 4314),
    // the static export of examples/docs (`vite build` writes dist/static), served as plain files
    {
      command: `node static-server.mjs ../../examples/docs/dist/static`,
      cwd: new URL('.', import.meta.url).pathname,
      env: { PORT: '4315' },
      url: 'http://127.0.0.1:4315/',
      reuseExistingServer: false,
    },
  ],
})
