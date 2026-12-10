import { defineConfig } from 'vitest/config'

// Every suite is pure TypeScript: the voice loop runs on injected fakes, the dossier
// guards read the generated markdown from disk, and the content, string-table and
// figure suites only inspect data. None needs a DOM or the Astro toolchain.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
