import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: { port: 5173 },
  build: { target: 'es2022', sourcemap: !process.env['VERCEL'] }, // no source maps on the public site
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
