import './styles.css'
import { type LayoutProps, Meta } from '@spunto/boiler'
import { SiteFooter, SiteHeader } from '@spunto/design-system/marketing'
import { Logo } from './components/Logo'
import { Progress } from './components/Progress'
import { ThemeToggle } from './components/ThemeToggle'
import { NPM_URL, paint, promise, promiseFr, REPO_URL } from './brand'
import { CHROME, type Locale, localeOf, translationsOf } from './i18n'
import { SeoHead } from './seo'

// Before the first paint: the theme chosen with the toggle, else the system's.
const theme = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`

// Every page: the design system's bar and footer around it, in the page's language (`/fr`: French). Boiler's
// colours are the design system's (`data-product="boiler"` on <html>: cast iron and copper); the fonts come with
// its styles.css. The <head> past the title: seo.tsx.
export function Layout(props: LayoutProps) {
  const path = props.c.req.path
  // an Open Graph card, alone at its size, for scripts/og.ts to capture (dev server only: app.tsx)
  if (path.startsWith('/__og/'))
    return (
      <html lang="en" data-product="boiler">
        <head>
          <meta charSet="UTF-8" />
        </head>
        <body style={{ margin: 0, minHeight: 0, display: 'block' }}>{props.children}</body>
      </html>
    )
  const locale = localeOf(path)
  const t = CHROME[locale]
  const home = locale === 'fr' ? '/fr' : '/'
  const inDocs = path === '/docs' || path.startsWith('/docs/') || path === '/search'
  // the docs are in English: said on the links to them from a French page
  const docsLang = locale === 'en' ? undefined : 'en'
  const logo = (size?: number) => (
    <a href={home} className="brand" aria-label={t.home}>
      <Logo size={size} />
      <span>
        Spunto <em>Boiler</em>
      </span>
    </a>
  )
  return (
    // the theme script adds `dark` before React hydrates: not a mismatch to report
    <html lang={locale} data-product="boiler" suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        <Meta title={props.title} description={props.description} />
        <SeoHead path={path} title={props.title ?? 'Spunto Boiler'} description={props.description} />
        <meta name="theme-color" content={paint.field} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="alternate" type="text/plain" title="llms.txt" href="/llms.txt" />
      </head>
      <body>
        <Progress />
        <SiteHeader
          surface="field"
          logo={logo()}
          links={[
            { label: t.docs, href: '/docs', active: inDocs },
            { label: t.api, href: '/api/docs' },
            { label: 'GitHub', href: REPO_URL },
            { label: 'npm', href: NPM_URL },
          ]}
          renderLink={(p) => <a {...p} hrefLang={p.href.startsWith('/docs') || p.href.startsWith('/api') ? docsLang : undefined} />}
          utilities={
            <>
              <LanguageSwitch path={path} locale={locale} />
              <ThemeToggle label={t.theme} />
            </>
          }
        />
        {props.children}
        <SiteFooter
          logo={logo(24)}
          tagline={locale === 'fr' ? promiseFr : promise}
          renderLink={(p) => <a {...p} hrefLang={p.href.startsWith('/docs') || p.href.startsWith('/api') ? docsLang : undefined} />}
          columns={[
            {
              title: t.docs,
              links: [
                { label: t.getStarted, href: '/docs' },
                { label: t.apiReference, href: '/api/docs' },
                { label: 'llms.txt', href: '/llms.txt' },
              ],
            },
            {
              title: t.project,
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
                {t.madeWith} <a href={`${REPO_URL}/tree/main/site`}>{t.source}</a>
              </span>
            </>
          }
        />
      </body>
    </html>
  )
}

/** EN · FR: the page in the other language, or that language's home when the page has only one (the docs). */
function LanguageSwitch({ path, locale }: { path: string; locale: Locale }) {
  const translations = translationsOf(path) ?? { en: '/', fr: '/fr' }
  return (
    <nav aria-label={CHROME[locale].language} className="flex items-center gap-0.5 font-mono text-xs uppercase tracking-[0.12em]">
      {(['en', 'fr'] as const).map((l) =>
        l === locale ? (
          <span key={l} aria-current="true" className="rounded-md px-2 py-2 text-surface-foreground">
            {l}
          </span>
        ) : (
          <a key={l} href={translations[l]} hrefLang={l} lang={l} className="rounded-md px-2 py-2 transition-colors hover:text-surface-foreground">
            {l}
          </a>
        ),
      )}
    </nav>
  )
}
