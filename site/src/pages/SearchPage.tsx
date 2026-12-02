import { search } from '../docs'
import { DocsNav } from './DocPage'

// The search without JavaScript: the form of the docs posts here.
export function SearchPage({ query }: { query: string }) {
  const hits = query.trim().length >= 2 ? search(query, 20) : []
  return (
    <div className="docs">
      <DocsNav query={query} />
      <article className="prose">
        <p className="kicker">Search</p>
        <h1>{query ? `“${query}”` : 'Search the docs'}</h1>
        {query && !hits.length && <p>No page has all of these words.</p>}
        <ul className="results">
          {hits.map((hit) => (
            <li key={hit.href}>
              <a href={hit.href}>{hit.title}</a> <small>{hit.section}</small>
              <p>{hit.excerpt}</p>
            </li>
          ))}
        </ul>
      </article>
    </div>
  )
}
