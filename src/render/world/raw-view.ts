// The scenery is made in map units; the fight runs in a world that is k times larger (src/sim/level/scale.ts).
// This gives the scenery a view of the fight in map units. It never writes to the sim.
import type { SimEvent } from '../../sim/events'
import type { World } from '../../sim/world'
import { chunkView } from '../chunks'
import { type Hub, hub } from '../fx/hub'

const LEN = ['x', 'y', 'z', 'r', 'speed'] as const
/** events whose number a is a length */
const LONG = new Set(['blast', 'crater', 'beam', 'shatter'])

type Any = Record<string, unknown>
function small<T extends object>(o: T, k: number): T {
  const q = Object.create(o) as Any
  for (const n of LEN) {
    const v = (o as Any)[n]
    if (typeof v === 'number') q[n] = v / k
  }
  return q as T
}

export function rawEvents(events: readonly SimEvent[], k: number): readonly SimEvent[] {
  if (k === 1) return events
  return events.map(e => ({ ...e, x: e.x / k, y: e.y / k, z: e.z / k, a: LONG.has(e.kind) ? e.a / k : e.a }))
}

export function rawWorld(w: World): World {
  const k = w.level.k ?? 1
  if (k === 1) return w
  const raw = w.level.raw!
  const all = <T extends object>(a: T[]): T[] => a.map(o => small(o, k))
  const v = Object.create(w) as Any
  v.level = raw
  v.geo = raw.geo
  v.fighters = w.fighters.map(f => {
    const q = Object.create(f) as Any
    q.pos = { x: f.pos.x / k, y: f.pos.y / k, z: f.pos.z / k }
    q.vel = { x: f.vel.x / k, y: f.vel.y / k, z: f.vel.z / k }
    return q
  })
  v.shots = all(w.shots)
  v.projs = all(w.projs)
  v.dragons = all(w.dragons)
  v.zones = all(w.zones)
  v.roads = all(w.roads)
  const l = Object.create(w.living) as Any
  l.objs = all(w.living.objs)
  l.fires = all(w.living.fires)
  v.living = l
  return v as unknown as World
}

/** Effects that the scenery starts: places in map units, sizes as they are. */
type Add = (x: number, y: number, z: number, o: { floor?: number }) => unknown
export type RawHub = Pick<Hub, 'amount' | 'blobs' | 'cards' | 'bit' | 'light'>
export function rawHub(k: number): RawHub | null {
  const h = hub()
  if (!h || k === 1) return h
  const add = (t: { add: unknown }): { add: Add } => ({ add: (x, y, z, o) => (t.add as Add).call(t, x * k, y * k, z * k, o.floor === undefined ? o : { ...o, floor: o.floor * k }) })
  return {
    amount: h.amount,
    blobs: add(h.blobs),
    cards: { ring: add(h.cards.ring), leaf: add(h.cards.leaf), dot: add(h.cards.dot) },
    bit: ((kind: never, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life: number, col: never, fl: number) => h.bit(kind, x * k, y * k, z * k, vx, vy, vz, s, life, col, fl * k)) as Hub['bit'],
    light: ((x: number, y: number, z: number, ...a: [never, never, never]) => h.light(x * k, y * k, z * k, ...a)) as Hub['light'],
  } as unknown as RawHub
}
export const rawBurst = (k: number, x: number, y: number, z: number, ...a: unknown[]): void => void (chunkView()?.burst as ((...q: unknown[]) => void) | undefined)?.call(chunkView(), x * k, y * k, z * k, ...a)
