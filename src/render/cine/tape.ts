// A replay is not a film: it is the start of the fight (seed, heroes) and, if a person played, the keys he pressed. The sim is
// deterministic, so the same start gives the same fight. The tape plays that fight once without pictures and writes down where
// everybody is at every tick and what happens. The film crew (script.ts) then knows the whole fight before the first picture.
import { SIM_VERSION } from './version'
import type { SimEvent } from '../../sim/events'
import { NO_INPUT, type Intent } from '../../sim/input'
import { createWorld, snapshotHash, step, type WorldSetup } from '../../sim/world'

/** Goes up when the rules of the fight change: an old replay would show another fight. The golden test guards it. */
export { SIM_VERSION }

export type Recipe = {
  id: string
  /** version of the sim that made it */
  v: string
  setup: WorldSetup
  /** milliseconds since 1970 */
  when: number
  /** ticks until the end, and the state of the world there */
  ticks: number
  hash: string
  /** score and winner for the list */
  kills: [number, number]
  win: number
  /** keys of fighter 0 when a person played: see packIntents */
  keys?: string
}

export type TapeEvent = { t: number; kind: SimEvent['kind']; f: number; src: number; x: number; y: number; z: number; a: number }
export type Tape = {
  n: number
  heroes: string[]
  /** per fighter: x, y, z of every tick */
  pos: Float32Array[]
  /** per fighter: what he does (ACT) and how he looks */
  act: Uint8Array[]
  face: Float32Array[]
  /** 1 = thrown through the air */
  air: Uint8Array[]
  ev: TapeEvent[]
  win: number
  /** the fight came out as it was stored */
  same: boolean
}

/** Longest fight that is filmed: 12 minutes. */
const MOST = 12 * 3600
/** ticks after the last blow */
const TAIL = 260

export async function playTape(r: Pick<Recipe, 'setup' | 'keys' | 'hash' | 'ticks'>, progress: (k: number) => void = () => {}): Promise<Tape> {
  const w = createWorld(r.setup)
  const m = r.setup.fighters.length
  const keys = r.keys ? unpackIntents(r.keys) : null
  const size = Math.min(MOST, r.ticks + TAIL)
  const tape: Tape = {
    n: 0, heroes: r.setup.fighters.map(f => f.hero), win: -1, same: false, ev: [],
    pos: Array.from({ length: m }, () => new Float32Array(size * 3)), act: Array.from({ length: m }, () => new Uint8Array(size)), face: Array.from({ length: m }, () => new Float32Array(size)), air: Array.from({ length: m }, () => new Uint8Array(size)),
  }
  const idle = w.fighters.map(() => NO_INPUT)
  let hash = ''
  let slice = performance.now()
  for (let t = 0; t < size; t++) {
    if (keys) idle[0] = keys[t] ?? NO_INPUT
    step(w, idle)
    for (let i = 0; i < m; i++) {
      const f = w.fighters[i]!
      tape.pos[i]!.set([f.pos.x, f.pos.y, f.pos.z], t * 3)
      tape.act[i]![t] = f.act
      tape.face[i]![t] = f.facing
      tape.air[i]![t] = f.state === 'launched' ? 1 : 0
    }
    for (const e of w.events) if (KEEP.has(e.kind)) tape.ev.push({ t, kind: e.kind, f: e.f, src: e.src ?? -1, x: e.x, y: e.y, z: e.z, a: e.a })
    tape.n = t + 1
    if (w.tick === r.ticks) hash = snapshotHash(w)
    if (w.winner >= 0 && tape.win < 0) tape.win = w.winner
    // the page stays alive
    if (t % 60 === 0 && performance.now() - slice > 28) {
      progress(t / size)
      await new Promise(q => setTimeout(q))
      slice = performance.now()
    }
  }
  tape.same = hash === r.hash
  progress(1)
  return tape
}
const KEEP = new Set<SimEvent['kind']>(['finale', 'clash', 'grab', 'heave', 'hitfx', 'smash', 'crit', 'crash', 'sky', 'throw', 'through', 'splat', 'demolish', 'ko', 'transform', 'dragon', 'cast', 'pound', 'slip', 'breakout', 'pad', 'follow', 'groundbounce', 'victory', 'gather', 'respawn', 'solid', 'warded'])

// ---- the keys of a player, packed: only the changes, as numbers in a string -----------------------------------------------
/** [ticks this stays, buttons, mx, mz, yaw, pitch] ... Yaw and pitch as the change since the last entry. */
export function packIntents(list: readonly Intent[]): string {
  const out: string[] = []
  let yaw = 0, pitch = 0
  for (let i = 0; i < list.length;) {
    const a = list[i]!
    let n = 1
    while (i + n < list.length && same(a, list[i + n]!)) n++
    out.push([n === 1 ? '' : n.toString(36), a.buttons ? a.buttons.toString(36) : '', a.mx ? a.mx.toString(36) : '', a.mz ? a.mz.toString(36) : '', a.yaw === yaw ? '' : (a.yaw - yaw).toString(36), a.pitch === pitch ? '' : (a.pitch - pitch).toString(36)].join(',').replace(/,+$/, ''))
    yaw = a.yaw
    pitch = a.pitch
    i += n
  }
  return out.join(';')
}
export function unpackIntents(s: string): Intent[] {
  const out: Intent[] = []
  let yaw = 0, pitch = 0
  const num = (v: string | undefined): number => (v ? parseInt(v, 36) : 0)
  for (const part of s.split(';')) {
    const [n, b, mx, mz, y, p] = part.split(',')
    yaw += num(y)
    pitch += num(p)
    const q: Intent = { buttons: num(b), mx: num(mx), mz: num(mz), yaw, pitch }
    for (let k = n ? num(n) : 1; k > 0; k--) out.push(q)
  }
  return out
}
const same = (a: Intent, b: Intent): boolean => a === b || (a.buttons === b.buttons && a.mx === b.mx && a.mz === b.mz && a.yaw === b.yaw && a.pitch === b.pitch)

// ---- the shelf: replays in this browser -------------------------------------------------------------------------------------
const SHELF = 'bk3d.replays'
const ROOM = 24
export function shelf(): Recipe[] {
  try {
    return (JSON.parse(localStorage.getItem(SHELF) ?? '[]') as Recipe[]).filter(r => r && r.setup && r.ticks > 0)
  } catch {
    return []
  }
}
export function keep(r: Recipe): boolean {
  const all = [r, ...shelf().filter(q => q.id !== r.id)]
  // the newest fights stay. When the browser has no room, fewer
  for (let n = Math.min(ROOM, all.length); n > 0; n--) {
    try {
      localStorage.setItem(SHELF, JSON.stringify(all.slice(0, n)))
      return true
    } catch {
      /* full: try with less */
    }
  }
  return false
}
export function drop(id: string): void {
  try {
    localStorage.setItem(SHELF, JSON.stringify(shelf().filter(q => q.id !== id)))
  } catch {
    /* private mode */
  }
}
