import { renderToReadableStream } from '@vitejs/plugin-rsc/rsc/server'
import type { ReactNode } from 'react'
import type { ReactFormState } from 'react-dom/client'
import { renderContext } from './context.js'

// What travels in the RSC stream, from the server to SSR and the browser.
export type RscPayload = {
  root: ReactNode
  returnValue?: { ok: boolean; data: unknown }
  formState?: ReactFormState
}

export async function renderPage(root: ReactNode, status?: number): Promise<Response> {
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
    debugNojs: context.nojs,
    signal: context.signal,
    onError,
  })
  return new Response(html.stream, {
    status: html.status ?? status,
    headers: { 'content-type': 'text/html;charset=utf-8' },
  })
}
