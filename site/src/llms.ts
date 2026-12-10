// The docs as markdown, for llms.txt and llms-full.txt (https://llmstxt.org): the blocks of each page written back in
// the markdown they were imported from, its links at the site's address.
import type { DocBlock, DocPage, DocSnapshot, DocSpan } from '@spunto/boiler/docs'
import { SITE_URL } from './origin'
import { hrefOf } from './docs'

function inline(spans: DocSpan[] = [], docs: DocSnapshot): string {
  return spans
    .map((s) => {
      let t = s.code ? `\`${s.text}\`` : s.text
      if (s.bold) t = `**${t}**`
      if (s.italic) t = `*${t}*`
      if (s.strike) t = `~~${t}~~`
      const mentioned = s.mention ? docs.slugs.get(s.mention) : undefined
      const href = mentioned !== undefined ? SITE_URL + hrefOf({ slug: mentioned }) : s.link
      return href ? `[${t}](${href})` : t
    })
    .join('')
}

function block(b: DocBlock, docs: DocSnapshot, number: number): string {
  const pad = '  '.repeat(b.indent)
  switch (b.type) {
    case 'heading':
      // under the page's title (#): ## and ###
      return `${'#'.repeat(Math.max(2, Math.min(b.level ?? 2, 3)))} ${inline(b.text, docs)}`
    case 'code':
      return `${pad}\`\`\`${b.language ?? ''}\n${(b.code ?? '').replace(/^/gm, pad)}\n${pad}\`\`\``
    case 'bulleted':
      return `${pad}- ${inline(b.text, docs)}`
    case 'numbered':
      return `${pad}${number}. ${inline(b.text, docs)}`
    case 'todo':
      return `${pad}- [${b.checked ? 'x' : ' '}] ${inline(b.text, docs)}`
    case 'quote':
      return `> ${inline(b.text, docs)}`
    case 'divider':
      return '---'
    case 'table': {
      const rows = (b.rows ?? []).map((r) => `| ${r.map((c) => inline(c, docs).replaceAll('|', '\\|')).join(' | ')} |`)
      return b.headerRow && rows.length ? [rows[0], `|${'---|'.repeat(b.rows![0]!.length)}`, ...rows.slice(1)].join('\n') : rows.join('\n')
    }
    case 'bookmark':
    case 'embed':
      return b.url ? `[${b.title || b.url}](${b.url})` : ''
    default:
      return `${pad}${inline(b.text, docs)}`
  }
}

/** A page's body in markdown. */
export function markdownOf(page: DocPage, docs: DocSnapshot): string {
  const out: string[] = []
  let number = 0
  let previous: DocBlock | undefined
  for (const b of page.blocks) {
    number = b.type === 'numbered' ? (previous?.type === 'numbered' && previous.indent === b.indent ? number + 1 : 1) : number
    const list = (t?: string) => t === 'bulleted' || t === 'numbered' || t === 'todo'
    // the items of a list, and what is under them, without a blank line between them
    out.push((previous && (list(previous.type) || previous.indent > 0) && (list(b.type) || b.indent > 0) ? '\n' : '\n\n') + block(b, docs, number))
    previous = b
  }
  return out.join('').trim()
}
