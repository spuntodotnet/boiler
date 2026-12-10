import { loadBuild } from '@spunto/boiler/server'
import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { SITE_URL } from '../src/origin'

// What search engines and shared links read on every public page, as the production build serves it AND as the
// static export wrote it (dist/static, rendered at SITE_URL): one <h1> and ordered headings in the HTML, the
// language, a title and a description, the canonical, hreflang, Open Graph and X with an image the build has,
// JSON-LD, the sitemap with the French home and its alternates, robots.txt, a real 404. Every absolute address is
// the production site's. Runs on the build: `npm run build` first, as CI does. The docs are those of the snapshot
// committed in content/docs.json, never the CMS's (src/docs.ts): the tests don't depend on it, nor on a key.
process.env.DOCS_SOURCE = 'snapshot'

const dist = path.resolve(import.meta.dirname, '../dist')
type Response = { status: number; text: string }
type Site = { name: string; get: (pathname: string) => Promise<Response>; file: (pathname: string) => Promise<Uint8Array | undefined> }

async function server(): Promise<Site> {
  const build = await loadBuild({ dist, compress: false })
  const get = async (pathname: string) => {
    const r = await build.fetch(new Request(`http://localhost${pathname}`))
    return { status: r.status, bytes: new Uint8Array(await r.arrayBuffer()) }
  }
  return {
    name: 'the build (boiler start)',
    get: async (p) => {
      const r = await get(p)
      return { status: r.status, text: new TextDecoder().decode(r.bytes) }
    },
    file: async (p) => {
      const r = await get(p)
      return r.status === 200 ? r.bytes : undefined
    },
  }
}

function staticExport(): Site {
  const root = path.join(dist, 'static')
  const read = async (name: string) => (existsSync(path.join(root, name)) && (await stat(path.join(root, name))).isFile() ? readFile(path.join(root, name)) : undefined)
  return {
    name: 'the static export',
    // as a static host does: the page's file, or the 404
    get: async (p) => {
      const page = (await read(`${p.replace(/\/$/, '/index')}.html`)) ?? (await read(p))
      return page ? { status: 200, text: page.toString() } : { status: 404, text: (await read('404.html'))!.toString() }
    },
    file: async (p) => (await read(p)) ?? undefined,
  }
}

const meta = (html: string, key: string) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1]
const head = (html: string) => html.slice(0, html.indexOf('</head>'))
const alternates = (html: string) =>
  Object.fromEntries([...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]))
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]!)['@graph'] as { '@type': string }[])

const sites: Site[] = []
let pages: string[] = []

beforeAll(async () => {
  if (!existsSync(path.join(dist, 'rsc/index.js'))) throw new Error('no build of the site: run `npm run build -w boiler-site` first')
  if (!existsSync(path.join(dist, 'static/index.html'))) throw new Error('no static export in the build (dist/static): see vite.config.ts')
  sites.push(await server(), staticExport())
  // the public pages: the sitemap's, and the search
  const sitemap = (await sites[0]!.get('/sitemap.xml')).text
  pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname)
}, 30_000)

describe.each([0, 1])('SEO', (i) => {
  const site = () => sites[i]!

  it(`the sitemap lists the pages, the French home with its alternates, at the public origin (${['build', 'export'][i]})`, async () => {
    const xml = (await site().get('/sitemap.xml')).text
    expect(pages).toEqual(expect.arrayContaining(['/', '/fr', '/docs', '/docs/quickstart']))
    for (const loc of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) expect(loc[1]).toMatch(new RegExp(`^${SITE_URL}/`))
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    for (const l of ['en', 'fr', 'x-default']) expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="${l}" href="${SITE_URL}${l === 'fr' ? '/fr' : '/'}"/>`)
    expect((await site().get('/robots.txt')).text).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`)
  })

  it(`a real 404, not indexed (${['build', 'export'][i]})`, async () => {
    const r = await site().get('/no-such-page')
    expect(r.status).toBe(404)
    expect(meta(r.text, 'robots')).toBe('noindex')
    expect(r.text).not.toContain('rel="canonical"')
  })

  it(`every public page: rendered, its head complete, at the public origin (${['build', 'export'][i]})`, async () => {
    for (const page of [...pages, '/search']) {
      const r = await site().get(page)
      const html = r.text
      const at = (what: string) => `${site().name} ${page}: ${what}`
      expect(r.status, at('status')).toBe(200)

      // the content is in the HTML (not in the RSC payload of its scripts), one <h1>, headings that don't skip a
      // level going down
      const body = html.replace(/<script\b[\s\S]*?<\/script>/g, '')
      const levels = [...body.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]))
      expect(levels.filter((l) => l === 1), at('one <h1>')).toHaveLength(1)
      expect(levels[0], at('the first heading is the <h1>')).toBe(1)
      levels.forEach((l, k) => k && expect(l - levels[k - 1]!, at(`h${levels[k - 1]} then h${l}`)).toBeLessThanOrEqual(1))

      // language, title, description
      const fr = page === '/fr'
      expect(html, at('lang')).toContain(`<html lang="${fr ? 'fr' : 'en'}"`)
      expect(html.match(/<title>([^<]+)<\/title>/)?.[1], at('title')).toBeTruthy()
      expect(meta(html, 'description'), at('description')).toBeTruthy()

      // the canonical, hreflang
      const search = page === '/search'
      expect(html, at('canonical')).toContain(`<link rel="canonical" href="${SITE_URL}${page}"/>`)
      expect(meta(html, 'robots'), at('robots')).toBe(search ? 'noindex' : undefined)
      const alt = alternates(html)
      if (page === '/' || fr) expect(alt, at('hreflang')).toEqual({ en: `${SITE_URL}/`, fr: `${SITE_URL}/fr`, 'x-default': `${SITE_URL}/` })
      else if (page.startsWith('/docs')) expect(alt, at('hreflang')).toEqual({ en: SITE_URL + page, 'x-default': SITE_URL + page })

      // Open Graph and X: an absolute image at the site, which the build has, 1200×630, under 300 KB
      const image = meta(html, 'og:image')
      expect(image, at('og:image')).toMatch(new RegExp(`^${SITE_URL}/.+\\.(png|jpe?g)$`))
      expect(image!.startsWith('https://'), at('og:image in https')).toBe(true)
      expect(meta(html, 'twitter:image'), at('twitter:image')).toBe(image)
      expect(meta(html, 'twitter:card'), at('twitter:card')).toBe('summary_large_image')
      expect([meta(html, 'og:image:width'), meta(html, 'og:image:height')], at('og:image size')).toEqual(['1200', '630'])
      expect(meta(html, 'og:image:alt'), at('og:image:alt')).toBeTruthy()
      expect(meta(html, 'og:url'), at('og:url')).toBe(SITE_URL + page)
      for (const key of ['og:title', 'og:description', 'og:type', 'og:site_name']) expect(meta(html, key), at(key)).toBeTruthy()
      const bytes = await site().file(new URL(image!).pathname)
      expect(bytes, at(`${image} in the build`)).toBeDefined()
      expect(bytes!.length, at(image!)).toBeLessThan(300 * 1024)
      const png = new DataView(bytes!.buffer, bytes!.byteOffset)
      if (image!.endsWith('.png')) expect([png.getUint32(16), png.getUint32(20)], at(`${image} is 1200×630`)).toEqual([1200, 630])

      // no address of the host it was asked of: every absolute one of the head at the public origin
      for (const m of head(html).matchAll(/(?:href|content)="(https?:\/\/[^"]+)"/g))
        if (!/^https:\/\/(github\.com|www\.npmjs\.com|spunto\.net)\//.test(m[1]!)) expect(m[1], at('an absolute address')).toMatch(new RegExp(`^${SITE_URL}/`))
      expect(head(html), at('no localhost')).not.toMatch(/localhost/)

      // JSON-LD: Spunto, Boiler as source code on the home, an article on a docs page
      const ld = jsonLd(html)
      const types = ld.map((n) => n['@type'])
      expect(types, at('JSON-LD')).toContain('Organization')
      if (page === '/' || fr) {
        const code = ld.find((n) => n['@type'] === 'SoftwareSourceCode') as Record<string, unknown> | undefined
        expect(code, at('SoftwareSourceCode')).toMatchObject({ codeRepository: 'https://github.com/spuntodotnet/boiler', license: 'https://opensource.org/licenses/MIT' })
      }
      if (page.startsWith('/docs')) expect(types, at('TechArticle')).toContain('TechArticle')

      // images: alt, width, height; links: an href
      for (const img of body.matchAll(/<img\b[^>]*>/g)) for (const a of ['alt=', 'width=', 'height=']) expect(img[0], at(`<img> ${a}`)).toContain(a)
      for (const a of body.matchAll(/<a\b[^>]*>/g)) expect(a[0], at('<a> without href')).toMatch(/\shref="/)
    }
  }, 120_000)
})
