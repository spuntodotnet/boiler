import mdx from '@mdx-js/rollup'
import boiler from '@spunto/boiler/vite'
import { readdirSync } from 'node:fs'
import rehypeSlug from 'rehype-slug'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMdxFrontmatter from 'remark-mdx-frontmatter'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    { enforce: 'pre', ...mdx({ remarkPlugins: [remarkGfm, remarkFrontmatter, remarkMdxFrontmatter], rehypePlugins: [rehypeSlug] }) },
    boiler({
      // `vite build` also writes dist/static: the site as files. The links between pages lead the export to each of
      // them; `paths` names them all the same, so that a page no link reaches yet is still there. `origin`: the
      // address it is deployed at, which the sitemap reads from the request.
      export: {
        origin: 'https://docs.example.com',
        paths: () => readdirSync('content').map((file) => `/docs/${file.replace(/\.mdx$/, '')}`),
      },
    }),
  ],
})
