import './styles.css'
import { type LayoutProps, Meta } from '@spunto/boiler'
import { pages } from './docs'
import { Search } from './Search'
import { Sidebar } from './Sidebar'

export function Layout(props: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <Meta title={props.title} description={props.description} />
      </head>
      <body>
        <header>
          <a href="/" className="brand">Docs</a>
          <Search />
        </header>
        <div className="columns">
          <Sidebar links={pages.map((p) => ({ href: p.href, title: p.title }))} />
          <main>{props.children}</main>
        </div>
      </body>
    </html>
  )
}
