import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { contentPlugin } from './scripts/content-plugin.ts'

/** The list of files is only for scripts/check-budget.ts. It does not belong on the website. */
function keepManifestPrivate(): Plugin {
  return {
    name: 'press-manifest',
    apply: 'build',
    closeBundle() {
      // This also runs after a build that failed. Then there is no list, and the real mistake must stay visible.
      const list = resolve('dist/.vite/manifest.json')
      if (this.environment.name !== 'client' || !existsSync(list)) return
      const target = resolve('node_modules/.cache/press')
      mkdirSync(target, { recursive: true })
      renameSync(list, resolve(target, 'manifest.json'))
      rmSync(resolve('dist/.vite'), { recursive: true, force: true })
    },
  }
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [contentPlugin(process.env.CONTENT_DIR), react(), tailwindcss(), keepManifestPrivate()],
  build: isSsrBuild
    ? { copyPublicDir: false }
    : {
        manifest: true,
        rolldownOptions: {
          output: {
            codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
          },
        },
      },
}))
