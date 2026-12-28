// How does a match FEEL for a person? A stand-in for an average player fights the bots: he sees late, his aim lags, he walks to the
// enemy and clicks. Measured: how many clicks end in a hit, how long he can do nothing, how much air he gets between two beatings.
// Run: npx vitest run --config tools/vitest.survey.config.ts human-survey   (SEEDS=3 SKILL=50 SEC=90)
import { appendFileSync } from 'node:fs'
import { it } from 'vitest'
import { PLAYABLE } from '../src/data/heroes'
import { ACT, type Fighter } from '../src/sim/fighter'
import { BTN, NO_INPUT, quantYaw, quantPitch, type Intent } from '../src/sim/input'
import { createWorld, step, type World } from '../src/sim/world'

const SEEDS = Number(process.env.SEEDS ?? 3), SKILL = Number(process.env.SKILL ?? 50), SEC = Number(process.env.SEC ?? 90)
const HERO = process.env.HEROES?.split(',') ?? PLAYABLE, FOE = process.env.FOES?.split(',') ?? PLAYABLE
const MAP = process.env.MAP_ID ?? 'sky-temple'

const helpless = (f: Fighter): boolean => f.act === ACT.STAGGER || f.state === 'launched' || f.downT > 0 || f.held > 0 || f.crit > 0

export type Human = { yaw: number; pitch: number; seen: { x: number; y: number; z: number }[]; t: number; down: number; key: number; rnd: number }
export const human = (seed: number): Human => ({ yaw: 0, pitch: 0, seen: [], t: 0, down: 0, key: 0, rnd: seed * 9301 + 7 })
const rand = (h: Human): number => (h.rnd = (h.rnd * 16807) % 2147483647) / 2147483647

export function play(w: World, f: Fighter, h: Human): Intent {
  let t: Fighter | undefined, best = 1e9
  for (const o of w.fighters) {
    if (o.team === f.team || o.act === ACT.DEAD) continue
    const d = Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z)
    if (d < best) [best, t] = [d, o]
  }
  h.t++
  if (!t) return { ...NO_INPUT, yaw: quantYaw(h.yaw) }
  // he sees what was there 0.2 s ago
  h.seen.push({ ...t.pos })
  if (h.seen.length > 12) h.seen.shift()
  const p = h.seen[0]!, dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz)
  let e = Math.atan2(-dx, -dz) + Math.sin(h.t / 37) * 0.22 - h.yaw
  while (e > Math.PI) e -= 2 * Math.PI
  while (e < -Math.PI) e += 2 * Math.PI
  h.yaw += Math.max(-0.09, Math.min(0.09, e * 0.12))
  h.pitch = -0.12
  const base = { ...NO_INPUT, yaw: quantYaw(h.yaw), pitch: quantPitch(h.pitch), mz: d > 1.6 ? 127 : 0, mx: Math.sin(h.t / 50) > 0.6 ? 80 : 0 }
  // a click is 6 to 9 ticks long, the next one comes 5 to 10 ticks later
  if (h.down > 0) {
    h.down--
    return { ...base, buttons: h.key }
  }
  if (h.down > -5 - Math.floor(rand(h) * 5)) {
    h.down--
    return base
  }
  const r = rand(h)
  h.key = 0
  if (helpless(f)) h.key = r < 0.25 ? BTN.GUARD : r < 0.4 ? BTN.SHIFT : r < 0.8 ? BTN.LIGHT : 0
  else if (d < 7) h.key = r < 0.72 ? BTN.LIGHT : r < 0.86 ? BTN.HEAVY : r < 0.89 ? BTN.GUARD : r < 0.92 ? BTN.SHIFT : [BTN.ART1, BTN.ART2, BTN.SKILL1, BTN.SKILL2, BTN.ULT][Math.floor(rand(h) * 5)]!
  else h.key = r < 0.25 ? BTN.SHIFT : r < 0.5 ? [BTN.ART1, BTN.ART2, BTN.SKILL1, BTN.SKILL2][Math.floor(rand(h) * 4)]! : r < 0.6 ? BTN.JUMP : 0
  if (f.power >= 100) h.key = BTN.POWER
  h.down = 6 + Math.floor(rand(h) * 4)
  return { ...base, buttons: h.key }
}

it('human', () => {
  const S = { click: 0, clickHit: 0, rclick: 0, rHit: 0, help: 0, all: 0, dmgOut: 0, dmgIn: 0, ko: 0, die: 0, far: [0, 0, 0, 0, 0, 0], farHit: [0, 0, 0, 0, 0, 0], inv: 0, why: {} as Record<string, number> }
  const runs: number[] = [], gaps: number[] = [], perLife: number[] = []
  const by: Record<string, [number, number]> = {}
  for (const a of HERO) for (const b of FOE) for (let s = 1; s <= SEEDS; s++) {
    const w = createWorld({ seed: s * 7919, map: MAP, crit: 0.2, fighters: [{ hero: a as never, bot: 0, team: 0, spawn: 0 }, { hero: b as never, bot: SKILL, team: 1, spawn: 4 }] })
    const f = w.fighters[0]!, t = w.fighters[1]!, h = human(s * 31 + a.length * 7 + b.length)
    let run = 0, gap = 0, prev = 0, long = ''
    const open: { t: number; heavy: boolean; d: number }[] = []
    let test: { t: number; swung: boolean } | null = null
    const end = (r: string): void => {
      S.why[r] = (S.why[r] ?? 0) + 1
      test = null
    }
    for (let k = 0; k < SEC * 60; k++) {
      const i = play(w, f, h), pr = i.buttons & ~prev, fr = f.act !== ACT.DEAD && !helpless(f) && f.act !== ACT.CAST && t.act !== ACT.DEAD
      prev = i.buttons
      const d = Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z)
      if (fr && pr & (BTN.LIGHT | BTN.HEAVY) && d < 9) {
        open.push({ t: k, heavy: (pr & BTN.HEAVY) !== 0, d })
        const q = Math.min(5, Math.floor(d / 1.5))
        if (pr & BTN.LIGHT) {
          S.click++
          S.far[q]!++
          if (t.invuln > 12) S.inv++
        } else S.rclick++
      }
      if (fr && pr & BTN.LIGHT && d < 7 && !test && f.act === ACT.NONE) test = { t: k, swung: false }
      const h0 = f.hp, t0 = t.hp, dead0 = f.act === ACT.DEAD, td0 = t.act === ACT.DEAD
      step(w, [i, NO_INPUT])
      if (test) {
        const q = test as { t: number; swung: boolean }
        if (f.act === ACT.ATTACK) q.swung = true
        if (t.hp < t0) end('HIT')
        else if (helpless(f)) end('stopped by ' + (f.held > 0 ? 'grab' : f.crit > 0 ? 'crit' : t.act === ACT.CAST ? 'skill ' + (t.cast - 1) : t.act === ACT.ATTACK ? 'move ' + t.atkK : t.act === ACT.GRAB ? 'grab' : 'other ' + t.act))
        else if (w.events.some(e => e.kind === 'block' && e.f === 1)) end('blocked')
        else if (q.swung && f.act !== ACT.ATTACK) end(t.invuln > 0 ? 'enemy safe' : `air: ${f.grounded ? 'g' : 'a'}${t.grounded ? 'g' : 'a'} ${t.state} ${Math.round(Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z))} ${Math.round(t.pos.y - f.pos.y)}`)
        else if (k - q.t > 50) end(`late ${f.state}${f.act} rush${f.rushN > 0 ? 1 : 0} k${f.atkK} d${Math.round(Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z))} y${Math.round(t.pos.y - f.pos.y)} ${t.state} inv${t.invuln > 0 ? 1 : 0}`)
      }
      if (t.hp < t0) {
        S.dmgOut += t0 - t.hp
        if (w.events.some(e => e.kind === 'hitfx' && e.f === 1) || w.events.some(e => e.kind === 'hit' && e.f === 1)) while (open.length) {
          const c = open.shift()!
          if (k - c.t > 45) continue
          if (c.heavy) S.rHit++
          else {
            S.clickHit++
            S.farHit[Math.min(5, Math.floor(c.d / 1.5))]!++
          }
        }
      }
      if (f.hp < h0) S.dmgIn += h0 - f.hp
      if (!td0 && t.act === ACT.DEAD) S.ko++
      if (!dead0 && f.act === ACT.DEAD) S.die++
      if (f.act === ACT.DEAD) {
        run = gap = 0
        continue
      }
      S.all++
      if (helpless(f)) {
        S.help++
        if (run === 0 && gap > 0) gaps.push(gap)
        run++
        const q = f.crit > 0 ? 'c' + f.crit : f.held > 0 ? 'held' : f.state === 'launched' ? 'fly' : f.downT > 0 ? 'down' : 'stun'
        if (!long.endsWith(q)) long += (long ? '>' : '') + q
        gap = 0
      } else {
        if (run > 0) runs.push(run)
        if (run > 200) S.why['LONG ' + long] = (S.why['LONG ' + long] ?? 0) + 1
        long = ''
        run = 0
        gap++
      }
    }
    void perLife
    const q = (by[a] ??= [0, 0])
    q[0] += f.kills
    q[1] += t.kills
  }
  const pct = (x: number, n: number): string => ((100 * x) / Math.max(1, n)).toFixed(0) + '%'
  const med = (l: number[], p: number): string => ((l.sort((x, y) => x - y)[Math.floor(l.length * p)] ?? 0) / 60).toFixed(2)
  appendFileSync('test-results/human.txt', `SKILL ${SKILL}: left click lands ${pct(S.clickHit, S.click)} of ${S.click} (enemy safe at ${pct(S.inv, S.click)}), right click ${pct(S.rHit, S.rclick)} of ${S.rclick}
by distance (0-1.5, -3, -4.5, -6, -7.5, -9 m): ${S.far.map((n, i) => pct(S.farHit[i]!, n) + '/' + n).join('  ')}
helpless ${pct(S.help, S.all)} of the time. One beating: median ${med(runs, 0.5)} s, 90% ${med(runs, 0.9)} s, max ${med(runs, 0.999)} s
free time before the next: 10% ${med(gaps, 0.1)} s, 25% ${med(gaps, 0.25)} s, median ${med(gaps, 0.5)} s, shorter than 1 s: ${pct(gaps.filter(g => g < 60).length, gaps.length)}
damage out ${S.dmgOut.toFixed(0)}, in ${S.dmgIn.toFixed(0)} (${(S.dmgIn / S.dmgOut).toFixed(2)}); knock-outs ${S.ko}, falls ${S.die}   ${JSON.stringify(by)}\n${Object.entries(S.why).sort((a, b) => b[1] - a[1]).slice(0, 34).map(e => `${e[1]} ${e[0]}`).join(' | ')}\n\n`)
})
