import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadBuild } from '../src/server'

// A build as `vite build` leaves it: the server entry (its `assets` prefix) and the client files.
function fakeBuild(assets?: string) {
  const dist = mkdtempSync(path.join(tmpdir(), 'boiler-build-'))
  mkdirSync(path.join(dist, 'rsc'))
  mkdirSync(path.join(dist, 'client', 'assets'), { recursive: true })
  const prefix = assets ? `, assets: ${JSON.stringify(assets)}` : ''
  writeFileSync(path.join(dist, 'rsc', 'index.js'), `export default { fetch: (req, env) => new Response('page ' + JSON.stringify(env ?? null))${prefix} }`)
  writeFileSync(path.join(dist, 'client', 'assets', 'index-abc123.css'), 'body{}')
  writeFileSync(path.join(dist, 'client', 'robots.txt'), 'User-agent: *')
  return dist
}

describe('loadBuild', () => {
  it('keeps fingerprinted files a year, not the others, and hands the rest to the app with env', async () => {
    const build = await loadBuild({ dist: fakeBuild('/assets/') })
    const css = await build.fetch(new Request('http://x/assets/index-abc123.css'))
    expect(css.status).toBe(200)
    expect(css.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    const robots = await build.fetch(new Request('http://x/robots.txt'))
    expect(robots.status).toBe(200)
    expect(robots.headers.get('cache-control')).toBeNull()
    const page = await build.fetch(new Request('http://x/'), { user: 'ada' })
    expect(await page.text()).toBe('page {"user":"ada"}')
    expect(page.headers.get('cache-control')).toBeNull()
  })

  it('a build from before 0.6 (no assets prefix) is served without a long cache', async () => {
    const build = await loadBuild({ dist: fakeBuild() })
    const css = await build.fetch(new Request('http://x/assets/index-abc123.css'))
    expect(css.status).toBe(200)
    expect(css.headers.get('cache-control')).toBeNull()
  })
})
