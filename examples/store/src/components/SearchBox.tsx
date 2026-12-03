'use client'

import { navigate, useNavigation } from '@spunto/boiler/navigation'
import { useRef } from 'react'
import type { CatalogQuery } from '../catalog'

// The search form. Without JavaScript it is a GET form: submit, and the server
// renders `/?q=…`. With it, every change navigates (replacing the history
// entry, a newer keystroke winning) and the list dims while the next one comes.
export function SearchBox(props: { query: CatalogQuery; categories: Record<string, string> }) {
  const form = useRef<HTMLFormElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const { pending } = useNavigation()

  function update(delay: number) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const params = new URLSearchParams()
      for (const [key, value] of new FormData(form.current!)) if (value && value !== 'featured') params.set(key, String(value))
      navigate(`/?${params}`, { replace: true })
    }, delay)
  }

  return (
    <form ref={form} action="/" className="search" data-pending={pending || undefined} onSubmit={(e) => (e.preventDefault(), update(0))}>
      <input type="search" name="q" defaultValue={props.query.q} placeholder="Search: kenya, grinder…" aria-label="Search" onChange={() => update(150)} />
      <select name="category" defaultValue={props.query.category ?? ''} aria-label="Category" onChange={() => update(0)}>
        <option value="">Everything</option>
        {Object.entries(props.categories).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <select name="sort" defaultValue={props.query.sort ?? 'featured'} aria-label="Sort" onChange={() => update(0)}>
        <option value="featured">Featured</option>
        <option value="price-asc">Price, low to high</option>
        <option value="price-desc">Price, high to low</option>
        <option value="name">Name</option>
      </select>
      <noscript>
        <button>Search</button>
      </noscript>
    </form>
  )
}
