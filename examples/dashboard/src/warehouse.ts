// A pretend analytics warehouse: every query takes the time a real one would
// (a few hundred milliseconds to more than a second), which is what the page's
// streaming is about. The numbers are generated, the same ones every day.
import { z } from '@spunto/boiler/api'

export const Range = z.enum(['7d', '30d', '90d']).meta({ id: 'Range' })
export type Range = z.infer<typeof Range>
export const days: Record<Range, number> = { '7d': 7, '30d': 30, '90d': 90 }

export const Point = z.object({ date: z.string(), visits: z.number().int() }).meta({ id: 'Point' })
export const Totals = z
  .object({ visits: z.number().int(), signups: z.number().int(), conversion: z.number(), change: z.number() })
  .meta({ id: 'Totals' })
export const Row = z.object({ label: z.string(), visits: z.number().int() }).meta({ id: 'Row' })

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// a small deterministic generator: the same series on every machine
function noise(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function day(offset: number) {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - offset)
  return d
}

function visitsOn(date: Date) {
  const n = Math.floor(date.getTime() / 86_400_000)
  const weekend = [0, 6].includes(date.getUTCDay()) ? 0.62 : 1
  const trend = 1 + (n % 365) / 900
  return Math.round(1800 * weekend * trend * (0.85 + noise(n) * 0.3))
}

function series(range: Range) {
  return Array.from({ length: days[range] }, (_, i) => {
    const date = day(days[range] - 1 - i)
    return { date: date.toISOString().slice(0, 10), visits: visitsOn(date) }
  })
}

const pages = ['/', '/pricing', '/docs', '/docs/quickstart', '/blog/rsc-on-hono', '/changelog', '/about', '/careers']
const countries = ['France', 'United States', 'Germany', 'United Kingdom', 'Canada', 'Japan', 'Brazil']

function split(labels: string[], total: number, salt: number) {
  const weights = labels.map((_, i) => (1 / (i + 1.4)) * (0.8 + noise(i * 31 + salt) * 0.4))
  const sum = weights.reduce((a, b) => a + b, 0)
  return labels
    .map((label, i) => ({ label, visits: Math.round((total * weights[i]!) / sum) }))
    .sort((a, b) => b.visits - a.visits)
}

const total = (range: Range) => series(range).reduce((a, p) => a + p.visits, 0)

export const warehouse = {
  async totals(range: Range) {
    await sleep(120)
    const visits = total(range)
    const before = Array.from({ length: days[range] }, (_, i) => visitsOn(day(days[range] * 2 - 1 - i))).reduce((a, b) => a + b, 0)
    const signups = Math.round(visits * 0.031)
    return { visits, signups, conversion: signups / visits, change: (visits - before) / before }
  },
  async traffic(range: Range) {
    await sleep(450)
    return series(range)
  },
  async topPages(range: Range) {
    await sleep(900)
    return split(pages, total(range), 7)
  },
  async countries(range: Range) {
    await sleep(1400)
    return split(countries, total(range), 3)
  },
  // visitors on the site right now: what the live tile polls
  async live() {
    const t = Math.floor(Date.now() / 2000)
    return { visitors: Math.round(40 + noise(t) * 25), at: new Date().toISOString() }
  },
}
