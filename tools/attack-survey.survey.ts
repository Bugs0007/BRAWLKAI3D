// What does each attack do? Bots only, every pair of fighters. Per fighter and attack: casts, how often it lands, damage for one cast,
// and its part of the whole damage. Run: npx vitest run --config tools/vitest.survey.config.ts attack-survey
// (SEEDS=4 SKILL=100 SEC=60 FORM=0). Writes test-results/attack-survey.md.
import { mkdirSync, writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { NO_INPUT } from '../src/sim/input'
import { PLAYABLE } from '../src/data/heroes'
import { abilityOf } from '../src/sim/abilities/engine'
import { FROM, tally } from '../src/sim/combat/tally'
import { createWorld, step } from '../src/sim/world'

const SEEDS = Number(process.env.SEEDS ?? 3), SKILL = Number(process.env.SKILL ?? 100), SEC = Number(process.env.SEC ?? 60), FORM = Number(process.env.FORM ?? 0)
const HERO = process.env.HEROES?.split(',') ?? PLAYABLE
type Row = { name: string; casts: number; hits: number; dmg: number }

it('attacks', () => {
  const rows: Record<string, Map<string, Row>> = {}
  let all = 0, fist = 0, skill = 0, other = 0, kills = 0, secs = 0
  for (const a of HERO) for (const b of HERO) for (let s = 1; s <= SEEDS; s++) {
    if (a === b) continue
    const w = createWorld({ seed: s * 7919, map: 'sky-temple', fighters: [{ hero: a, bot: SKILL, team: 0, spawn: 0, form: FORM }, { hero: b, bot: SKILL, team: 1, spawn: 4, form: FORM }] } as never)
    const open: { by: number; slot: number; key: string; t: number; hit: boolean }[] = []
    const at = (h: string, key: string): Row => {
      const m = (rows[h] ??= new Map())
      let r = m.get(key)
      if (!r) m.set(key, (r = { name: key, casts: 0, hits: 0, dmg: 0 }))
      return r
    }
    tally.on = (by, _to, from, dmg) => {
      const c0 = w.fighters[by]
      // a shadow fights for its owner
      if (c0 && c0.clone > 0) {
        by = c0.owner
        from = 6
      }
      const f = w.fighters[by]
      if (!f || dmg <= 0) return
      all += dmg
      if (from === FROM.fist || from === FROM.grab) fist += dmg
      else if (from >= 0 && from < 9) skill += dmg
      else other += dmg
      if (from >= 0 && from < 9) {
        const c = [...open].reverse().find(q => q.by === by && q.slot === from)
        if (c) {
          const r = at(f.hero, c.key)
          if (!c.hit) r.hits++
          c.hit = true
          r.dmg += dmg
          return
        }
      }
      at(f.hero, `(${Object.entries(FROM).find(e => e[1] === from)?.[0] ?? 'later'})`).dmg += dmg
    }
    for (let t = 0; t < SEC * 60; t++) {
      step(w, [NO_INPUT, NO_INPUT])
      for (const e of w.events) if (e.kind === 'cast') {
        const f = w.fighters[e.f]!, ab = abilityOf(f, e.a)
        if (!ab) continue
        const key = `${e.a} ${ab.name}`
        open.push({ by: e.f, slot: e.a, key, t: w.tick, hit: false })
        at(f.hero, key).casts++
      }
    }
    secs += SEC
    kills += w.fighters[0]!.deaths + w.fighters[1]!.deaths
    tally.on = null
  }
  const out = [`# Attack survey (skill ${SKILL}, start form ${FORM}, ${SEEDS} seeds, ${SEC} s)`, '', `fists and grabs ${((fist / all) * 100).toFixed(0)} %, skills ${((skill / all) * 100).toFixed(0)} %, rest ${((other / all) * 100).toFixed(0)} %. Damage per second for both: ${(all / secs).toFixed(1)}. Seconds for one knock-out: ${(secs / Math.max(1, kills)).toFixed(1)}`, '']
  for (const h of HERO) {
    const m = rows[h]!, sum = [...m.values()].reduce((q, r) => q + r.dmg, 0)
    out.push(`## ${h}`, '', '| attack | casts | lands | damage per cast | part |', '|---|---|---|---|---|')
    for (const r of [...m.values()].sort((x, y) => x.name.localeCompare(y.name))) out.push(`| ${r.name} | ${r.casts || ''} | ${r.casts ? Math.round((r.hits / r.casts) * 100) + '%' : ''} | ${r.casts ? (r.dmg / r.casts).toFixed(0) : ''} | ${((r.dmg / sum) * 100).toFixed(1)}% |`)
    out.push('')
  }
  mkdirSync('test-results', { recursive: true })
  writeFileSync(process.env.OUT ?? 'test-results/attack-survey.md', out.join('\n'))
})
