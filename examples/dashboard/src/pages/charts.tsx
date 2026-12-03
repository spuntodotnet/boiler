// Charts drawn on the server, as SVG and HTML: no chart library goes to the
// browser. Hover shows a value (an SVG <title>, a CSS marker); every value is in
// a table too.

const number = (n: number) => n.toLocaleString('en-GB')
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// round steps for the y axis: 1, 2 or 5 × a power of ten
function ticks(max: number, count = 4) {
  const raw = max / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

export function AreaChart({ points, label }: { points: { date: string; visits: number }[]; label: string }) {
  const W = 720
  const H = 240
  const m = { top: 12, right: 12, bottom: 28, left: 48 }
  const ys = ticks(Math.max(...points.map((p) => p.visits)))
  const top = ys.at(-1)!
  const step = (W - m.left - m.right) / Math.max(points.length - 1, 1)
  const x = (i: number) => m.left + i * step
  const y = (v: number) => H - m.bottom - (v / top) * (H - m.top - m.bottom)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.visits).toFixed(1)}`).join('')
  const area = `${line}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`
  const labelled = [0, Math.floor((points.length - 1) / 2), points.length - 1]
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {ys.map((v) => (
          <g key={v} className="grid">
            <line x1={m.left} x2={W - m.right} y1={y(v)} y2={y(v)} />
            <text x={m.left - 8} y={y(v)} dy="0.32em" textAnchor="end">{number(v)}</text>
          </g>
        ))}
        {labelled.map((i) => (
          <text key={i} className="axis" x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
            {shortDate(points[i]!.date)}
          </text>
        ))}
        <path d={area} className="area" />
        <path d={line} className="line" />
        {points.map((p, i) => (
          <g key={p.date} className="hit">
            <rect x={x(i) - step / 2} y={m.top} width={step} height={H - m.top - m.bottom} />
            <line x1={x(i)} x2={x(i)} y1={m.top} y2={y(0)} />
            <circle cx={x(i)} cy={y(p.visits)} r={4} />
            <title>{`${shortDate(p.date)}: ${number(p.visits)} visits`}</title>
          </g>
        ))}
      </svg>
      <details>
        <summary>As a table</summary>
        <table>
          <thead><tr><th>Day</th><th>Visits</th></tr></thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.date}><td>{shortDate(p.date)}</td><td className="num">{number(p.visits)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

// A ranking: the bar is the value's share of the largest, the number beside it.
export function BarList({ rows, head }: { rows: { label: string; visits: number }[]; head: string }) {
  const max = Math.max(...rows.map((r) => r.visits))
  return (
    <table className="bars">
      <thead><tr><th>{head}</th><th className="num">Visits</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td>
              <span className="bar" style={{ width: `${(r.visits / max) * 100}%` }} />
              <span className="bar-label">{r.label}</span>
            </td>
            <td className="num">{number(r.visits)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export { number }
