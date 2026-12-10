import type { DocPage } from '@spunto/boiler/docs'
import { NPM_URL, promise, promiseFr, REPO_URL, SITE_URL } from './brand'
import { docs, hrefOf, pageAt, pagesOf } from './docs'
import { type Locale, LOCALES, localeOf, translationsOf } from './i18n'
import { OG_SIZE, ogImage } from './og'

// What a page tells search engines and the sites a link to it is shared on: its canonical address, its other
// language, its image, and what it is (JSON-LD) — the <head> the layout writes, and the sitemap. Every address is
// absolute at the production site (`SITE_URL`), never at the host a request came to: a page served on a worker, behind
// a proxy or rendered by the static export says the same thing. test/seo.test.ts reads it all on the build and on
// the static export.

export type PageKind = 'home' | 'doc' | 'search' | 'other'

/** What kind of page a path is: one of the site's, or anything else (a 404). `page`: the page of the docs it is. */
export function kindOf(path: string, page?: DocPage): PageKind {
  if (translationsOf(path)) return 'home'
  if (page) return 'doc'
  if (path === '/search') return 'search'
  return 'other'
}

const url = (path: string) => SITE_URL + path

/** The other versions of a page, for `hreflang`: both languages where the page has both, its own otherwise. */
export function alternatesOf(path: string, page?: DocPage): { hreflang: string; href: string }[] {
  const translations = translationsOf(path)
  if (translations)
    return [...LOCALES.map((l) => ({ hreflang: l, href: url(translations[l]) })), { hreflang: 'x-default', href: url(translations.en) }]
  // the docs: in English only for now — said, with the page as its own default
  if (kindOf(path, page) === 'doc') return [{ hreflang: 'en', href: url(path) }, { hreflang: 'x-default', href: url(path) }]
  return []
}

const ORGANIZATION = {
  '@type': 'Organization',
  '@id': 'https://spunto.net/#organization',
  name: 'Spunto',
  url: 'https://spunto.net',
  sameAs: ['https://github.com/spuntodotnet'],
}

const SOFTWARE_ID = `${SITE_URL}/#software`
const WEBSITE_ID = `${SITE_URL}/#website`

/** The page as structured data (schema.org, JSON-LD): Spunto, Boiler as source code, and a docs page as an article. */
function structuredData(path: string, locale: Locale, description: string | undefined, page?: DocPage) {
  const kind = kindOf(path, page)
  const graph: object[] = [ORGANIZATION]
  if (kind === 'home')
    graph.push(
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: 'Spunto Boiler',
        url: url('/'),
        inLanguage: LOCALES,
        publisher: { '@id': ORGANIZATION['@id'] },
      },
      {
        '@type': 'SoftwareSourceCode',
        '@id': SOFTWARE_ID,
        name: 'Spunto Boiler',
        description: locale === 'fr' ? promiseFr : promise,
        url: url('/'),
        codeRepository: REPO_URL,
        programmingLanguage: 'TypeScript',
        runtimePlatform: 'Node.js',
        license: 'https://opensource.org/licenses/MIT',
        sameAs: [NPM_URL],
        author: { '@id': ORGANIZATION['@id'] },
      },
    )
  if (page)
    graph.push({
      '@type': 'TechArticle',
      headline: page.title,
      description,
      url: url(path),
      inLanguage: 'en',
      image: url(ogImage(path, page).file),
      // when it was last published in the CMS
      ...(page.updatedAt && { dateModified: page.updatedAt }),
      isPartOf: { '@type': 'WebSite', '@id': WEBSITE_ID, name: 'Spunto Boiler', url: url('/') },
      about: { '@type': 'SoftwareSourceCode', '@id': SOFTWARE_ID, name: 'Spunto Boiler', codeRepository: REPO_URL },
      publisher: { '@id': ORGANIZATION['@id'] },
    })
  // `<` escaped: the JSON sits in a <script>
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')
}

/** The <head> of a page, past its title and description (`Meta`): canonical, hreflang, Open Graph, X, JSON-LD. */
export async function SeoHead({ path, description }: { path: string; description?: string }) {
  const page = pageAt(await docs.current(), path)
  const kind = kindOf(path, page)
  const locale = localeOf(path)
  const image = ogImage(path, page)
  return (
    <>
      {/* the search's results and a 404 aren't pages to index; the search page still has its address */}
      {kind === 'search' || kind === 'other' ? <meta name="robots" content="noindex" /> : null}
      {kind !== 'other' && <link rel="canonical" href={url(path)} />}
      {alternatesOf(path, page).map((a) => (
        <link key={a.hreflang} rel="alternate" hrefLang={a.hreflang} href={a.href} />
      ))}
      <meta property="og:site_name" content="Spunto Boiler" />
      <meta property="og:type" content={kind === 'doc' ? 'article' : 'website'} />
      <meta property="og:locale" content={locale === 'fr' ? 'fr_FR' : 'en_US'} />
      {kind !== 'other' && <meta property="og:url" content={url(path)} />}
      <meta property="og:image" content={url(image.file)} />
      <meta property="og:image:width" content={String(OG_SIZE.width)} />
      <meta property="og:image:height" content={String(OG_SIZE.height)} />
      <meta property="og:image:alt" content={image.alt} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:image" content={url(image.file)} />
      <meta name="twitter:image:alt" content={image.alt} />
      {kind !== 'other' && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(path, locale, description, page) }} />}
    </>
  )
}

/** /sitemap.xml: every page to index — the home's two languages with their alternates (`xhtml:link`), the docs. */
export async function sitemap() {
  const snapshot = await docs.current()
  const entry = (path: string, lastmod?: string | null) => {
    const alternates = translationsOf(path) ? alternatesOf(path) : []
    return [
      '  <url>',
      `    <loc>${url(path)}</loc>`,
      // a page of the docs: when it was last published
      ...(lastmod ? [`    <lastmod>${lastmod.slice(0, 10)}</lastmod>`] : []),
      ...alternates.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`),
      '  </url>',
    ].join('\n')
  }
  const entries = [entry('/'), entry('/fr'), ...(snapshot ? pagesOf(snapshot).map((p) => entry(hrefOf(p), p.updatedAt)) : [])]
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`
}
