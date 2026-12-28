import { defineConfig } from 'vitest/config'
import { createWriteStream, mkdirSync } from 'node:fs'
import type { Plugin } from 'vite'

/** What api/net.ts does on Vercel: a name for this network. On a dev server everybody is on the same one. */
const devNet: Plugin = {
  name: 'dev-net',
  configureServer(s) {
    s.middlewares.use('/api/net', (_q, r) => {
      r.setHeader('content-type', 'application/json')
      r.end('{"net":"dev-server"}')
    })
    s.middlewares.use('/api/ice', (_q, r) => {
      r.setHeader('content-type', 'application/json')
      r.end('{"ice":[]}')
    })
    // the trailer page (src/dev/trailer) puts its films here
    s.middlewares.use('/__take', (q, r) => {
      const name = (new URL(q.url ?? '', 'http://x').searchParams.get('name') ?? 'take.mp4').replace(/[^\w.-]/g, '_')
      mkdirSync('test-results/trailer', { recursive: true })
      q.pipe(createWriteStream(`test-results/trailer/${name}`)).on('finish', () => r.end('ok'))
    })
    s.middlewares.use('/lan.json', (_q, r) => {
      r.statusCode = 404
      r.end()
    })
  },
}

export default defineConfig({
  plugins: [devNet],
  server: { port: 5173 },
  build: { target: 'es2022', sourcemap: !process.env['VERCEL'] }, // no source maps on the public site
  worker: { format: 'es' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
