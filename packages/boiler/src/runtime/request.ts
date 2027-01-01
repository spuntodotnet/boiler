// Conventions between the browser and the server:
// - `?__rsc` asks for a page's RSC payload instead of its HTML
// - the `x-rsc-action` header carries the id of a server action called from JS
// - a server action posted without JS is a multipart form with `$ACTION_…` fields
const RSC_PARAM = '__rsc'
const HEADER_ACTION_ID = 'x-rsc-action'

export type RenderRequest = {
  isRsc: boolean
  actionId?: string
  request: Request // without the `__rsc` parameter
  url: URL
}

export function createRscRenderRequest(
  urlString: string,
  action?: { id: string; body: BodyInit },
): Request {
  const url = new URL(urlString)
  url.searchParams.set(RSC_PARAM, '')
  const headers = new Headers()
  if (action) headers.set(HEADER_ACTION_ID, action.id)
  return new Request(url.toString(), {
    method: action ? 'POST' : 'GET',
    headers,
    body: action?.body,
  })
}

// A static export (`boiler({ export })`) writes a page as files: `/docs/api` as `docs/api.html`, its payload next to
// it as `docs/api.rsc.txt` (`.txt`: hosts serve it as text, and compress it); `/` and `/docs/` as `index.html` and
// `index.rsc.txt` of their folder. The query isn't part of it: a file is the same for every query.
export const staticPage = (pathname: string) => pathname.replace(/\/$/, '/index')
export const staticPayload = (pathname: string) => `${staticPage(pathname)}.rsc.txt`

export function parseRenderRequest(request: Request): RenderRequest {
  const url = new URL(request.url)
  if (!url.searchParams.has(RSC_PARAM)) return { isRsc: false, request, url }
  url.searchParams.delete(RSC_PARAM)
  const actionId = (request.method === 'POST' && request.headers.get(HEADER_ACTION_ID)) || undefined
  return { isRsc: true, actionId, request: new Request(url, request), url }
}

export async function isFormAction(request: Request) {
  if (request.method !== 'POST') return false
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) return false
  // A form that can't be parsed is no action: the app gets the request as it
  // came, and its route answers (`route()`: a 400).
  const formData = await request.clone().formData().catch(() => undefined)
  return [...(formData?.keys() ?? [])].some((key) => key.startsWith('$ACTION_'))
}

// After an action the page renders as a GET: the app's routes need not know
// about server actions.
export function asGet(request: Request, url: URL) {
  const headers = new Headers(request.headers)
  headers.delete('content-type')
  headers.delete('content-length')
  return new Request(url, { method: 'GET', headers })
}

// A server action's request comes from a page of this site: its `Origin` (sent
// by browsers with every POST) names the host it was sent to — behind a proxy,
// `x-forwarded-host`. No `Origin` (not a browser): nothing to compare.
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return true
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]!.trim() || request.headers.get('host') || new URL(request.url).host
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}
