import { AsyncLocalStorage } from 'node:async_hooks'
import type { ReactFormState } from 'react-dom/client'

// What the entry knows about the request, read by `c.render` when it renders.
export type RenderContext = {
  isRsc: boolean
  nojs: boolean
  /** rendered by a static export: the browser asks for its next pages as files */
  static?: boolean
  formState?: ReactFormState
  returnValue?: { ok: boolean; data: unknown }
  temporaryReferences?: unknown
  status?: number
  /** aborted when the client goes away: the render stops */
  signal?: AbortSignal
  /** the page's address, path and query: what `useLocation()` says while the server renders it */
  url?: string
  /**
   * A server action posted to this page, waiting for the page's route: it runs
   * when the route calls `c.render`, after the app's middlewares (its session),
   * and only if the route renders (one that redirects or answers 401 doesn't
   * run it). The page is then rendered again, after the action.
   */
  action?: { run: () => Promise<void>; ran: boolean; error?: unknown }
  /** where the action sent the browser: `redirect()` */
  redirect?: string
}

/** Thrown by `redirect()` in a server action, caught by the entry. */
export class ActionRedirect {
  location: string
  constructor(location: string) {
    this.location = location
  }
}

export const renderContext = new AsyncLocalStorage<RenderContext>()

// The Hono context of the request, while its server action runs: `getContext()`.
export const actionContext = new AsyncLocalStorage<unknown>()
