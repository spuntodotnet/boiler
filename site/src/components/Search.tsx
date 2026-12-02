'use client'

import { hc } from 'hono/client'
import { useEffect, useRef, useState } from 'react'
import type { Api } from '../server/api'

type Hit = { title: string; href: string; section: string; excerpt: string }

// The docs search: results as you type, from this site's API with Hono's typed
// client. Without JavaScript the form still works: it goes to /search.
export function Search(props: { initial?: string }) {
  const [q, setQ] = useState(props.initial ?? '')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const query = q.trim()
    if (query.length < 2) return setHits(null)
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const client = hc<Api>(`${location.origin}/api`)
      const res = await client.search.$get({ query: { q: query } }, { init: { signal: controller.signal } }).catch(() => null)
      if (res?.status === 200) setHits(await res.json())
    }, 120)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [q])

  useEffect(() => {
    const close = (e: MouseEvent) => box.current?.contains(e.target as Node) || setOpen(false)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [])

  return (
    <form ref={box} action="/search" className="search" role="search" onSubmit={(e) => hits?.[0] && (e.preventDefault(), go(hits[0].href))}>
      <input
        name="q"
        type="search"
        value={q}
        onChange={(e) => (setQ(e.target.value), setOpen(true))}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        placeholder="Search the docs"
        aria-label="Search the docs"
        autoComplete="off"
      />
      {open && hits && (
        <ul className="hits">
          {hits.length === 0 && <li className="none">Nothing for “{q.trim()}”</li>}
          {hits.map((hit) => (
            <li key={hit.href}>
              <a href={hit.href} onClick={() => setOpen(false)}>
                <span className="hit-title">{hit.title}</span>
                <span className="hit-section">{hit.section}</span>
                <span className="hit-excerpt">{hit.excerpt}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </form>
  )

  function go(href: string) {
    setOpen(false)
    history.pushState(null, '', href)
  }
}
