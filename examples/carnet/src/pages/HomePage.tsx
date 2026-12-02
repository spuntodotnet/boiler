import { Suspense } from 'react'
import { LikeButton } from '../components/LikeButton'
import { NewsletterForm } from '../components/NewsletterForm'
import { articles, newsletter, serverStats } from '../server/services'
import { formatDate } from './Layout'

export function HomePage() {
  return (
    <>
      <header className="hero">
        <p className="kicker">Hono · Zod · OpenAPI · React Server Components · Vite 8</p>
        <h1>Carnet</h1>
        <p className="lead">
          Pages are Hono routes, <code>c.render(&lt;Page /&gt;)</code>, rendering <code>async</code>{' '}
          server components. They read their data by calling the services directly; the JSON API
          serves the browser and the rest of the world.
        </p>
      </header>

      <section>
        <h2>Latest articles</h2>
        <ArticleList />
      </section>

      <section>
        <h2>
          The server, live <small>(a slow source, streamed)</small>
        </h2>
        <Suspense fallback={<div className="card muted">Loading the stats…</div>}>
          <ServerStats />
        </Suspense>
      </section>

      <section>
        <h2>Newsletter</h2>
        <NewsletterForm />
        <SubscriberCount />
      </section>
    </>
  )
}

// An async server component: it calls the service, not the API.
async function ArticleList() {
  const list = await articles.list()
  return (
    <ul className="articles">
      {list.map((a) => (
        <li key={a.slug} className="card">
          <time dateTime={a.date}>{formatDate(a.date)}</time>
          <h3>
            <a href={`/articles/${a.slug}`}>{a.title}</a>
          </h3>
          <p>{a.excerpt}</p>
          <LikeButton slug={a.slug} initialLikes={a.likes} />
        </li>
      ))}
    </ul>
  )
}

async function ServerStats() {
  const s = await serverStats()
  return (
    <dl className="card stats">
      <div><dt>Node</dt><dd>{s.node}</dd></div>
      <div><dt>Machine</dt><dd>{s.host}</dd></div>
      <div><dt>Up for</dt><dd>{s.uptime} min</dd></div>
      <div><dt>Rendered at</dt><dd>{s.renderedAt}</dd></div>
    </dl>
  )
}

async function SubscriberCount() {
  const count = await newsletter.count()
  return (
    <p className="muted">
      {count} subscriber{count === 1 ? '' : 's'} so far.
    </p>
  )
}
