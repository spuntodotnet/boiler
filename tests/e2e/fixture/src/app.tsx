// The app the e2e tests drive: fast and slow pages, a long page with an
// anchor, a JSON route, client components in the layout, and one used by a
// single page (/heavy).
import { createApp, type LayoutProps, Meta } from '@spunto/boiler'
import { ClientBoom, Counter, GoButton, Indicator } from './client'
import { Heavy } from './heavy'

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
          <a href="/data.json">JSON</a> <a href="/b" data-reload>B (reload)</a>{' '}
          <a href="/elsewhere/page">Elsewhere</a>
        </nav>
        <Indicator />
        <Counter />
        <GoButton href="/b" />
        {props.children}
      </body>
    </html>
  )
}

const app = createApp({ layout: Layout })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

app.get('/healthz', (c) => c.text('ok'))
app.get('/a', (c) => c.render(<h1>Page A</h1>, { title: 'A' }))
app.get('/b', (c) => c.render(<h1>Page B</h1>, { title: 'B' }))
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
app.get('/slow', (c) => c.render(<Slow />, { title: 'Slow' }))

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

export default app
