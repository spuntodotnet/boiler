import { createApp } from '@spunto/boiler'
import { api } from './api'
import { Home } from './Home'
import { Layout } from './Layout'

// The whole app: a plain Hono app whose `c.render` renders pages as Server Components.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

app.get('/', (c) => c.render(<Home />, { title: 'boiler-app', description: 'Hello from Boiler' }))

app.notFound((c) =>
  c.render(
    <>
      <h1>Page not found</h1>
      <p>
        <a href="/">Home</a>
      </p>
    </>,
    { title: 'Page not found', status: 404 },
  ),
)

export default app
