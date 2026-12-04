// Bundle size report for dist/ (raw and gzip). Fails above the budget.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const BUDGET_GZ_KB = Number(process.env.BUDGET_GZ_KB ?? 1500)
const walk = d => readdirSync(d).flatMap(n => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
const files = walk('dist').filter(f => /\.(js|css|html|wasm)$/.test(f))
let raw = 0
let gz = 0
for (const f of files) {
  const b = readFileSync(f)
  const z = gzipSync(b).length
  raw += b.length
  gz += z
  console.log(`${(b.length / 1024).toFixed(1).padStart(9)} KB  ${(z / 1024).toFixed(1).padStart(8)} KB gz  ${f}`)
}
console.log(`total ${(raw / 1024).toFixed(1)} KB, ${(gz / 1024).toFixed(1)} KB gz (budget ${BUDGET_GZ_KB} KB gz)`)
process.exit(gz / 1024 > BUDGET_GZ_KB ? 1 : 0)
