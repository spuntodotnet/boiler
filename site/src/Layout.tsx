import './styles.css'
import { type LayoutProps, Meta } from '@spunto/boiler'
import { SiteFooter, SiteHeader } from '@spunto/design-system/marketing'
import { Logo } from './components/Logo'
import { Progress } from './components/Progress'
import { ThemeToggle } from './components/ThemeToggle'
import { NPM_URL, paint, promise, REPO_URL } from './brand'

// Before the first paint: the theme chosen with the toggle, else the system's.
const theme = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`

// Every page: the design system's bar and footer around it. Boiler's colours are the design system's
// (`data-product="boiler"` on <html>: cast iron and copper); the fonts come with its styles.css.
export function Layout(props: LayoutProps) {
  const path = props.c.req.path
  return (
    // the theme script adds `dark` before React hydrates: not a mismatch to report
    <html lang="en" data-product="boiler" suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        <Meta title={props.title} description={props.description} />
        <meta property="og:site_name" content="Spunto Boiler" />
        <meta name="theme-color" content={paint.field} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="alternate" type="text/plain" title="llms.txt" href="/llms.txt" />
      </head>
      <body>
        <Progress />
        <SiteHeader
          surface="field"
          logo={
            <a href="/" className="brand" aria-label="Spunto Boiler, home">
              <Logo />
              <span>
                Spunto <em>Boiler</em>
              </span>
            </a>
          }
          links={[
            { label: 'Docs', href: '/docs', active: path === '/docs' || path.startsWith('/docs/') || path === '/search' },
            { label: 'API', href: '/api/docs' },
            { label: 'GitHub', href: REPO_URL },
            { label: 'npm', href: NPM_URL },
          ]}
          utilities={<ThemeToggle />}
        />
        {props.children}
        <SiteFooter
          logo={
            <a href="/" className="brand" aria-label="Spunto Boiler, home">
              <Logo size={24} />
              <span>
                Spunto <em>Boiler</em>
              </span>
            </a>
          }
          tagline={promise}
          columns={[
            {
              title: 'Docs',
              links: [
                { label: 'Get started', href: '/docs' },
                { label: 'API reference', href: '/api/docs' },
                { label: 'llms.txt', href: '/llms.txt' },
              ],
            },
            {
              title: 'Project',
              links: [
                { label: 'GitHub', href: REPO_URL },
                { label: 'npm', href: NPM_URL },
              ],
            },
            {
              title: 'Spunto',
              links: [{ label: 'spunto.net', href: 'https://spunto.net' }],
            },
          ]}
          bottom={
            <>
              <span>Spunto Boiler · MIT</span>
              <span>
                This site is built with Boiler — <a href={`${REPO_URL}/tree/main/site`}>its source</a>
              </span>
            </>
          }
        />
      </body>
    </html>
  )
}
