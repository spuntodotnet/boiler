// The server entry: runs the server action, if any, then hands the request to
// the user's Hono app, which renders its pages with `c.render`.
import {
  createTemporaryReferenceSet,
  decodeAction,
  decodeFormState,
  decodeReply,
  loadServerAction,
} from '@vitejs/plugin-rsc/rsc/server'
import app from 'virtual:spunto-boiler/app'
import { ActionRedirect, type RenderContext, renderContext } from './context.js'
import { renderRedirect } from './render.js'
import { asGet, isFormAction, parseRenderRequest, sameOrigin } from './request.js'

async function fetch(request: Request, env?: unknown, executionCtx?: unknown, prerendering = false): Promise<Response> {
  const { isRsc, actionId, request: req, url } = parseRenderRequest(request)
  const context: RenderContext = {
    isRsc,
    nojs: url.searchParams.has('__nojs'),
    static: prerendering,
    signal: request.signal,
    url: url.pathname + url.search,
  }
  const page = () => renderContext.run(context, () => app.fetch(asGet(req, url), env, executionCtx as any))

  if (actionId) {
    // an action called by React from the browser
    context.action = {
      ran: false,
      run: async () => {
        const body = req.headers.get('content-type')?.startsWith('multipart/form-data')
          ? await req.formData()
          : await req.text()
        context.temporaryReferences = createTemporaryReferenceSet()
        const args = await decodeReply(body, { temporaryReferences: context.temporaryReferences })
        const action = await loadServerAction(actionId)
        try {
          context.returnValue = { ok: true, data: await action.apply(null, args) }
        } catch (e) {
          if (e instanceof ActionRedirect) {
            context.redirect = e.location
            context.returnValue = { ok: true, data: undefined }
            return
          }
          context.returnValue = { ok: false, data: e }
          context.status = 500
        }
      },
    }
  } else if (!isRsc && (await isFormAction(req))) {
    // a form posted before hydration, or without JavaScript
    context.action = {
      ran: false,
      run: async () => {
        const formData = await req.formData()
        const action = await decodeAction(formData)
        try {
          context.formState = await decodeFormState(await action(), formData)
        } catch (e) {
          if (!(e instanceof ActionRedirect)) throw e
          context.redirect = e.location
        }
      },
    }
  } else {
    return renderContext.run(context, () => app.fetch(req, env, executionCtx as any))
  }

  // An action is called by the page's own origin: a form posted from another
  // site (CSRF) is refused, whatever cookies it carries.
  if (!sameOrigin(request)) return new Response('Forbidden: server action from another origin', { status: 403 })

  // The action goes through the app as the page's GET: its middlewares, then
  // its route, whose `c.render` runs the action (see createApp). A route that
  // doesn't render (a redirect, a 401) answers as it is: the action didn't run.
  let first: Response
  try {
    first = await page()
  } catch {
    return new Response('Internal Server Error: server action failed', { status: 500 })
  }
  if (!context.action.ran) return first
  if (context.action.error !== undefined) {
    console.error(context.action.error)
    return new Response('Internal Server Error: server action failed', { status: 500 })
  }
  // What the action set on its response (a cookie: a sign-in, a preference)
  // goes with the answer.
  const cookies = first.headers.getSetCookie()
  const withCookies = (res: Response) => {
    for (const cookie of cookies) res.headers.append('set-cookie', cookie)
    return res
  }
  // `redirect()`: a form posted without JavaScript gets a 303 (post, then
  // get: a reload doesn't post again); a call from JavaScript, a payload that
  // tells the browser to navigate there.
  if (context.redirect !== undefined) {
    if (!actionId) return withCookies(new Response(null, { status: 303, headers: { location: context.redirect } }))
    return withCookies(renderContext.run(context, () => renderRedirect(context.redirect!)))
  }
  // Then the page itself, after the action and with its result.
  context.action = undefined
  return withCookies(await page())
}

// `assets`: the URL prefix of the client build's fingerprinted files (`build.assetsDir`). `routes` and `prerender`
// are for the static export (export.ts): what the app declares, and a page rendered for a static host.
export default {
  fetch,
  assets: __BOILER_ASSETS__,
  routes: app.routes,
  prerender: (request: Request) => fetch(request, undefined, undefined, true),
}

if (import.meta.hot) {
  import.meta.hot.accept()
}
