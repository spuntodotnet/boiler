import {
  createFromReadableStream,
  getClientEntryUrl,
} from '@vitejs/plugin-rsc/ssr'
import React from 'react'
import type { ReactFormState } from 'react-dom/client'
import { renderToReadableStream } from 'react-dom/server.edge'
import { injectRSCPayload } from 'rsc-html-stream/server'
import type { RscPayload } from './render.js'
import { ServerLocation } from './navigation-store.js'

export async function renderHTML(
  rscStream: ReadableStream<Uint8Array>,
  options: {
    formState?: ReactFormState
    nonce?: string
    debugNojs?: boolean
    // Boiler: the client's going away stops the render, quietly
    signal?: AbortSignal
    onError?: (error: unknown) => void
    // Boiler: the page's address, for useLocation() in client components
    url?: string
    // Boiler: a page of a static export, which tells the browser to fetch the next pages' payloads as files
    static?: boolean
  },
): Promise<{ stream: ReadableStream<Uint8Array>; status?: number }> {
  // duplicate one RSC stream into two.
  // - one for SSR (ReactClient.createFromReadableStream below)
  // - another for browser hydration payload by injecting <script>...FLIGHT_DATA...</script>.
  const [rscStream1, rscStream2] = rscStream.tee()

  // deserialize RSC stream back to React VDOM
  let payload: Promise<RscPayload> | undefined
  function SsrRoot() {
    // deserialization needs to be kicked off inside ReactDOMServer context
    // for ReactDomServer preinit/preloading to work
    payload ??= createFromReadableStream<RscPayload>(rscStream1)
    return React.use(payload).root
  }

  // render html (traditional SSR)
  const bootstrapScriptContent =
    (options.static ? 'self.__BOILER_STATIC=1;' : '') + `import(${JSON.stringify(getClientEntryUrl())})`
  let htmlStream: ReadableStream<Uint8Array>
  let status: number | undefined
  try {
    htmlStream = await renderToReadableStream(
      <ServerLocation.Provider value={options.url ?? '/'}>
        <SsrRoot />
      </ServerLocation.Provider>,
      {
      bootstrapScriptContent: options?.debugNojs
        ? undefined
        : bootstrapScriptContent,
      nonce: options?.nonce,
      formState: options?.formState,
      signal: options?.signal,
      onError: options?.onError,
      },
    )
  } catch (e) {
    // fallback to render an empty shell and run pure CSR on browser,
    // which can replay server component error and trigger error boundary.
    status = 500
    htmlStream = await renderToReadableStream(
      <html>
        <body>
          <noscript>Internal Server Error: SSR failed</noscript>
        </body>
      </html>,
      {
        bootstrapScriptContent:
          `self.__NO_HYDRATE=1;` +
          (options?.debugNojs ? '' : bootstrapScriptContent),
        nonce: options?.nonce,
      },
    )
  }

  let responseStream: ReadableStream<Uint8Array> = htmlStream
  if (!options?.debugNojs) {
    // initial RSC stream is injected in HTML stream as <script>...FLIGHT_DATA...</script>
    // using utility made by devongovett https://github.com/devongovett/rsc-html-stream
    responseStream = responseStream.pipeThrough(
      injectRSCPayload(rscStream2, {
        nonce: options?.nonce,
      }),
    )
  } else {
    // Boiler: without JavaScript, no payload to inline (its copy of the stream
    // is let go, not buffered) and nothing preloaded either — the
    // `<link rel="modulepreload">` React adds for the page's client components
    // would have the browser download code it never runs.
    void rscStream2.cancel()
    responseStream = responseStream.pipeThrough(withoutModulePreloads())
  }

  return { stream: responseStream, status }
}

const MODULE_PRELOAD = /<link\b[^>]*\brel="modulepreload"[^>]*>/g

/** Removes the `<link rel="modulepreload">` tags from an HTML stream, one cut across two chunks included. */
function withoutModulePreloads(): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let carry = ''
  return new TransformStream({
    transform(chunk, controller) {
      let text = carry + decoder.decode(chunk, { stream: true })
      // a tag still open at the end of the chunk waits for the next one
      const open = text.lastIndexOf('<')
      carry = open >= 0 && text.indexOf('>', open) < 0 ? text.slice(open) : ''
      if (carry) text = text.slice(0, open)
      if (text) controller.enqueue(encoder.encode(text.replace(MODULE_PRELOAD, '')))
    },
    flush(controller) {
      const rest = carry + decoder.decode()
      if (rest) controller.enqueue(encoder.encode(rest.replace(MODULE_PRELOAD, '')))
    },
  })
}
