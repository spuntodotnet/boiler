// A static host, as most of them behave: the file at the path, or the path's `.html`, or its folder's `index.html`;
// otherwise 404.html, with a 404. Nothing of Boiler: it serves the static export (`boiler({ export })`) like any host.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(process.argv[2])
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.svg': 'image/svg+xml' }
const isFile = (file) => stat(file).then((s) => s.isFile(), () => false)

createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const base = path.join(root, pathname)
  if (!base.startsWith(root)) return res.writeHead(403).end()
  for (const file of [base, `${base}.html`, path.join(base, 'index.html')]) {
    if (await isFile(file)) {
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
      return res.end(await readFile(file))
    }
  }
  res.writeHead(404, { 'content-type': TYPES['.html'] })
  res.end(await readFile(path.join(root, '404.html')).catch(() => 'Not found'))
}).listen(Number(process.env.PORT), process.env.HOST ?? '127.0.0.1')
