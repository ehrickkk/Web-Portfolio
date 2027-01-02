/**
 * Serves `dist` the way Vercel does: the headers of vercel.json, no "/" and no ".html" at the end of an address,
 * and 404.html with the real status 404. Only for tests and for looking at the finished site on your computer.
 */
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'

const DIST = resolve('dist')
const PORT = Number(process.env.PORT ?? 4173)
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
}
interface Rule {
  source: string
  headers: { key: string; value: string }[]
}
const rules = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: Rule[] }).headers.map((r) => ({
  test: new RegExp(`^${r.source}$`),
  headers: r.headers,
}))

const isFile = (path: string) => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

createServer((request, response) => {
  let path: string
  try {
    path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname)
  } catch {
    path = '/404'
  }
  for (const rule of rules)
    if (rule.test.test(path)) for (const h of rule.headers) response.setHeader(h.key, h.value)
  const clean = path.replace(/(\/index)?\.html$/, '').replace(/\/+$/, '') || '/'
  if (clean !== path) {
    response.writeHead(308, { Location: encodeURI(clean) }).end()
    return
  }
  const wanted = resolve(join(DIST, path))
  const inside = wanted === DIST || wanted.startsWith(DIST + sep)
  const file = inside ? [wanted, join(wanted, 'index.html')].find(isFile) : undefined
  const found = file ?? join(DIST, '404.html')
  response.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(found)] ?? 'application/octet-stream' })
  if (request.method === 'HEAD') response.end()
  else createReadStream(found).pipe(response)
}).listen(PORT, () => console.log(`http://localhost:${PORT}`))
