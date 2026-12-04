// The examples (examples/* in the repository): where to run them in the
// browser, and their numbers (content/bench.json, written by
// `node scripts/bench.mjs --write`). Drawn on the server for the MDX pages, and
// as markdown for the search and llms.txt.
import bench from '../content/bench.json'
import { REPO_URL } from './brand'

const REPO = 'spuntodotnet/boiler'
const BRANCH = 'main'

type Sizes = { files: number; bytes: number; gzip: number }
type BenchPage = {
  path: string
  label: string
  document: Omit<Sizes, 'files'>
  runtime: Sizes
  components: Sizes
  css: Sizes
  ttfb: number
  total: number
  rps: number
  p50: number
  p99: number
}
type BenchApp = { buildSeconds?: number; pages: BenchPage[] }
const apps = bench.apps as Record<string, BenchApp>

export const examples: Record<string, { title: string; file: string }> = {
  store: { title: 'Store', file: 'src/app.tsx' },
  dashboard: { title: 'Dashboard', file: 'src/pages/DashboardPage.tsx' },
  kanban: { title: 'Kanban', file: 'src/pages/BoardPage.tsx' },
  carnet: { title: 'Carnet', file: 'src/app.tsx' },
  docs: { title: 'Docs', file: 'vite.config.ts' },
}

const links = (name: string, file = examples[name]!.file) => {
  const project = `https://stackblitz.com/github/${REPO}/tree/${BRANCH}/examples/${name}`
  return {
    open: `${project}?file=${encodeURIComponent(file)}`,
    embed: `${project}?embed=1&file=${encodeURIComponent(file)}&view=preview`,
    source: `${REPO_URL}/tree/${BRANCH}/examples/${name}`,
    degit: `npx degit ${REPO}/examples/${name} my-${name}`,
  }
}

const kb = (bytes: number) => (bytes ? `${(bytes / 1024).toFixed(1)} kB` : '—')
const ms = (n: number) => (n >= 100 ? `${Math.round(n)} ms` : `${n.toFixed(1)} ms`)
const rps = (n: number) => n.toLocaleString('en-GB')
// a JSON route sends no JavaScript at all; a page always the runtime, and
// maybe none of its own
const yours = (p: BenchPage) => (!p.runtime.gzip ? '—' : p.components.gzip ? kb(p.components.gzip) : '0 kB')

/** Run it in the browser (StackBlitz, folded until asked), or read it. */
export function Example({ name, file }: { name: string; file?: string }) {
  const l = links(name, file)
  return (
    <div className="example">
      <p className="example-links">
        <a href={l.open} target="_blank" rel="noreferrer" className="button">
          Open in StackBlitz
        </a>
        <a href={l.source} target="_blank" rel="noreferrer">
          The source on GitHub
        </a>
      </p>
      {/* folded: StackBlitz boots a whole Node in the page, only when asked */}
      <details className="playground">
        <summary>Run it here: edit the code, see the app</summary>
        <iframe src={l.embed} title={`The ${name} example, running in StackBlitz`} loading="lazy" allow="cross-origin-isolated" />
      </details>
    </div>
  )
}

/** One example's numbers, page by page. */
export function Bench({ name }: { name: string }) {
  const app = apps[name]
  if (!app) return null
  return (
    <>
      <table className="bench">
        <thead>
          <tr>
            <th>Page</th>
            <th className="num" title="Its own client components, gzipped (React and the runtime are counted apart)">Your JS</th>
            <th className="num" title="HTML or JSON, gzipped">Document</th>
            <th className="num">First byte</th>
            <th className="num">Complete</th>
            <th className="num">Req/s</th>
          </tr>
        </thead>
        <tbody>
          {app.pages.map((p) => (
            <tr key={p.path}>
              <td>
                {p.label}
                <br />
                <code>{p.path}</code>
              </td>
              <td className="num">{yours(p)}</td>
              <td className="num">{kb(p.document.gzip)}</td>
              <td className="num">{ms(p.ttfb)}</td>
              <td className="num">{ms(p.total)}</td>
              <td className="num">{rps(p.rps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <BenchConditions build={app.buildSeconds} />
    </>
  )
}

/** Every example, its first page: the docs' overview. */
export function BenchSummary() {
  return (
    <>
      <table className="bench">
        <thead>
          <tr>
            <th>Example</th>
            <th className="num">Your JS</th>
            <th className="num">Runtime</th>
            <th className="num">First byte</th>
            <th className="num">Complete</th>
            <th className="num">Req/s</th>
            <th className="num">Build</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(examples).map(([name, e]) => {
            const app = apps[name]
            const p = app?.pages[0]
            if (!app || !p) return null
            return (
              <tr key={name}>
                <td>
                  <a href={`/docs/examples/${name}`}>{e.title}</a>
                  <br />
                  <small>{p.label}</small>
                </td>
                <td className="num">{yours(p)}</td>
                <td className="num">{kb(p.runtime.gzip)}</td>
                <td className="num">{ms(p.ttfb)}</td>
                <td className="num">{ms(p.total)}</td>
                <td className="num">{rps(p.rps)}</td>
                <td className="num">{app.buildSeconds ? `${app.buildSeconds} s` : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <BenchConditions />
    </>
  )
}

function BenchConditions({ build }: { build?: number }) {
  return (
    <p className="bench-note">
      Measured on {bench.measuredAt} (commit <code>{bench.commit}</code>) by <code>node scripts/bench.mjs</code>: the
      production build served by <code>boiler start</code>, one Node {bench.machine.node} process on {bench.machine.cores}{' '}
      cores ({bench.machine.cpu}), {bench.load.concurrency} clients for {bench.load.seconds} s on the same machine; sizes
      gzipped. {build ? `\`vite build\`: ${build} s. ` : ''}Your machine will say other numbers: run it.
    </p>
  )
}

// The same, as markdown: what the search indexes and llms.txt serves in place
// of the components.
export function examplesMarkdown(text: string) {
  return text
    .replace(/<Example name="(\w+)"(?: file="([^"]+)")? \/>/g, (_, name: string, file?: string) => {
      const l = links(name, file)
      return `Run it in the browser: ${l.open} · source: ${l.source} · locally: \`${l.degit}\``
    })
    .replace(/<Bench name="(\w+)" \/>/g, (_, name: string) => benchTable(apps[name]?.pages ?? []))
    .replace(/<BenchSummary \/>/g, () =>
      benchTable(Object.keys(examples).flatMap((name) => apps[name]?.pages.slice(0, 1).map((p) => ({ ...p, label: `${name}: ${p.label}` })) ?? [])),
    )
}

function benchTable(pages: BenchPage[]) {
  return [
    `| Page | Your JS | Runtime | Document | First byte | Complete | Req/s |`,
    `|---|---|---|---|---|---|---|`,
    ...pages.map((p) => `| ${p.label} (\`${p.path}\`) | ${yours(p)} | ${kb(p.runtime.gzip)} | ${kb(p.document.gzip)} | ${ms(p.ttfb)} | ${ms(p.total)} | ${rps(p.rps)} |`),
    '',
    `(measured ${bench.measuredAt}, Node ${bench.machine.node}, ${bench.machine.cores} cores, ${bench.load.concurrency} clients; gzipped)`,
  ].join('\n')
}
