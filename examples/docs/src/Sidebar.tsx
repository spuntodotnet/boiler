'use client'

import { useLocation } from '@spunto/boiler/navigation'

// A client component for the one thing the server doesn't redraw on a static host: which link is the page's.
export function Sidebar({ links }: { links: { href: string; title: string }[] }) {
  const { pathname } = useLocation()
  return (
    <nav className="sidebar">
      {links.map((l) => (
        <a key={l.href} href={l.href} aria-current={l.href === pathname ? 'page' : undefined}>
          {l.title}
        </a>
      ))}
    </nav>
  )
}
