// The figures of the home page, each with where it comes from, in both of its languages. The page
// (pages/HomePage.tsx) prints them from here, and test/home.test.tsx fails when a figure it shows isn't one of
// these, or one of these has no source.
//
// Measured on the example app (examples/carnet): a figure that changes there changes here.

import type { Locale } from '../i18n'

export type Fact = {
  id: string
  /** As printed: `~` for a rounded measure. */
  value: Record<Locale, string>
  label: Record<Locale, string>
  /** Where it was measured — the repository, the date, the versions. Printed under the figures. */
  source: string
}

const CARNET = 'spuntodotnet/boiler examples/carnet, 2026-12-02 (Node 24, Vite 8.4, React 19.3)'

export const FACTS = {
  clientJs: {
    id: 'boiler-client-js',
    value: { en: '2.5 kB', fr: '2,5 Ko' },
    label: {
      en: "of client components' JavaScript on the page, gzipped — the rest is React DOM",
      fr: 'de JavaScript des composants client de la page, gzippé — le reste, c’est React DOM',
    },
    source: `${CARNET}; React DOM apart (~77 kB gzipped)`,
  },
  build: {
    id: 'boiler-build',
    value: { en: '~2.5 s', fr: '~2,5 s' },
    label: {
      en: 'for a whole build: the RSC server, SSR and the client',
      fr: 'pour un build complet : le serveur RSC, le SSR et le client',
    },
    source: `${CARNET}; vite build`,
  },
  ttfb: {
    id: 'boiler-ttfb',
    value: { en: '15 ms', fr: '15 ms' },
    label: {
      en: "to the page's first byte — its slow section (1.5 s) streams in later, in the same response",
      fr: 'jusqu’au premier octet de la page — sa section lente (1,5 s) arrive ensuite en streaming, dans la même réponse',
    },
    source: CARNET,
  },
  memory: {
    id: 'boiler-memory',
    value: { en: '~45 MB', fr: '~45 Mo' },
    label: { en: 'of memory for the production container', fr: 'de mémoire pour le conteneur de prod' },
    source: `${CARNET}; its Docker image`,
  },
} satisfies Record<string, Fact>

export const FACT_LIST: Fact[] = Object.values(FACTS)
