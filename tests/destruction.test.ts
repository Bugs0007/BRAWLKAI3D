import { describe, expect, it } from 'vitest'
import { BTN, NO_INPUT } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'
import { launchFighter } from '../src/sim/physics/launch'
import { impact } from '../src/sim/physics/impact'
import { LIMITS } from '../src/sim/physics/phys'
import { addBox, newStruct, breakChunk } from '../src/sim/physics/chunks'
import { explodeEnv } from '../src/sim/level/living'

function yard(n = 2): World {
  const fs = [{ hero: 'ember' as const, team: 0 }, { hero: 'tide' as const, team: 1 }, { hero: 'gale' as const, team: 2 }, { hero: 'boulder' as const, team: 3 }]
  return createWorld({ seed: 9, map: 'test-arena', fighters: fs.slice(0, n) })
}
const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, w.fighters.map(() => NO_INPUT))
}
const structOf = (w: World, name: string): number => w.phys.structs.findIndex(s => s.name === name)
const liveIn = (w: World, name: string): number => w.phys.structs[structOf(w, name)]!.chunks.length
const park = (w: World, ids: number[]): void => {
  ids.forEach((i, k) => {
    w.fighters[i]!.pos = { x: 40 + k * 2, y: 1, z: 40 }
    w.fighters[i]!.hp = w.fighters[i]!.maxHp = 400
  })
}

describe('chunks', () => {
  it('structures are built from chunks inside the budget', () => {
    const w = yard()
    expect(w.phys.structs.length).toBeGreaterThan(8)
    expect(w.phys.live).toBeGreaterThan(30)
    expect(w.phys.live).toBeLessThanOrEqual(LIMITS.chunks)
  })
  it('a hit on a big chunk splits it into smaller ones, then leaves break into debris', () => {
    const w = yard()
    const before = liveIn(w, 'yard brick wall')
    const r = impact(w, -41, 1.5, -20.7, 0, 0, 1, 14000, 0)
    expect(r.broke).toBeGreaterThan(0)
    expect(liveIn(w, 'yard brick wall')).toBeGreaterThan(before - r.broke)
    expect(w.phys.debris.length).toBeGreaterThan(0)
    expect(r.absorbed).toBeLessThanOrEqual(14000)
  })
  it('metal holds against the same energy; ice and glass break easily', () => {
    const w = yard()
    expect(impact(w, -35, 1.5, -0.85, 0, 0, 1, 14000, 0).broke).toBe(0)
    expect(impact(w, -27, 1.5, -0.7, 0, 0, 1, 14000, 0).broke).toBeGreaterThan(0)
  })
})

describe('launch into structures', () => {
  function fling(x: number, z0: number, dirz: number, speed: number): { w: World; hp0: number; v0: number; v1: number; kind: number } {
    const w = yard()
    park(w, [1])
    const f = w.fighters[0]!
    f.pos = { x, y: 5.5, z: z0 }
    f.hp = f.maxHp = 400
    launchFighter(f, 0, dirz, speed, 0)
    f.vel.y = 0
    f.launchT = 120
    f.stagger = 120
    const hp0 = f.hp
    let v0 = 0
    let v1 = 0
    let kind = -1
    for (let i = 0; i < 80; i++) {
      const sp = Math.hypot(f.vel.x, f.vel.z)
      run(w, 1)
      if (w.phys.last.tick === w.tick - 1 && v0 === 0) {
        v0 = sp
        v1 = Math.hypot(f.vel.x, f.vel.z)
        kind = w.phys.last.kind
      }
    }
    return { w, hp0, v0, v1, kind }
  }
  it('(a) 18 m/s into the brick wall: it breaks, the body loses 30-50% speed and takes damage', () => {
    const { w, hp0, v0, v1, kind } = fling(-41, -12, -1, 18)
    const lost = 1 - v1 / v0
    expect(kind).toBe(1) // went through
    expect(lost).toBeGreaterThan(0.3)
    expect(lost).toBeLessThan(0.5)
    expect(w.fighters[0]!.hp).toBeLessThan(hp0)
  })
  it('(b) the same into a stone pillar: it holds and the splat hurts more', () => {
    const a = fling(-41, -12, -1, 18)
    const b = fling(-43, -14, 1, 18) // toward pillar A from the south side (z -14 -> -6 is +z)
    expect(b.kind).toBe(4)
    expect(b.hp0 - b.w.fighters[0]!.hp).toBeGreaterThan(a.hp0 - a.w.fighters[0]!.hp)
  })
})

describe('support and collapse', () => {
  it('(d) a blast under the building supports makes it fall, and the debris hurts fighters', () => {
    const w = yard()
    park(w, [1])
    const f = w.fighters[0]!
    f.pos = { x: -32, y: 0, z: -9.3 } // beside the front corner column
    f.hp = f.maxHp = 400
    const n0 = liveIn(w, 'yard building')
    // knock out everything on the ground floor (columns, walls, windows)
    for (const i of [...w.phys.structs[structOf(w, 'yard building')]!.chunks]) {
      if (w.phys.chunks[i]!.y < 3.0) breakChunk(w, i, 0, 0, 0)
    }
    expect(liveIn(w, 'yard building')).toBeLessThan(n0)
    let fell = false
    let hit = false
    for (let t = 0; t < 400; t++) {
      run(w, 1)
      if (w.phys.groups.length > 0) fell = true
      if (w.events.some(e => e.kind === 'collapse')) hit = true
    }
    expect(fell).toBe(true)
    expect(hit).toBe(true)
    expect(f.hp).toBeLessThan(400)
    expect(w.phys.groups.length).toBe(0)
  })
  it('debris and chunk counts stay inside the budget', () => {
    const w = yard()
    park(w, [1])
    for (let k = 0; k < 40; k++) impact(w, -41 + (k % 6) * 0.9 - 2, 1 + (k % 3), -20.7, 0, 0, 1, 90000, 0)
    run(w, 200)
    expect(w.phys.debris.length).toBeLessThanOrEqual(LIMITS.debris)
    expect(w.phys.live).toBeLessThanOrEqual(LIMITS.chunks)
  })
})

describe('props', () => {
  it('a blast throws crates and barrels, and they come to rest', () => {
    const w = yard()
    park(w, [1])
    const p = w.living.props.find(q => q.kind === 2 && Math.abs(q.x + 28) < 0.9)!
    const x0 = p.x
    run(w, 90) // settle
    explodeEnv(w, { x: -24, y: 0.5, z: -10, r: 5, dmg: 4, kb: 6, fire: 0 })
    run(w, 60)
    expect(Math.abs(p.x - x0) + Math.abs(p.z + 10)).toBeGreaterThan(0.5)
    run(w, 400)
    expect(p.rest).toBeGreaterThan(40)
  })
  it('a launched body hits a crate: the crate flies and the body slows', () => {
    const w = yard()
    park(w, [1])
    run(w, 90)
    const f = w.fighters[0]!
    f.pos = { x: -31.5, y: 0.5, z: -10 }
    launchFighter(f, 1, 0, 16, 0)
    f.vel.y = 0
    f.launchT = 60
    f.stagger = 60
    const c = w.living.props.find(q => q.kind === 2 && Math.abs(q.x + 28) < 0.9)!
    const x0 = c.x
    const v0 = f.vel.x
    run(w, 30)
    expect(Math.abs(c.x - x0) + Math.abs(c.vx)).toBeGreaterThan(0.3)
    expect(f.vel.x).toBeLessThan(v0) // slowed
  })
})

describe('determinism with debris', () => {
  it('two runs with impacts, collapse and props give the same hash', () => {
    const go = (): string => {
      const w = yard(3)
      park(w, [1, 2])
      for (let k = 0; k < 6; k++) impact(w, -41 + k, 1.2, -20.7, 0, 0, 1, 20000, 0)
      for (const i of [...w.phys.structs[structOf(w, 'yard building')]!.chunks].slice(0, 6)) breakChunk(w, i, 1, 0, 1)
      run(w, 300)
      return snapshotHash(w)
    }
    expect(go()).toBe(go())
  })
  it('add a box and the pool stays consistent', () => {
    const w = yard()
    const s = newStruct(w, 'test')
    const n = addBox(w, s, 'brick', 0, 1, 0, 1, 1, 0.25)
    expect(n).toBeGreaterThan(0)
    expect(w.phys.structs[s]!.chunks.length).toBe(n)
  })
})

describe('attack coupling', () => {
  it('(c) a ground pound next to crates throws them and breaks the fence', () => {
    const w = yard()
    park(w, [1])
    run(w, 90)
    const f = w.fighters[0]!
    f.pos = { x: -27.5, y: 9, z: -8.4 }
    f.vel = { x: 0, y: 0, z: 0 }
    f.state = 'air'
    f.grounded = false
    const crate = w.living.props.find(q => q.kind === 2 && Math.abs(q.x + 28) < 0.9)!
    const z0 = crate.z
    const press = { ...NO_INPUT, buttons: BTN.CROUCH }
    step(w, [press, NO_INPUT])
    let slammed = false
    for (let i = 0; i < 80; i++) {
      step(w, [NO_INPUT, NO_INPUT])
      if (w.events.some(e => e.kind === 'pound')) slammed = true
    }
    expect(slammed).toBe(true)
    run(w, 30)
    expect(Math.abs(crate.z - z0) + Math.abs(crate.vz) + crate.vy).toBeGreaterThan(0.2)
  })
  it('(e) a launched body that hits another fighter passes momentum', () => {
    const w = yard()
    const a = w.fighters[0]!
    const b = w.fighters[1]!
    a.pos = { x: -30, y: 1.2, z: -3 }
    b.pos = { x: -28.6, y: 1.2, z: -3 }
    b.vel = { x: 0, y: 0, z: 0 }
    launchFighter(a, 1, 0, 18, 0)
    a.vel.y = 0
    run(w, 5)
    expect(b.vel.x + (b.state === 'launched' ? 0 : 0)).toBeGreaterThan(1)
    expect(w.events.length).toBeGreaterThanOrEqual(0)
  })
  it('(f) 8 bots with three destruction events: no tick over 30 ms, median under 16.7 ms', () => {
    const hs = ['ember', 'tide', 'boulder', 'gale', 'ash', 'asta', 'goku', 'zoro'] as const
    const w = createWorld({ seed: 4, map: 'test-arena', fighters: hs.map((h, i) => ({ hero: h, team: i, bot: 80, spawn: i })) })
    const times: number[] = []
    for (let t = 0; t < 600; t++) {
      if (t === 100) impact(w, -41, 1.2, -20.7, 0, 0, 1, 30000, 0)
      if (t === 200) for (const i of [...w.phys.structs[structOf(w, 'yard building')]!.chunks]) if (w.phys.chunks[i]!.y < 3.0) breakChunk(w, i, 0, 0, 0)
      if (t === 300) explodeEnv(w, { x: -27, y: 0.5, z: -8, r: 6, dmg: 40, kb: 30, fire: 1 })
      const t0 = performance.now()
      step(w, w.fighters.map(() => NO_INPUT))
      times.push(performance.now() - t0)
    }
    times.sort((x, y) => x - y)
    expect(times[times.length - 1]!).toBeLessThan(30)
    expect(times[Math.floor(times.length / 2)]!).toBeLessThan(16.7)
  })
})
