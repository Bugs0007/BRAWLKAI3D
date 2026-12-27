// Dev: seconds of bot fights that show well how it plays: fighter 0 attacks, lands hits, and the enemy flies. node play.js first last ticks out.json
import { writeFileSync } from 'node:fs'
import { playTape } from '../../src/render/cine/tape'
import type { HeroId } from '../../src/data/heroes'
const H: HeroId[] = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'] as HeroId[]
const [a, b, len, out] = [Number(process.argv[2]), Number(process.argv[3]), Number(process.argv[4]), process.argv[5]!]
const all: unknown[] = []
for (let seed = a; seed < b; seed++) {
  const i = seed % 6, j = (i + 1 + (Math.floor(seed / 6) % 5)) % 6, form = [0, 2, 3, 4][Math.floor(seed / 30) % 4]!
  const tp = await playTape({ setup: { killLimit: 3, seed, crit: 0.2, map: 'sky-temple', fighters: [{ hero: H[i]!, bot: 100, team: 0, spawn: 0, form }, { hero: H[j]!, bot: 100, team: 1, spawn: 4, form }] }, hash: '', ticks: 3600 })
  const P = (f: number, t: number): number[] => [0, 1, 2].map(c => tp.pos[f]![Math.min(tp.n - 1, t) * 3 + c]!)
  for (const who of [0, 1]) for (let t = 30; t < tp.n - len - 60; t += 15) {
    const ev = tp.ev.filter(e => e.t >= t && e.t < t + len)
    const mine = ev.filter(e => e.kind === 'hitfx' && e.src === who), his = ev.filter(e => e.kind === 'hitfx' && e.f === who)
    if (mine.length < 5 || his.length > mine.length * 0.35) continue
    let far = 0, turn = 0, up = 0
    for (let q = t; q < t + len; q += 5) {
      const p = P(who, q), f = P(1 - who, q)
      far = Math.max(far, Math.hypot(p[0]! - f[0]!, p[2]! - f[2]!))
      up = Math.max(up, p[1]!)
      turn += Math.abs(((tp.face[who]![q + 5]! - tp.face[who]![q]! + 9 * Math.PI) % (2 * Math.PI)) - Math.PI)
    }
    const casts = ev.filter(e => e.kind === 'cast' && e.f === who), end = ev.filter(e => (e.kind === 'smash' || e.kind === 'crit' || e.kind === 'throw' || e.kind === 'ko') && e.f === 1 - who)
    const dmg = mine.reduce((s, e) => s + e.a, 0), thr = ev.some(e => e.kind === 'through' && e.f === 1 - who)
    const score = Math.min(20, mine.length) * 0.6 + Math.min(8, dmg / 60) + casts.length * 2 + (end.length ? 4 : 0) + (thr ? 4 : 0) - his.length - turn * 0.35 - (far > 26 ? 5 : 0)
    all.push({ seed, who, form, h: [H[i], H[j]], t, score: +score.toFixed(1), hits: mine.length, dmg: Math.round(dmg), his: his.length, casts: casts.map(e => `${e.a}@${e.t - t}`), end: end.map(e => `${e.kind}@${e.t - t}`), thr, turn: +turn.toFixed(1), far: Math.round(far), up: Math.round(up), p: P(who, t).map(Math.round) })
  }
}
all.sort((x, y) => (y as { score: number }).score - (x as { score: number }).score)
writeFileSync(out, JSON.stringify(all.slice(0, 1500)))
