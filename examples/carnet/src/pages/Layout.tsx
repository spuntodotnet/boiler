import '../index.css' // CSS imported by a server component is injected by itself
import { type LayoutProps, Meta } from '@spunto/boiler'

// The document around every page; `title` and `description` come from `c.render`.
export function Layout(props: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <Meta title={props.title} description={props.description} />
      </head>
      <body>
        <main>
          <nav>
            <a href="/" className="brand">Carnet</a>
            <a href="/api/docs">API (OpenAPI)</a>
          </nav>
          {props.children}
          <footer>
            Built with <code>@spunto/boiler</code>: Hono + Zod + OpenAPI behind, React Server
            Components in front, Vite 8 (Rolldown) to build.
          </footer>
        </main>
      </body>
    </html>
  )
}

export function formatDate(date: string) {
  return new Date(date).toLocaleDateString('en-GB', { dateStyle: 'long' })
}
