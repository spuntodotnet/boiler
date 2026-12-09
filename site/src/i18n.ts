// The site's two languages. The home exists in both (`/` and `/fr`); the docs are in English only for now, so a
// French reader who follows them lands on the English pages, said as such (`hreflang="en"` on the links).

export type Locale = 'en' | 'fr'

export const LOCALES: Locale[] = ['en', 'fr']

/** The language of a page, from its path: `/fr` and what is under it are French. */
export function localeOf(path: string): Locale {
  return path === '/fr' || path.startsWith('/fr/') ? 'fr' : 'en'
}

/** The pages that exist in both languages, by their English path. */
export const TRANSLATED: Record<string, Record<Locale, string>> = {
  '/': { en: '/', fr: '/fr' },
}

/** The other language's version of a page, if it has one. */
export function translationsOf(path: string): Record<Locale, string> | undefined {
  return Object.values(TRANSLATED).find((t) => t.en === path || t.fr === path)
}

/** The words of the bar and the footer. */
export const CHROME = {
  en: {
    home: 'Spunto Boiler, home',
    docs: 'Docs',
    api: 'API',
    getStarted: 'Get started',
    apiReference: 'API reference',
    project: 'Project',
    theme: 'Switch between light and dark',
    language: 'Language',
    madeWith: 'This site is built with Boiler —',
    source: 'its source',
  },
  fr: {
    home: 'Spunto Boiler, accueil',
    docs: 'Docs',
    api: 'API',
    getStarted: 'Commencer',
    apiReference: 'Référence de l’API',
    project: 'Projet',
    theme: 'Passer du clair au sombre',
    language: 'Langue',
    madeWith: 'Ce site est fait avec Boiler —',
    source: 'sa source',
  },
} satisfies Record<Locale, Record<string, string>>
