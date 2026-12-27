// Dev: long seconds of bot fights for the camera of a player: many different attacks, things that break, few hits against him.
// Build: vite build --ssr tools/trailer/long.ts. Run: node long.js first last ticks out.json [royale]
import { writeFileSync } from 'node:fs'
import { playTape, type Tape } from '../../src/render/cine/tape'
import type { WorldSetup } from '../../src/sim/world'
const H = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'] as WorldSetup['fighters'][number]['hero'][]
const [a, b, L, out] = [Number(process.argv[2]), Number(process.argv[3]), Number(process.argv[4]), process.argv[5]!]
const royale = process.argv[6] === 'royale'
type Row = Record<string, unknown> & { s: number; seed: number; who: number; t: number }
const all: Row[] = []
const BREAK = new Set(['through', 'solid', 'demolish', 'collapse', 'shatter', 'break'])
for (let seed = a; seed < b; seed++) {
  const i = seed % 6, j = (i + 1 + (Math.floor(seed / 6) % 5)) % 6, form = [0, 2, 3, 4][Math.floor(seed / 30) % 4]!
  const setup: WorldSetup = royale
    ? ({ killLimit: 0, seed, crit: 0.2, map: 'sky-temple', rule: { kind: 'royale' }, fighters: [0, 1, 2, 3, 4, 5, 0, 3, 4, 1].map((h, k) => ({ hero: H[h]!, bot: 100, team: k, spawn: k, form: 2 })) } as WorldSetup)
    : ({ killLimit: 3, seed, crit: 0.2, map: 'sky-temple', fighters: [{ hero: H[i]!, bot: 100, team: 0, spawn: 0, form }, { hero: H[j]!, bot: 100, team: 1, spawn: 4, form }] } as WorldSetup)
  const tp: Tape = await playTape({ setup, hash: '', ticks: royale ? 5200 : 3600 })
  const P = (f: number, t: number): number[] => [0, 1, 2].map(c => tp.pos[f]![Math.min(tp.n - 1, t) * 3 + c]!)
  for (let who = 0; who < setup.fighters.length; who++) for (let t = 30; t < tp.n - L - 30; t += 20) {
    const ev = tp.ev.filter(e => e.t >= t && e.t < t + L)
    if (ev.some(e => e.f === who && (e.kind === 'ko' || e.kind === 'respawn' || e.kind === 'sky' && e.src >= 0 || e.kind === 'gather'))) continue
    const mine = ev.filter(e => e.kind === 'hitfx' && e.src === who), his = ev.filter(e => e.kind === 'hitfx' && e.f === who)
    if (mine.length < 6) continue
    const near = (e: { x: number; y: number; z: number; t: number }): boolean => { const p = P(who, e.t); return Math.hypot(e.x - p[0]!, e.z - p[2]!) < 26 }
    const casts = ev.filter(e => e.kind === 'cast' && e.f === who), brk = ev.filter(e => BREAK.has(e.kind) && near(e)), boom = ev.filter(e => (e.kind === 'boom' || e.kind === 'blast') && near(e))
    const drag = ev.filter(e => e.kind === 'dragon' && e.a === 0 && e.f === who), sky = ev.filter(e => e.kind === 'sky' && e.f === who), dem = brk.filter(e => e.kind === 'demolish' || e.kind === 'through' || e.kind === 'solid')
    const hurt = ev.filter(e => e.f === who && ['throw', 'smash', 'crit', 'crash'].includes(e.kind)).length
    // three parts: something must happen in each
    let quiet = 0
    for (let q = 0; q < 5; q++) if (!ev.some(e => e.t >= t + (q * L) / 5 && e.t < t + ((q + 1) * L) / 5 && (e.kind === 'hitfx' && e.src === who || (e.kind === 'boom' || e.kind === 'blast') && near(e) || e.kind === 'cast' && e.f === who))) quiet++
    let turn = 0
    for (let q = t; q < t + L; q += 6) { const o = mine[0]!.f, p = P(who, q), f = P(o, q), p2 = P(who, q + 6), f2 = P(o, q + 6); if (Math.hypot(f[0]! - p[0]!, f[2]! - p[2]!) > 1) { const y = Math.atan2(f[0]! - p[0]!, f[2]! - p[2]!), z = Math.atan2(f2[0]! - p2[0]!, f2[2]! - p2[2]!); turn += Math.abs(Math.atan2(Math.sin(z - y), Math.cos(z - y))) } }
    const s = Math.min(6, new Set(casts.map(e => e.a)).size * 2) + Math.min(5, boom.length * 0.8) + Math.min(8, dem.length * 2) + Math.min(3, brk.length * 0.1) + Math.min(4, mine.length * 0.25) + (sky.length ? 4 : 0) + (drag.length ? 6 : 0) - his.length * 0.6 - hurt * 4 - quiet * 3 - turn * 0.5
    all.push({ s: +s.toFixed(1), seed, who, hero: setup.fighters[who]!.hero, form: setup.fighters[who]!.form, t, casts: casts.map(e => `${e.a}@${e.t - t}`).join(' '), boom: boom.length, dem: dem.map(e => `${e.kind}@${e.t - t}`).slice(0, 6).join(' '), brk: brk.length, hits: mine.length, foe: mine[0]!.f, his: his.length, hurt, quiet, sky: sky.map(e => e.t - t).join(), drag: drag.map(e => e.t - t).join(), turn: +turn.toFixed(1) })
  }
}
all.sort((x, y) => y.s - x.s)
const seen = new Set<string>()
writeFileSync(out, JSON.stringify(all.filter(x => { const k = `${x.seed}/${x.who}/${Math.floor(x.t / (L * 0.7))}`; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 200)))
