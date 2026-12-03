import { createApp } from '@spunto/boiler'
import { api } from './api'
import { DashboardPage } from './pages/DashboardPage'
import { Layout } from './pages/Layout'
import { Range } from './warehouse'

// A dashboard: four panels, each fed by a slow query, streamed as each one
// answers. The charts are SVG drawn on the server; the browser gets the live
// tile's code and nothing else.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

app.get('/', (c) => {
  const range = Range.catch('30d').parse(c.req.query('range'))
  return c.render(<DashboardPage range={range} />, {
    title: `Pulse — the last ${range}`,
    description: 'A dashboard built with Boiler: streamed panels, charts drawn on the server.',
  })
})

app.notFound((c) => c.text('Not found', 404))

export default app
