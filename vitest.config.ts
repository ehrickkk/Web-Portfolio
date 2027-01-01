import { defineConfig } from 'vitest/config'
import { contentPlugin } from './scripts/content-plugin.ts'

export default defineConfig({
  plugins: [contentPlugin()],
  test: { include: ['tests/unit/**/*.test.ts'] },
})
