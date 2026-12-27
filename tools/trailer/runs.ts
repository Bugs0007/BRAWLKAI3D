// Dev: seconds of bot fights in which a fighter strikes, follows the enemy to another island and lands. Build: vite build --ssr tools/trailer/runs.ts; node runs.js first last out.json
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { writeFileSync } from 'node:fs'
import { playTape } from '../../src/render/cine/tape'
const H = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'] as never[]
const [a, b] = [Number(process.argv[2]), Number(process.argv[3])]; const L = 150
const all: any[] = []
const MV = new Set(['pad','wallrun','wallkick','sky','leap','jump2','firedash','rush','icesurf','airball','earthride','skyflight','slide','follow','blinkstep','rail','vault'])
for (let seed = a; seed < b; seed++) {
  const i = seed % 6, j = (i + 1 + (Math.floor(seed / 6) % 5)) % 6, form = [0, 2, 3, 4][Math.floor(seed / 30) % 4]!
  const tp: any = await playTape({ setup: { killLimit: 3, seed, crit: 0.2, map: 'sky-temple', fighters: [{ hero: H[i]!, bot: 100, team: 0, spawn: 0, form }, { hero: H[j]!, bot: 100, team: 1, spawn: 4, form }] }, hash: '', ticks: 3000 } as never)
  const P = (f: number, t: number): number[] => [0, 1, 2].map(c => tp.pos[f][Math.min(tp.n - 1, t) * 3 + c])
  for (const who of [0, 1]) for (let t = 30; t < tp.n - L - 60; t += 15) {
    const ev = tp.ev.filter((e: any) => e.t >= t && e.t < t + L)
    const mv = ev.filter((e: any) => e.f === who && MV.has(e.kind)).map((e: any) => `${e.kind}@${e.t - t}`)
    let dist = 0; for (let q = t; q < t + L; q += 6) { const p = P(who, q), r = P(who, q + 6); dist += Math.hypot(p[0]! - r[0]!, p[1]!-r[1]!, p[2]! - r[2]!) }
    const mine = ev.filter((e: any) => e.kind === 'hitfx' && e.src === who), his = ev.filter((e: any) => e.kind === 'hitfx' && e.f === who)
    const hurt = ev.some((e: any) => e.f === who && ['throw','smash','ko','crit','crash','grab'].includes(e.kind) && !(e.kind==='grab'))
    if (dist < 45 || his.length > 1 || hurt || mine.length < 1) continue
    const kinds = new Set(mv.map((s: string) => s.split('@')[0])).size, late = mine.filter((e: any) => e.t - t > 80).length, big = ev.filter((e: any) => (e.kind === 'boom' || e.kind === 'blast') && e.t - t > 70).length
    all.push({ seed, who, h: H[who ? j : i], v: H[who ? i : j], form, t, s: +(Math.min(dist, 130) / 12 + kinds * 2.2 + Math.min(late, 5) + Math.min(big, 3) * 1.5 - his.length * 2).toFixed(1), dist: Math.round(dist), mv: mv.join(' '), hits: mine.map((e: any) => e.t - t).join(','), big })
  }
}
all.sort((x, y) => y.s - x.s); const seen = new Set<string>(); const o = all.filter(x => { const k = x.seed + '/' + x.who + '/' + Math.floor(x.t / 200); if (seen.has(k)) return false; seen.add(k); return true })
writeFileSync(process.argv[4]!, JSON.stringify(o.slice(0, 60)))
