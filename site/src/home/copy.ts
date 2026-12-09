// The words of the home page, in English (`/`) and French (`/fr`). The page (pages/HomePage.tsx) lays them out;
// the figures come from ./facts.ts. `*stars*` in a title: the words in the surface's accent. The code is the same
// in both languages: it is code.

import type { Locale } from '../i18n'
import { promise, promiseFr } from '../brand'
import { FACTS } from './facts'

type Item = { title: string; text: string }

export type HomeCopy = {
  /** The page's <title> and description. */
  title: string
  description: string
  hero: { kicker: string; title: string; lede: string; start: string; github: string; caption: string }
  oneApp: { title: string; lede: string }
  how: { title: string; steps: [Item, Item, Item] }
  measured: { title: string }
  what: { title: string; items: Item[] }
  api: { title: string; lede: string }
  ship: { title: string; steps: [Item, Item, Item] }
  faq: { title: string; items: { q: string; a: string }[] }
  family: { title: string; lede: string; look: string }
  start: { title: string; lede: string; start: string; npm: string }
}

const v = (l: Locale) => ({ js: FACTS.clientJs.value[l], memory: FACTS.memory.value[l].replace('~', '') })

export const HOME_COPY: Record<Locale, HomeCopy> = {
  en: {
    title: 'Spunto Boiler — React Server Components on Hono and Vite',
    description: promise,
    hero: {
      kicker: 'Open source · MIT · on Hono and Vite',
      title: 'React Server Components, *without Next.js*.',
      lede: "One Hono app serves your JSON API and your pages. A page is a Hono route rendering an async Server Component that calls your services directly — no HTTP in between. React only goes to the browser for the components marked 'use client'.",
      start: 'Get started',
      github: 'GitHub',
      caption: 'your machine',
    },
    oneApp: {
      title: 'Pages and API, *one Hono app*.',
      lede: 'Standard Hono objects, not a subclass: your middlewares, your routes, hono/client. A page reads its data by calling your code, on the server; c.render streams it into your layout, with its title and description.',
    },
    how: {
      title: 'Three files. *An app.*',
      steps: [
        { title: 'Install, add the plugin', text: "Boiler is a Vite plugin on top of @vitejs/plugin-rsc, the Vite team's own React Server Components." },
        { title: 'Write a page', text: 'A route, a Server Component, its title. Export the app: that is the server.' },
        { title: 'Declare an API route', text: 'Its inputs validated by Zod, its responses declared by status code — and its documentation generated from them.' },
      ],
    },
    measured: { title: 'Measured on its example app, *Le Carnet*.' },
    what: {
      title: "What's *in the boiler*.",
      items: [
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
        { title: 'Typed end to end', text: "The client is hono/client's hc: the same types from the route to the call, nothing generated." },
        { title: 'Server actions', text: "'use server' functions behind your forms, which work even without JavaScript. Your routes have nothing to declare." },
        { title: 'Vite 8', text: 'Rolldown, Oxc, Lightning CSS: a build in seconds, and hot reload of server and client components without losing state.' },
      ],
    },
    api: {
      title: "A response you didn't declare *doesn't compile*.",
      lede: 'Each route says what it takes and what it answers, in Zod. The handler is checked against it; openapi() turns the same schemas into the document your clients read.',
    },
    ship: {
      title: 'Three commands, *to production*.',
      steps: [
        { title: 'Develop', text: "Vite's dev server, server and client components reloaded in place." },
        { title: 'Build', text: 'vite build: the RSC server, SSR and the client, in one go.' },
        { title: 'Serve', text: 'boiler start: one Node server. Or put it in a Docker image.' },
      ],
    },
    faq: {
      title: 'Questions',
      items: [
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
          a: `Only for your 'use client' components — and server actions keep forms working without it. On the example app, those components weigh ${v('en').js} gzipped; React DOM comes on top.`,
        },
        {
          q: 'Where does it run in production?',
          a: `vite build, then boiler start: a Node server, or the same in a Docker image — about ${v('en').memory} of memory for the example app's container.`,
        },
        { q: 'What does it cost?', a: 'Nothing: it is open source under the MIT licence, on npm as @spunto/boiler.' },
      ],
    },
    family: {
      title: 'Same universe, *different tools*.',
      lede: "Spunto Boiler is the family's web framework. The rest of it, each in its own colours.",
      look: 'Have a look',
    },
    start: {
      title: 'One app. *Pages and API.*',
      lede: 'npm i @spunto/boiler, a plugin in vite.config.ts, then npm run dev.',
      start: 'Get started',
      npm: 'On npm',
    },
  },
  fr: {
    title: 'Spunto Boiler — les React Server Components sur Hono et Vite',
    description: promiseFr,
    hero: {
      kicker: 'Open source · MIT · sur Hono et Vite',
      title: 'Les React Server Components, *sans Next.js*.',
      lede: "Une seule app Hono sert votre API JSON et vos pages. Une page est une route Hono qui rend un Server Component async, lequel appelle vos services directement — sans HTTP entre les deux. React ne part au navigateur que pour les composants marqués 'use client'.",
      start: 'Commencer',
      github: 'GitHub',
      caption: 'votre machine',
    },
    oneApp: {
      title: 'Pages et API, *une seule app Hono*.',
      lede: 'Des objets Hono standard, pas une sous-classe : vos middlewares, vos routes, hono/client. Une page lit ses données en appelant votre code, côté serveur ; c.render la diffuse dans votre layout, avec son titre et sa description.',
    },
    how: {
      title: 'Trois fichiers. *Une app.*',
      steps: [
        { title: 'Installez, ajoutez le plugin', text: 'Boiler est un plugin Vite au-dessus de @vitejs/plugin-rsc, les React Server Components de l’équipe de Vite elle-même.' },
        { title: 'Écrivez une page', text: 'Une route, un Server Component, son titre. Exportez l’app : c’est le serveur.' },
        { title: 'Déclarez une route d’API', text: 'Ses entrées validées par Zod, ses réponses déclarées par code HTTP — et sa documentation générée à partir d’elles.' },
      ],
    },
    measured: { title: 'Mesuré sur son app d’exemple, *Le Carnet*.' },
    what: {
      title: 'Ce qu’il y a *dans la chaudière*.',
      items: [
        {
          title: 'Les pages sont des routes Hono',
          text: 'c.render(<Page />, { title, description }) rend un Server Component async dans votre layout. Il lit ses données en appelant vos services : aucun fetch vers votre propre API, aucun loader à déclarer.',
        },
        {
          title: 'Une API validée par Zod',
          text: 'route({ param, query, json, responses }) valide chaque entrée. Une réponse qu’elle ne déclare pas — un code HTTP absent, des données non conformes à son schéma — ne compile pas.',
        },
        {
          title: 'OpenAPI 3.1, généré',
          text: 'openapi() lit app.routes et vos schémas Zod avec leurs .meta({ id, description, example }) ; docs() sert /api/openapi.json et une page de documentation. Le document passe un validateur indépendant.',
        },
        { title: 'Typé de bout en bout', text: 'Le client, c’est hc de hono/client : les mêmes types de la route à l’appel, rien de généré.' },
        { title: 'Des server actions', text: "Des fonctions 'use server' derrière vos formulaires, qui marchent même sans JavaScript. Vos routes n’ont rien à déclarer." },
        { title: 'Vite 8', text: 'Rolldown, Oxc, Lightning CSS : un build en quelques secondes, et le rechargement à chaud des composants serveur et client sans perdre l’état.' },
      ],
    },
    api: {
      title: 'Une réponse non déclarée *ne compile pas*.',
      lede: 'Chaque route dit ce qu’elle prend et ce qu’elle répond, en Zod. Le handler est vérifié contre ; openapi() fait des mêmes schémas le document que lisent vos clients.',
    },
    ship: {
      title: 'Trois commandes, *jusqu’en prod*.',
      steps: [
        { title: 'Développez', text: 'Le serveur de dev de Vite, composants serveur et client rechargés sur place.' },
        { title: 'Construisez', text: 'vite build : le serveur RSC, le SSR et le client, d’un coup.' },
        { title: 'Servez', text: 'boiler start : un serveur Node. Ou mettez-le dans une image Docker.' },
      ],
    },
    faq: {
      title: 'Questions',
      items: [
        {
          q: 'Pourquoi pas Next.js ?',
          a: 'Si vous écrivez déjà votre API en Hono, Boiler ajoute les pages à cette même app plutôt que de mettre un second framework à côté : un serveur, un routeur, vos middlewares sur les deux. Les Server Components viennent de @vitejs/plugin-rsc, construits par Vite.',
        },
        {
          q: 'Est-ce prêt ?',
          a: 'Il est jeune : version 0.x. Pas encore de layouts imbriqués ni de cache, et il ne cible que Node pour l’instant. Le reste de cette page, c’est ce qui marche aujourd’hui.',
        },
        {
          q: 'Faut-il du JavaScript dans le navigateur ?',
          a: `Seulement pour vos composants 'use client' — et les server actions gardent les formulaires en état de marche sans lui. Sur l’app d’exemple, ces composants pèsent ${v('fr').js} gzippés ; React DOM vient en plus.`,
        },
        {
          q: 'Où tourne-t-il en prod ?',
          a: `vite build, puis boiler start : un serveur Node, ou le même dans une image Docker — environ ${v('fr').memory} de mémoire pour le conteneur de l’app d’exemple.`,
        },
        { q: 'Combien ça coûte ?', a: 'Rien : c’est de l’open source sous licence MIT, sur npm sous le nom @spunto/boiler.' },
      ],
    },
    family: {
      title: 'Même univers, *outils différents*.',
      lede: 'Spunto Boiler est le framework web de la famille. Le reste, chacun dans ses couleurs.',
      look: 'Voir',
    },
    start: {
      title: 'Une app. *Pages et API.*',
      lede: 'npm i @spunto/boiler, un plugin dans vite.config.ts, puis npm run dev.',
      start: 'Commencer',
      npm: 'Sur npm',
    },
  },
}
