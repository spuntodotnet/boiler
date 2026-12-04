declare module 'virtual:spunto-boiler/app' {
  const app: {
    fetch(request: Request, env?: unknown, executionCtx?: any): Response | Promise<Response>
    /** Hono's `app.routes` */
    routes?: { method: string; path: string }[]
  }
  export default app
}

/** The URL prefix of the client build's fingerprinted files (`/assets/`), set by the Vite plugin. */
declare const __BOILER_ASSETS__: string

/** The paths the app doesn't serve (`boiler({ reload })`), set by the Vite plugin: loaded for real. */
declare const __BOILER_RELOAD__: string[]
