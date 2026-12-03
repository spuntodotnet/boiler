import { createApp } from '@spunto/boiler'
import { api } from './api'
import { BoardPage } from './pages/BoardPage'
import { Layout } from './pages/Layout'

// A kanban board: the columns and cards are Server Components; adding, moving
// and deleting are server actions, from forms that work without JavaScript and
// from drag and drop when it is there.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

app.get('/', (c) =>
  c.render(<BoardPage />, {
    title: 'Kanban — server actions',
    description: 'A board built with Boiler: server actions, forms without JavaScript, drag and drop with it.',
  }),
)

app.notFound((c) => c.text('Not found', 404))

export default app
