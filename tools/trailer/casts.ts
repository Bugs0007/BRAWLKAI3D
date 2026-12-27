// Dev: the best casts of every skill in many bot fights. node casts.js first last out.json
import { writeFileSync } from 'node:fs'
import { playTape } from '../../src/render/cine/tape'
import type { HeroId } from '../../src/data/heroes'
const H: HeroId[] = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'] as HeroId[]
const [a, b, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]!]
const all: unknown[] = []
for (let seed = a; seed < b; seed++) {
  const i = seed % 6, j = (i + 1 + (Math.floor(seed / 6) % 5)) % 6
  const form = [0, 2, 3, 4][Math.floor(seed / 30) % 4]!
  const tp = await playTape({ setup: { killLimit: 3, seed, crit: 0.2, map: 'sky-temple', fighters: [{ hero: H[i]!, bot: 100, team: 0, spawn: 0, form }, { hero: H[j]!, bot: 100, team: 1, spawn: 4, form }] }, hash: '', ticks: 5400 })
  const P = (f: number, t: number): number[] => [0, 1, 2].map(c => +tp.pos[f]![Math.min(tp.n - 1, t) * 3 + c]!.toFixed(1))
  for (const e of tp.ev) {
    if ((e.kind !== 'cast' && e.kind !== 'transform' && e.kind !== 'demolish') || (e.kind === 'cast' && e.f > 1) || e.t < 60 || e.t > 5300) continue
    const near = tp.ev.filter(q => q.t > e.t && q.t < e.t + 130)
    const dmg = near.filter(q => q.kind === 'hitfx' && q.src === e.f).reduce((s, q) => s + q.a, 0)
    const p0 = P(e.f === 1 ? 1 : 0, e.t), p1 = P(e.f === 1 ? 0 : 1, e.t)
    all.push({ seed, h: [H[i], H[j]], form, k: e.kind, who: e.f, slot: e.a, t: e.t, dmg: +dmg.toFixed(0), sep: +Math.hypot(p0[0]! - p1[0]!, p0[1]! - p1[1]!, p0[2]! - p1[2]!).toFixed(1), p0, p1, at: [e.x, e.y, e.z].map(v => +v.toFixed(1)), dem: near.filter(q => q.kind === 'demolish').length, both: near.some(q => q.kind === 'cast' && q.f !== e.f && q.f < 2) })
  }
}
writeFileSync(out, JSON.stringify(all))
