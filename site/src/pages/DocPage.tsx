import type { ComponentProps } from 'react'
import { CopyButton } from '../components/CopyButton'
import { Search } from '../components/Search'
import { type DocPage as Page, pages, sections } from '../docs'
import { REPO_URL } from '../brand'
import { Bench, BenchSummary, Example } from '../examples'

// MDX elements, drawn on the server: code blocks get a copy button (the only
// JavaScript of a docs page with the search), outside links a new tab; the
// examples' pages get their playground and their numbers.
const components = {
  Example,
  Bench,
  BenchSummary,
  pre: (props: ComponentProps<'pre'>) => (
    <div className="code">
      <pre {...props} />
      <CopyButton />
    </div>
  ),
  a: ({ href = '', ...props }: ComponentProps<'a'>) =>
    /^https?:/.test(href) ? <a href={href} target="_blank" rel="noreferrer" {...props} /> : <a href={href} {...props} />,
}

export function DocPage({ page }: { page: Page }) {
  const index = pages.indexOf(page)
  const prev = pages[index - 1]
  const next = pages[index + 1]
  return (
    <div className="docs">
      <DocsNav current={page.href} />
      <article className="prose">
        <p className="kicker">{page.section}</p>
        <h1>{page.title}</h1>
        <p className="lede">{page.description}</p>
        <page.Content components={components} />
        <nav className="pager">
          {prev ? (
            <a href={prev.href}>
              <small>Previous</small>
              {prev.title}
            </a>
          ) : (
            <span />
          )}
          {next && (
            <a href={next.href} className="next">
              <small>Next</small>
              {next.title}
            </a>
          )}
        </nav>
        <p className="edit">
          <a href={`${REPO_URL}/edit/main/site/content/docs/${page.slug}.mdx`}>Edit this page on GitHub</a>
        </p>
      </article>
    </div>
  )
}

export function DocsNav(props: { current?: string; query?: string }) {
  const contents = sections.map((section) => (
    <div key={section.title} className="nav-section">
      <p>{section.title}</p>
      <ul>
        {section.pages.map((p) => (
          <li key={p.href}>
            <a href={p.href} aria-current={p.href === props.current ? 'page' : undefined}>
              {p.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  ))
  // the contents twice: always shown beside the page, folded above it on a phone
  return (
    <aside className="sidebar">
      <Search initial={props.query} />
      <nav className="contents wide">{contents}</nav>
      <details className="contents narrow">
        <summary>Contents</summary>
        {contents}
      </details>
    </aside>
  )
}
