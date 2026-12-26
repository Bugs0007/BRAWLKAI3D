// Faces and feelings: every model has every shape, no face jumps, he blinks like a person, two blows do not give the same face, and
// the body shows what he feels.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Face, SHAPES, type FaceIn, type Shape } from '../src/render/char/face'
import { feelPose } from '../src/render/char/feel-poses'
import { Life, NOBODY, type Around } from '../src/render/char/life'
import { AT } from '../src/render/char/actor-rig'
import { STANCE, type HeroId } from '../src/render/char/actor-poses'
import type { AnimIn, AnimState } from '../src/render/char/machine'

const HEROES: HeroId[] = ['ember', 'tide', 'gale', 'boulder', 'volt', 'umbra']
const input = (o: Partial<AnimIn> = {}): AnimIn => ({ move: 'ground', st: 0, grounded: true, vx: 0, vy: 0, vz: 0, facing: 0, yawRate: 0, act: 0, actT: 0, actDur: 0, combo: 0, charge: 0, guardHp: 1, stagger: 0, kbT: 0, landLag: 0, airJumps: 1, fly: false, crouch: false, wallMode: 0, castSlot: 0, castI: 0, castLen: 0, castKind: '', castT: 0, castWind: 0, ...o })
const rng = (s: number) => (): number => (s = (s * 16807) % 2147483647) / 2147483647
const near: Around = { ...NOBODY, far: 4 }
const at = (f: Face, s: Shape): number => f.now[SHAPES.indexOf(s)]!
/** Plays a face for some seconds. each: after every frame. */
function play(f: Face, life: Life, sec: number, state: AnimState, o: { i?: (t: number) => Partial<AnimIn>; a?: Around; q?: Partial<FaceIn> } = {}, each: (t: number) => void = () => {}): void {
  for (let k = 0; k < sec * 60; k++) {
    const i = input(o.i?.(k / 60)), a = o.a ?? near
    life.update(state, i, a, 1 / 60)
    f.update({ state, t: k / 60, i, life, around: a, yaw: 0, pitch: 0, big: false, part: 0, awake: false, ...o.q }, 1 / 60)
    each(k / 60)
  }
}

it.each(HEROES)('%s: the model has a shape for every muscle, and a small file', id => {
  const b = readFileSync(`public/models/${id}.glb`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { meshes: { extras?: { targetNames: string[] }; primitives: { targets?: unknown[] }[] }[] }
  const names = new Set(j.meshes.flatMap(m => m.extras?.targetNames ?? []))
  expect(SHAPES.filter(s => !names.has(s))).toEqual([])
  for (const m of j.meshes) expect(m.primitives[0]!.targets?.length ?? 0).toBe(m.extras?.targetNames.length ?? 0)
  expect(b.length).toBeLessThan(2.4e6)
})

describe.each(HEROES)('%s', id => {
  it('no part of the face jumps or leaves its limits, whatever happens', () => {
    const f = new Face(id, rng(7)), l = new Life(), last = new Float64Array(SHAPES.length)
    const check = (): void => SHAPES.forEach((s, n) => {
      const x = f.now[n]!
      expect(Math.abs(x), s).toBeLessThan(1.35)
      // the lids may fall in two frames, a mouth not
      expect(Math.abs(x - last[n]!), s).toBeLessThan(s.startsWith('blink') || s.startsWith('look') ? 0.75 : 0.42)
      last[n] = x
    })
    play(f, l, 2, 'idle', {}, check)
    play(f, l, 0.5, 'attack', { i: t => ({ actT: t, actDur: 0.5, atkHu: 0.4, atkKind: 1 }) }, check)
    play(f, l, 0.6, 'stagger', { i: t => ({ reactT: t * 60, reactH: 2 }) }, check)
    play(f, l, 1, 'knock_fly', { a: { ...near, thrown: true } }, check)
    play(f, l, 1, 'knocked_down', {}, check)
    play(f, l, 0.6, 'getup', {}, check)
    play(f, l, 1, 'cast_wind', { q: { big: true, part: 0.9 } }, check)
    play(f, l, 1, 'cast', { q: { big: true }, i: t => ({ castSlot: 3, castT: 1 + t, castWind: 1 }) }, check)
    play(f, l, 2, 'ko', {}, check)
    expect(at(f, 'blinkL')).toBeGreaterThan(0.9)
    play(f, l, 2, 'victory', {}, check)
  })
  it('pain is not a calm sleep, and the next blow gives another face', () => {
    const f = new Face(id, rng(11)), l = new Life(), seen = new Set<string>()
    for (let n = 0; n < 14; n++) {
      play(f, l, 0.4, 'stagger', { i: t => ({ reactT: t * 60, reactH: 2 }) })
      const shut = at(f, 'blinkL') > 0.8 && at(f, 'blinkR') > 0.8, mouth = at(f, 'teeth') + at(f, 'open') + at(f, 'snarl') + at(f, 'round'), brows = at(f, 'browInL') + at(f, 'browInR') + at(f, 'browSad')
      expect(shut && mouth < 0.4).toBe(false)
      expect(mouth + brows).toBeGreaterThan(0.7)
      seen.add([...f.now].map(x => Math.round(x * 2)).join())
    }
    expect(seen.size).toBeGreaterThan(2)
  })
})

it('he blinks at uneven times, about ten to forty times in a minute, and not in a blow', () => {
  const f = new Face('ember', rng(3)), l = new Life(), when: number[] = []
  let was = 0
  play(f, l, 120, 'idle', {}, t => {
    const b = at(f, 'blinkL')
    if (b > 0.6 && was <= 0.6) when.push(t)
    was = b
  })
  expect(when.length).toBeGreaterThan(20)
  expect(when.length).toBeLessThan(85)
  const gaps = when.slice(1).map((t, n) => t - when[n]!)
  expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(3)
})
it('the eyes go to the enemy, and a tired fighter breathes through his mouth', () => {
  const f = new Face('gale', rng(5)), l = new Life()
  play(f, l, 1, 'idle', { q: { yaw: 0.5 } })
  expect(at(f, 'lookX')).toBeGreaterThan(0.5)
  play(f, l, 1, 'idle', { q: { yaw: -0.5 } })
  expect(at(f, 'lookX')).toBeLessThan(-0.5)
  let open = 0
  play(f, l, 6, 'idle', { a: { ...near, hp: 0.1 } }, () => (open = Math.max(open, at(f, 'open'))))
  expect(open).toBeGreaterThan(0.2)
  expect(l.weak).toBeGreaterThan(0.9)
  expect(l.depth).toBeGreaterThan(0.7)
})
it('the body: bent when he is near his end, tall when he has won an exchange, small before a big attack', () => {
  for (const h of HEROES) {
    const pose = (o: Partial<Life>): Float64Array => {
      const p = Float64Array.from(STANCE[h])
      feelPose(p, h, Object.assign(new Life(), { breath: 0 }, o), 3, 0)
      return p
    }
    const calm = pose({})
    expect(pose({ weak: 1 })[AT.s]!, h).toBeGreaterThan(calm[AT.s]! + 0.05)
    expect(pose({ weak: 1 })[AT.p + 1]!, h).toBeLessThan(calm[AT.p + 1]!)
    expect(pose({ pride: 1 })[AT.p + 1]!, h).toBeGreaterThan(calm[AT.p + 1]!)
    expect(pose({ fear: 1 })[AT.p + 2]!, h).toBeLessThan(calm[AT.p + 2]! + 0.02)
  }
})
