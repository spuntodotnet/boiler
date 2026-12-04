import mdx from '@mdx-js/rollup'
import rehypeShiki from '@shikijs/rehype'
import boiler from '@spunto/boiler/vite'
import rehypeSlug from 'rehype-slug'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMdxFrontmatter from 'remark-mdx-frontmatter'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, runnerImport, type Plugin } from 'vite'

// The brand kit and the design system ship TypeScript source: the server
// builds compile them instead of leaving them to Node.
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

// The home (src/home.ts) passed to the kit's check (`checkEdition`: both languages, every figure sourced, real
// modules): an error stops the build (CI's too), the dev server shows it as a warning.
function homeCheck(): Plugin {
  let checked = false
  return {
    name: 'home-check',
    async buildStart() {
      // the build runs this hook once per environment: check once
      if (checked) return
      checked = true
      const { module } = await runnerImport<typeof import('./scripts/check-home')>('./scripts/check-home.ts', {
        root: import.meta.dirname,
        configFile: false,
        ssr: { noExternal: sources },
      })
      for (const i of module.issues) {
        const message = `src/home.ts${i.section ? ` (section ${i.section})` : ''}: ${i.message}`
        if (i.level === 'error' && this.meta.watchMode === false) this.error(message)
        else this.warn(message)
      }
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
    homeCheck(),
    boiler(),
  ],
  ssr: { noExternal: sources },
  environments: {
    rsc: { resolve: { noExternal: sources } },
    ssr: { resolve: { noExternal: sources } },
  },
})
