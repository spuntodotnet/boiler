// The pages: content/*.mdx, compiled by MDX at build time, and their text for the search.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { ComponentType } from 'react'

type Frontmatter = { title: string; description: string; order: number }
type MdxModule = { default: ComponentType; frontmatter: Frontmatter }

const modules = import.meta.glob<MdxModule>('../content/*.mdx', { eager: true })

export type Page = Frontmatter & { slug: string; href: string; Content: ComponentType }

export const pages: Page[] = Object.entries(modules)
  .map(([file, mod]) => {
    const slug = file.slice('../content/'.length, -'.mdx'.length)
    return { ...mod.frontmatter, slug, href: `/docs/${slug}`, Content: mod.default }
  })
  .sort((a, b) => a.order - b.order)

export const pageBySlug = new Map(pages.map((p) => [p.slug, p]))

export type SearchEntry = { title: string; href: string; description: string; text: string }

/** What the search reads: read from the sources when `/search.json` renders — at build time, for the export. */
export function searchIndex(): SearchEntry[] {
  return pages.map((p) => {
    const source = readFileSync(path.join(process.cwd(), 'content', `${p.slug}.mdx`), 'utf8')
    const text = source
      .replace(/^---\n[\s\S]*?\n---\n/, '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#*`|>[\]()-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    return { title: p.title, href: p.href, description: p.description, text }
  })
}
