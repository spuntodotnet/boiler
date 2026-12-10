import type { DocSnapshot } from '@spunto/boiler/docs'
import { DocsFrame } from './DocPage'

export function NotFoundPage({ docs }: { docs: DocSnapshot | null }) {
  return (
    <DocsFrame docs={docs} kicker="404" title="Nothing here">
      <p>
        This page doesn’t exist. The <a href="/docs">docs</a> start here, and the search on the left finds the rest.
      </p>
    </DocsFrame>
  )
}
