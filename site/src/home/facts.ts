// The figures of the home page, each with where it comes from. The page (pages/HomePage.tsx) prints them from
// here, and test/home.test.tsx fails when a figure it shows isn't one of these, or one of these has no source.
//
// Measured on the example app (examples/carnet): a figure that changes there changes here.

export type Fact = {
  id: string
  /** As printed: `~` for a rounded measure. */
  value: string
  label: string
  /** Where it was measured — the repository, the date, the versions. Printed under the figures. */
  source: string
}

const CARNET = 'spuntodotnet/boiler examples/carnet, 2026-12-02 (Node 24, Vite 8.4, React 19.3)'

export const FACTS = {
  clientJs: {
    id: 'boiler-client-js',
    value: '2.5 kB',
    label: "of client components' JavaScript on the page, gzipped — the rest is React DOM",
    source: `${CARNET}; React DOM apart (~77 kB gzipped)`,
  },
  build: {
    id: 'boiler-build',
    value: '~2.5 s',
    label: 'for a whole build: the RSC server, SSR and the client',
    source: `${CARNET}; vite build`,
  },
  ttfb: {
    id: 'boiler-ttfb',
    value: '15 ms',
    label: "to the page's first byte — its slow section (1.5 s) streams in later, in the same response",
    source: CARNET,
  },
  memory: {
    id: 'boiler-memory',
    value: '~45 MB',
    label: 'of memory for the production container',
    source: `${CARNET}; its Docker image`,
  },
} satisfies Record<string, Fact>

export const FACT_LIST: Fact[] = Object.values(FACTS)
