// The home page (/): an edition in the brand kit's vocabulary (`@spunto/brand-kit/home`), but ours. It changes
// here, without a release of the kit: the words (English and French; the site serves English), the order of the
// sections, the figures — written out, each with its source. The kit only provides the sections and how they are
// drawn (hero, command, steps, facts, pillars, faq…: `HomeSection`), the 3D modules (`scene`) and the `boiler` paint.
// The build passes it to the kit's `checkEdition` (vite.config.ts): both languages, sources, real modules.
//
// The figures were measured on the example app (examples/carnet): a figure that changes there changes here.
// Left out: a comparison with another framework's figures, anything not in 0.x. `*stars*`: the words in the
// signal's colour.

import type { HomeEdition } from '@spunto/brand-kit/home'

export const HOME: HomeEdition = {
  id: 'boiler-home',
  name: 'Chaudière',
  note: 'The home of boiler.spunto.net, copied from the brand kit’s edition « Chaudière » (boiler-2026-12-chaudiere) on 2026-12-04 and changed here since.',
  product: 'boiler',
  date: '2026-12-04',
  sections: [
    {
      id: 'hero',
      kind: 'hero',
      layout: 'split',
      theme: 'night',
      kicker: { en: 'Open source · MIT · on Hono and Vite', fr: 'Open source · MIT · sur Hono et Vite' },
      title: { en: 'React Server Components, *without Next.js*.', fr: 'Les React Server Components, *sans Next.js*.' },
      lede: {
        en: "One Hono app serves your JSON API and your pages. A page is a Hono route rendering an async Server Component that calls your services directly — no HTTP in between. React only goes to the browser for the components marked 'use client'.",
        fr: "Une seule app Hono sert votre API JSON et vos pages. Une page est une route Hono qui rend un Server Component async, lequel appelle vos services directement — sans HTTP entre les deux. React ne part au navigateur que pour les composants marqués 'use client'.",
      },
      command: 'npm i @spunto/boiler hono zod react react-dom',
      actions: [
        { label: { en: 'Get started', fr: 'Commencer' }, href: '/docs' },
        { label: { en: 'GitHub', fr: 'GitHub' }, href: 'https://github.com/spuntodotnet/boiler', variant: 'ghost' },
      ],
      scene: { module: 'blob' },
    },
    {
      id: 'one-app',
      kind: 'command',
      theme: 'paper',
      title: { en: 'Pages and API, *one Hono app*.', fr: 'Pages et API, *une seule app Hono*.' },
      lede: {
        en: 'Standard Hono objects, not a subclass: your middlewares, your routes, hono/client. A page reads its data by calling your code, on the server; c.render streams it into your layout, with its title and description.',
        fr: 'Des objets Hono standard, pas une sous-classe : vos middlewares, vos routes, hono/client. Une page lit ses données en appelant votre code, côté serveur ; c.render la diffuse dans votre layout, avec son titre et sa description.',
      },
      command: `import { createApp } from '@spunto/boiler'

const app = createApp({ layout })

// A page: a route rendering an async Server Component
app.get('/articles/:slug', (c) =>
  c.render(<Article slug={c.req.param('slug')} />,
    { title: 'Article' }))

// The JSON API, in the same app
app.route('/api', api)

export default app`,
      prompt: false,
      caption: { en: 'src/app.tsx', fr: 'src/app.tsx' },
    },
    {
      id: 'how',
      kind: 'steps',
      theme: 'night',
      title: { en: 'Three files. *An app.*', fr: 'Trois fichiers. *Une app.*' },
      items: [
        {
          title: { en: 'Install, add the plugin', fr: 'Installez, ajoutez le plugin' },
          text: {
            en: "Boiler is a Vite plugin on top of @vitejs/plugin-rsc, the Vite team's own React Server Components.",
            fr: 'Boiler est un plugin Vite au-dessus de @vitejs/plugin-rsc, les React Server Components de l’équipe de Vite elle-même.',
          },
          command: `// vite.config.ts
import { defineConfig } from 'vite'
import boiler from '@spunto/boiler/vite'

export default defineConfig({ plugins: [boiler()] })`,
        },
        {
          title: { en: 'Write a page', fr: 'Écrivez une page' },
          text: {
            en: 'A route, a Server Component, its title. Export the app: that is the server.',
            fr: 'Une route, un Server Component, son titre. Exportez l’app : c’est le serveur.',
          },
          command: `// src/app.tsx
const app = createApp({ layout })

app.get('/', (c) => c.render(<Home />, { title: 'Home' }))

export default app`,
        },
        {
          title: { en: 'Declare an API route', fr: 'Déclarez une route d’API' },
          text: {
            en: 'Its inputs validated by Zod, its responses declared by status code — and its documentation generated from them.',
            fr: 'Ses entrées validées par Zod, ses réponses déclarées par code HTTP — et sa documentation générée à partir d’elles.',
          },
          command: `// src/api.ts
const api = new Hono().post('/articles/:slug/like',
  route({ param: SlugParam, responses: { 200: Likes, 404: ApiError } },
    async (c) => c.json({ likes }, 200)))

docs(api, { title: 'My API' })`,
        },
      ],
    },
    {
      id: 'measured',
      kind: 'facts',
      theme: 'paper',
      title: { en: 'Measured on its example app, *Le Carnet*.', fr: 'Mesuré sur son app d’exemple, *Le Carnet*.' },
      facts: [
        {
          id: 'boiler-client-js',
          value: { en: '2.5 kB', fr: '2,5 Ko' },
          label: {
            en: "of client components' JavaScript on the page, gzipped — the rest is React DOM",
            fr: 'de JavaScript des composants client de la page, gzippé — le reste, c’est React DOM',
          },
          source: 'spuntodotnet/boiler examples/carnet, 2026-12-02 (Node 24, Vite 8.4, React 19.3); React DOM apart (~77 kB gzipped)',
        },
        {
          id: 'boiler-build',
          value: { en: '~2.5 s', fr: '~2,5 s' },
          label: {
            en: 'for a whole build: the RSC server, SSR and the client',
            fr: 'pour un build complet : le serveur RSC, le SSR et le client',
          },
          source: 'spuntodotnet/boiler examples/carnet, 2026-12-02 (Node 24, Vite 8.4, React 19.3); vite build',
        },
        {
          id: 'boiler-ttfb',
          value: { en: '15 ms', fr: '15 ms' },
          label: {
            en: "to the page's first byte — its slow section (1.5 s) streams in later, in the same response",
            fr: 'jusqu’au premier octet de la page — sa section lente (1,5 s) arrive ensuite en streaming, dans la même réponse',
          },
          source: 'spuntodotnet/boiler examples/carnet, 2026-12-02 (Node 24, Vite 8.4, React 19.3)',
        },
        {
          id: 'boiler-memory',
          value: { en: '~45 MB', fr: '~45 Mo' },
          label: { en: 'of memory for the production container', fr: 'de mémoire pour le conteneur de prod' },
          source: 'spuntodotnet/boiler examples/carnet, 2026-12-02 (Node 24, Vite 8.4, React 19.3); its Docker image',
        },
      ],
    },
    {
      id: 'what',
      kind: 'pillars',
      theme: 'night',
      title: { en: "What's *in the boiler*.", fr: 'Ce qu’il y a *dans la chaudière*.' },
      items: [
        {
          title: { en: 'Pages are Hono routes', fr: 'Les pages sont des routes Hono' },
          text: {
            en: 'c.render(<Page />, { title, description }) renders an async Server Component in your layout. It reads its data by calling your services: no fetch to your own API, no loader to declare.',
            fr: 'c.render(<Page />, { title, description }) rend un Server Component async dans votre layout. Il lit ses données en appelant vos services : aucun fetch vers votre propre API, aucun loader à déclarer.',
          },
        },
        {
          title: { en: 'An API validated by Zod', fr: 'Une API validée par Zod' },
          text: {
            en: "route({ param, query, json, responses }) validates every input. A response it doesn't declare — a status code that isn't there, data that doesn't match its schema — fails to compile.",
            fr: 'route({ param, query, json, responses }) valide chaque entrée. Une réponse qu’elle ne déclare pas — un code HTTP absent, des données non conformes à son schéma — ne compile pas.',
          },
        },
        {
          title: { en: 'OpenAPI 3.1, generated', fr: 'OpenAPI 3.1, généré' },
          text: {
            en: 'openapi() reads app.routes and your Zod schemas with their .meta({ id, description, example }); docs() serves /api/openapi.json and a documentation page. The document passes an independent validator.',
            fr: 'openapi() lit app.routes et vos schémas Zod avec leurs .meta({ id, description, example }) ; docs() sert /api/openapi.json et une page de documentation. Le document passe un validateur indépendant.',
          },
        },
        {
          title: { en: 'Typed end to end', fr: 'Typé de bout en bout' },
          text: {
            en: "The client is hono/client's hc: the same types from the route to the call, nothing generated.",
            fr: 'Le client, c’est hc de hono/client : les mêmes types de la route à l’appel, rien de généré.',
          },
        },
        {
          title: { en: 'Server actions', fr: 'Des server actions' },
          text: {
            en: "'use server' functions behind your forms, which work even without JavaScript. Your routes have nothing to declare.",
            fr: "Des fonctions 'use server' derrière vos formulaires, qui marchent même sans JavaScript. Vos routes n’ont rien à déclarer.",
          },
        },
        {
          title: { en: 'Vite 8', fr: 'Vite 8' },
          text: {
            en: 'Rolldown, Oxc, Lightning CSS: a build in seconds, and hot reload of server and client components without losing state.',
            fr: 'Rolldown, Oxc, Lightning CSS : un build en quelques secondes, et le rechargement à chaud des composants serveur et client sans perdre l’état.',
          },
        },
      ],
    },
    {
      id: 'api',
      kind: 'command',
      theme: 'paper',
      title: {
        en: "A response you didn't declare *doesn't compile*.",
        fr: 'Une réponse non déclarée *ne compile pas*.',
      },
      lede: {
        en: 'Each route says what it takes and what it answers, in Zod. The handler is checked against it; openapi() turns the same schemas into the document your clients read.',
        fr: 'Chaque route dit ce qu’elle prend et ce qu’elle répond, en Zod. Le handler est vérifié contre ; openapi() fait des mêmes schémas le document que lisent vos clients.',
      },
      command: `const api = new Hono().post('/articles/:slug/like',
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

docs(api, { title: 'My API' }) // /api/openapi.json + its page`,
      prompt: false,
      caption: { en: 'src/api.ts', fr: 'src/api.ts' },
    },
    {
      id: 'ship',
      kind: 'steps',
      theme: 'night',
      title: { en: 'Three commands, *to production*.', fr: 'Trois commandes, *jusqu’en prod*.' },
      items: [
        {
          title: { en: 'Develop', fr: 'Développez' },
          text: {
            en: "Vite's dev server, server and client components reloaded in place.",
            fr: 'Le serveur de dev de Vite, composants serveur et client rechargés sur place.',
          },
          command: 'npm run dev',
        },
        {
          title: { en: 'Build', fr: 'Construisez' },
          text: {
            en: 'vite build: the RSC server, SSR and the client, in one go.',
            fr: 'vite build : le serveur RSC, le SSR et le client, d’un coup.',
          },
          command: 'npm run build',
        },
        {
          title: { en: 'Serve', fr: 'Servez' },
          text: {
            en: 'boiler start: one Node server. Or put it in a Docker image.',
            fr: 'boiler start : un serveur Node. Ou mettez-le dans une image Docker.',
          },
          command: 'npm start',
        },
      ],
    },
    {
      id: 'faq',
      kind: 'faq',
      theme: 'paper',
      title: { en: 'Questions', fr: 'Questions' },
      items: [
        {
          q: { en: 'Why not Next.js?', fr: 'Pourquoi pas Next.js ?' },
          a: {
            en: 'If you already write your API in Hono, Boiler adds pages to that same app instead of putting a second framework next to it: one server, one router, your middlewares on both. Server Components come from @vitejs/plugin-rsc, built by Vite.',
            fr: 'Si vous écrivez déjà votre API en Hono, Boiler ajoute les pages à cette même app plutôt que de mettre un second framework à côté : un serveur, un routeur, vos middlewares sur les deux. Les Server Components viennent de @vitejs/plugin-rsc, construits par Vite.',
          },
        },
        {
          q: { en: 'Is it ready?', fr: 'Est-ce prêt ?' },
          a: {
            en: 'It is young: version 0.x. There are no nested layouts and no cache yet, and it targets Node only for now. The rest of this page is what works today.',
            fr: 'Il est jeune : version 0.x. Pas encore de layouts imbriqués ni de cache, et il ne cible que Node pour l’instant. Le reste de cette page, c’est ce qui marche aujourd’hui.',
          },
        },
        {
          q: { en: 'Does it need JavaScript in the browser?', fr: 'Faut-il du JavaScript dans le navigateur ?' },
          a: {
            en: "Only for your 'use client' components — and server actions keep forms working without it. On the example app, those components weigh 2.5 kB gzipped; React DOM comes on top.",
            fr: "Seulement pour vos composants 'use client' — et les server actions gardent les formulaires en état de marche sans lui. Sur l’app d’exemple, ces composants pèsent 2,5 Ko gzippés ; React DOM vient en plus.",
          },
        },
        {
          q: { en: 'Where does it run in production?', fr: 'Où tourne-t-il en prod ?' },
          a: {
            en: "vite build, then boiler start: a Node server, or the same in a Docker image — about 45 MB of memory for the example app's container.",
            fr: 'vite build, puis boiler start : un serveur Node, ou le même dans une image Docker — environ 45 Mo de mémoire pour le conteneur de l’app d’exemple.',
          },
        },
        {
          q: { en: 'What does it cost?', fr: 'Combien ça coûte ?' },
          a: {
            en: 'Nothing: it is open source under the MIT licence, on npm as @spunto/boiler.',
            fr: 'Rien : c’est de l’open source sous licence MIT, sur npm sous le nom @spunto/boiler.',
          },
        },
      ],
    },
    {
      id: 'family',
      kind: 'family',
      theme: 'night',
      title: { en: 'Same universe, *different tools*.', fr: 'Même univers, *outils différents*.' },
      lede: {
        en: "Spunto Boiler is the family's web framework. The rest of it, each in its own colours.",
        fr: 'Spunto Boiler est le framework web de la famille. Le reste, chacun dans ses couleurs.',
      },
      products: ['cloud', 'sandbox', 'lite', 'cms', 'desktop', 'ci', 'agents', 'traces', 'search', 'ds', 'foyer'],
    },
    {
      id: 'start',
      kind: 'cta',
      theme: 'signal',
      title: { en: 'One app. *Pages and API.*', fr: 'Une app. *Pages et API.*' },
      lede: {
        en: 'npm i @spunto/boiler, a plugin in vite.config.ts, then npm run dev.',
        fr: 'npm i @spunto/boiler, un plugin dans vite.config.ts, puis npm run dev.',
      },
      actions: [
        { label: { en: 'Get started', fr: 'Commencer' }, href: '/docs' },
        {
          label: { en: 'On npm', fr: 'Sur npm' },
          href: 'https://www.npmjs.com/package/@spunto/boiler',
          variant: 'ghost',
        },
      ],
    },
  ],
}
