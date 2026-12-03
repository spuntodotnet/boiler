import '../styles.css' // CSS imported by a server component is injected by itself
import { type LayoutProps, Meta } from '@spunto/boiler'

export function Layout(props: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <Meta title={props.title} description={props.description} />
      </head>
      <body>
        <main>{props.children}</main>
        <footer>
          Built with <a href="https://boiler.spunto.net">Boiler</a>: every change is a server action, then the page is
          rendered again on the server. The board is shared by every visitor and forgotten when the server restarts.{' '}
          <a href="/api/docs">The API</a>.
        </footer>
      </body>
    </html>
  )
}
