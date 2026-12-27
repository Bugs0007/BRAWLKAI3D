// Dev only: one take of the trailer. A take is a fight that is set up by hand (or by a seed), with the seconds that are filmed
// and the pictures of them. Pure sim: the search for good moments (Node) and the page that films use the same code.
import { BTN, NO_INPUT, type Intent } from '../../sim/input'
import type { SimEvent } from '../../sim/events'
import { createWorld, step, type World, type WorldSetup } from '../../sim/world'
import type { Tape } from '../../render/cine/tape'

type Pair = [number, number]
export type Shot = {
  /** ticks */
  t0: number
  t1: number
  /** rig: the lens goes round somebody. fly: along points of the world. eyes: his own eyes. play: behind him, as you play him.
   *  cam: the camera of a match itself (camera.ts), with the enemy locked: what the player has on his screen */
  k: 'rig' | 'fly' | 'eyes' | 'play' | 'cam'
  on?: number[]
  /** from where `az` is counted. face: his front. axis: from the first to the second. way: the way he flies. chase: to the enemy, and it turns
   *  with them, like the camera of a match with the enemy locked. A number: degrees in the world */
  ref?: 'face' | 'axis' | 'way' | 'chase' | number
  /** degrees, at the start and at the end */
  az?: Pair
  el?: Pair
  d?: Pair
  h?: Pair
  fov?: Pair
  roll?: Pair
  /** ticks that are averaged: 0 = the lens sticks to him */
  lag?: number
  /** ticks that the lens looks ahead */
  lead?: number
  /** a fixed point (x, y, z) in place of a fighter */
  at?: [number, number, number]
  /** moves the point it looks at: right, up (metres) */
  off?: Pair
  /** fly: x, y, z of the lens and of what it looks at */
  pts?: number[][]
  ease?: 'lin' | 'io' | 'out' | 'in'
  /** nothing pulls the lens in */
  free?: boolean
  /** strength of the shake, 1 = normal */
  shake?: number
  /** the tall film: what is different there */
  tall?: Partial<Shot>
}
export type Take = {
  name: string
  setup: WorldSetup
  /** the first and the last tick of the file, and the ticks before it that are drawn but not kept */
  from: number
  to: number
  pre?: number
  shots: Shot[]
  /** [from, to, speed] */
  slow?: [number, number, number][]
  /** [tick, fighter, fields]: put him somewhere, fill his bar */
  poke?: [number, number, Record<string, unknown>][]
  /** [from, to, fighter, keys, more]. Keys: names of BTN with + */
  act?: [number, number, number, string, { mx?: number; mz?: number; pitch?: number }?][]
  /** health over the fighters, as in a match (the seconds that show how it plays) */
  bars?: boolean
  /** the fighter of the player: only for the pictures of the HUD (?trailer&hud) */
  me?: number
}

export const makeWorld = (t: Take): World => createWorld(t.setup)

/** Before the tick: what the hand of the director does. Gives the keys of everybody. */
export function drive(t: Take, w: World): Intent[] {
  for (const [at, i, o] of t.poke ?? []) if (at === w.tick) {
    const f = w.fighters[i] as unknown as Record<string, unknown>
    for (const [k, v] of Object.entries(o)) {
      if (k === 'full') {
        const g = w.fighters[i]!
        g.mana = 100
        g.hp = g.maxHp
        for (let s = 0; s < g.ch.length; s++) {
          g.ch[s] = Math.max(2, g.ch[s]!)
          g.cd[s] = 0
        }
        g.power = v === 2 ? 100 : g.power
      } else if (k === 'pos' || k === 'vel') f[k] = { x: (v as number[])[0]!, y: (v as number[])[1]!, z: (v as number[])[2]! }
      else f[k] = v
    }
  }
  return w.fighters.map((f, i) => {
    let out: Intent = NO_INPUT
    const foe = w.fighters.find(q => q.team !== f.team && q.clone === 0)
    for (const [a, b, who, keys, o] of t.act ?? []) if (who === i && w.tick >= a && w.tick < b) {
      let buttons = out.buttons
      for (const k of keys.split('+')) if (k) buttons |= BTN[k as keyof typeof BTN]
      out = { ...out, buttons, mx: o?.mx ?? out.mx, mz: o?.mz ?? out.mz, pitch: Math.round(((o?.pitch ?? 0) / 360) * 65536) }
    }
    if (foe) {
      const y = Math.atan2(-(foe.pos.x - f.pos.x), -(foe.pos.z - f.pos.z))
      out = { ...out, yaw: ((Math.round((y / (2 * Math.PI)) * 65536) % 65536) + 65536) % 65536 }
    }
    return out
  })
}

/** Plays the take without pictures. The lens knows then where everybody will be. */
export function record(t: Take, n = t.to + 200, seen?: (w: World, e: readonly SimEvent[]) => void): Tape {
  const w = makeWorld(t), m = t.setup.fighters.length
  const tape: Tape = {
    n, heroes: t.setup.fighters.map(f => f.hero), win: -1, same: true, ev: [],
    pos: Array.from({ length: m }, () => new Float32Array(n * 3)), act: Array.from({ length: m }, () => new Uint8Array(n)), face: Array.from({ length: m }, () => new Float32Array(n)), air: Array.from({ length: m }, () => new Uint8Array(n)),
  }
  for (let q = 0; q < n; q++) {
    step(w, drive(t, w))
    for (let i = 0; i < m; i++) {
      const f = w.fighters[i]!
      tape.pos[i]!.set([f.pos.x, f.pos.y, f.pos.z], q * 3)
      tape.act[i]![q] = f.act
      tape.face[i]![q] = f.facing
      tape.air[i]![q] = f.state === 'launched' ? 1 : 0
    }
    for (const e of w.events) tape.ev.push({ t: q, kind: e.kind, f: e.f, src: e.src ?? -1, x: e.x, y: e.y, z: e.z, a: e.a })
    seen?.(w, w.events)
    if (w.winner >= 0 && tape.win < 0) tape.win = w.winner
  }
  return tape
}

/** Speed of the fight at every tick. */
export function speeds(t: Take): Float32Array {
  const out = new Float32Array(t.to + 400).fill(1)
  for (const [a, b, v] of t.slow ?? []) for (let q = a - 8; q <= b + 14; q++) {
    if (q < 0 || q >= out.length) continue
    const k = q < a ? (q - a + 8) / 8 : q > b ? 1 - (q - b) / 14 : 1, s = k * k * (3 - 2 * k)
    out[q] = v < 1 ? Math.min(out[q]!, 1 + (v - 1) * s) : Math.max(out[q]!, 1 + (v - 1) * s)
  }
  return out
}
/** Seconds on the screen between two ticks. */
export function seconds(sp: Float32Array, a: number, b: number): number {
  let s = 0
  for (let q = a; q < b; q++) s += 1 / 60 / sp[q]!
  return s
}
