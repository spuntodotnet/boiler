import { renderToReadableStream } from '@vitejs/plugin-rsc/rsc/server'
import type { ReactNode } from 'react'
import type { ReactFormState } from 'react-dom/client'
import { renderContext } from './context.js'

// What travels in the RSC stream, from the server to SSR and the browser.
export type RscPayload = {
  root: ReactNode
  returnValue?: { ok: boolean; data: unknown }
  formState?: ReactFormState
  /** an action called `redirect()`: the browser goes there instead of rendering `root` */
  redirect?: string
}

export async function renderPage(root: ReactNode, status?: number, page: { js?: boolean } = {}): Promise<Response> {
  const context = renderContext.getStore() ?? { isRsc: false, nojs: false }
  const payload: RscPayload = {
    root,
    formState: context.formState,
    returnValue: context.returnValue,
  }
  // A client that goes away (a newer navigation, a closed tab) stops the
  // render; that is not an error worth a log line.
  const onError = (error: unknown) => {
    if (!context.signal?.aborted) console.error(error)
  }
  // SSR meets again, rebuilt from the RSC stream, every error of a server
  // component (marked `environmentName` in dev, `digest` in production): it was
  // logged above, where it happened, with its true stack. Only SSR's own errors
  // (a client component's) are logged here.
  const onSsrError = (error: unknown) => {
    if (error && typeof error === 'object' && ('environmentName' in error || 'digest' in error)) return
    onError(error)
  }
  const rscStream = renderToReadableStream<RscPayload>(payload, {
    temporaryReferences: context.temporaryReferences,
    signal: context.signal,
    onError,
  })
  status = context.status ?? status

  if (context.isRsc) {
    return new Response(rscStream, {
      status,
      headers: { 'content-type': 'text/x-component;charset=utf-8' },
    })
  }

  const ssr = await import.meta.viteRsc.loadModule<typeof import('./entry.ssr.js')>('ssr', 'index')
  const html = await ssr.renderHTML(rscStream, {
    formState: context.formState,
    // `?__nojs` (to try a page without JavaScript), or a page sent without it: `c.render(page, { js: false })`
    debugNojs: context.nojs || page.js === false,
    signal: context.signal,
    onError: onSsrError,
    url: context.url,
    static: context.static,
  })
  return new Response(html.stream, {
    status: html.status ?? status,
    headers: { 'content-type': 'text/html;charset=utf-8' },
  })
}

/** The answer to an action called from JavaScript that redirected: no page, the browser navigates. */
export function renderRedirect(location: string): Response {
  const context = renderContext.getStore()
  const payload: RscPayload = { root: null, redirect: location, returnValue: context?.returnValue }
  const stream = renderToReadableStream<RscPayload>(payload, { temporaryReferences: context?.temporaryReferences })
  return new Response(stream, { headers: { 'content-type': 'text/x-component;charset=utf-8' } })
}
