import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { docs, openapi, route, z } from '../src/api'

const Item = z
  .object({
    id: z.number().int().meta({ description: 'The id', example: 7 }),
    name: z.string(),
    tags: z.array(z.string()).default([]),
  })
  .meta({ id: 'Item', description: 'An item' })
const Error = z.object({ error: z.string() }).meta({ id: 'Error' })

const app = new Hono()
  .get(
    '/items/:id',
    route(
      {
        summary: 'Read an item',
        tags: ['Items'],
        param: z.object({ id: z.coerce.number().int().meta({ description: 'Its id' }) }),
        query: z.object({ full: z.enum(['yes', 'no']).optional() }),
        responses: { 200: Item, 404: { schema: Error, description: 'No such item' } },
      },
      (c) => {
        const { id } = c.req.valid('param')
        return id === 0 ? c.json({ error: 'none' }, 404) : c.json({ id, name: 'x', tags: [] }, 200)
      },
    ),
  )
  .post(
    '/items',
    route({ json: Item.omit({ id: true }), responses: { 201: Item } }, (c) =>
      c.json({ id: 1, ...c.req.valid('json') }, 201),
    ),
  )
  .delete('/items/:id', route({ hidden: true, responses: { 204: { description: 'Gone' } } }, (c) => c.body(null, 204)))
  .get('/plain', (c) => c.text('not described'))
  .get('/middleware/:n', route({ param: z.object({ n: z.coerce.number() }) }), (c) =>
    c.json({ double: c.req.valid('param').n * 2 }),
  )

docs(app, { title: 'Test API', basePath: '/' })

describe('route()', () => {
  it('validates and coerces the inputs', async () => {
    const res = await app.request('/items/12')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 12, name: 'x', tags: [] })
  })

  it('answers 400 with the first issue and all of them', async () => {
    const res = await app.request('/items/abc')
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.issues[0].path).toBe('id')
    expect(body.error).toBe(body.issues[0].message)
  })

  it('validates a JSON body, applying defaults', async () => {
    const ok = await app.request('/items', { method: 'POST', body: JSON.stringify({ name: 'n' }), headers: { 'content-type': 'application/json' } })
    expect(ok.status).toBe(201)
    expect(await ok.json()).toEqual({ id: 1, name: 'n', tags: [] })
    const bad = await app.request('/items', { method: 'POST', body: JSON.stringify({}), headers: { 'content-type': 'application/json' } })
    expect(bad.status).toBe(400)
  })

  it('also works as a middleware', async () => {
    expect(await (await app.request('/middleware/21')).json()).toEqual({ double: 42 })
    expect((await app.request('/middleware/x')).status).toBe(400)
  })
})

describe('openapi()', () => {
  const doc = openapi(app, { title: 'Test API', version: '2.0.0', basePath: '/api' })

  it('describes the routes route() carries, and only those', () => {
    expect(doc.openapi).toBe('3.1.0')
    expect(doc.info).toEqual({ title: 'Test API', version: '2.0.0' })
    expect(doc.servers).toEqual([{ url: '/api' }])
    expect(Object.keys(doc.paths).sort()).toEqual(['/items', '/items/{id}', '/middleware/{n}'])
  })

  it('turns path and query schemas into parameters', () => {
    const op = doc.paths['/items/{id}'].get
    expect(op.summary).toBe('Read an item')
    expect(op.tags).toEqual(['Items'])
    expect(op.parameters).toEqual([
      { name: 'id', in: 'path', required: true, description: 'Its id', schema: { type: 'integer' } },
      { name: 'full', in: 'query', required: false, schema: { type: 'string', enum: ['yes', 'no'] } },
    ])
  })

  it('lifts named schemas into components, with their meta', () => {
    const op = doc.paths['/items/{id}'].get
    expect(op.responses['200']).toEqual({
      description: 'An item',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } },
    })
    expect(op.responses['404'].description).toBe('No such item')
    expect(op.responses['400'].content['application/json'].schema).toEqual({ $ref: '#/components/schemas/ValidationError' })
    const item = doc.components.schemas.Item
    expect(item.description).toBe('An item')
    expect(item.properties.id).toEqual({ type: 'integer', description: 'The id', example: 7 })
  })

  it('names the input shape <id>Input when it differs, whatever the order', () => {
    // a body route declared before the response that uses the same schema
    const first = new Hono()
      .post('/a', route({ json: Item, responses: { 204: { description: 'ok' } } }, (c) => c.body(null, 204)))
      .get('/b', route({ responses: { 200: Item } }, (c) => c.json({ id: 1, name: 'n', tags: [] }, 200)))
    const d = openapi(first, { title: 't' })
    expect(d.paths['/b'].get.responses['200'].content['application/json'].schema.$ref).toBe('#/components/schemas/Item')
    expect(d.paths['/a'].post.requestBody.content['application/json'].schema.$ref).toBe('#/components/schemas/ItemInput')
    expect(d.components.schemas.ItemInput.required).toEqual(['id', 'name'])
  })

  it('keeps input and output shapes apart when they differ', () => {
    // `tags` has a default: optional in a request body, always there in a response
    const body = doc.paths['/items'].post.requestBody.content['application/json'].schema
    expect(body.required).toEqual(['name'])
    expect(doc.components.schemas.Item.required).toContain('tags')
  })

  it('serves the document and a docs page', async () => {
    const json = await (await app.request('/openapi.json')).json()
    expect(json.paths['/items/{id}']).toBeDefined()
    const html = await (await app.request('/docs')).text()
    expect(html).toContain('data-url="/openapi.json"')
  })
})
