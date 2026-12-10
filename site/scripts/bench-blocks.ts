// The examples' numbers (content/bench.json, written by `node scripts/bench.mjs --write`) as blocks of Spunto CMS:
// a table per example, page by page, and one of every example's first page, each followed by how they were measured.
// scripts/docs-import.ts wrote them in the docs; scripts/docs-bench.ts writes them again after a new measure.
import { SITE_URL } from '../src/origin.ts'

export type Span = { text: string; bold?: true; italic?: true; code?: true; strike?: true; link?: string; mention?: string }
export type Block = { id?: string; type: string; indent: number; text?: Span[]; level?: number; checked?: boolean; code?: string; language?: string; rows?: Span[][][]; headerRow?: boolean; url?: string; title?: string }

type Sizes = { files: number; bytes: number; gzip: number }
type BenchPage = { path: string; label: string; document: Omit<Sizes, 'files'>; runtime: Sizes; components: Sizes; ttfb: number; total: number; rps: number }
export type Bench = {
  measuredAt: string
  commit: string
  machine: { node: string; cores: number; cpu: string }
  load: { concurrency: number; seconds: number }
  apps: Record<string, { buildSeconds?: number; pages: BenchPage[] }>
}

/** The examples, in the order of the docs, and the file StackBlitz opens. */
export const EXAMPLES: Record<string, { title: string; file: string }> = {
  store: { title: 'Store', file: 'src/app.tsx' },
  dashboard: { title: 'Dashboard', file: 'src/pages/DashboardPage.tsx' },
  kanban: { title: 'Kanban', file: 'src/pages/BoardPage.tsx' },
  carnet: { title: 'Carnet', file: 'src/app.tsx' },
  docs: { title: 'Docs', file: 'vite.config.ts' },
}

const kb = (bytes: number) => (bytes ? `${(bytes / 1024).toFixed(1)} kB` : '—')
const ms = (n: number) => (n >= 100 ? `${Math.round(n)} ms` : `${n.toFixed(1)} ms`)
const rps = (n: number) => n.toLocaleString('en-GB')
// a JSON route sends no JavaScript at all; a page always the runtime, and maybe none of its own
const yours = (p: BenchPage) => (!p.runtime.gzip ? '—' : p.components.gzip ? kb(p.components.gzip) : '0 kB')
const cell = (text: string): Span[] => [{ text }]
const head = (...titles: string[]) => titles.map(cell)

/** The headers of the two tables: how docs-bench.ts finds them in a page. */
export const BENCH_HEADS = { example: 'Page|Your JS|Document|First byte|Complete|Req/s', summary: 'Example|Your JS|Runtime|First byte|Complete|Req/s|Build' }
export const BENCH_NOTE = 'Measured on '

function note(bench: Bench, build?: number): Block {
  return {
    type: 'paragraph',
    indent: 0,
    text: [
      { text: `${BENCH_NOTE}${bench.measuredAt} (commit ` },
      { text: bench.commit, code: true },
      { text: ') by ' },
      { text: 'node scripts/bench.mjs', code: true },
      { text: ': the production build served by ' },
      { text: 'boiler start', code: true },
      { text: `, one Node ${bench.machine.node} process on ${bench.machine.cores} cores (${bench.machine.cpu}), ${bench.load.concurrency} clients for ${bench.load.seconds} s on the same machine; sizes gzipped. ` },
      ...(build ? [{ text: 'vite build', code: true as const }, { text: `: ${build} s. ` }] : []),
      { text: 'Your machine will say other numbers: run it.' },
    ],
  }
}

/** `<Bench name />`: an example's numbers, page by page, and how they were measured. */
export function benchBlocks(bench: Bench, name: string): Block[] {
  const app = bench.apps[name]
  if (!app) return []
  const rows = app.pages.map((p) => [[{ text: `${p.label} ` }, { text: p.path, code: true as const }], cell(yours(p)), cell(kb(p.document.gzip)), cell(ms(p.ttfb)), cell(ms(p.total)), cell(rps(p.rps))])
  return [{ type: 'table', indent: 0, headerRow: true, rows: [head(...BENCH_HEADS.example.split('|')), ...rows] }, note(bench, app.buildSeconds)]
}

/** `<BenchSummary />`: every example, its first page. */
export function benchSummaryBlocks(bench: Bench): Block[] {
  const rows = Object.entries(EXAMPLES).flatMap(([name, e]) => {
    const app = bench.apps[name]
    const p = app?.pages[0]
    if (!app || !p) return []
    return [[[{ text: e.title, link: `${SITE_URL}/docs/examples/${name}` }, { text: ` ${p.label}` }], cell(yours(p)), cell(kb(p.runtime.gzip)), cell(ms(p.ttfb)), cell(ms(p.total)), cell(rps(p.rps)), cell(app.buildSeconds ? `${app.buildSeconds} s` : '—')]]
  })
  return [{ type: 'table', indent: 0, headerRow: true, rows: [head(...BENCH_HEADS.summary.split('|')), ...rows] }, note(bench)]
}
