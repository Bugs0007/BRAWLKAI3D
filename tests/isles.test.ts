// The outer islands: every way leads to solid ground, lava hurts, buildings break, bots stay on the ground.
import { describe, expect, it } from 'vitest'
import * as D from '../src/data/maps/districts'
import * as Y from '../src/data/maps/sky-temple-layout'
import * as S from '../src/data/maps/isles'
import { loadLevel } from '../src/sim/level/registry'
import { WORLD_K as K } from '../src/sim/level/scale'
import { ACT } from '../src/sim/fighter'
import { NO_INPUT, quantYaw, type Intent } from '../src/sim/input'
import { atan2 } from '../src/sim/dmath'
import { padTicks, railLen } from '../src/sim/level/flowlines'
import { navIsle } from '../src/sim/level/nav'
import { hurtWorld } from '../src/sim/level/living'
import { capsuleContacts, terrainAt, type Contact } from '../src/sim/physics/geom'
import { createWorld, step, type World } from '../src/sim/world'

// the map data in the size of the world
type P3 = [number, number, number]
const big = (p: readonly number[]): P3 => p.map(v => v * K) as P3
const { pads: PADS, rails: RAILS, nav: NAV } = loadLevel('sky-temple') as Required<ReturnType<typeof loadLevel>>
const { D_HOUSES } = D, { ISLES } = S, VOID_Y = Y.VOID_Y * K
const BLOCKS = D.BLOCKS.map(b => ({ ...b, x: b.x * K, y: b.y * K, z: b.z * K, hx: b.hx * K, hy: b.hy * K, hz: b.hz * K }))
const TOWERS = D.TOWERS.map(t => ({ ...t, x: t.x * K, y: t.y * K, z: t.z * K }))
const SPANS = D.SPANS.map(q => ({ ...q, a: big(q.a), b: big(q.b) }))
const PEAK = { x: D.PEAK.x * K, y: D.PEAK.y * K, z: D.PEAK.z * K }, VOLCANO = { x: S.VOLCANO.x * K, z: S.VOLCANO.z * K }
const ROADS = Object.fromEntries(Object.entries(S.ROADS).map(([id, c]) => [id, c.map(l => l.map(p => [p[0] * K, p[1] * K] as [number, number]))]))
const heightAt = (x: number, z: number): number => Y.heightAt(x / K, z / K) * K
const edgeDist = (x: number, z: number): number => Y.edgeDist(x / K, z / K) * K
const isleAt = (x: number, z: number): ReturnType<typeof S.isleAt> => S.isleAt(x / K, z / K)
const lavaDist = (x: number, z: number): number => S.lavaDist(x / K, z / K) * K

const mk = (hero = 'ember'): World => createWorld({ seed: 1, map: 'sky-temple', fighters: [{ hero }] } as never)
const put = (w: World, x: number, y: number, z: number): void => {
  const f = w.fighters[0]!
  f.pos = { x, y, z }
  f.vel = { x: 0, y: 0, z: 0 }
  f.state = 'air'
  f.grounded = false
}
const toward = (w: World, x: number, z: number): Intent => {
  const f = w.fighters[0]!
  return { ...NO_INPUT, mz: 127, yaw: quantYaw(atan2(-(x - f.pos.x), -(z - f.pos.z))) }
}

describe('outer islands: ways', () => {
  for (const hero of ['ember', 'tide', 'gale', 'boulder']) {
    it(`every wind pad sets ${hero} down at its goal`, () => {
      const w = mk(hero)
      const f = w.fighters[0]!
      const bad: string[] = []
      PADS.forEach((p, i) => {
        put(w, p.x + 0.4, p.y + 0.3, p.z - 0.3)
        w.living.rides!.on.length = 0
        w.living.rides!.wait.fill(0)
        let up = false
        let n = 0
        for (; n < padTicks(p) + 120; n++) {
          step(w, [NO_INPUT])
          if (w.events.some(e => e.kind === 'pad' && e.a === i)) up = true
          if (up && f.grounded && n > 30) break
        }
        const at = `pad ${i} to ${p.to}`
        if (!up || f.falls || !f.grounded || Math.hypot(f.pos.x - p.tx, f.pos.z - p.tz) > 2.6 * K || Math.abs(f.pos.y - p.ty) > 1.3 * K) bad.push(`${at}: ${up} ${f.falls} ${f.grounded} at ${f.pos.x.toFixed(1)} ${f.pos.y.toFixed(1)} ${f.pos.z.toFixed(1)}, goal ${p.tx.toFixed(1)} ${p.ty.toFixed(1)} ${p.tz.toFixed(1)}`)
        f.falls = 0
      })
      expect(bad).toEqual([])
    }, 60000)
  }
  it('pads stand on free ground, away from the rim, and do not start another pad where they land', () => {
    const w = mk()
    const out: Contact[] = []
    PADS.forEach((p, i) => {
      if (p.to !== 'rock' && Math.abs(p.x) > 3 * K) expect(edgeDist(p.x, p.z), `pad ${i}`).toBeGreaterThan(2)
      capsuleContacts(w.geo, p.x, p.y + 0.6, p.y + 1.35, p.z, 0.35, out)
      expect(out.filter(c => c.obb >= 0), `pad ${i}`).toEqual([])
      for (const q of PADS) expect(Math.hypot(p.tx - q.x, p.tz - q.z) > 2.2 || Math.abs(p.ty - q.y) > 2, `pad ${i} lands on a pad`).toBe(true)
    })
  })
  it('every rail carries to solid ground in both directions', () => {
    RAILS.forEach(r => {
      for (const dir of [1, -1]) {
        const w = mk()
        const f = w.fighters[0]!
        const a = r.pts[dir > 0 ? 1 : r.pts.length - 2]!
        const b = r.pts[dir > 0 ? 2 : r.pts.length - 3]!
        put(w, a[0], a[1] + 0.3, a[2])
        const l = Math.hypot(b[0] - a[0], b[2] - a[2])
        f.vel = { x: ((b[0] - a[0]) / l) * 5, y: 0, z: ((b[2] - a[2]) / l) * 5 }
        let on = 0
        const T = Math.round((railLen(r)[railLen(r).length - 1]! / r.speed) * 60)
        for (let n = 0; n < T + 200; n++) {
          step(w, [NO_INPUT])
          if (w.events.some(e => e.kind === 'rail')) on = n + 1
          if (on && n > on + 60 && f.grounded && !w.living.rides!.on.length) break
        }
        expect(on, r.name).toBeGreaterThan(0)
        expect(f.falls, `${r.name} ${dir}`).toBe(0)
        const e = r.pts[dir > 0 ? r.pts.length - 1 : 0]!
        expect(f.grounded, `${r.name} ${dir} ${f.pos.x.toFixed(1)} ${f.pos.y.toFixed(1)} ${f.pos.z.toFixed(1)}`).toBe(true)
        expect(Math.hypot(f.pos.x - e[0], f.pos.z - e[2]), `${r.name} ${dir}`).toBeLessThan(16)
      }
    })
  }, 60000)
  it('a jump leaves the rail', () => {
    const w = mk()
    const f = w.fighters[0]!
    const a = RAILS[0]!.pts[3]!
    put(w, a[0], a[1] + 0.3, a[2])
    for (let i = 0; i < 20; i++) step(w, [NO_INPUT])
    expect(w.living.rides!.on.length).toBe(1)
    for (let i = 0; i < 4; i++) step(w, [{ ...NO_INPUT, buttons: 1 }])
    for (let i = 0; i < 4; i++) step(w, [{ ...NO_INPUT, buttons: 1 }])
    expect(w.living.rides!.on.length).toBe(0)
    expect(f.vel.y).toBeGreaterThan(4)
  })
  it('all bridges can be walked, both ways', () => {
    SPANS.forEach((s, i) => {
      for (const back of [false, true]) {
        const w = mk()
        const f = w.fighters[0]!
        const a = back ? s.b : s.a, b = back ? s.a : s.b
        const l = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l
        put(w, a[0] - ux * 0.6, a[1] + 0.6, a[2] - uz * 0.6)
        for (let n = 0; n < 600 && Math.hypot(f.pos.x - b[0], f.pos.z - b[2]) > 0.8; n++) step(w, [toward(w, b[0] + ux, b[2] + uz)])
        expect(f.falls, `span ${i} ${back}`).toBe(0)
        expect(Math.hypot(f.pos.x - b[0], f.pos.z - b[2]), `span ${i} ${back} at ${f.pos.x.toFixed(1)} ${f.pos.y.toFixed(1)} ${f.pos.z.toFixed(1)}`).toBeLessThan(1.6)
      }
    })
  }, 60000)
  it('every path can be walked from end to end, both ways, without a jump', () => {
    const bad: string[] = []
    for (const [id, chains] of Object.entries(ROADS)) chains.forEach((c, i) => {
      for (const back of [false, true]) {
        const pts = back ? [...c].reverse() : c
        const w = mk()
        const f = w.fighters[0]!
        put(w, pts[0]![0], heightAt(pts[0]![0], pts[0]![1]) + 0.6, pts[0]![1])
        for (const [x, z] of pts.slice(1)) {
          let n = 0
          for (; n < 500 && Math.hypot(f.pos.x - x, f.pos.z - z) > 1.2; n++) step(w, [toward(w, x, z)])
          if (n < 500 && !f.falls && !w.living.rides!.on.length) continue
          bad.push(`${id} ${i} ${back ? 'back' : ''} to ${x.toFixed(0)} ${z.toFixed(0)}: at ${f.pos.x.toFixed(1)} ${f.pos.y.toFixed(1)} ${f.pos.z.toFixed(1)}`)
          break
        }
      }
    })
    expect(bad).toEqual([])
  }, 60000)
  it('each island can be reached from the main island by a bridge and by a pad, and left by a pad', () => {
    for (const i of ISLES) if (i.id !== 'main') {
      expect(SPANS.some(s => s.id === i.id), i.id).toBe(true)
      expect(PADS.some(p => p.to === i.id && isleAt(p.x, p.z).id === 'main'), i.id).toBe(true)
      expect(PADS.some(p => p.to === 'main' && isleAt(p.x, p.z).id === i.id), i.id).toBe(true)
    }
  })
  it('the ice steps lead up to the peak', () => {
    expect(PEAK.y - heightAt(PEAK.x, PEAK.z)).toBeGreaterThan(14)
    const w = mk()
    put(w, PEAK.x + 0.4, PEAK.y + 0.5, PEAK.z)
    for (let i = 0; i < 40; i++) step(w, [NO_INPUT])
    expect(w.fighters[0]!.grounded).toBe(true)
    expect(w.fighters[0]!.pos.y).toBeCloseTo(PEAK.y, 1)
  })
})

describe('outer islands: places', () => {
  it('waypoints and orbs are on free ground without lava', () => {
    const w = mk()
    const out: Contact[] = []
    const pts = [...NAV.isles.flatMap(i => i.way), ...w.orbs.map(o => [o.x, o.z] as [number, number])]
    for (const [x, z] of pts) {
      const g = terrainAt(w.geo.hf, x, z)!.h
      expect(g, `${x} ${z}`).toBeGreaterThan(-20)
      if (isleAt(x, z).id === 'forge') expect(lavaDist(x, z), `${x} ${z}`).toBeGreaterThan(0.8)
      capsuleContacts(w.geo, x, g + 0.5, g + 1.35, z, 0.35, out)
      expect(out.filter(c => c.obb >= 0), `${x} ${z}`).toEqual([])
    }
  })
  it('no block hangs in the air by mistake: every block on an island starts below its ground', () => {
    for (const b of BLOCKS) {
      if (b.free || ['lintel', 'trunk', 'ford', 'chimney', 'anvil', 'hilt'].includes(b.style) || (b.pitch ?? 0) !== 0) continue
      expect(b.y - b.hy, `${b.style} ${b.x} ${b.z}`).toBeLessThan(heightAt(b.x, b.z) + 0.05)
    }
  })
  it('lava burns and throws the fighter up', () => {
    const w = mk('gale')
    const f = w.fighters[0]!
    put(w, VOLCANO.x, heightAt(VOLCANO.x, VOLCANO.z) + 4, VOLCANO.z)
    f.invuln = 0
    let n = 0
    for (let i = 0; i < 90; i++) {
      step(w, [NO_INPUT])
      n += w.events.filter(e => e.kind === 'lava').length
    }
    expect(n).toBeGreaterThan(0)
    expect(f.hp).toBeLessThan(f.maxHp)
    expect(f.act === ACT.DEAD).toBe(false)
  })
  it('towers fall from the bottom up, and bamboo, crystals, basalt and bridges break', () => {
    const w = mk()
    const lm = w.level.landmarks!
    const hit = (x: number, y: number, z: number, r: number, n: number): string[] => {
      const got: string[] = []
      for (let k = 0; k < n; k++) {
        hurtWorld(w, x, y, z, r, 25, 1)
        for (let t = 0; t < 4; t++) {
          step(w, [NO_INPUT])
          for (const e of w.events) if (e.kind === 'demolish') got.push(lm.marks[e.a]!.name)
        }
      }
      for (let t = 0; t < 90; t++) {
        step(w, [NO_INPUT])
        for (const e of w.events) if (e.kind === 'demolish') got.push(lm.marks[e.a]!.name)
      }
      return got
    }
    for (const t of TOWERS) {
      const got = hit(t.x, t.y + 3, t.z, 10, 6)
      t.tiers.forEach((_, k) => expect(got, t.name).toContain(`${t.name} ${k + 1}`))
    }
    for (const style of ['bamboo', 'crystal', 'basalt', 'pier', 'blade', 'mast']) {
      const b = BLOCKS.find(q => q.style === style)!
      const i = w.geo.obbs.findIndex(o => Math.abs(o.c.x - b.x) < 0.01 && Math.abs(o.c.z - b.z) < 0.01 && Math.abs(o.half.y - b.hy) < 0.01)
      hit(b.x, b.y, b.z, 3, 14)
      expect(w.living.solid.hp[i], style).toBe(0)
    }
  }, 60000)
  it('spawn points are near the middle and safe', () => {
    const w = mk()
    for (const s of w.level.spawns) {
      expect(Math.hypot(s.x, s.z)).toBeLessThan(20 * K)
      expect(navIsle(NAV, s.x, s.z)).toBe(0)
    }
    expect(D_HOUSES.every(h => Y.heightAt(h.x, h.z) > Y.VOID_Y)).toBe(true)
  })
})

describe('outer islands: bots', () => {
  it('bots follow the player to every island and do not fall more than before', () => {
    const HEROES = ['ember', 'tide', 'gale', 'boulder'] as const
    ISLES.forEach((isle, k) => {
      const w = createWorld({ seed: 11 + k, map: 'sky-temple', fighters: HEROES.map((h, i) => ({ hero: h, bot: i === 0 ? 0 : 70, team: i })) })
      const me = w.fighters[0]!
      const p = NAV.isles[k]!.way[0]!
      let near = 0
      for (let t = 0; t < 5700; t++) {
        // the player waits on the island and cannot be killed
        me.pos = { x: p[0], y: heightAt(p[0], p[1]), z: p[1] }
        me.vel = { x: 0, y: 0, z: 0 }
        me.hp = me.maxHp
        step(w, w.fighters.map(() => NO_INPUT))
        // with 3.5 times the health a fight on the way takes longer
        if (t >= 5100) near += w.fighters.slice(1).filter(f => navIsle(NAV, f.pos.x, f.pos.z) === k).length
      }
      // one run is luck here too: 6 seeds on the gorge gave 0.33 to 1, 0.81 on the average (the bots fight each other on the way)
      expect(near / (600 * 3), isle.id).toBeGreaterThan(0.3)
      const falls = w.fighters.slice(1).reduce((a, f) => a + f.falls, 0)
      // one run is luck: 8 other seeds on the gorge gave 0 to 3 falls, 8 in all before the companion dragon and 7 after it
      expect(falls, isle.id).toBeLessThanOrEqual(3)
    })
  }, 240000)
})
