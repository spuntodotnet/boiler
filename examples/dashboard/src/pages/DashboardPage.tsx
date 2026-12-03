import { Suspense } from 'react'
import { LiveTile } from '../components/LiveTile'
import { type Range, warehouse } from '../warehouse'
import { AreaChart, BarList, number } from './charts'

const ranges: Range[] = ['7d', '30d', '90d']

// The page's shell (the title, the range links, the frames of the panels) goes
// out at once; each panel follows when its query answers, in the same response.
export function DashboardPage({ range }: { range: Range }) {
  return (
    <>
      <header className="top">
        <h1>Pulse</h1>
        <nav className="ranges" aria-label="Range">
          {ranges.map((r) => (
            <a key={r} href={`/?range=${r}`} aria-current={r === range ? 'page' : undefined}>
              {r}
            </a>
          ))}
        </nav>
      </header>
      <section className="tiles">
        <LiveTile />
        <Suspense fallback={<TilesSkeleton />}>
          <Totals range={range} />
        </Suspense>
      </section>
      <section className="panel">
        <h2>Visits per day</h2>
        <Suspense fallback={<div className="skeleton chart-skeleton" />}>
          <Traffic range={range} />
        </Suspense>
      </section>
      <div className="columns">
        <section className="panel">
          <h2>Top pages</h2>
          <Suspense fallback={<div className="skeleton list-skeleton" />}>
            <TopPages range={range} />
          </Suspense>
        </section>
        <section className="panel">
          <h2>Countries</h2>
          <Suspense fallback={<div className="skeleton list-skeleton" />}>
            <Countries range={range} />
          </Suspense>
        </section>
      </div>
    </>
  )
}

async function Totals({ range }: { range: Range }) {
  const t = await warehouse.totals(range)
  const change = `${t.change >= 0 ? '▲' : '▼'} ${Math.abs(t.change * 100).toFixed(1)}%`
  return (
    <>
      <div className="tile">
        <p>Visits</p>
        <strong>{number(t.visits)}</strong>
        <small>{change} on the {range} before</small>
      </div>
      <div className="tile">
        <p>Sign-ups</p>
        <strong>{number(t.signups)}</strong>
      </div>
      <div className="tile">
        <p>Conversion</p>
        <strong>{(t.conversion * 100).toFixed(2)}%</strong>
      </div>
    </>
  )
}

function TilesSkeleton() {
  return [1, 2, 3].map((i) => <div key={i} className="tile skeleton" />)
}

async function Traffic({ range }: { range: Range }) {
  return <AreaChart points={await warehouse.traffic(range)} label={`Visits per day, the last ${range}`} />
}

async function TopPages({ range }: { range: Range }) {
  return <BarList rows={await warehouse.topPages(range)} head="Page" />
}

async function Countries({ range }: { range: Range }) {
  return <BarList rows={await warehouse.countries(range)} head="Country" />
}
