// What route() answers when the body can't be read, and what it leaves alone.
import { Hono, type MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { describe, expect, it } from 'vitest'
import { route, ValidationError, z } from '../src/api'
import { isFormAction } from '../src/runtime/request'

const Note = z.object({ title: z.string() })
const Any = z.object({ got: z.any() })
const JSON_TYPE = { 'content-type': 'application/json' }
const FORM_TYPE = { 'content-type': 'application/x-www-form-urlencoded' }
const MULTIPART = { 'content-type': 'multipart/form-data; boundary=x' }

// bytes: unlike a string, `Request` gives them no Content-Type of its own
const post = (body?: string, headers: Record<string, string> = {}) => ({
  method: 'POST',
  headers: { ...(body !== undefined && { 'content-length': String(body.length) }), ...headers },
  body: body === undefined ? undefined : new TextEncoder().encode(body),
})

// both forms of route(), the same answers
function build(app: Hono, before: MiddlewareHandler = (_c, next) => next()) {
  app.use(before)
  const responses = { 200: Any }
  app.post('/handler/json', route({ json: Note, responses }, (c) => c.json({ got: c.req.valid('json') }, 200)))
  app.post('/middleware/json', route({ json: Note }), (c) => c.json({ got: c.req.valid('json') }))
  app.post('/handler/form', route({ form: Note, responses }, (c) => c.json({ got: c.req.valid('form') }, 200)))
  app.post('/middleware/form', route({ form: Note }), (c) => c.json({ got: c.req.valid('form') }))
  const json = Note.partial().optional()
  app.post('/handler/optional', route({ json, responses }, (c) => c.json({ got: c.req.valid('json') }, 200)))
  app.post('/middleware/optional', route({ json }), (c) => c.json({ got: c.req.valid('json') }))
  const form = Note.partial()
  app.post('/handler/optional-form', route({ form, responses }, (c) => c.json({ got: c.req.valid('form') }, 200)))
  app.post('/middleware/optional-form', route({ form }), (c) => c.json({ got: c.req.valid('form') }))
  return app
}

const apps = {
  'without onError': () => new Hono(),
  'with an onError that answers 500 to everything': () => {
    const app = new Hono()
    app.onError((_e, c) => c.text('onError', 500))
    return app
  },
}

async function expect400(res: Response, message: string) {
  expect(res.status).toBe(400)
  const body = await res.json()
  expect(body).toEqual({ error: message, issues: [{ path: '', message }] })
  expect(ValidationError.safeParse(body).success).toBe(true)
}

for (const [name, create] of Object.entries(apps)) {
  for (const form of ['handler', 'middleware']) {
    describe(`a body, ${name}, ${form} form`, () => {
      const app = build(create())

      it.each(['{"title": "secret', 'secret', ''])('answers 400 { error, issues } to malformed JSON: %j', async (body) => {
        await expect400(await app.request(`/${form}/json`, post(body, JSON_TYPE)), 'Malformed JSON in request body')
      })

      it('answers 400 { error, issues } to malformed form data', async () => {
        const res = await app.request(`/${form}/form`, post('secret', MULTIPART))
        await expect400(res, 'Malformed form data in request body')
      })

      it.each([{}, { 'content-type': 'text/plain' }, FORM_TYPE])('says a JSON body came as something else: %j', async (type) => {
        const res = await app.request(`/${form}/json`, post('{"title":"secret"}', type as Record<string, string>))
        await expect400(res, 'Expected a JSON body, sent with Content-Type: application/json')
      })

      it('says a form body came as something else', async () => {
        const res = await app.request(`/${form}/form`, post('title=secret'))
        await expect400(
          res,
          'Expected a form body, sent with Content-Type: multipart/form-data or application/x-www-form-urlencoded',
        )
      })

      it('keeps the issues of the schema when nothing was sent, or when the type is right', async () => {
        for (const init of [post(), post('{}', JSON_TYPE), post('{}', { 'content-type': 'application/merge-patch+json; charset=utf-8' })]) {
          const res = await app.request(`/${form}/json`, init)
          expect(res.status).toBe(400)
          expect((await res.json()).issues[0].path).toBe('title')
        }
      })

      it('lets an optional body through: absent, or without a Content-Type', async () => {
        for (const path of ['optional', 'optional-form']) {
          for (const init of [post(), post('{"title":"n"}')]) {
            const res = await app.request(`/${form}/${path}`, init)
            expect(res.status).toBe(200)
            // `{}`, as Hono's validator gives it
            expect(await res.json()).toEqual({ got: {} })
          }
        }
      })

      it('still reads good bodies', async () => {
        const json = await app.request(`/${form}/json`, post('{"title":"n"}', JSON_TYPE))
        expect(await json.json()).toEqual({ got: { title: 'n' } })
        const urlencoded = await app.request(`/${form}/form`, post('title=n', FORM_TYPE))
        expect(await urlencoded.json()).toEqual({ got: { title: 'n' } })
      })
    })
  }
}

// The server entry looks for a server action in every multipart form, before the
// app: a malformed one must reach route(), its body unread.
it('a malformed multipart form is no server action, and still reaches the app', async () => {
  const request = new Request('http://localhost/handler/form', post('secret', MULTIPART))
  expect(await isFormAction(request)).toBe(false)
  await expect400(await build(new Hono()).request(request), 'Malformed form data in request body')
  const action = new FormData()
  action.set('$ACTION_ID_1', '')
  expect(await isFormAction(new Request('http://localhost/', { method: 'POST', body: action }))).toBe(true)
})

describe('errors that are not a malformed body', () => {
  const thrown = (error: unknown) => {
    const app = new Hono()
    app.onError((e, c) => c.json({ same: e === error }, 418))
    const fail = () => {
      throw error
    }
    app.post('/handler', route({ json: Note, responses: { 200: Any } }, fail))
    app.post('/middleware', route({ json: Note }), fail)
    app.post('/between', route({ json: Note }), fail, (c) => c.text('never'))
    app.post('/before', fail, route({ json: Note }), (c) => c.text('never'))
    app.post('/schema', route({ json: Note.refine(fail) }), (c) => c.text('never'))
    return app
  }

  it.each([new HTTPException(400, { message: 'mine' }), new HTTPException(403), new Error('a bug')])('pass as they are: %s', async (error) => {
    for (const path of ['/handler', '/middleware', '/between', '/before', '/schema']) {
      const res = await thrown(error).request(path, post('{"title":"n"}', JSON_TYPE))
      expect(res.status, path).toBe(418)
      expect(await res.json(), path).toEqual({ same: true })
    }
  })

  it("leave a body nobody can read to the app: consumed before route(), or cut on the way", async () => {
    const consumed = build(new Hono(), async (c, next) => {
      await c.req.raw.text()
      await next()
    })
    const cut = () => new ReadableStream({ pull: (controller) => controller.error(new Error('cut')) })
    for (const form of ['handler', 'middleware']) {
      for (const [target, type] of [['json', JSON_TYPE], ['form', FORM_TYPE]] as const) {
        const seen: unknown[] = []
        const app = build(new Hono())
        for (const a of [consumed, app]) a.onError((e, c) => (seen.push(e), c.text('onError', 500)))
        const a = await consumed.request(`/${form}/${target}`, post('{"title":"n"}', type))
        const b = await app.request(`/${form}/${target}`, { method: 'POST', headers: type, body: cut(), duplex: 'half' } as RequestInit)
        expect([a.status, b.status]).toEqual([500, 500])
        expect(seen.every((e) => e instanceof HTTPException)).toBe(true)
      }
    }
  })

  it('work with a body already read through Hono, and with bodyLimit', async () => {
    const readFirst = build(new Hono(), async (c, next) => {
      await c.req.text()
      await next()
    })
    await expect400(await readFirst.request('/handler/json', post('{', JSON_TYPE)), 'Malformed JSON in request body')
    const limited = build(new Hono(), bodyLimit({ maxSize: 20 }))
    await expect400(await limited.request('/handler/json', post('{', JSON_TYPE)), 'Malformed JSON in request body')
    expect((await limited.request('/handler/json', post('{'.repeat(50), JSON_TYPE))).status).toBe(413)
  })
})

describe('a middleware before route(): permissions, then validation', () => {
  type User = { name: string; role: 'editor' | 'reader' }
  type AppEnv = { Variables: { user: User } }

  const requireEditor: MiddlewareHandler<AppEnv> = async (c, next) => {
    const role = c.req.header('x-role')
    if (role !== 'editor') return c.json({ error: 'Editors only' }, 403)
    c.set('user', { name: 'Ada', role })
    await next()
  }
  const Created = z.object({ title: z.string(), author: z.string() })

  const app = new Hono<AppEnv>()
    .post(
      '/handler',
      requireEditor,
      route({ json: Note, responses: { 201: Created } }, (c) => {
        // the handler form doesn't see the app's Env (`c.get()` is `any`): annotate
        const user: User = c.get('user')
        const { title } = c.req.valid('json')
        // @ts-expect-error: a string, not a number
        const _wrong: number = title
        return c.json({ title, author: user.name }, 201)
      }),
    )
    .post('/middleware', requireEditor, route({ json: Note }), (c) => {
      const user: User = c.get('user')
      const { title } = c.req.valid('json')
      // @ts-expect-error: not a variable of this Env
      c.get('nope')
      // @ts-expect-error: a string, not a number
      const _wrong: number = title
      return c.json({ title, author: user.name }, 201)
    })

  it.each(['/handler', '/middleware'])('answers 403 before it looks at the body: %s', async (path) => {
    const as = (role: string, body: string) => app.request(path, post(body, { ...JSON_TYPE, 'x-role': role }))
    for (const body of ['{"title":"n"}', '{}', '{']) expect((await as('reader', body)).status).toBe(403)
    expect((await as('editor', '{}')).status).toBe(400)
    await expect400(await as('editor', '{'), 'Malformed JSON in request body')
    const ok = await as('editor', '{"title":"n"}')
    expect(ok.status).toBe(201)
    expect(await ok.json()).toEqual({ title: 'n', author: 'Ada' })
  })
})
