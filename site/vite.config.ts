import mdx from '@mdx-js/rollup'
import rehypeShiki from '@shikijs/rehype'
import boiler from '@spunto/boiler/vite'
import tailwindcss from '@tailwindcss/vite'
import rehypeSlug from 'rehype-slug'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMdxFrontmatter from 'remark-mdx-frontmatter'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { SITE_URL } from './src/origin.ts'

// The brand kit and the design system ship TypeScript source: the server
// builds compile them instead of leaving them to Node. The design system's
// classes are Tailwind's (src/styles.css lets it read them).
const sources = ['@spunto/brand-kit', '@spunto/design-system']

// The docs' markdown as text, for the search and llms.txt: `virtual:docs-sources`
// (a `?raw` import would go through MDX too).
function docsSources(): Plugin {
  const id = 'virtual:docs-sources'
  const dir = new URL('./content/docs/', import.meta.url)
  return {
    name: 'docs-sources',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(resolved) {
      if (resolved !== `\0${id}`) return
      // nested pages too: content/docs/examples/store.mdx is `examples/store`
      const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.mdx'))
      for (const f of files) this.addWatchFile(new URL(f, dir).pathname)
      const map = Object.fromEntries(files.map((f) => [f.slice(0, -4), readFileSync(new URL(f, dir), 'utf8')]))
      return `export default ${JSON.stringify(map)}`
    },
  }
}

export default defineConfig({
  plugins: [
    {
      enforce: 'pre',
      ...mdx({
        remarkPlugins: [remarkGfm, remarkFrontmatter, remarkMdxFrontmatter],
        // highlighted on the server: no highlighter is sent to the browser
        rehypePlugins: [rehypeSlug, [rehypeShiki, { theme: 'github-dark-default' }]],
      }),
    },
    docsSources(),
    tailwindcss(),
    // the site as static files too (dist/static), rendered at its public address: test/seo.test.ts reads them
    boiler({ export: { origin: SITE_URL } }),
  ],
  ssr: { noExternal: sources },
  environments: {
    rsc: { resolve: { noExternal: sources } },
    ssr: { resolve: { noExternal: sources } },
  },
})
