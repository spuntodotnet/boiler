import { BRAND_PRODUCT_BY_ID, productHref, type BrandProductId } from '@spunto/brand-kit'
import { Band, Cta, CtaBand, Faq, FeatureGrid, Hero, SectionHeading, Stats, Steps } from '@spunto/design-system/marketing'
import { Scene3D } from '@spunto/design-system/three'
import { NPM_URL, REPO_URL } from '../brand'
import { Code } from '../home/Code'
import { HOME_COPY } from '../home/copy'
import { FACT_LIST } from '../home/facts'
import type { Locale } from '../i18n'

// The home page, `/` in English and `/fr` in French, composed from the design system's landing-page kit
// (`@spunto/design-system/marketing`). Its layout, links and order change here, its words in ../home/copy.ts, its
// figures in ../home/facts.ts, each with its source
// (test/home.test.tsx checks that every figure it prints is one of them). A server component: what runs in the
// browser is the kit's own islands — the hero's 3D scene, the command's copy button — and nothing of this file.
// `*stars*` in a title: the words in the surface's accent.
//
// Left out: a comparison with another framework's figures, anything not in 0.x.

const appSnippet = `import { createApp } from '@spunto/boiler'

const app = createApp({ layout })

// A page: a route rendering an async Server Component
app.get('/articles/:slug', (c) =>
  c.render(<Article slug={c.req.param('slug')} />,
    { title: 'Article' }))

// The JSON API, in the same app
app.route('/api', api)

export default app`

const apiSnippet = `const api = new Hono().post('/articles/:slug/like',
  route({
    param: SlugParam,
    responses: { 200: Likes, 404: ApiError },
    summary: 'Like an article',
  }, async (c) => {
    const article = await articles.find(c.req.valid('param').slug)
    if (!article) return c.json({ error: 'not_found' }, 404)
    return c.json({ likes: await articles.like(article) }, 200)
    // c.json(…, 201) → a type error: 201 isn't declared
  }))

docs(api, { title: 'My API' }) // /api/openapi.json + its page`

// The files of « Three files », in the order of its steps.
const stepFiles = [
  `// vite.config.ts
import { defineConfig } from 'vite'
import boiler from '@spunto/boiler/vite'

export default defineConfig({ plugins: [boiler()] })`,
  `// src/app.tsx
const app = createApp({ layout })

app.get('/', (c) => c.render(<Home />, { title: 'Home' }))

export default app`,
  `// src/api.ts
const api = new Hono().post('/articles/:slug/like',
  route({ param: SlugParam, responses: { 200: Likes, 404: ApiError } },
    async (c) => c.json({ likes }, 200)))

docs(api, { title: 'My API' })`,
]

const commands = ['npm run dev', 'npm run build', 'npm start']

// The rest of the family, in the brand kit's words and colours: a card wears its product (`data-product`).
const family: BrandProductId[] = ['cloud', 'sandbox', 'lite', 'cms', 'desktop', 'ci', 'agents', 'traces', 'search', 'ds', 'foyer']

/** A heading on the left, a file on the right — the page's way of showing code. */
function WithCode({ title, lede, code, file }: { title: string; lede: string; code: string; file: string }) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
      <SectionHeading title={title} lede={lede} />
      <Code code={code} file={file} />
    </div>
  )
}

export function HomePage({ locale = 'en' }: { locale?: Locale }) {
  const t = HOME_COPY[locale]
  // the docs are in English only: said on the links that lead there from the French page
  const docs = { href: '/docs', hrefLang: locale === 'en' ? undefined : 'en' }
  return (
    <main>
      <Hero
        layout="split"
        surface="field"
        kicker={t.hero.kicker}
        title={t.hero.title}
        lede={t.hero.lede}
        command="npm i @spunto/boiler hono zod react react-dom"
        commandCaption={t.hero.caption}
        lang={locale}
        actions={
          <>
            <Cta href={docs.href} size="lg" render={(p) => <a {...p} hrefLang={docs.hrefLang} />}>
              {t.hero.start}
            </Cta>
            <Cta href={REPO_URL} variant="ghost" size="lg">
              {t.hero.github}
            </Cta>
          </>
        }
        visual={<Scene3D scene="blob" className="aspect-square w-full max-w-[560px] lg:ml-auto" />}
      />

      <Band surface="paper" id="one-app">
        <WithCode title={t.oneApp.title} lede={t.oneApp.lede} code={appSnippet} file="src/app.tsx" />
      </Band>

      <Band surface="field" id="how" backdrop="dots" backdropOrigin="top-right">
        <SectionHeading title={t.how.title} />
        <FeatureGrid
          className="mt-12"
          variant="numbered"
          items={t.how.steps.map((s, i) => ({ title: s.title, text: s.text, action: <Code code={stepFiles[i]!} /> }))}
        />
      </Band>

      <Band surface="tint" id="measured">
        <SectionHeading title={t.measured.title} />
        <Stats
          className="mt-12"
          items={FACT_LIST.map((f) => ({ value: <span className="whitespace-nowrap">{f.value[locale]}</span>, label: f.label[locale], source: f.source }))}
        />
      </Band>

      <Band surface="field" id="what">
        <SectionHeading title={t.what.title} />
        <FeatureGrid className="mt-12" variant="card" items={t.what.items} />
      </Band>

      <Band surface="paper" id="api">
        <WithCode title={t.api.title} lede={t.api.lede} code={apiSnippet} file="src/api.ts" />
      </Band>

      <Band surface="field" id="ship" backdrop="grid" backdropOrigin="bottom-left">
        <SectionHeading title={t.ship.title} />
        <Steps className="mt-12" numbering="padded" items={t.ship.steps.map((s, i) => ({ ...s, command: commands[i] }))} />
      </Band>

      <Band surface="paper" id="faq">
        <Faq title={t.faq.title} items={t.faq.items} openFirst />
      </Band>

      <Band surface="field" id="family">
        <SectionHeading title={t.family.title} lede={t.family.lede} />
        <ul className="mt-12 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {family.map((id) => {
            const p = BRAND_PRODUCT_BY_ID[id]
            return (
              <li key={id} className="flex">
                <a
                  href={productHref(id, locale, p.href.startsWith('/') ? p.href : '/')}
                  data-product={p.paint}
                  data-surface="field"
                  className="group flex min-h-52 w-full flex-col rounded-[calc(var(--radius)*2)] border border-surface-line bg-surface p-5 text-surface-foreground no-underline transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-surface-muted">{p[locale].kind}</span>
                    <span aria-hidden className="flex h-4 shrink-0 overflow-hidden rounded-[2px] border border-white/20">
                      <span className="w-4 bg-field" />
                      <span className="w-4 bg-signal" />
                    </span>
                  </span>
                  <span className="mt-7 font-display text-2xl leading-tight">{p.name}</span>
                  <span className="mt-2 flex-1 text-[15px] leading-snug text-surface-muted">{p[locale].promise}</span>
                  <span className="mt-4 text-[13px] font-semibold text-surface-accent">
                    {t.family.look} <span className="inline-block transition-transform group-hover:translate-x-0.5">→</span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </Band>

      <CtaBand
        id="start"
        title={t.start.title}
        lede={t.start.lede}
        actions={
          <>
            <Cta href={docs.href} size="lg" render={(p) => <a {...p} hrefLang={docs.hrefLang} />}>
              {t.start.start}
            </Cta>
            <Cta href={NPM_URL} variant="ghost" size="lg">
              {t.start.npm}
            </Cta>
          </>
        }
      />
    </main>
  )
}
