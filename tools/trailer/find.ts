// Dev: plays many bot fights and lists the best moments for the trailer. npx vite-node tools/trailer/find.ts first last out.json
import { writeFileSync } from 'node:fs'
import { playTape } from '../../src/render/cine/tape'
import { findMoments } from '../../src/render/cine/script'
import { botLevel } from '../../src/data/bots'
import type { HeroId } from '../../src/data/heroes'
const H: HeroId[] = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'] as HeroId[]
const [a, b, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]!]
const all: unknown[] = []
for (let seed = a; seed < b; seed++) {
  const i = seed % 6, j = (i + 1 + (Math.floor(seed / 6) % 5)) % 6
  const form = [0, 2, 3, 4][Math.floor(seed / 30) % 4]!
  const setup = { killLimit: 3, seed, crit: 0.2, map: 'sky-temple', fighters: [{ hero: H[i]!, bot: 100, team: 0, spawn: 0, form }, { hero: H[j]!, bot: 100, team: 1, spawn: 4, form }] }
  const t0 = Date.now()
  const tp = await playTape({ setup, hash: '', ticks: 5400 })
  for (const m of findMoments(tp)) if (m.score >= 6) all.push({ seed, h: [H[i], H[j]], form, n: tp.n, ...m, y: [0, 1].map(k => +(tp.pos[k]![Math.min(tp.n - 1, m.t) * 3 + 1] ?? 0).toFixed(1)) })
  console.log(seed, H[i], H[j], form, tp.n, Date.now() - t0, 'ms')
  writeFileSync(out, JSON.stringify(all))
}
void botLevel
