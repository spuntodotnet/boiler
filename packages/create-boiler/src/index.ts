#!/usr/bin/env node
// `npm create @spunto/boiler`: a new Boiler app in a folder, its dependencies installed, a Git repository.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs, styleText } from 'node:util'
import { checkTarget, create } from './create.js'

const USAGE = `usage: create-boiler [folder] [--no-install] [--no-git]

  folder        where to create the app (asked when missing)
  --no-install  don't install the dependencies
  --no-git      don't initialise a Git repository

With npm, flags go after --: npm create @spunto/boiler@latest my-app -- --no-install`

let args
try {
  args = parseArgs({
    allowPositionals: true,
    allowNegative: true,
    options: { install: { type: 'boolean', default: true }, git: { type: 'boolean', default: true }, help: { type: 'boolean', short: 'h' } },
  })
} catch (error) {
  console.error(`${(error as Error).message}\n\n${USAGE}`)
  process.exit(1)
}
if (args.values.help) {
  console.log(USAGE)
  process.exit(0)
}

let dir = args.positionals[0]
if (!dir) {
  if (!process.stdin.isTTY) {
    console.error(`A folder is needed.\n\n${USAGE}`)
    process.exit(1)
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  dir = (await rl.question(`Folder of the app ${styleText('dim', '(my-app)')}: `)).trim() || 'my-app'
  rl.close()
}

const problem = checkTarget(dir)
if (problem) {
  console.error(`${problem}: choose another folder.`)
  process.exit(1)
}
create(dir)
console.log(`\n${styleText('green', '✔')} A Boiler app in ${styleText('bold', dir)}`)

// The package manager that ran us (`npm create`, `pnpm create`…) installs, and is the one the next steps name.
const agent = process.env.npm_config_user_agent?.split('/')[0]
const pm = agent && ['npm', 'pnpm', 'yarn', 'bun'].includes(agent) ? agent : 'npm'
const run = (script: string) => (pm === 'npm' ? `npm run ${script}` : `${pm} ${script}`)
const exec = (command: string, commandArgs: string[], stdio: 'inherit' | 'ignore' = 'inherit') =>
  spawnSync(command, commandArgs, { cwd: dir, stdio, shell: process.platform === 'win32' }).status === 0

let installed = false
if (args.values.install) {
  console.log(`\nInstalling the dependencies with ${pm}…\n`)
  installed = exec(pm, ['install'])
  if (!installed) console.error(styleText('yellow', `\n${pm} install failed: run it again in ${dir}.`))
}

// Not inside another repository (a monorepo's): the app is then one of its folders.
if (args.values.git && !exec('git', ['rev-parse', '--is-inside-work-tree'], 'ignore')) {
  if (exec('git', ['init', '--quiet'], 'ignore')) console.log(`${styleText('green', '✔')} git init`)
}

const steps = [
  path.resolve(dir) !== process.cwd() && `cd ${dir.includes(' ') ? JSON.stringify(dir) : dir}`,
  !installed && `${pm} install`,
  `${run('dev')}      ${styleText('dim', '# http://localhost:5173')}`,
].filter(Boolean)
console.log(`\nNext:\n\n${steps.map((step) => `  ${step}`).join('\n')}\n\nDocs: https://boiler.spunto.net/docs\n`)
