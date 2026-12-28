// See-through props for the film camera: the last resort. A thing between the lens and a fighter stays solid, and first the camera
// looks for a better place (director.ts, vantage.ts). Only when he stays hidden for a while, a small window opens around him. Plants open theirs at once. When
// somebody flies, or a wall or a house near him breaks, everything is solid: the crash is the picture (Window). Render only.
// In a match (aimPlay) it is simpler: whatever stands between the player and his enemy opens at once, broken pieces too.
// It is a screen-door pattern in the mask of the material, so it works for every solid without sorting.
import * as THREE from 'three/webgpu'
import type { World } from '../sim/world'
import { tsl, type Nd } from './fx/gpu'

const { bool, dot, float, Fn, fract, max, min, mix, positionWorld, saturate, screenCoordinate, smoothstep, step, uniform, varyingProperty, vec2 } = tsl

const eye = uniform(new THREE.Vector3())
/** the fighters who must be seen: xyz = middle of the body, w = radius of the window there. The film uses two of the three */
const spots = [0, 1, 2].map(() => uniform(new THREE.Vector4(0, -900, 0, 1)))
/** how far each window is open, 0..1 */
const wide = [0, 1, 2].map(() => uniform(0))
/** the same for broken pieces: a heap makes room at once, also in the film. Nobody misses a plank that lies about */
const soft = [0, 1, 2].map(() => uniform(0))
/** 1 = this piece has broken off. Written by boomNode (world/arch-boom.ts), read here in materials with userData.boom */
export const vLoose = varyingProperty('float', 'vLoose') as unknown as Nd
/** below this height nothing fades: the floor stays */
const floorY = uniform(-900)
const on = uniform(0)
/** props nearer to the lens than this are never in the picture, metres */
const close = uniform(1.8)
/** how much of a faded prop stays: 0 = gone. Less in a match: there he must see, not admire */
const LEFT = { film: 0.3, play: 0.16 } as const
/** the same for broken pieces */
const LOOSE = 0.07
const left = uniform(LEFT.film as number)

/** solid: a thing that stands. green: a plant, it makes room at once. loose: broken pieces. boom: a house, whole or broken (vLoose) */
type Stuff = 'solid' | 'green' | 'loose' | 'boom'
/** true = draw this pixel. */
const mask = (stuff: Stuff): Nd => Fn(() => {
  const p = positionWorld as Nd
  const rel = p.sub(eye)
  let hide: Nd = float(0)
  const broken: Nd = stuff === 'loose' ? float(1) : stuff === 'boom' ? step(0.5, vLoose) : float(0)
  spots.forEach((s, i) => {
    const d = (s as Nd).xyz.sub(eye)
    const L = d.length().max(0.5)
    const along = dot(rel, d).div(L)
    const t = saturate(along.div(L))
    const off = rel.sub(d.mul(t)).length()
    // a cone from the lens to him; it ends a little before him, so props at his side and behind him stay whole
    const r = (s as Nd).w.mul(t).add(0.35)
    hide = max(hide, smoothstep(r.mul(1.25), r.mul(0.8), off).mul(smoothstep(L.sub(0.7), L.sub(1.7), along)).mul(stuff === 'green' ? 1 : mix(wide[i] as Nd, max(wide[i] as Nd, soft[i] as Nd), broken)))
  })
  // a leaf, a post or a banner right in front of the lens
  hide = max(hide, smoothstep(close, (close as Nd).mul(0.65), rel.length()))
  hide = hide.mul(on).mul(smoothstep((floorY as Nd).add(0.12), (floorY as Nd).add(0.4), p.y))
  const sc = (screenCoordinate as Nd).xy.floor()
  const grain = fract(fract(dot(sc, vec2(0.06711056, 0.00583715))).mul(52.9829189))
  return min(float(1).sub(hide.mul(float(1).sub(min(left, mix(float(1), float(LOOSE), broken))))), 1).greaterThan(grain.mul(0.999))
})()
export const seeMask = (loose = false): Nd => mask(loose ? 'loose' : 'solid')

/** 0..1: this point of a cloud or a flame is between the lens and a fighter. Dust round him gets thin, so he is to see in it. */
export const veil = (p: Nd): Nd => {
  const rel = p.sub(eye)
  let hide: Nd = float(0)
  spots.forEach((s, i) => {
    const d = (s as Nd).xyz.sub(eye), L = d.length().max(0.5), along = dot(rel, d).div(L)
    const off = rel.sub(d.mul(saturate(along.div(L)))).length(), r = (s as Nd).w.mul(saturate(along.div(L))).add(0.45)
    hide = max(hide, smoothstep(r.mul(1.6), r.mul(0.6), off).mul(smoothstep(L.add(0.9), L.sub(0.2), along)).mul(soft[i] as Nd))
  })
  return hide.mul(on)
}

/** Let the solid parts of a group fade. skip: floors and far things. loose: only broken pieces are in it. */
export function fadeProps(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>, loose = false): number {
  const done = new Set<THREE.Material>()
  const walk = (o: THREE.Object3D, green: boolean): void => {
    if (skip.has(o)) return
    green ||= o.name === 'plants'
    const m = (o as THREE.Mesh).material as THREE.MeshStandardNodeMaterial | undefined
    for (const q of Array.isArray(m) ? m : m ? [m] : []) {
      if (done.has(q) || q.transparent || !(q as { isNodeMaterial?: boolean }).isNodeMaterial) continue
      done.add(q)
      const old = q.maskNode as Nd | null
      // the shadow stays whole
      if (!q.maskShadowNode) q.maskShadowNode = (old ?? bool(true)) as never
      const own = mask(green ? 'green' : loose ? 'loose' : q.userData.boom ? 'boom' : 'solid')
      q.maskNode = (old ? old.and(own) : own) as never
      q.needsUpdate = true
    }
    for (const c of o.children) walk(c, green)
  }
  walk(root, false)
  return done.size
}

/** When does a prop turn see-through for one fighter? Not in a flight, not in a crash, and only if he stays hidden. */
export class Window {
  /** 0 = all is solid, 1 = the window is open */
  open = 0
  private hid = 0
  private calm = 0
  private id = -1
  /** loud: he flies, or something near him breaks. hidden: nothing of him can be seen from the lens. dt: real seconds. */
  update(id: number, loud: boolean, hidden: boolean, dt: number): number {
    if (id !== this.id) {
      this.id = id
      this.hid = this.open = 0
    }
    this.calm = loud ? 0 : this.calm + dt
    this.hid = this.calm < CALM ? 0 : Math.max(0, Math.min(WAIT + 0.5, this.hid + (hidden ? dt : -dt)))
    const goal = this.hid >= WAIT || (this.open > 0.5 && this.hid > 0.05) ? 1 : 0
    const step = dt / (goal > this.open ? 0.4 : this.calm < CALM ? 0.12 : 0.3)
    this.open += Math.max(-step, Math.min(step, goal - this.open))
    return this.open
  }
}
/** seconds after a crash in which nothing fades, and how long he must be hidden */
const CALM = 1, WAIT = 0.6
const rules = [new Window(), new Window()]

/** In a match: which enemy has which window. A window closes before it goes to another enemy, so nothing jumps. */
export class Slots {
  readonly id: number[]
  readonly open: number[]
  constructor(n: number) {
    this.id = Array.from({ length: n }, () => -1)
    this.open = Array.from({ length: n }, () => 0)
  }
  /** want: the enemies who matter now, the first one is the most important. solid: this one is in a crash, keep the walls. */
  update(want: readonly number[], solid: (id: number) => boolean, dt: number): void {
    for (let i = 0; i < this.id.length; i++) {
      const keep = this.id[i]! >= 0 && want.includes(this.id[i]!)
      if (!keep && this.open[i]! <= 0) this.id[i] = want.find(w => !this.id.includes(w)) ?? -1
      const goal = this.id[i]! >= 0 && want.includes(this.id[i]!) && !solid(this.id[i]!) ? 1 : 0
      this.open[i] = Math.max(0, Math.min(1, this.open[i]! + (goal ? dt / 0.16 : -dt / 0.14)))
    }
  }
}
const foes = new Slots(2)
/** metres: an enemy who is further away has only the pointer (ui/foemark.ts) */
const FAR = 75
const ahead = new THREE.Vector3(), to = new THREE.Vector3()
type Seen = { id: number; d: number }

/**
 * Every frame of a match. me: the player. lock: the enemy that the camera is locked on, or -1. at: the drawn feet of a fighter.
 * crash: something near this point breaks right now.
 */
export function aimPlay(cam: THREE.Camera, w: World, me: number, lock: number, at: (i: number, out: THREE.Vector3) => THREE.Vector3, crash: (p: THREE.Vector3) => boolean, dt: number): void {
  const m = w.fighters[me]
  if (!m) return
  eye.value.copy(cam.position)
  cam.getWorldDirection(ahead)
  const list: Seen[] = []
  for (const f of w.fighters) {
    if (f.team === m.team || f.hp <= 0 || f.clone > 0 || f.born > 1) continue
    at(f.id, to).sub(cam.position)
    const d = to.length()
    // only who is in the picture
    if (d > FAR || to.dot(ahead) < d * 0.45) continue
    list.push({ id: f.id, d: f.id === lock ? 0 : d })
  }
  list.sort((a, b) => a.d - b.d)
  foes.update(list.slice(0, 2).map(q => q.id), i => crash(at(i, chest)), dt)
  let low = at(me, chest).y
  // his own body: broken pieces between it and the lens
  spots[0]!.value.set(chest.x, chest.y + 1.05, chest.z, 1.0)
  wide[0]!.value = m.hp > 0 ? 1 : 0
  soft[0]!.value = wide[0]!.value
  foes.id.forEach((id, i) => {
    wide[i + 1]!.value = soft[i + 1]!.value = foes.open[i]!
    if (id < 0) return
    at(id, chest)
    low = Math.min(low, chest.y)
    // far away he is small: the window does not get smaller than he needs
    const d = chest.distanceTo(cam.position)
    spots[i + 1]!.value.set(chest.x, chest.y + 1.05, chest.z, 1.5 + d * 0.02)
  })
  floorY.value = low
  close.value = 1.2
  left.value = LEFT.play
  on.value += (1 - on.value) * (1 - Math.exp(-dt * 8))
}
const chest = new THREE.Vector3(), way = new THREE.Vector3()

/** The scene of a super: its dust and stones are placed for the picture, all of them stay. */
export function allSolid(): void {
  for (const q of soft) q.value = 0
}

/** Every frame of the film camera. a, b: the two fighters of the picture and their drawn feet. */
export function aimSee(cam: THREE.Vector3, w: World, a: number, b: number, feet: readonly THREE.Vector3[], clear: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number, crash: (p: THREE.Vector3) => boolean, strength: number, dt: number): void {
  eye.value.copy(cam)
  ;[a, b].forEach((id, i) => {
    const f = w.fighters[id], p = feet[i]!
    if (!f) return
    const loud = f.state === 'launched' || f.crit === 1 || f.crit === 4 || Math.hypot(f.vel.x, f.vel.y, f.vel.z) > 16
      || crash(p)
    // head and hips: if one of them is free, he is not hidden
    const hidden = [1.65, 0.8].every(h => {
      const l = way.copy(chest.copy(p).setY(p.y + h)).sub(cam).length()
      return clear(cam, way.divideScalar(l || 1), l) < l - 0.6
    })
    wide[i]!.value = rules[i]!.update(id, loud, hidden && strength > 0, dt)
    // the heap round him: solid only in the moment of the crash
    const shut = f.crit === 1 || crash(p)
    soft[i]!.value = Math.max(0, Math.min(1, soft[i]!.value + (shut ? -dt / 0.12 : dt / 0.25)))
    spots[i]!.value.set(p.x, p.y + 1.05, p.z, 1.35)
  })
  floorY.value = Math.min(feet[0]!.y, feet[1]!.y)
  close.value = 1.4
  on.value += (strength - on.value) * (1 - Math.exp(-dt * 8))
}
