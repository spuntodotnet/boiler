// The examples (examples/* in the repository), to run in the browser: a page of the docs names one by a bookmark to it
// in StackBlitz (pages/DocPage.tsx), drawn here as its playground. Their numbers are tables of the docs, written in
// the CMS from content/bench.json (scripts/docs-bench.ts).
import { REPO_URL } from './brand'

const REPO = 'spuntodotnet/boiler'
const BRANCH = 'main'

const links = (name: string, file: string) => {
  const project = `https://stackblitz.com/github/${REPO}/tree/${BRANCH}/examples/${name}`
  return {
    open: `${project}?file=${encodeURIComponent(file)}`,
    embed: `${project}?embed=1&file=${encodeURIComponent(file)}&view=preview`,
    source: `${REPO_URL}/tree/${BRANCH}/examples/${name}`,
  }
}

/** Run it in the browser (StackBlitz, folded until asked), or read it. */
export function Example({ name, file }: { name: string; file: string }) {
  const l = links(name, file)
  return (
    <div className="example">
      <p className="example-links">
        <a href={l.open} target="_blank" rel="noreferrer" className="button">
          Open in StackBlitz
        </a>
        <a href={l.source} target="_blank" rel="noreferrer">
          The source on GitHub
        </a>
      </p>
      {/* folded: StackBlitz boots a whole Node in the page, only when asked */}
      <details className="playground">
        <summary>Run it here: edit the code, see the app</summary>
        <iframe src={l.embed} title={`The ${name} example, running in StackBlitz`} loading="lazy" allow="cross-origin-isolated" />
      </details>
    </div>
  )
}
