// @spunto/boiler: a Hono app whose pages are React Server Components.
import { type Context, type Env, Hono } from 'hono'
import type { ComponentType, ReactNode } from 'react'
import { renderPage } from './runtime/render.js'

export type PageProps = {
  /** the page's `<title>` */
  title?: string
  /** `<meta name="description">` (and Open Graph) */
  description?: string
  /** the response's HTTP status (404…) */
  status?: number
}

export type LayoutProps<E extends Env = any> = Omit<PageProps, 'status'> & {
  children: ReactNode
  /**
   * the request's Hono context, as the handler had it: a cookie, a header,
   * `c.get()`. Passed rather than read with `getContext()`, which needs an
   * `AsyncLocalStorage` that follows every `await` (StackBlitz's doesn't).
   */
  c: Context<E>
}

export type AppOptions<E extends Env = any> = {
  /** the document around every page: `<html>`, `<head>`, styles, navigation… */
  layout?: ComponentType<LayoutProps<E>>
  /** `<html lang>` of the default layout, `en` by default */
  lang?: string
}

declare module 'hono' {
  interface ContextRenderer {
    (page: ReactNode, props?: PageProps): Promise<Response>
  }
}

/** The page's SEO tags, to put in a layout's `<head>`. */
export function Meta(props: Pick<PageProps, 'title' | 'description'>) {
  return (
    <>
      {props.title && <title>{props.title}</title>}
      {props.title && <meta property="og:title" content={props.title} />}
      {props.description && <meta name="description" content={props.description} />}
      {props.description && <meta property="og:description" content={props.description} />}
    </>
  )
}

function defaultLayout(lang: string) {
  return function DefaultLayout(props: LayoutProps) {
    return (
      <html lang={lang}>
        <head>
          <meta charSet="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <Meta title={props.title} description={props.description} />
        </head>
        <body>{props.children}</body>
      </html>
    )
  }
}

/**
 * The app: a plain `Hono`, whose `c.render(<Page />, { title })` renders a page
 * as Server Components, inside the layout.
 */
export function createApp<E extends Env = Env>(options: AppOptions<E> = {}) {
  const Layout: ComponentType<LayoutProps<E>> = options.layout ?? defaultLayout(options.lang ?? 'en')
  const app = new Hono<E>()
  app.use(async (c, next) => {
    c.setRenderer((page, props) => {
      const { status, ...meta } = props ?? {}
      return renderPage(
        <Layout {...meta} c={c}>
          {page}
        </Layout>,
        status,
      )
    })
    await next()
  })
  return app
}
