import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkTarget, create, packageName } from '../src/create'

const tmp = () => mkdtempSync(path.join(tmpdir(), 'create-boiler-'))
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

describe('create', () => {
  it('copies the template, named after the folder', () => {
    const dir = path.join(tmp(), 'My App')
    expect(create(dir)).toEqual({ name: 'my-app' })
    for (const file of ['.gitignore', '.dockerignore', 'Dockerfile', 'vite.config.ts', 'tsconfig.json', 'src/app.tsx']) {
      expect(existsSync(path.join(dir, file)), file).toBe(true)
    }
    for (const file of ['_gitignore', '_dockerignore', 'node_modules', 'dist']) {
      expect(existsSync(path.join(dir, file)), file).toBe(false)
    }
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
    expect(pkg.name).toBe('my-app')
    expect(pkg.dependencies['@spunto/boiler']).toBe(`^${version}`)
    expect(readFileSync(path.join(dir, 'README.md'), 'utf8')).toMatch(/^# my-app\n/)
    expect(readFileSync(path.join(dir, 'src/app.tsx'), 'utf8')).toContain("title: 'my-app'")
  })

  it('takes an empty folder, or one with only .git, and refuses one with files', () => {
    const dir = tmp()
    mkdirSync(path.join(dir, '.git'))
    expect(checkTarget(dir)).toBeNull()
    writeFileSync(path.join(dir, 'notes.txt'), '')
    expect(checkTarget(dir)).toMatch(/not empty/)
    expect(() => create(dir)).toThrow(/not empty/)
  })

  it('makes a package name of any folder', () => {
    expect(packageName('apps/Shop Front')).toBe('shop-front')
    expect(packageName('.hidden')).toBe('hidden')
    expect(packageName('日本')).toBe('boiler-app')
  })
})
