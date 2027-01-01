/** Gives the site its content as `virtual:content`: checked first, and without the code that checks it. */
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { readContent } from './read-content.ts'

const NAME = 'virtual:content'
const RESOLVED = `\0${NAME}`

export function contentPlugin(folder = 'content'): Plugin {
  const dir = resolve(folder)
  return {
    name: 'press-content',
    resolveId: (id) => (id === NAME ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return
      for (const f of ['site', 'projects', 'roles', 'awards', 'skills']) this.addWatchFile(resolve(dir, `${f}.json`))
      return Object.entries(readContent(dir))
        .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`)
        .join('\n')
    },
    configureServer(server) {
      server.watcher.add(dir)
      server.watcher.on('change', (file) => {
        if (!resolve(file).startsWith(dir)) return
        const mod = server.moduleGraph.getModuleById(RESOLVED)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      })
    },
  }
}
