import './styles.css' // CSS imported by a server component is injected by itself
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
        <main>{props.children}</main>
      </body>
    </html>
  )
}
