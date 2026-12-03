import { AsyncLocalStorage } from 'node:async_hooks'
import type { ReactFormState } from 'react-dom/client'

// What the entry knows about the request, read by `c.render` when it renders.
export type RenderContext = {
  isRsc: boolean
  nojs: boolean
  formState?: ReactFormState
  returnValue?: { ok: boolean; data: unknown }
  temporaryReferences?: unknown
  status?: number
  /** aborted when the client goes away: the render stops */
  signal?: AbortSignal
}

export const renderContext = new AsyncLocalStorage<RenderContext>()
