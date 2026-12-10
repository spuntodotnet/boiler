// The Open Graph image of a page of the docs, drawn when it is first asked: the docs come from the CMS, so there is
// no build that knows their pages. The card of og.tsx, redrawn for satori (JSX → SVG, flexbox and inline styles
// only), in the design system's fonts, then rasterized by resvg; kept in memory, by what it shows.
import { SPUNTO_LOGO_TONES, spuntoLogoSvg } from '@spunto/design-system/brand'
import { Resvg } from '@resvg/resvg-js'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import satori from 'satori'
import { paint, SITE_URL } from '../brand'
import { OG_SIZE } from '../og'

export type OgCardText = { kicker: string; title: string; text: string; path: string }

const require = createRequire(import.meta.url)
const font = (file: string) => readFile(require.resolve(file))
let fonts: Promise<Parameters<typeof satori>[1]['fonts']> | undefined
const loadFonts = () =>
  (fonts ??= Promise.all([
    font('@fontsource/geist/files/geist-latin-400-normal.woff'),
    font('@fontsource/geist/files/geist-latin-600-normal.woff'),
    font('@fontsource/young-serif/files/young-serif-latin-400-normal.woff'),
    font('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff'),
  ]).then(([sans, sansBold, display, mono]) => [
    { name: 'Geist', data: sans!, weight: 400 as const },
    { name: 'Geist', data: sansBold!, weight: 600 as const },
    { name: 'Young Serif', data: display!, weight: 400 as const },
    { name: 'JetBrains Mono', data: mono!, weight: 400 as const },
  ]))

const logo = `data:image/svg+xml;base64,${Buffer.from(spuntoLogoSvg(SPUNTO_LOGO_TONES.boiler)).toString('base64')}`
// a grid of dots, fading away from the top right corner (satori doesn't repeat a background: an SVG pattern)
const dots = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="420"><defs><pattern id="p" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="1.1" fill="${paint.signal}"/></pattern><radialGradient id="g" cx="1" cy="0" r="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="m"><rect width="680" height="420" fill="url(#g)"/></mask></defs><rect width="680" height="420" fill="url(#p)" mask="url(#m)"/></svg>`,
).toString('base64')}`
const MUTED = 'rgba(255, 247, 240, 0.68)'
const LINE = 'rgba(255, 247, 240, 0.14)'

function Card({ kicker, title, text, path }: OgCardText) {
  return (
    <div style={{ ...OG_SIZE, display: 'flex', flexDirection: 'column', padding: '64px 72px', boxSizing: 'border-box', background: paint.field, color: '#fff7f0', fontFamily: 'Geist', position: 'relative' }}>
      {/* the design system's « dots-glow » backdrop: a warm glow at the top left, a grid of dots on the right */}
      <div style={{ position: 'absolute', top: 0, left: 0, ...OG_SIZE, display: 'flex', backgroundImage: `radial-gradient(circle at 10% 0%, ${paint.signal}55 0%, transparent 38%)` }} />
      <div style={{ position: 'absolute', top: 0, left: 0, ...OG_SIZE, display: 'flex', backgroundImage: `radial-gradient(circle at 80% 100%, ${paint.signal}26 0%, transparent 32%)` }} />
      <img src={dots} width={680} height={420} style={{ position: 'absolute', top: 0, right: 0 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <img src={logo} width={56} height={56} />
        <span style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.01em' }}>
          Spunto<span style={{ color: paint.signal, marginLeft: 9 }}>Boiler</span>
        </span>
      </div>
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: 20, textTransform: 'uppercase', letterSpacing: '0.2em', color: paint.signal }}>{kicker}</span>
        <span style={{ fontFamily: 'Young Serif', fontSize: title.length > 26 ? 72 : 92, lineHeight: 1.02, letterSpacing: '-0.025em', maxWidth: 1000 }}>{title}</span>
        <span style={{ fontSize: 26, lineHeight: 1.35, color: MUTED, maxWidth: 760 }}>{text}</span>
      </div>
      <div style={{ marginTop: 36, paddingTop: 24, borderTop: `1px solid ${LINE}`, display: 'flex', fontFamily: 'JetBrains Mono', fontSize: 20, color: MUTED }}>
        {new URL(SITE_URL).host + path}
      </div>
    </div>
  )
}

const cache = new Map<string, Promise<Uint8Array>>()

/** The card as a 1200×630 PNG. */
export function ogPng(card: OgCardText): Promise<Uint8Array> {
  const key = JSON.stringify(card)
  let png = cache.get(key)
  if (!png) {
    png = loadFonts().then(async (fonts) => {
      const svg = await satori(<Card {...card} />, { ...OG_SIZE, fonts })
      return new Resvg(svg, { fitTo: { mode: 'width', value: OG_SIZE.width } }).render().asPng()
    })
    // a failure is tried again on the next request
    png.catch(() => cache.delete(key))
    cache.set(key, png)
  }
  return png
}
