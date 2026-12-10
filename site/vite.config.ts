import boiler from '@spunto/boiler/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { SITE_URL } from './src/origin.ts'

// The brand kit and the design system ship TypeScript source: the server
// builds compile them instead of leaving them to Node. The design system's
// classes are Tailwind's (src/styles.css lets it read them).
const sources = ['@spunto/brand-kit', '@spunto/design-system']

export default defineConfig({
  plugins: [
    tailwindcss(),
    // the site as static files too (dist/static), rendered at its public address: test/seo.test.ts reads them. The
    // docs are those of the snapshot (content/docs.json) unless the build has a key to the CMS (src/docs.ts); the
    // Open Graph renderer's native binding stays a dependency of the server, never bundled.
    boiler({ export: { origin: SITE_URL } }),
  ],
  ssr: { noExternal: sources },
  environments: {
    rsc: { resolve: { noExternal: sources } },
    ssr: { resolve: { noExternal: sources } },
  },
})
