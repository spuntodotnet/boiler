// The services layer: the only code that touches the data. The Hono API and
// the Server Components both call it, with no HTTP between them.
import { readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { Article } from './schemas'

// In memory for the demo: a real app would have a database (Drizzle, Kysely…).
const likes = new Map<string, number>()
const subscribers = new Set<string>()

async function load(): Promise<Article[]> {
  const raw = await readFile(path.join(process.cwd(), 'content/articles.json'), 'utf8')
  const articles: Omit<Article, 'likes'>[] = JSON.parse(raw)
  return articles.map((a) => ({ ...a, likes: likes.get(a.slug) ?? 0 }))
}

export const articles = {
  async list() {
    return (await load()).sort((a, b) => b.date.localeCompare(a.date))
  },
  async get(slug: string) {
    return (await load()).find((a) => a.slug === slug) ?? null
  },
  async like(slug: string) {
    if (!(await articles.get(slug))) return null
    const n = (likes.get(slug) ?? 0) + 1
    likes.set(slug, n)
    return n
  },
}

export const newsletter = {
  async subscribe(email: string) {
    subscribers.add(email.toLowerCase())
    return subscribers.size
  },
  async count() {
    return subscribers.size
  },
}

// A slow source (a third-party API, a heavy query…), to show streaming.
export async function serverStats() {
  await new Promise((r) => setTimeout(r, 1500))
  return {
    node: process.version,
    host: os.hostname(),
    uptime: Math.round(os.uptime() / 60),
    renderedAt: new Date().toLocaleTimeString('en-GB', { timeZone: 'UTC' }) + ' UTC',
  }
}
