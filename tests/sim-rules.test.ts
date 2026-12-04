// Guards the one architecture rule: src/sim is pure, deterministic TS that
// gives the same bits on every JS engine.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|js|mjs)$/.test(n) ? [p] : []
  })
}

// Math functions whose results are not fixed by IEEE 754 (engines may differ).
const INEXACT =
  'sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|cbrt|hypot|random'

const BANNED: [RegExp, string][] = [
  [/from\s+['"]three(\/[^'"]*)?['"]/, 'imports three.js'],
  [new RegExp(`Math\\.(${INEXACT})\\b`), 'uses an engine-dependent Math function (use src/sim/dmath.ts)'],
  [/\*\*/, 'uses ** (engine pow; use dmath.powi)'],
  [/\bDate\b/, 'uses Date'],
  [/performance\.now/, 'uses performance.now'],
  [/\b(window|document|requestAnimationFrame|localStorage|navigator)\b/, 'uses a browser API'],
  [/\bfor\s*\(\s*(const|let|var)\s+\w+\s+in\b/, 'uses for..in (key order)'],
]

describe('src/sim rules', () => {
  for (const f of files(join(__dirname, '..', 'src', 'sim'))) {
    it(`${f.split(/[\\/]src[\\/]/)[1]} is pure`, () => {
      const src = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1')
      for (const [re, why] of BANNED) expect(re.test(src), `${f} ${why}`).toBe(false)
    })
  }
})
