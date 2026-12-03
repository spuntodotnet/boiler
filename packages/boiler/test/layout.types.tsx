// Type tests (`npm run typecheck`): the layout receives the request's context,
// typed by the app's Env.
import { createApp, type LayoutProps } from '../src'

type Env = { Variables: { user: string } }

function Layout({ c, children }: LayoutProps<Env>) {
  const user: string = c.get('user')
  // @ts-expect-error: not a variable of this Env
  c.get('nope')
  return (
    <html lang="en">
      <body>
        {user}
        {children}
      </body>
    </html>
  )
}
createApp<Env>({ layout: Layout })

// a layout written without an Env fits any app
const Plain = ({ c, children }: LayoutProps) => <body data-path={c.req.path}>{children}</body>
createApp<Env>({ layout: Plain })
createApp({ layout: Plain })
