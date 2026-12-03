import './brand-fonts.css'
import './styles.css'
import { type LayoutProps, Meta } from '@spunto/boiler'
import { Logo } from './components/Logo'
import { Progress } from './components/Progress'
import { NPM_URL, neutrals, paint, REPO_URL } from './brand'

// The paint and the neutrals come from the brand kit, read on the server: the
// stylesheet only names them.
const tokens = `:root{--field:${paint.field};--signal:${paint.signal};--tone:${paint.tone};--paper:${neutrals.paper};--ink:${neutrals.ink};--muted:${neutrals.muted};--line:${neutrals.line}}`

export function Layout(props: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <Meta title={props.title} description={props.description} />
        <meta property="og:site_name" content="Spunto Boiler" />
        <meta name="theme-color" content={paint.field} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="alternate" type="text/plain" title="llms.txt" href="/llms.txt" />
        <style>{tokens}</style>
      </head>
      <body>
        <header className="top">
          <a href="/" className="brand" aria-label="Spunto Boiler, home">
            <Logo />
            <span>
              Spunto <em>Boiler</em>
            </span>
          </a>
          <nav>
            <a href="/docs">Docs</a>
            <a href="/api/docs">API</a>
            <a href={REPO_URL}>GitHub</a>
            <a href={NPM_URL}>npm</a>
          </nav>
          <Progress />
        </header>
        {props.children}
        <footer className="bottom">
          <span>
            <Logo size={18} /> Spunto Boiler · MIT
          </span>
          <span>
            This site is built with Boiler — <a href={`${REPO_URL}/tree/main/site`}>its source</a> ·{' '}
            <a href="/llms.txt">llms.txt</a> · <a href="https://spunto.net">Spunto</a>
          </span>
        </footer>
      </body>
    </html>
  )
}
