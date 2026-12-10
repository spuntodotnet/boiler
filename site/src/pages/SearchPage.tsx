import type { DocSnapshot } from '@spunto/boiler/docs'
import { search } from '../docs'
import { DocsFrame } from './DocPage'

// The search without JavaScript: the form of the docs posts here.
export function SearchPage({ docs, query }: { docs: DocSnapshot | null; query: string }) {
  const hits = docs && query.trim().length >= 2 ? search(docs, query, 20) : []
  return (
    <DocsFrame docs={docs} kicker="Search" title={query ? `“${query}”` : 'Search the docs'} query={query}>
      {query && !hits.length && <p>No page has all of these words.</p>}
      <ul className="results">
        {hits.map((hit) => (
          <li key={hit.href}>
            <a href={hit.href}>{hit.title}</a> <small>{hit.section}</small>
            <p>{hit.excerpt}</p>
          </li>
        ))}
      </ul>
    </DocsFrame>
  )
}
