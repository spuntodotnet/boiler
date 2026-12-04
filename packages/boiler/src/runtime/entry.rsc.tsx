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
import { asGet, isFormAction, parseRenderRequest } from './request.js'

async function fetch(request: Request, env?: unknown, executionCtx?: unknown): Promise<Response> {
  const { isRsc, actionId, request: req, url } = parseRenderRequest(request)
  const context: RenderContext = { isRsc, nojs: url.searchParams.has('__nojs'), signal: request.signal }
  let target = req

  if (actionId) {
    // an action called by React from the browser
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
    target = asGet(req, url)
  } else if (!isRsc && (await isFormAction(req))) {
    // a form posted before hydration, or without JavaScript
    const formData = await req.formData()
    try {
      const action = await decodeAction(formData)
      context.formState = await decodeFormState(await action(), formData)
    } catch {
      return new Response('Internal Server Error: server action failed', { status: 500 })
    }
    target = asGet(req, url)
  }

  return renderContext.run(context, () => app.fetch(target, env, executionCtx as any))
}

// `assets`: the URL prefix of the client build's fingerprinted files (`build.assetsDir`).
export default { fetch, assets: __BOILER_ASSETS__ }

if (import.meta.hot) {
  import.meta.hot.accept()
}
