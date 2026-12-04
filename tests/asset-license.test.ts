// Every .glb under public/heroes needs a filled-in ASSET-LICENSE.txt in assets/heroes/<same folder>/.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, dirname, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap(n => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)])) : [])
const glbs = walk('public/heroes').filter(f => f.toLowerCase().endsWith('.glb'))

const FIELDS = ['Author', 'Source URL', 'Licence', 'Licence URL', 'Date obtained', 'Credit line', 'Modifications']

describe('hero model licences', () => {
  it('finds the fixtures', () => {
    expect(glbs.length).toBeGreaterThanOrEqual(2)
  })
  it.each(glbs)('%s has a filled-in ASSET-LICENSE.txt', f => {
    const folder = relative('public/heroes', dirname(f)).split(sep).join('/')
    const lic = join('assets/heroes', folder, 'ASSET-LICENSE.txt')
    expect(existsSync(lic), `missing ${lic}`).toBe(true)
    const text = readFileSync(lic, 'utf8')
    expect(text, 'template text left in').not.toMatch(/<FILL IN>|TODO|TBD/i)
    for (const k of FIELDS) {
      const m = new RegExp(`^${k}:\s*(.+)$`, 'mi').exec(text)
      expect(m && m[1]!.trim().length > 1, `${lic}: line "${k}:" is empty`).toBe(true)
    }
    expect(existsSync(join('assets/heroes', folder, 'README.md')), `missing README.md in assets/heroes/${folder}`).toBe(true)
  })
})
