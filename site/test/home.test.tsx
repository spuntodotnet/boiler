import { prerender } from 'react-dom/static'
import { describe, expect, it } from 'vitest'
import { FACT_LIST } from '../src/home/facts'
import { LOCALES, type Locale } from '../src/i18n'
import { HomePage } from '../src/pages/HomePage'

// A figure on the home is a claim: it must be one of src/home/facts.ts, which says where it comes from — in both
// languages (a figure inside a source, React DOM's size, is part of that source).
// A measure here: a number and its unit (kB/Ko, MB/Mo, ms, s), rounded (`~2.5 s`, `about 45 MB`) or not.
const MEASURE = /(\d+(?:[.,]\d+)?)\s*(kB|Ko|MB|Mo|GB|Go|ms|s)\b/g
const measures = (text: string) => [...text.matchAll(MEASURE)].map((m) => `${m[1]} ${m[2]}`)

async function homeText(locale: Locale) {
  const { prelude } = await prerender(<HomePage locale={locale} />)
  const html = await new Response(prelude).text()
  return html
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
}

describe('the home page', () => {
  it('has a source for every fact', () => {
    for (const f of FACT_LIST) {
      expect(f.source.trim(), f.id).not.toBe('')
      for (const l of LOCALES) expect(measures(f.value[l]), `${f.id} (${l})`).toHaveLength(1)
    }
  })

  for (const locale of LOCALES) {
    it(`prints only sourced figures (${locale})`, async () => {
      const sourced = new Set(FACT_LIST.flatMap((f) => [f.value[locale], f.label[locale], f.source].flatMap(measures)))
      const printed = measures(await homeText(locale))
      expect(printed.length).toBeGreaterThan(0)
      expect(printed.filter((m) => !sourced.has(m))).toEqual([])
    })

    it(`prints every fact with its source (${locale})`, async () => {
      const text = (await homeText(locale)).replace(/\s+/g, ' ')
      for (const f of FACT_LIST) {
        expect(text).toContain(f.value[locale])
        expect(text).toContain(f.source)
      }
    })
  }
})
