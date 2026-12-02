import { DocsNav } from './DocPage'

export function NotFoundPage() {
  return (
    <div className="docs">
      <DocsNav />
      <article className="prose">
        <p className="kicker">404</p>
        <h1>Nothing here</h1>
        <p>
          This page doesn’t exist. The <a href="/docs">docs</a> start here, and the search on the left finds the rest.
        </p>
      </article>
    </div>
  )
}
