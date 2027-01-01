// The API with plain Hono objects: `route({...}, handler)` validates the inputs
// with Zod, carries the route's description and checks the handler's responses
// at compile time; `openapi()` reads `app.routes` back into an OpenAPI 3.1
// document, from the Zod schemas and their `.meta({ id, description, example })`.
import type { Context, Env, Handler, Hono, MiddlewareHandler, TypedResponse } from 'hono'
import type { StatusCode } from 'hono/utils/http-status'
import type { JSONParsed } from 'hono/utils/types'
import { every } from 'hono/combine'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'

export { z }

const ROUTE = Symbol.for('@spunto/boiler/route')

type Target = 'param' | 'query' | 'header' | 'cookie' | 'json' | 'form'
const TARGETS: Target[] = ['param', 'query', 'header', 'cookie', 'json', 'form']

export type ResponseSpec =
  | z.ZodType
  | { schema?: z.ZodType; description?: string; contentType?: string }

export type RouteSpec = {
  summary?: string
  description?: string
  tags?: string[]
  operationId?: string
  deprecated?: boolean
  /** left out of the OpenAPI document */
  hidden?: boolean
  /** path parameters (`/articles/:slug`) */
  param?: z.ZodObject
  query?: z.ZodObject
  header?: z.ZodObject
  cookie?: z.ZodObject
  /** JSON body */
  json?: z.ZodType
  /** form body */
  form?: z.ZodObject
  /** one response per HTTP status: a schema, or `{ schema, description }` */
  responses?: Record<number, ResponseSpec>
}

type Validated<S extends RouteSpec, IO extends 'in' | 'out'> = {
  [K in Target as S[K] extends z.ZodType ? K : never]: S[K] extends z.ZodType
    ? IO extends 'in'
      ? z.input<S[K]>
      : z.output<S[K]>
    : never
}

/**
 * What a failed validation answers: `400 { error, issues }`. A body that can't
 * be parsed is one issue, whose `path` is empty.
 */
export const ValidationError = z
  .object({
    error: z.string().meta({ description: 'The first problem, readable' }),
    issues: z.array(z.object({ path: z.string(), message: z.string() })),
  })
  .meta({ id: 'ValidationError', description: 'Invalid input' })

function invalid(c: Context, error: z.ZodError) {
  const issues = error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
  return c.json({ error: issues[0]?.message ?? 'Invalid input', issues }, 400)
}

// The body as a whole is at fault, not one of its fields: one issue, whose path
// is empty. Never a word of the body itself, nor of the parser's message, which
// may quote it.
const invalidBody = (c: Context, message: string) => c.json({ error: message, issues: [{ path: '', message }] }, 400)

const BODIES: Partial<Record<Target, { unreadable: string; unexpected: string; type: RegExp }>> = {
  json: {
    unreadable: 'Malformed JSON in request body',
    unexpected: 'Expected a JSON body, sent with Content-Type: application/json',
    type: /^application\/([\w.-]+\+)?json$/i,
  },
  form: {
    unreadable: 'Malformed form data in request body',
    unexpected:
      'Expected a form body, sent with Content-Type: multipart/form-data or application/x-www-form-urlencoded',
    type: /^(multipart\/form-data|application\/x-www-form-urlencoded)$/i,
  },
}

// Hono's validator reads a body of another Content-Type (or without one) as
// `{}`: Zod would then complain of fields that were sent. Told from the headers
// alone; a request without a body keeps Zod's issues.
function ignoredBody(c: Context, type: RegExp) {
  const sent = c.req.header('Transfer-Encoding') !== undefined || Number(c.req.header('Content-Length') ?? 0) > 0
  return sent && !type.test((c.req.header('Content-Type') ?? '').split(';')[0]!.trim())
}

type RouteInput<S extends RouteSpec> = { in: Validated<S, 'in'>; out: Validated<S, 'out'> }

type SchemaOf<R> = R extends z.ZodType ? R : R extends { schema: infer Z extends z.ZodType } ? Z : never

/**
 * The responses a handler may return: for each declared status,
 * `c.json(data, status)` with data that fits its schema (or any body when the
 * status has no schema, a 204 for instance).
 */
export type RouteResponse<S extends RouteSpec> = S['responses'] extends infer Rs extends Record<number, ResponseSpec>
  ? {
      [K in keyof Rs & number]: [SchemaOf<Rs[K]>] extends [never]
        ? TypedResponse<any, K & StatusCode, any>
        : TypedResponse<JSONParsed<z.output<SchemaOf<Rs[K]>>>, K & StatusCode, 'json'>
    }[keyof Rs & number]
  : never

function validators(spec: RouteSpec): MiddlewareHandler[] {
  return TARGETS.filter((t) => spec[t]).map((target) => {
    const body = BODIES[target]
    return async (c, next) => {
      let read = false
      const check = validator(target, (value, c) => {
        read = true
        const result = spec[target]!.safeParse(value)
        if (result.success) return result.data
        return body && ignoredBody(c, body.type) ? invalidBody(c, body.unexpected) : invalid(c, result.error)
      })
      try {
        return (await check(c, next)) as Response | void
      } catch (error) {
        // Hono throws an HTTPException 400 for a body it can't parse, before the
        // function above runs. Anything thrown later — by the schema, the next
        // middleware, the handler — isn't ours.
        if (!body || read || !(error instanceof HTTPException) || error.status !== 400) throw error
        // It throws the same one when the body can't be read at all (already
        // consumed, connection cut): the bytes, cached by Hono, tell them apart.
        const received = await (target === 'json' ? c.req.text() : c.req.arrayBuffer()).then(
          () => true,
          () => false,
        )
        if (!received) throw error
        return invalidBody(c, body.unreadable)
      }
    }
  })
}

/**
 * Describes a route, validates its inputs with Zod, and checks at compile time
 * that the handler only returns the declared responses:
 * `app.post('/x/:id', route({ param, json, responses: { 200: X } }, (c) => c.json(x, 200)))`.
 */
export function route<
  const S extends RouteSpec & { responses: Record<number, ResponseSpec> },
  E extends Env = any,
  P extends string = any,
>(
  spec: S,
  handler: (c: Context<E, P, RouteInput<S>>) => RouteResponse<S> | Promise<RouteResponse<S>>,
): Handler<E, P, RouteInput<S>, Promise<RouteResponse<S>>>
/**
 * The middleware form, before an ordinary Hono handler: the inputs are
 * validated and typed, the return is not checked against `responses`.
 * `app.post('/x/:id', route({ param, json }), (c) => c.req.valid('json'))`.
 */
export function route<const S extends RouteSpec, E extends Env = any, P extends string = any>(
  spec: S,
): MiddlewareHandler<E, P, RouteInput<S>>
export function route(spec: RouteSpec, handler?: (c: Context) => any): any {
  const checks = validators(spec)
  let fn: MiddlewareHandler | Handler
  if (handler) {
    fn = async (c) => {
      for (const check of checks) {
        let passed = false
        const res = await check(c, async () => {
          passed = true
        })
        if (!passed) return res as unknown as Response
      }
      return handler(c)
    }
  } else {
    fn = checks.length
      ? every(...checks)
      : async (_c, next) => {
          await next()
        }
  }
  return Object.assign(fn, { [ROUTE]: spec })
}

// --- OpenAPI document ---------------------------------------------------------

export type OpenAPIOptions = {
  title: string
  version?: string
  description?: string
  /** where the app is mounted (`/api`), announced in `servers` */
  basePath?: string
}

type JsonSchema = Record<string, any>

// Zod renders each schema with its named sub-schemas (`.meta({ id })`) in
// `$defs`; they are lifted into `components.schemas`.
class Components {
  schemas: Record<string, JsonSchema> = {}
  // each component as Zod rendered it (cleaned, refs still to `$defs`): what
  // two shapes of one id are compared on
  private shapes: Record<string, string> = {}

  add(schema: z.ZodType, io: 'input' | 'output'): JsonSchema {
    const json = clean(z.toJSONSchema(schema, { io, unrepresentable: 'any' })) as JsonSchema
    const { $schema: _, $defs = {}, ...root } = json
    const renamed: Record<string, string> = {}
    for (const [id, def] of Object.entries<JsonSchema>($defs)) {
      renamed[id] = this.name(id, JSON.stringify(def), io)
    }
    const refs = (value: any): any =>
      Array.isArray(value)
        ? value.map(refs)
        : value && typeof value === 'object'
          ? Object.fromEntries(
              Object.entries(value).map(([k, v]) =>
                k === '$ref' && typeof v === 'string' && v.startsWith('#/$defs/')
                  ? [k, `#/components/schemas/${renamed[v.slice(8)]}`]
                  : [k, refs(v)],
              ),
            )
          : value
    for (const [id, def] of Object.entries<JsonSchema>($defs)) {
      this.schemas[renamed[id]!] = refs(def)
    }
    return refs(root)
  }

  // One id may differ between input and output (defaults…).
  private name(id: string, shape: string, io: 'input' | 'output') {
    for (const name of [id, `${id}${io === 'input' ? 'Input' : 'Output'}`]) {
      if (this.shapes[name] === undefined) this.shapes[name] = shape
      if (this.shapes[name] === shape) return name
    }
    throw new Error(`openapi: two different schemas are both named "${id}"`)
  }
}

// `z.int()` bounds to JS's safe integers: noise in a doc.
function clean(value: any): any {
  if (Array.isArray(value)) return value.map(clean)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k, v]) => !(k === 'minimum' && v === Number.MIN_SAFE_INTEGER))
      .filter(([k, v]) => !(k === 'maximum' && v === Number.MAX_SAFE_INTEGER))
      .map(([k, v]) => [k, clean(v)]),
  )
}

function parameters(components: Components, spec: RouteSpec) {
  const params: JsonSchema[] = []
  for (const where of ['param', 'query', 'header', 'cookie'] as const) {
    const schema = spec[where]
    if (!schema) continue
    const json = components.add(schema, 'input')
    for (const [name, prop] of Object.entries<JsonSchema>(json.properties ?? {})) {
      const { description, example, examples, ...rest } = prop
      params.push({
        name,
        in: where === 'param' ? 'path' : where,
        required: where === 'param' || (json.required ?? []).includes(name),
        description,
        example,
        examples,
        schema: rest,
      })
    }
  }
  return params
}

function requestBody(components: Components, spec: RouteSpec) {
  const [schema, contentType] = spec.json
    ? [spec.json, 'application/json']
    : spec.form
      ? [spec.form, 'multipart/form-data']
      : []
  if (!schema) return undefined
  return { required: true, content: { [contentType!]: { schema: components.add(schema, 'input') } } }
}

function responses(components: Components, spec: RouteSpec) {
  const out: Record<string, JsonSchema> = {}
  for (const [code, response] of Object.entries(spec.responses ?? {})) {
    const { schema, description, contentType } =
      response instanceof z.ZodType ? { schema: response } : (response as Exclude<ResponseSpec, z.ZodType>)
    const meta = schema ? z.globalRegistry.get(schema) : undefined
    out[code] = {
      description: description ?? meta?.description ?? STATUS[code] ?? `HTTP ${code}`,
      ...(schema && {
        content: { [contentType ?? 'application/json']: { schema: components.add(schema, 'output') } },
      }),
    }
  }
  if (TARGETS.some((t) => spec[t]) && !out[400]) {
    out[400] = {
      description: 'Invalid input',
      content: { 'application/json': { schema: components.add(ValidationError, 'output') } },
    }
  }
  if (!Object.keys(out).length) out[200] = { description: 'OK' }
  return out
}

const nonEmpty = <T>(list: T[]) => (list.length ? list : undefined)

const STATUS: Record<string, string> = {
  200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 301: 'Moved Permanently',
  302: 'Found', 304: 'Not Modified', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
  404: 'Not Found', 409: 'Conflict', 422: 'Unprocessable Content', 429: 'Too Many Requests',
  500: 'Internal Server Error', 503: 'Service Unavailable',
}

// `/articles/:slug{[a-z-]+}` → `/articles/{slug}`
const toOpenAPIPath = (path: string) => path.replace(/:(\w+)(\{[^}]*\})?\??/g, '{$1}')

/** The OpenAPI 3.1 document of the routes `route()` describes in `app`. */
export function openapi(app: Hono<any, any, any>, options: OpenAPIOptions) {
  const components = new Components()
  const described = app.routes.flatMap((r) => {
    const spec: RouteSpec | undefined = (r.handler as any)[ROUTE]
    return spec && !spec.hidden && r.method !== 'ALL' ? [{ ...r, spec }] : []
  })
  // Responses first: a named schema keeps its name for its output shape, and
  // its input shape, when it differs, becomes `<id>Input` — whatever the
  // routes' order.
  for (const { spec } of described) responses(components, spec)
  const paths: Record<string, Record<string, JsonSchema>> = {}
  for (const { spec, ...r } of described) {
    const path = toOpenAPIPath(r.path)
    paths[path] ??= {}
    paths[path][r.method.toLowerCase()] = {
      summary: spec.summary,
      description: spec.description,
      tags: spec.tags,
      operationId: spec.operationId,
      deprecated: spec.deprecated,
      parameters: nonEmpty(parameters(components, spec)),
      requestBody: requestBody(components, spec),
      responses: responses(components, spec),
    }
  }
  return JSON.parse(
    JSON.stringify({
      openapi: '3.1.0',
      info: { title: options.title, version: options.version ?? '1.0.0', description: options.description },
      servers: options.basePath ? [{ url: options.basePath }] : undefined,
      paths,
      components: { schemas: components.schemas },
    }),
  )
}

/**
 * Adds to `api` its document (`/openapi.json`) and a docs page (`/docs`,
 * Scalar). The document is computed on first request: routes added after the
 * call are in it too.
 */
export function docs(api: Hono<any, any, any>, options: OpenAPIOptions) {
  const basePath = options.basePath ?? '/api'
  const documentUrl = `${basePath.replace(/\/+$/, '')}/openapi.json`
  let document: unknown
  api.get('/openapi.json', (c) => c.json((document ??= openapi(api, { ...options, basePath }))))
  api.get('/docs', (c) =>
    c.html(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${options.title.replace(/</g, '&lt;')}</title>
  </head>
  <body>
    <script id="api-reference" data-url="${documentUrl}"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`),
  )
}
