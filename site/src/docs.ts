// The docs: content/docs/*.mdx, compiled by MDX (highlighted on the server),
// and their source text for the search and llms.txt.
import type { ComponentType } from 'react'
import sources from 'virtual:docs-sources'
import { examplesMarkdown } from './examples'

type Frontmatter = { title: string; description: string; section: string; order: number }
type MdxModule = { default: ComponentType<{ components?: Record<string, unknown> }>; frontmatter: Frontmatter }

const modules = import.meta.glob<MdxModule>('../content/docs/**/*.mdx', { eager: true })

export type DocPage = Frontmatter & {
  slug: string
  href: string
  Content: MdxModule['default']
  /** the markdown, without its frontmatter */
  text: string
}

export const pages: DocPage[] = Object.entries(modules)
  .map(([path, mod]) => {
    const slug = path.slice(path.indexOf('/docs/') + '/docs/'.length, -'.mdx'.length)
    return {
      ...mod.frontmatter,
      slug,
      href: slug === 'index' ? '/docs' : `/docs/${slug}`,
      Content: mod.default,
      text: examplesMarkdown(sources[slug]!.replace(/^---\n[\s\S]*?\n---\n/, '').trim()),
    }
  })
  .sort((a, b) => a.order - b.order)

export const pageBySlug = new Map(pages.map((p) => [p.slug, p]))

/** The sections, in the order of their first page. */
export const sections = pages.reduce<{ title: string; pages: DocPage[] }[]>((acc, page) => {
  const section = acc.find((s) => s.title === page.section)
  if (section) section.pages.push(page)
  else acc.push({ title: page.section, pages: [page] })
  return acc
}, [])

export type SearchHit = { title: string; href: string; section: string; excerpt: string }

/** A small full-text search: title first, then headings, then the text. */
export function search(query: string, limit = 8): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const scored = pages.flatMap((page) => {
    const title = page.title.toLowerCase()
    const body = page.text.toLowerCase()
    const headings = (page.text.match(/^#{2,3} .+$/gm) ?? []).join('\n').toLowerCase()
    let score = 0
    for (const word of words) {
      if (!body.includes(word) && !title.includes(word)) return []
      score += (title.includes(word) ? 10 : 0) + (headings.includes(word) ? 4 : 0) + Math.min(body.split(word).length - 1, 5)
    }
    return [{ page, score }]
  })
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ page }) => ({ title: page.title, href: page.href, section: page.section, excerpt: excerpt(page.text, words[0]!) }))
}

function excerpt(text: string, word: string) {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*`|>[\]]/g, '')
    .replace(/\(([^)]*)\)/g, '')
    .replace(/\s+/g, ' ')
  const at = plain.toLowerCase().indexOf(word)
  if (at < 0) return plain.slice(0, 140)
  const start = Math.max(0, at - 50)
  return `${start ? '…' : ''}${plain.slice(start, at + 110).trim()}…`
}
