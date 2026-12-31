// The app the e2e tests drive: fast and slow pages, a streamed one, a long page with an
// anchor, a JSON route, a page that refreshes itself, client components in the
// layout, one used by a single page (/heavy), and server actions that read the
// session a middleware set (/notes, /private), and docs (/help, src/docs.ts).
import { createApp, type LayoutProps, Meta } from '@spunto/boiler'
import { Suspense } from 'react'
import { getCookie, setCookie } from 'hono/cookie'
import { failNote, rememberNote, writeAndLeave, writeNote } from './actions'
import { left, notes } from './notes'
import { ClientBoom, Counter, GoButton, HydratedButton, Indicator, LeaveButton, Panel, RefreshButton } from './client'
import { Heavy } from './heavy'
import { Loading } from '@spunto/boiler/loading'
import { docsRoutes } from '@spunto/boiler/docs'
import { docs } from './docs'

function Layout(props: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <Meta title={props.title} />
      </head>
      <body>
        <nav>
          <a href="/a">A</a> <a href="/b">B</a> <a href="/slow">Slow</a> <a href="/long#end">Long end</a>{' '}
          <a href="/data.json">JSON</a> <a href="/b" data-reload>B (reload)</a> <a href="/plain">Plain</a>{' '}
          <a href="/elsewhere/page">Elsewhere</a>
        </nav>
        <Indicator />
        <Counter />
        <GoButton href="/b" />
        {props.c.req.path.startsWith('/sk/') ? (
          <Loading fallback={<p id="skeleton">any page</p>} fallbacks={{ '/sk/list/*': <p id="skeleton">a list</p> }}>
            {props.children}
          </Loading>
        ) : (
          props.children
        )}
      </body>
    </html>
  )
}

export type FixtureEnv = { Variables: { user?: string } }

const app = createApp<FixtureEnv>({ layout: Layout })
// The session: a cookie, read by a middleware, as an app's auth would.
app.use(async (c, next) => {
  c.set('user', getCookie(c, 'user'))
  await next()
})
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

app.get('/healthz', (c) => c.text('ok'))
app.get('/a', (c) => c.render(<h1>Page A</h1>, { title: 'A' }))
app.get('/b', (c) => c.render(<h1>Page B</h1>, { title: 'B' }))
// A page of content sent without JavaScript (`js: false`): plain HTML, its links load for real.
app.get('/plain', (c) =>
  c.render(
    <>
      <h1>Page Plain</h1>
      <a id="plain-to-b" href="/b">
        To B
      </a>
    </>,
    { title: 'Plain', js: false },
  ),
)
app.get('/heavy', (c) =>
  c.render(
    <>
      <h1>Page Heavy</h1>
      <Heavy />
    </>,
    { title: 'Heavy' },
  ),
)

async function Slow() {
  await sleep(1500)
  return <h1>Page Slow</h1>
}
// Under <Loading>: `?ms` is how long the server takes to answer. A tall page, to leave from far down.
const Tall = (props: { title: string }) => (
  <>
    <h1>{props.title}</h1>
    <p>
      <a href="/sk/slow?ms=1200">Slower</a> <a href="/sk/list/1?ms=1200">List</a> <a href="/sk/quick">Quick</a>{' '}
      <a href="/sk/home?ms=1200&sort=price">Sort</a>
    </p>
    <div style={{ height: 3000 }} />
  </>
)
app.get('/sk/*', async (c) => {
  await sleep(Number(c.req.query('ms') ?? 0))
  const title = c.req.path.slice(4)
  return c.render(<Tall title={title} />, { title })
})
app.get('/slow', (c) => c.render(<Slow />, { title: 'Slow' }))

// The shell first, the slow part when it is ready: compressed, still streamed.
async function Later() {
  await sleep(1500)
  return <p id="later">Later</p>
}
app.get('/streamed', (c) =>
  c.render(
    <>
      <h1>Page Streamed</h1>
      <HydratedButton />
      <Suspense fallback={<p id="fallback">Loading</p>}>
        <Later />
      </Suspense>
    </>,
    { title: 'Streamed' },
  ),
)

// Counts its renders on the server; `?slow` takes 1.5 s.
let renders = 0
async function Fresh(props: { slow: boolean }) {
  if (props.slow) await sleep(1500)
  return (
    <>
      <h1>Page Fresh</h1>
      <p id="renders">{++renders}</p>
      <RefreshButton />
    </>
  )
}
app.get('/fresh', (c) => c.render(<Fresh slow={c.req.query('slow') !== undefined} />, { title: 'Fresh' }))

app.get('/long', (c) =>
  c.render(
    <>
      <h1>Page Long</h1>
      <div style={{ height: 3000 }} />
      <h2 id="end">The end</h2>
      <div style={{ height: 1000 }} />
    </>,
    { title: 'Long' },
  ),
)
app.get('/data.json', (c) => c.json({ ok: true }))
// A page and a panel that only the browser reads (`?panel=`); `?tab=` is the server's. Counts its renders.
let panelRenders = 0
app.get('/panel', (c) =>
  c.render(
    <>
      <h1>Page Panel</h1>
      <p id="panel-renders">{++panelRenders}</p>
      <p id="tab">tab {c.req.query('tab') ?? '1'}</p>
      <a href="/panel?tab=2">Tab 2</a>
      <Panel />
    </>,
    { title: 'Panel' },
  ),
)
app.get('/big.json', (c) => c.json({ items: Array.from({ length: 200 }, (_, i) => ({ id: i, name: `item ${i}` })) }))
// A route that sets a cookie and a header before it renders: a last visit, a preference.
app.get('/visited', (c) => {
  setCookie(c, 'visited', 'yes', { path: '/' })
  c.header('x-route', 'visited')
  return c.render(<h1>Page Visited</h1>, { title: 'Visited' })
})
// Another server's page (`boiler({ reload: ['/elsewhere'] })` in vite.config.ts).
app.get('/elsewhere/*', (c) => c.html('<!doctype html><h1>Elsewhere</h1>'))

async function Boom(): Promise<never> {
  throw new Error('boom: a real rendering error')
}
app.get('/boom', (c) => c.render(<Boom />, { title: 'Boom' }))
app.get('/boom-route', () => {
  throw new Error('boom: in a route handler')
})
app.get('/boom-client', (c) => c.render(<ClientBoom />, { title: 'Client boom' }))

function Notes() {
  return (
    <>
      <h1>Notes</h1>
      <p id="notes">
        {notes.count} by {notes.by}
      </p>
      <p id="left">{left.count}</p>
      <form action={writeNote}>
        <button id="write">Write</button>
      </form>
      <form action={failNote}>
        <button id="fail">Fail</button>
      </form>
      <form action={rememberNote}>
        <button id="remember">Remember</button>
      </form>
      <form action={writeAndLeave}>
        <button id="leave">Write and leave</button>
      </form>
      <LeaveButton leave={writeAndLeave} />
    </>
  )
}
app.get('/notes', (c) => c.render(<Notes />, { title: 'Notes' }))
// Visitors are sent away: an action posted here by one of them doesn't run.
app.get('/private', (c) => (c.var.user ? c.render(<Notes />, { title: 'Private' }) : c.redirect('/a')))

// Docs, as a CMS gives them (src/docs.ts).
app.route('/help', docsRoutes(docs, { title: 'Fixture' }))

export default app
