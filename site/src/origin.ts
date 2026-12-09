// The site's public address: every absolute URL it prints (canonical, hreflang, Open Graph, JSON-LD, sitemap) starts
// here, never with the host a request came to — a page served on a worker or behind a proxy says the same thing as
// boiler.spunto.net. No import: vite.config.ts reads it too (the static export renders at this origin).
export const SITE_URL = 'https://boiler.spunto.net'
