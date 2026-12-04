import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { include: ['tools/*.survey.ts'], testTimeout: 600000 } })
