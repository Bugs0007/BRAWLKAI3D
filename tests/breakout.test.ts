// Longer fights, no endless combos, and the SMASH at the end of an air combo.
import { describe, expect, it } from 'vitest'
import { BREAK, canBreak, comboDmg } from '../src/sim/combat/breakout'
import { deal } from '../src/sim/combat/combat'
import { HP_K } from '../src/sim/combat/tuning'
import { heroDef } from '../src/data/heroes'
import { smash } from '../src/sim/combat/moves'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, step, type World } from '../src/sim/world'

const mk = (map = 'greybox'): World => {
  const w = createWorld({ seed: 1, map, killLimit: 0, fighters: [{ hero: 'ember', team: 0 }, { hero: 'gale', team: 1 }] } as never)
  Object.assign(w.fighters[0]!.pos, { x: 0, y: 0, z: 14 })
  Object.assign(w.fighters[1]!.pos, { x: 0, y: 0, z: 12.6 })
  for (let i = 0; i < 95; i++) step(w, [NO_INPUT, NO_INPUT])
  return w
}
/** hit the second fighter again and again, as an endless combo would */
const chain = (w: World, n: number, foe: (k: number) => Partial<Intent> = () => ({})): { held: number; out: number[] } => {
  let held = 0, best = 0
  const out: number[] = []
  const [a, t] = w.fighters
  for (let k = 0; k < n; k++) {
    if (k % 12 === 0 && t!.invuln <= 0) {
      Object.assign(a!.pos, { x: t!.pos.x, y: t!.pos.y, z: t!.pos.z + 1.2 })
      deal(w, a!, t!, 5, 0, -1, 1, 0, 24, 2, false)
    }
    step(w, [NO_INPUT, { ...NO_INPUT, ...foe(k) }])
    for (const e of w.events) if (e.kind === 'breakout') out.push(e.a)
    held = t!.act === ACT.STAGGER || t!.state === 'launched' ? held + 1 : 0
    best = Math.max(best, held)
  }
  return { held: best, out }
}

it('health is 6.6 times the hero number', () => {
  expect(HP_K).toBe(6.6)
  for (const f of mk().fighters) expect(f.maxHp).toBe(Math.round(heroDef(f.hero).stats.hp * 6.6))
})

describe('no endless combos', () => {
  it('nobody is held longer than the limit; then he is free and the enemy flies away', () => {
    const w = mk()
    w.fighters[1]!.power = 0
    const r = chain(w, 600)
    expect(r.held).toBeLessThanOrEqual(215) // 150 ticks plus hit stop
    expect(r.out.length).toBeGreaterThan(0)
    expect(r.out).not.toContain(0)
  })
  it('later hits hurt less, but never less than 50%', () => {
    const w = mk()
    const t = w.fighters[1]!
    const k: number[] = []
    for (let i = 0; i < 20; i++) {
      k.push(comboDmg(t))
      t.cmbT = 10 + i
      t.cmbGap = 10
    }
    expect(k[0]).toBe(1)
    expect(k[3]).toBe(1)
    expect(k[12]).toBeLessThan(0.8)
    expect(Math.min(...k)).toBe(0.5)
  })
  it('block breaks free: costs power, throws the enemy away, not again at once', () => {
    const w = mk()
    const t = w.fighters[1]!
    t.power = 90
    const r = chain(w, 130, k => ({ buttons: k % 2 ? BTN.GUARD : 0 }))
    expect(r.out).toEqual([0])
    expect(t.power).toBeLessThan(90 - BREAK.cost + 12)
    expect(canBreak(t)).toBe(false)
  })
  it('no power: block does nothing', () => {
    const w = mk()
    w.fighters[1]!.power = 0
    expect(chain(w, 100, k => ({ buttons: k % 2 ? BTN.GUARD : 0 })).out).toEqual([])
  })
})

it('launcher, four air hits: the last one throws the enemy far away', () => {
  const w = mk()
  const [a, t] = w.fighters
  const x0 = { ...t!.pos }
  let smash = 0, far = 0
  const { LIGHT, HEAVY } = BTN
  for (let k = 0; k < 420; k++) {
    const b = k < 20 ? LIGHT : k < 60 ? HEAVY : LIGHT
    step(w, [{ ...NO_INPUT, buttons: k % 6 < 2 ? b : 0 }, NO_INPUT])
    if (w.events.some(e => e.kind === 'smash')) smash++
    far = Math.max(far, Math.hypot(t!.pos.x - x0.x, t!.pos.z - x0.z))
  }
  void a
  expect(smash).toBeGreaterThan(0)
  expect(far).toBeGreaterThan(15)
})

it('SMASH: he breaks through walls, houses and columns of the island', () => {
  const report: string[] = []
  let through = 0, cases = 0
  const w0 = mk('sky-temple')
  const goals: { n: string; x: number; y: number; z: number }[] = []
  for (const st of w0.phys.structs.slice(0, 6)) {
    const c = [...st.chunks].map(i => w0.phys.chunks[i]!)
    const mx = c.reduce((a, q) => a + q.x, 0) / c.length, mz = c.reduce((a, q) => a + q.z, 0) / c.length
    goals.push({ n: st.name, x: mx, y: Math.min(...c.map(q => q.y)) + 0.6, z: mz })
  }
  w0.level.landmarks!.solids.forEach((s, i) => {
    if (!s || goals.length > 14 || i % 9) return
    const b = w0.geo.obbs[i]!
    if (b.half.y > 0.8 && b.half.y < 4 && Math.hypot(b.c.x, b.c.z) < 45) goals.push({ n: 'solid', x: b.c.x, y: b.c.y - b.half.y + 0.2, z: b.c.z })
  })
  for (const g of goals) {
    const w = mk('sky-temple')
    const [a, t] = w.fighters
    // from the side of the middle of the island
    const l = Math.hypot(g.x, g.z) || 1, fx = g.x / l, fz = g.z / l
    Object.assign(t!.pos, { x: g.x - fx * 9, y: g.y + 0.4, z: g.z - fz * 9 })
    Object.assign(a!.pos, { x: t!.pos.x - fx, y: t!.pos.y, z: t!.pos.z - fz })
    smash(w, a!, t!, fx, fz)
    let broke = 0, far = 0
    const p = { ...t!.pos }
    for (let k = 0; k < 90; k++) {
      step(w, [NO_INPUT, NO_INPUT])
      for (const e of w.events) if (e.kind === 'solid' || e.kind === 'shatter' || e.kind === 'demolish' || e.kind === 'collapse' || (e.kind as string) === 'chunk') broke++
      far = Math.max(far, Math.hypot(t!.pos.x - p.x, t!.pos.z - p.z))
    }
    cases++
    if (broke > 0) through++
    report.push(`${g.n} ${g.x | 0},${g.z | 0}: broke ${broke}, flew ${far.toFixed(0)} m, hp ${t!.hp | 0}/${t!.maxHp}`)
  }
  if (process.env.SHOW) console.log(report.join('\n'))
  expect(through / cases).toBeGreaterThan(0.6)
})
