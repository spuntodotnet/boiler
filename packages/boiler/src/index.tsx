// @spunto/boiler: a Hono app whose pages are React Server Components.
import { type Context, type Env, Hono } from 'hono'
import type { ComponentType, ReactNode } from 'react'
import { ActionRedirect, actionContext, renderContext } from './runtime/context.js'
import { renderPage } from './runtime/render.js'

export type PageProps = {
  /** the page's `<title>` */
  title?: string
  /** `<meta name="description">` (and Open Graph) */
  description?: string
  /** the response's HTTP status (404…) */
  status?: number
  /**
   * `false`: the page is sent as plain HTML — no React in the browser, no
   * payload inlined, no module preloaded. For a page of content without client
   * components (an article, a doc page): its links load the next page for real.
   * Client components on it (the layout's too) are drawn but stay inert. A
   * navigation from a page with JavaScript still renders it client-side.
   * The layout receives it (`js`), to swap a client widget for something inert.
   */
  js?: boolean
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

/**
 * The request's Hono context, inside a server action: what your middlewares
 * set (`getContext<Env>().var.user`), a cookie, a header. An action runs when
 * the route of the page it was posted to renders, after your middlewares.
 * Throws outside an action.
 */
export function getContext<E extends Env = any>(): Context<E> {
  const c = actionContext.getStore()
  if (!c) throw new Error('getContext() is for server actions: a page reads its context from its route (`c`)')
  return c as Context<E>
}

/**
 * In a server action: sends the browser to `location` once the action is done
 * (after a delete, to the list; after a create, to the new item). A form posted
 * without JavaScript gets a `303 See Other`; a call from JavaScript navigates
 * there, like `navigate()`. Throws: the code after it doesn't run.
 */
export function redirect(location: string): never {
  if (!actionContext.getStore()) throw new Error('redirect() is for server actions: a route returns c.redirect()')
  throw new ActionRedirect(location)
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
    c.setRenderer(async (page, props) => {
      // A server action posted to this page runs here, where the route decided
      // to render it, with the request's context; the entry renders the page
      // again afterwards (runtime/entry.rsc.tsx).
      const action = renderContext.getStore()?.action
      if (action && !action.ran) {
        action.ran = true
        try {
          await actionContext.run(c, action.run)
        } catch (error) {
          action.error = error
        }
        // c.body, not a bare Response: it carries what the action set on the
        // context (setCookie(getContext(), …)), which the entry passes on
        return c.body(null, 204)
      }
      const { status, ...meta } = props ?? {}
      const res = await renderPage(
        <Layout {...meta} c={c}>
          {page}
        </Layout>,
        status,
        { js: meta.js },
      )
      // c.newResponse, not the bare Response: what the route set on the
      // context before rendering (setCookie(c, …), c.header()) goes with the
      // page. Hono keeps those headers for the responses it makes, and drops
      // them when a handler returns a Response of its own.
      return c.newResponse(res.body, res)
    })
    await next()
  })
  return app
}
