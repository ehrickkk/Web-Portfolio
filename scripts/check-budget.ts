/** Stops a change that makes the site too heavy. Limits: section 9.1 of the build plan. Sizes are compressed (gzip). */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const KB = 1024
interface Chunk {
  file: string
  isEntry?: boolean
  imports?: string[]
  dynamicImports?: string[]
  css?: string[]
  name?: string
}
const MANIFEST = 'node_modules/.cache/press/manifest.json'
if (!existsSync(MANIFEST)) throw new Error('Run "npm run build" first')
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Record<string, Chunk>
const size = (file: string) => gzipSync(readFileSync(join('dist', file))).length

/** A file with everything it needs at once. */
function together(key: string, seen = new Set<string>()): Set<string> {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const next of manifest[key].imports ?? []) together(next, seen)
  return seen
}

const rows: { what: string; size: number; limit: number }[] = []
const entry = Object.keys(manifest).find((k) => manifest[k].isEntry)
if (!entry) throw new Error('The build has no start file')
const first = together(entry)
const sum = (keys: Iterable<string>) => [...keys].reduce((n, k) => n + size(manifest[k].file), 0)
rows.push({ what: 'JavaScript before the 3D starts', size: sum(first), limit: 120 * KB })

const isThree = (k: string) => manifest[k].name === 'three'
for (const k of Object.keys(manifest)) {
  if (first.has(k) || !manifest[k].file.endsWith('.js')) continue
  if (isThree(k)) rows.push({ what: 'three.js', size: size(manifest[k].file), limit: 185 * KB })
  else if (/^src\/scenes\/[^/]+\/index\.ts$/.test(k)) {
    const own = [...together(k)].filter((x) => !first.has(x) && !isThree(x))
    rows.push({ what: `Scene ${k.split('/')[2]}`, size: sum(own), limit: 40 * KB })
  }
}
const html = statSync('dist/index.html').size
rows.push({ what: 'Start page (HTML, not compressed)', size: html, limit: 100 * KB })

let bad = false
for (const r of rows) {
  const over = r.size > r.limit
  bad ||= over
  console.log(`${over ? 'TOO BIG' : 'ok     '}  ${(r.size / KB).toFixed(1).padStart(6)} of ${r.limit / KB} KB  ${r.what}`)
}
if (bad) process.exit(1)
