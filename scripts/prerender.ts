/** Writes every address as a finished page, so the words are there before any script runs. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const DIST = resolve('dist')
const SERVER = resolve('.server')
interface Server {
  addresses: string[]
  render(address: string): Promise<{ head: string; body: string }>
}

const { addresses, render } = (await import(pathToFileURL(join(SERVER, 'entry-server.js')).href)) as Server
const page = readFileSync(join(DIST, 'index.html'), 'utf8')

for (const mark of ['<!--head-->', '<!--body-->'])
  if (page.split(mark).length !== 2) throw new Error(`index.html needs ${mark} exactly once`)

for (const address of addresses) {
  const { head, body } = await render(address)
  if (!body.includes('<h1')) throw new Error(`${address} has no main heading`)
  const file = join(DIST, address, 'index.html')
  mkdirSync(dirname(file), { recursive: true })
  // A function as the second value: otherwise "$&" in a text would be read as a command.
  writeFileSync(file, page.replace('<!--head-->', () => head).replace('<!--body-->', () => body))
}
rmSync(SERVER, { recursive: true, force: true })
console.log(`${addresses.length} finished pages: ${addresses.join('  ')}`)
