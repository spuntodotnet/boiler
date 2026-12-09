import { BRAND_PRODUCT_BY_ID, productHref, type BrandProductId } from '@spunto/brand-kit'
import { Band, Cta, CtaBand, Faq, FeatureGrid, Hero, SectionHeading, Stats, Steps } from '@spunto/design-system/marketing'
import { Scene3D } from '@spunto/design-system/three'
import type { ReactNode } from 'react'
import { NPM_URL, REPO_URL } from '../brand'
import { Code } from '../home/Code'
import { FACT_LIST, FACTS } from '../home/facts'

// The home page (/), composed from the design system's landing-page kit (`@spunto/design-system/marketing`).
// Its words, links and order change here; its figures in ../home/facts.ts, each with its source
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

const steps = [
  {
    title: 'Install, add the plugin',
    text: "Boiler is a Vite plugin on top of @vitejs/plugin-rsc, the Vite team's own React Server Components.",
    code: `// vite.config.ts
import { defineConfig } from 'vite'
import boiler from '@spunto/boiler/vite'

export default defineConfig({ plugins: [boiler()] })`,
  },
  {
    title: 'Write a page',
    text: 'A route, a Server Component, its title. Export the app: that is the server.',
    code: `// src/app.tsx
const app = createApp({ layout })

app.get('/', (c) => c.render(<Home />, { title: 'Home' }))

export default app`,
  },
  {
    title: 'Declare an API route',
    text: 'Its inputs validated by Zod, its responses declared by status code — and its documentation generated from them.',
    code: `// src/api.ts
const api = new Hono().post('/articles/:slug/like',
  route({ param: SlugParam, responses: { 200: Likes, 404: ApiError } },
    async (c) => c.json({ likes }, 200)))

docs(api, { title: 'My API' })`,
  },
]

const pillars = [
  {
    title: 'Pages are Hono routes',
    text: 'c.render(<Page />, { title, description }) renders an async Server Component in your layout. It reads its data by calling your services: no fetch to your own API, no loader to declare.',
  },
  {
    title: 'An API validated by Zod',
    text: "route({ param, query, json, responses }) validates every input. A response it doesn't declare — a status code that isn't there, data that doesn't match its schema — fails to compile.",
  },
  {
    title: 'OpenAPI 3.1, generated',
    text: 'openapi() reads app.routes and your Zod schemas with their .meta({ id, description, example }); docs() serves /api/openapi.json and a documentation page. The document passes an independent validator.',
  },
  {
    title: 'Typed end to end',
    text: "The client is hono/client's hc: the same types from the route to the call, nothing generated.",
  },
  {
    title: 'Server actions',
    text: "'use server' functions behind your forms, which work even without JavaScript. Your routes have nothing to declare.",
  },
  {
    title: 'Vite 8',
    text: 'Rolldown, Oxc, Lightning CSS: a build in seconds, and hot reload of server and client components without losing state.',
  },
]

const faq: { q: string; a: ReactNode }[] = [
  {
    q: 'Why not Next.js?',
    a: 'If you already write your API in Hono, Boiler adds pages to that same app instead of putting a second framework next to it: one server, one router, your middlewares on both. Server Components come from @vitejs/plugin-rsc, built by Vite.',
  },
  {
    q: 'Is it ready?',
    a: 'It is young: version 0.x. There are no nested layouts and no cache yet, and it targets Node only for now. The rest of this page is what works today.',
  },
  {
    q: 'Does it need JavaScript in the browser?',
    a: `Only for your 'use client' components — and server actions keep forms working without it. On the example app, those components weigh ${FACTS.clientJs.value} gzipped; React DOM comes on top.`,
  },
  {
    q: 'Where does it run in production?',
    a: `vite build, then boiler start: a Node server, or the same in a Docker image — about ${FACTS.memory.value.replace('~', '')} of memory for the example app's container.`,
  },
  {
    q: 'What does it cost?',
    a: 'Nothing: it is open source under the MIT licence, on npm as @spunto/boiler.',
  },
]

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

export function HomePage() {
  return (
    <main>
      <Hero
        layout="split"
        surface="field"
        kicker="Open source · MIT · on Hono and Vite"
        title="React Server Components, *without Next.js*."
        lede="One Hono app serves your JSON API and your pages. A page is a Hono route rendering an async Server Component that calls your services directly — no HTTP in between. React only goes to the browser for the components marked 'use client'."
        command="npm i @spunto/boiler hono zod react react-dom"
        actions={
          <>
            <Cta href="/docs" size="lg">
              Get started
            </Cta>
            <Cta href={REPO_URL} variant="ghost" size="lg">
              GitHub
            </Cta>
          </>
        }
        visual={<Scene3D scene="blob" className="aspect-square w-full max-w-[560px] lg:ml-auto" />}
      />

      <Band surface="paper" id="one-app">
        <WithCode
          title="Pages and API, *one Hono app*."
          lede="Standard Hono objects, not a subclass: your middlewares, your routes, hono/client. A page reads its data by calling your code, on the server; c.render streams it into your layout, with its title and description."
          code={appSnippet}
          file="src/app.tsx"
        />
      </Band>

      <Band surface="field" id="how" backdrop="dots" backdropOrigin="top-right">
        <SectionHeading title="Three files. *An app.*" />
        <FeatureGrid
          className="mt-12"
          variant="numbered"
          items={steps.map((s) => ({ title: s.title, text: s.text, action: <Code code={s.code} /> }))}
        />
      </Band>

      <Band surface="tint" id="measured">
        <SectionHeading title="Measured on its example app, *Le Carnet*." />
        <Stats className="mt-12" items={FACT_LIST.map((f) => ({ value: <span className="whitespace-nowrap">{f.value}</span>, label: f.label, source: f.source }))} />
      </Band>

      <Band surface="field" id="what">
        <SectionHeading title="What's *in the boiler*." />
        <FeatureGrid className="mt-12" variant="card" items={pillars} />
      </Band>

      <Band surface="paper" id="api">
        <WithCode
          title="A response you didn't declare *doesn't compile*."
          lede="Each route says what it takes and what it answers, in Zod. The handler is checked against it; openapi() turns the same schemas into the document your clients read."
          code={apiSnippet}
          file="src/api.ts"
        />
      </Band>

      <Band surface="field" id="ship" backdrop="grid" backdropOrigin="bottom-left">
        <SectionHeading title="Three commands, *to production*." />
        <Steps
          className="mt-12"
          items={[
            { title: 'Develop', text: "Vite's dev server, server and client components reloaded in place.", command: 'npm run dev' },
            { title: 'Build', text: 'vite build: the RSC server, SSR and the client, in one go.', command: 'npm run build' },
            { title: 'Serve', text: 'boiler start: one Node server. Or put it in a Docker image.', command: 'npm start' },
          ]}
        />
      </Band>

      <Band surface="paper" id="faq">
        <Faq title="Questions" items={faq} openFirst />
      </Band>

      <Band surface="field" id="family">
        <SectionHeading
          title="Same universe, *different tools*."
          lede="Spunto Boiler is the family's web framework. The rest of it, each in its own colours."
        />
        <ul className="mt-12 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {family.map((id) => {
            const p = BRAND_PRODUCT_BY_ID[id]
            return (
              <li key={id} className="flex">
                <a
                  href={productHref(id, 'en', p.href.startsWith('/') ? p.href : '/')}
                  data-product={p.paint}
                  data-surface="field"
                  className="group flex min-h-52 w-full flex-col rounded-[calc(var(--radius)*2)] border border-surface-line bg-surface p-5 text-surface-foreground no-underline transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-surface-muted">{p.en.kind}</span>
                    <span aria-hidden className="flex h-4 shrink-0 overflow-hidden rounded-[2px] border border-white/20">
                      <span className="w-4 bg-field" />
                      <span className="w-4 bg-signal" />
                    </span>
                  </span>
                  <span className="mt-7 font-display text-2xl leading-tight">{p.name}</span>
                  <span className="mt-2 flex-1 text-[15px] leading-snug text-surface-muted">{p.en.promise}</span>
                  <span className="mt-4 text-[13px] font-semibold text-surface-accent">
                    Have a look <span className="inline-block transition-transform group-hover:translate-x-0.5">→</span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </Band>

      <CtaBand
        id="start"
        title="One app. *Pages and API.*"
        lede="npm i @spunto/boiler, a plugin in vite.config.ts, then npm run dev."
        actions={
          <>
            <Cta href="/docs" size="lg">
              Get started
            </Cta>
            <Cta href={NPM_URL} variant="ghost" size="lg">
              On npm
            </Cta>
          </>
        }
      />
    </main>
  )
}
