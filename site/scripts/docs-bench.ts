// Writes the examples' numbers (content/bench.json, after `node scripts/bench.mjs --write`) into their tables in the
// docs, in Spunto CMS: on « Examples » the table of every example, on each example's page its own, each with the line
// that says how they were measured. Only those blocks change; the rest of the pages is the CMS's. Then publishes them.
//
//   CMS_API_KEY=… npm run docs:bench -w boiler-site        (an editor's key)
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { CMS_COLLECTION, CMS_URL, CMS_WORKSPACE } from '../src/docs-config.ts'
import { type Bench, BENCH_HEADS, BENCH_NOTE, type Block, benchBlocks, benchSummaryBlocks, EXAMPLES } from './bench-blocks.ts'

const key = process.env.CMS_API_KEY
if (!key) throw new Error('CMS_API_KEY: an editor\'s key of the workspace')
const bench: Bench = JSON.parse(await readFile(path.resolve(import.meta.dirname, '../content/bench.json'), 'utf8'))

async function cms<T>(method: string, route: string, body?: unknown): Promise<T> {
  const res = await fetch(`${CMS_URL}/workspaces/${CMS_WORKSPACE}${route}`, {
    method,
    headers: { authorization: `Bearer ${key}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${await res.text()}`)
  return (res.status === 204 ? undefined : res.json()) as Promise<T>
}

type Item = { id: string; title: string; properties: Record<string, unknown>; blocks: { blocks: Block[] } }
const text = (b?: Block) => (b?.text ?? []).map((s) => s.text).join('')
const headOf = (b: Block) => (b.rows?.[0] ?? []).map((c) => c.map((s) => s.text).join('')).join('|')

/** The pages of the list that have numbers: « Examples » and each example, by slug. */
async function pages(): Promise<Item[]> {
  const out: Item[] = []
  const level = async (parentId?: string) => {
    const q = new URLSearchParams({ limit: '200', ...(parentId && { parentId }) })
    const r = await cms<{ rows: { id: string; hasChildren: boolean }[] }>('GET', `/collections/${CMS_COLLECTION}/pages?${q}`)
    for (const row of r.rows) {
      const item = await cms<Item>('GET', `/items/${row.id}`)
      if (String(item.properties.slug ?? '').startsWith('examples')) out.push(item)
      if (row.hasChildren) await level(row.id)
    }
  }
  await level()
  return out
}

for (const item of await pages()) {
  const slug = String(item.properties.slug)
  const name = slug.slice('examples/'.length)
  const [table, line] = slug === 'examples' ? benchSummaryBlocks(bench) : name in EXAMPLES ? benchBlocks(bench, name) : []
  if (!table || !line) continue
  const blocks = item.blocks.blocks
  const i = blocks.findIndex((b) => b.type === 'table' && headOf(b) === headOf(table))
  if (i < 0) {
    console.log(`${slug}: no table of numbers (${slug === 'examples' ? BENCH_HEADS.summary : BENCH_HEADS.example}), left as it is`)
    continue
  }
  // the table and the line under it, updated in place: what anyone wrote around them stays
  const operations = [{ op: 'update', id: blocks[i]!.id, block: table }]
  if (text(blocks[i + 1]).startsWith(BENCH_NOTE)) operations.push({ op: 'update', id: blocks[i + 1]!.id, block: line })
  await cms('PATCH', `/items/${item.id}`, { operations })
  await cms('PUT', `/items/${item.id}/publication`)
  console.log(`${slug}: numbers of ${bench.measuredAt} written, published`)
}
