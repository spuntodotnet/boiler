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
import { type RenderContext, renderContext } from './context.js'
import { asGet, isFormAction, parseRenderRequest, sameOrigin } from './request.js'

async function fetch(request: Request, env?: unknown, executionCtx?: unknown): Promise<Response> {
  const { isRsc, actionId, request: req, url } = parseRenderRequest(request)
  const context: RenderContext = { isRsc, nojs: url.searchParams.has('__nojs'), signal: request.signal }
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
        context.formState = await decodeFormState(await action(), formData)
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
  // Then the page itself, after the action and with its result.
  context.action = undefined
  return page()
}

// `assets`: the URL prefix of the client build's fingerprinted files (`build.assetsDir`).
export default { fetch, assets: __BOILER_ASSETS__ }

if (import.meta.hot) {
  import.meta.hot.accept()
}
