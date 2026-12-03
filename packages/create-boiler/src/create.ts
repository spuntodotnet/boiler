// Copies the template into a new folder and names the app after it.
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TEMPLATE = fileURLToPath(new URL('../template', import.meta.url))
// The template is also a workspace of Boiler's repository, built and typechecked there: what that leaves in it
// is not part of the app.
const SKIPPED = new Set(['node_modules', 'dist'])
// npm leaves dotfiles named .gitignore out of a package (and turns them into .npmignore): they travel renamed.
const DOTFILES: Record<string, string> = { _gitignore: '.gitignore', _dockerignore: '.dockerignore' }
// The template's name, written where the app's goes (package.json, README, title, API docs).
const PLACEHOLDER = 'boiler-app'
const NAMED = ['package.json', 'README.md', 'src/app.tsx', 'src/api.ts']

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string
}

/** A folder that won't do, or null: one that doesn't exist, or is empty (but for a .git). */
export function checkTarget(dir: string): string | null {
  if (!existsSync(dir)) return null
  const entries = readdirSync(dir).filter((entry) => entry !== '.git')
  return entries.length ? `${dir} exists and is not empty` : null
}

/** An npm package name from a folder name: `My App` → `my-app`. */
export function packageName(dir: string) {
  const name = path
    .basename(path.resolve(dir))
    .toLowerCase()
    .replace(/[^a-z0-9._~-]+/g, '-')
    .replace(/^[._-]+|-+$/g, '')
  return name || PLACEHOLDER
}

export function create(dir: string) {
  const problem = checkTarget(dir)
  if (problem) throw new Error(problem)
  cpSync(TEMPLATE, dir, {
    recursive: true,
    filter: (source) => !SKIPPED.has(path.relative(TEMPLATE, source).split(path.sep)[0]),
  })
  for (const [from, to] of Object.entries(DOTFILES)) renameSync(path.join(dir, from), path.join(dir, to))

  const name = packageName(dir)
  for (const file of NAMED) {
    const target = path.join(dir, file)
    writeFileSync(target, readFileSync(target, 'utf8').replaceAll(PLACEHOLDER, name))
  }
  // In the repository the template uses the workspace's package; an app uses the release this one came with (the
  // two are published together, with the same version).
  const pkgPath = path.join(dir, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  pkg.dependencies['@spunto/boiler'] = `^${version}`
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  return { name }
}
