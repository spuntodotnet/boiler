'use client'

import { useState } from 'react'
import type { SearchEntry } from './docs'

// The search runs in the browser, on /search.json: fetched once, at the first keystroke.
let index: Promise<SearchEntry[]> | undefined

export function Search() {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchEntry[]>([])

  async function search(value: string) {
    setQuery(value)
    index ??= fetch('/search.json').then((r) => r.json())
    const words = value.toLowerCase().split(/\s+/).filter(Boolean)
    const all = await index
    setHits(words.length ? all.filter((e) => words.every((w) => `${e.title} ${e.text}`.toLowerCase().includes(w))) : [])
  }

  return (
    <div className="search">
      <input type="search" placeholder="Search" value={query} onChange={(e) => search(e.target.value)} />
      {hits.length > 0 && (
        <ul>
          {hits.map((h) => (
            <li key={h.href}>
              <a href={h.href} onClick={() => search('')}>{h.title}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
