// The body parts of the power-up forms: wings, armour, crowns, manes, halos, ribbons.
//
// HOW IT WORKS
// - One Kit per hero (form-ember.ts, form-gale.ts, form-tide.ts, form-boulder.ts). It is built once and shared by all fighters
//   with that hero. A kit is a list of PIECES. A piece hangs on one bone, lives from level `from` to level `to`, and holds shapes.
// - All shapes of a kit are merged into two meshes: `solid` (toon, ink line, fire, glass) and `glow` (transparent light).
//   So a fighter in a form costs 2 draw calls (+1 in the shadow pass), with any number of pieces.
// - A mesh is a SkinnedMesh with its own "skeleton": one matrix per piece, written here every frame. There are no real bones in it.
// - FormLook (one per fighter) reads the pose of the hero from the Actor, runs `move` of every piece, the swinging chains,
//   the grow-in (overshoot, white-hot at first) and the shatter (pieces fly off in the world and shrink).
// - Pipelines: every kit uses the same two materials and the same vertex layout. New FormLook meshes stay visible (empty) for the
//   first frames, so the warm-up of the app compiles and uploads them. Nothing is created during play.
//
// HOW TO WRITE A HERO FILE
//   export const tideForm: FormBuilder = { tint: [level 1, 2, 3, 4], build: k => { ... } }   and add it to BUILDERS at the end of
//   this file. `tint` are the colours of the hero himself (hair, eyes, glow marks, skin).
// - Units are metres in the REST POSE of the model: T-pose, face to -Z, back is +Z, his right side is +X, feet at y = 0.
//   Rest positions of the joints (all four heroes nearly the same): pelvis y .84, spine_03 y 1.135, neck_01 1.295, Head 1.372
//   (skull centre about y 1.48, hair top 1.68, face at z -.11), upperarm x ±.155 y 1.245, lowerarm x ±.36, hand x ±.56,
//   thigh x ±.098 y .795, calf y .43, foot y .09. Arms lie along X, legs along Y.
// - k.piece({ bone, at: [x,y,z], from: 3, to: 4 }) starts a piece. `at` is its pivot in the rest pose. Shapes that follow go into
//   this piece with coordinates RELATIVE to `at`. `move(o, s)` animates it: change o.p (offset), o.q (turn), o.s (scale).
// - k.leaf: the work horse. A curved blade with a profile: feather, flame, hair lock, crystal shard, horn, ray, armour scale.
// - k.plate (shell around a limb), k.crystal (six sides), k.chunk (rock or cloud), k.ring (torus or arc).
// - k.strip and k.card: transparent light (flame, soft glow, lightning, wind).
// - k.chain: a swinging chain (scarf, mane, tail). Pass it as `on` to leaf or strip.
// - k.wing: a pair of folding wings from feathers that you draw. It opens in flight and in attacks and flaps by itself.
// - both(fn): calls fn(1, 'r') and fn(-1, 'l'). Multiply x by the first value.
// Kinds of solid: 'toon' (cel light), 'glow' (flat light), 'fire' (living fire, eaten at the tip), 'glass' (ice, crystal, hard wind).
// Limits: 240 pieces per kit (a chain of n links uses n, a wing uses 2 + feathers per side). Aim at 20000 triangles per level.
// - A wing of a bird: form-wing.ts.
import * as THREE from 'three/webgpu'
import { ACT, type Fighter } from '../../sim/fighter'
import { formDef, formLevel } from '../../sim/abilities/forms'
import type { Actor } from './actor'
import { BI, BONES, type Bone } from './actor-rig'
import { drawnFor } from './form-rest'
import { nz, premul, tsl, uTime, type Nd } from '../fx/gpu'
import { boulderForm } from './form-boulder'
import { emberForm } from './form-ember'
import { galeForm } from './form-gale'
import { tideForm } from './form-tide'
import { umbraForm } from './form-umbra'
import { voltForm } from './form-volt'

export type V = readonly [number, number, number]
export type Kind = 'toon' | 'glow' | 'fire' | 'glass'
export type Light = 'flame' | 'soft' | 'bolt' | 'gust' | 'water'
const KIND: Record<Kind | Light, number> = { toon: 0, glow: 0.25, fire: 0.5, glass: 0.75, flame: 0, soft: 0.25, bolt: 0.5, gust: 0.75, water: 1 }

/** What a fighter does now. All 0..1 values are smoothed. */
export type FormState = {
  dt: number
  /** seconds, own clock of this fighter */
  t: number
  level: number
  air: number
  fly: number
  /** 0 = stands, 1 = full sprint */
  run: number
  /** attack or cast */
  hit: number
  /** guard */
  guard: number
  /** the transformation winds up */
  wind: number
  /** upward speed in m/s */
  vy: number
  /** wings: 0 folded .. 1 open, and the beat -1..1 */
  open: number
  beat: number
  /** how fast the beat goes now, for feathers that lag */
  beatV: number
  /** 0: the wings stand behind him like a cloak. 1: they lie on the air, broad side down */
  flat: number
  /** how far they must turn about the line of the shoulders for that, radians (from the lean of the body) */
  tilt: number
}
/** The part of a piece that `move` may change. Reset before every frame. */
export type Live = { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }
export type Move = (o: Live, s: FormState) => void
export type PieceSpec = { bone: Bone; at: V; from: number; to?: number; /** seconds after the change of level */ delay?: number; move?: Move; /** hangs on a swinging bone of the model (spr_...) */ hang?: string; /** goes with the hips but does not turn with them */ free?: boolean; /** 0..1: turns back to upright when the body leans or flies flat (halos) */ upright?: number }
type Piece = Required<Omit<PieceSpec, 'move' | 'bone' | 'hang' | 'free' | 'upright'>> & Pick<PieceSpec, 'hang' | 'free' | 'upright'> & { bone: number; move?: Move; chain?: ChainDef; link: number }
export type ChainSpec = Omit<PieceSpec, 'hang' | 'free' | 'upright'> & {
  dir: V
  len: number
  n: number
  /** 0..1 pull to the rest shape */
  stiff?: number
  /** m/s², + falls, - rises (fire, wind) */
  grav?: number
  /** own waving, 0..1 */
  wave?: number
  /** the rest direction follows the world up this much (0..1): manes and scarfs stay lifted in every pose */
  level?: number
}
export type ChainDef = Required<Omit<ChainSpec, 'move'>> & { first: number; seg: number; u: THREE.Vector3; phase: number }

/** Width along the length, root to tip. */
export const PROF = {
  feather: [0.3, 0.62, 0.86, 1, 1, 0.92, 0.7, 0],
  flame: [0.55, 1, 0.98, 0.78, 0.5, 0.26, 0.1, 0],
  lock: [0.75, 1, 0.9, 0.72, 0.52, 0.32, 0.15, 0],
  blade: [0.35, 0.8, 1, 0.9, 0.7, 0.46, 0.22, 0],
  spike: [1, 0.86, 0.72, 0.57, 0.43, 0.28, 0.14, 0],
  shard: [0.6, 1, 1, 0.94, 0.86, 0.7, 0.4, 0],
  band: [1, 1, 1, 1, 1, 0.95, 0.8, 0.45],
  scale: [0.8, 0.98, 1, 0.96, 0.84, 0.62, 0.34, 0],
} as const
export type Leaf = {
  at?: V
  dir: V
  /** normal of the broad side */
  face: V
  len: number
  w: number
  /** thickness in the middle, share of the width (default .22) */
  thick?: number
  /** curve towards the face side, share of the length */
  bend?: number
  /** curve inside the plane, share of the length (+ = towards dir x face) */
  sweep?: number
  prof?: keyof typeof PROF | readonly number[]
  segs?: number
  /** colours root -> tip */
  c: readonly number[]
  kind?: Kind
  /** hard facets. Default: smooth, glass is flat */
  flat?: boolean
  /** metres of waving at the tip, in the shader */
  flutter?: number
  /** fire: how much of the tip is eaten, 0..1 (default .6) */
  erode?: number
  /** ink line. Default true */
  ink?: boolean
  on?: ChainDef
}
export type Strip = Omit<Leaf, 'kind' | 'flat' | 'ink' | 'thick' | 'erode'> & { kind: Light; power?: number }

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))
const near = (dt: number, r: number): number => 1 - Math.exp(-dt * r)
const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k
export const both = (fn: (side: 1 | -1, s: 'r' | 'l') => void): void => {
  fn(1, 'r')
  fn(-1, 'l')
}
const vec = (v: V): THREE.Vector3 => new THREE.Vector3(v[0], v[1], v[2])
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const tq = new THREE.Quaternion()
/** Turns for `move`: about the pivot, in the axes of the rest pose. */
export const turnX = (o: Live, a: number): void => void o.q.multiply(tq.setFromAxisAngle(X, a))
export const turnY = (o: Live, a: number): void => void o.q.multiply(tq.setFromAxisAngle(Y, a))
export const turnZ = (o: Live, a: number): void => void o.q.multiply(tq.setFromAxisAngle(Z, a))

/** pieces of one kit. A matrix each: 256 of them fit into the smallest uniform block of WebGL2 */
const SLOTS = 240

/** Vertex data of one mesh. */
class Bag {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  uv: number[] = []
  fx: number[] = []
  si: number[] = []
  sw: number[] = []
  /** triangles per piece */
  tris: { piece: number; idx: number[] }[] = []

  geo(use: (piece: number) => boolean, shared: Record<string, THREE.BufferAttribute>): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    for (const [k, a] of Object.entries(shared)) g.setAttribute(k, a)
    const idx: number[] = []
    for (const t of this.tris) if (use(t.piece)) for (const i of t.idx) idx.push(i)
    if (!idx.length) idx.push(0, 0, 0)
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3)
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-3, -2, -3), new THREE.Vector3(3, 4, 3))
    return g
  }

  attrs(): Record<string, THREE.BufferAttribute> {
    if (!this.pos.length) this.point([0, 0, 0], [0, 1, 0], [0, 0, 0, 0], 0, 0, [0, 0, 0, 0], 0, 0, 0)
    if (this.pos.length / 3 > 65535) throw new Error('form kit has too many vertices')
    const f = (a: number[], n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(a), n)
    return { position: f(this.pos, 3), normal: f(this.nor, 3), color: f(this.col, 4), uv: f(this.uv, 2), fx: f(this.fx, 4), skinIndex: new THREE.BufferAttribute(new Uint16Array(this.si), 4), skinWeight: f(this.sw, 4) }
  }

  point(p: V, n: V, c: readonly number[], u: number, v: number, fx: readonly number[], a: number, b: number, w: number): number {
    this.pos.push(...p)
    this.nor.push(...n)
    this.col.push(...c)
    this.uv.push(u, v)
    this.fx.push(...fx)
    this.si.push(a, b, 0, 0)
    this.sw.push(1 - w, w, 0, 0)
    return this.pos.length / 3 - 1
  }
}

type Raw = { p: THREE.Vector3[]; u: [number, number][]; c: THREE.Color[]; i: number[] }
type Skin = { kind: Kind; flat: boolean; phase: number; flutter: number; erode: number; ink: boolean; on?: ChainDef; dist?: number[] }
type Shape = { c: number | readonly number[]; kind?: Kind; flat?: boolean; ink?: boolean; at?: V }

export type Feather = { /** 0 = on the upper arm, 1 = on the fore arm, 2 = fan at the tip */ on: 0 | 1 | 2; u: number; /** angles in degrees: 0 = outward, 90 = up, -90 = down */ open: number; shut: number; draw: (side: 1 | -1) => void; /** depth, so that layers do not cut */ z?: number }
export type Wing = {
  at: V
  from: number
  to?: number
  bone?: Bone
  delay?: number
  /** lengths of the two arm parts */
  arm: readonly [number, number]
  open: readonly [number, number]
  shut: readonly [number, number]
  /** size when folded (default .8) */
  small?: number
  /** swept back in degrees: open, folded */
  back?: readonly [number, number]
  /** size of a beat in degrees */
  beat?: number
  /** draw part 0 (upper arm) and 1 (fore arm) along +X * side */
  bones?: (part: 0 | 1, side: 1 | -1) => void
  feathers: readonly Feather[]
}

export type Plume = Omit<Feather, 'draw'> & { row: 'long' | 'arm' | 'cover'; /** place in its row, 0 = top or outside */ i: number; len: number; w: number }
/**
 * The feathers of a real wing: long ones that spread from the hand, a row that hangs from the arm, and short ones that lie over both.
 * They lie close, one over the other: the wing is one surface, not a fan of leaves.
 */
export function plumage(o: { len: number; w: number; long?: number; arm?: number; cover?: number; /** first and last angle of the long ones */ fan?: readonly [number, number] }): Plume[] {
  const out: Plume[] = [], n = o.long ?? 7, m = o.arm ?? 6, c = o.cover ?? 8, [a0, a1] = o.fan ?? [46, -34]
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    out.push({ row: 'long', i, on: 2, u: 0, open: mix(a0, a1, t), shut: -52 - 26 * t, len: o.len * (0.88 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) - 0.2 * t * t), w: o.w, z: 0.007 * i })
  }
  // along the arm, from the hand to the shoulder: two thirds on the fore arm
  const row = (t: number): { on: 0 | 1; u: number } => (t < 0.62 ? { on: 1, u: 0.9 * (1 - t / 0.62) } : { on: 0, u: 0.92 * (1 - (t - 0.62) / 0.38) + 0.06 })
  for (let i = 0; i < m; i++) {
    const t = i / (m - 1)
    out.push({ row: 'arm', i, ...row(t), open: a1 - 9 - 40 * t, shut: -80 - 8 * t, len: o.len * (0.76 - 0.3 * t), w: o.w, z: 0.007 * (n + i) })
  }
  const h = Math.ceil(c / 2)
  for (let i = 0; i < c; i++) {
    const hand = i < h, t = hand ? i / (h - 1) : (i - h) / Math.max(1, c - h - 1)
    out.push({ row: 'cover', i, ...(hand ? { on: 2 as const, u: 0 } : row(t * 0.94)), open: hand ? mix(a0 - 4, a1 + 2, t) : a1 - 8 - 38 * t, shut: hand ? -56 - 24 * t : -82, len: o.len * (hand ? 0.46 : 0.38 - 0.08 * t), w: o.w * 0.86, z: 0.05 + 0.006 * i })
  }
  return out
}

export class Kit {
  readonly pieces: Piece[] = []
  readonly chains: ChainDef[] = []
  private readonly solid = new Bag()
  private readonly light = new Bag()
  private cur = 0
  private seed = 0.37
  private shared: Record<string, THREE.BufferAttribute>[] | null = null
  private cache = new Map<number, [THREE.BufferGeometry, THREE.BufferGeometry]>()

  piece(s: PieceSpec): number {
    this.cur = this.pieces.length
    if (this.cur >= SLOTS) throw new Error('form kit has too many pieces')
    this.pieces.push({ delay: 0, ...s, to: s.to ?? 4, bone: BI[s.bone]!, link: -1 })
    return this.cur
  }

  chain(s: ChainSpec): ChainDef {
    const c: ChainDef = { delay: 0, to: 4, stiff: 0.4, grav: 0, wave: 0.4, level: 0, ...s, first: this.pieces.length, seg: s.len / s.n, u: vec(s.dir).normalize(), phase: this.rnd() * 6.28 }
    for (let i = 0; i < s.n; i++) {
      this.piece({ bone: s.bone, at: s.at, from: s.from, to: c.to, delay: c.delay })
      const p = this.pieces[this.cur]!
      p.chain = c
      p.link = i
    }
    this.chains.push(c)
    return c
  }

  /** Repeatable random 0..1. */
  rnd(): number {
    this.seed = (this.seed * 9301.7 + 0.49297) % 1
    return this.seed
  }

  private put(raw: Raw, s: Skin): void {
    const b = this.solid
    const skin = (i: number): [number, number, number] => {
      if (!s.on) return [this.cur, this.cur, 0]
      const x = clamp(s.dist![i]! / s.on.seg - 0.5, 0, s.on.n - 1.001)
      const k = Math.floor(x)
      return [s.on.first + k, s.on.first + Math.min(k + 1, s.on.n - 1), x - k]
    }
    const piece = s.on ? s.on.first : this.cur
    const n = raw.p.length
    const sm = raw.p.map(() => new THREE.Vector3())
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3()
    const faces: THREE.Vector3[] = []
    for (let t = 0; t < raw.i.length; t += 3) {
      const [i, j, k] = [raw.i[t]!, raw.i[t + 1]!, raw.i[t + 2]!]
      e1.subVectors(raw.p[j]!, raw.p[i]!)
      e2.subVectors(raw.p[k]!, raw.p[i]!)
      const f = new THREE.Vector3().crossVectors(e1, e2)
      faces.push(f)
      for (const q of [i, j, k]) sm[q]!.add(f)
    }
    for (const v of sm) v.lengthSq() > 1e-16 ? v.normalize() : v.set(0, 1, 0)
    const kind = KIND[s.kind]
    const add = (i: number, nn: THREE.Vector3, ink: number): number => {
      const [a, z, w] = skin(i)
      const c = raw.c[i]!, p = raw.p[i]!
      return b.point([p.x, p.y, p.z], [nn.x, nn.y, nn.z], [c.r, c.g, c.b, kind], raw.u[i]![0], raw.u[i]![1], [ink, s.phase, s.flutter, s.erode], a, z, w)
    }
    const idx: number[] = []
    if (s.flat) {
      for (let t = 0; t < raw.i.length; t += 3) {
        const f = faces[t / 3]!
        if (f.lengthSq() < 1e-18) continue
        f.normalize()
        for (let q = 0; q < 3; q++) idx.push(add(raw.i[t + q]!, f, 0))
      }
    } else {
      const m: number[] = []
      for (let i = 0; i < n; i++) m.push(add(i, sm[i]!, 0))
      for (let t = 0; t < raw.i.length; t += 3) if (faces[t / 3]!.lengthSq() > 1e-18) idx.push(m[raw.i[t]!]!, m[raw.i[t + 1]!]!, m[raw.i[t + 2]!]!)
    }
    if (s.ink) {
      const m: number[] = []
      for (let i = 0; i < n; i++) m.push(add(i, sm[i]!, 1))
      for (let t = 0; t < raw.i.length; t += 3) if (faces[t / 3]!.lengthSq() > 1e-18) idx.push(m[raw.i[t]!]!, m[raw.i[t + 2]!]!, m[raw.i[t + 1]!]!)
    }
    b.tris.push({ piece, idx })
  }

  /** Middle line, side axis and width of a leaf or strip at t. */
  private line(o: Leaf | Strip, t: number): { p: THREE.Vector3; side: THREE.Vector3; face: THREE.Vector3; w: number } {
    const d = vec(o.dir).normalize()
    const f = vec(o.face)
    f.addScaledVector(d, -f.dot(d)).normalize()
    const side = new THREE.Vector3().crossVectors(d, f)
    const bend = (o.bend ?? 0) * o.len, sweep = (o.sweep ?? 0) * o.len
    const p = vec(o.at ?? [0, 0, 0]).addScaledVector(d, o.len * t).addScaledVector(f, bend * t * t).addScaledVector(side, sweep * t * t)
    const tan = d.clone().multiplyScalar(o.len).addScaledVector(f, 2 * bend * t).addScaledVector(side, 2 * sweep * t).normalize()
    const n = f.clone().addScaledVector(tan, -f.dot(tan)).normalize()
    const prof = typeof o.prof === 'object' ? o.prof : PROF[o.prof ?? 'blade']
    const x = t * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(x))
    return { p, side: new THREE.Vector3().crossVectors(tan, n), face: n, w: o.w * mix(prof[i]!, prof[i + 1]!, x - i) }
  }

  private ramp(c: readonly number[], t: number): THREE.Color {
    const x = clamp(t, 0, 1) * (c.length - 1), i = Math.min(Math.max(0, c.length - 2), Math.floor(x))
    const a = new THREE.Color(c[i]!)
    return c.length > 1 ? a.lerp(new THREE.Color(c[i + 1]!), x - i) : a
  }

  /** A curved blade with a ridge on both sides. */
  leaf(o: Leaf): void {
    const segs = o.segs ?? (o.on ? o.on.n * 2 : 5)
    const thick = o.thick ?? 0.22
    const raw: Raw = { p: [], u: [], c: [], i: [] }
    const dist: number[] = []
    const push = (p: THREE.Vector3, u: number, v: number): void => {
      raw.p.push(p)
      raw.u.push([u, v])
      raw.c.push(this.ramp(o.c, v))
      dist.push(v * o.len)
    }
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const l = this.line(o, t)
      const h = (l.w * thick) / 2 + 0.0015
      push(l.p.clone().addScaledVector(l.side, l.w / 2), 1, t)
      push(l.p.clone().addScaledVector(l.face, h), 0.5, t)
      push(l.p.clone().addScaledVector(l.side, -l.w / 2), 0, t)
      push(l.p.clone().addScaledVector(l.face, -h), 0.5, t)
      if (i) for (let k = 0; k < 4; k++) {
        const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = a - 4, d = b - 4
        raw.i.push(c, b, a, c, d, b)
      }
    }
    raw.i.push(0, 2, 1, 0, 3, 2)
    const e = segs * 4
    raw.i.push(e, e + 1, e + 2, e, e + 2, e + 3)
    this.fix(raw)
    const kind = o.kind ?? 'toon'
    this.put(raw, { kind, flat: o.flat ?? kind === 'glass', phase: this.rnd(), flutter: o.flutter ?? 0, erode: o.erode ?? 0.6, ink: o.ink ?? true, on: o.on, dist })
  }

  /**
   * A feather along +X * side: a hollow vane with a shaft, soft at the root. angle: degrees in the plane of the wing. face: which side
   * is the top. segs 4: a small feather with few triangles. dark: tone at the root, where the feather above throws its shadow. Colours run root to tip.
   */
  quill(o: { side: 1 | -1; at?: V; angle?: number; face?: 1 | -1; len: number; w: number; w1?: number; thick?: number; bend?: number; sweep?: number; vane: readonly number[]; c: readonly number[]; kind: Kind; erode?: number; flutter?: number; ink?: boolean; shaft?: number; dark?: number; segs?: number }): void {
    const T = o.segs === 4 ? [0, 0.4, 0.84, 1] : o.segs === 3 ? [0, 0.4, 0.8, 1] : [0, 0.1, 0.32, 0.6, 0.82, 0.94, 1]
    const raw: Raw = { p: [], u: [], c: [], i: [] }
    const an = (o.angle ?? 0) * (Math.PI / 180), ca = Math.cos(an), sa = Math.sin(an), f = o.face ?? 1, at = o.at ?? [0, 0, 0]
    const width = (t: number): number => {
      const x = t < 0.1 ? t / 0.1 : t < 0.32 ? 1 + (t - 0.1) / 0.22 : t < 0.6 ? 2 + (t - 0.32) / 0.28 : t < 0.82 ? 3 + (t - 0.6) / 0.22 : t < 0.94 ? 4 + (t - 0.82) / 0.12 : 5 + (t - 0.94) / 0.06
      const i = Math.min(5, Math.floor(x))
      return mix(o.vane[i]!, o.vane[i + 1]!, x - i) * mix(o.w, o.w1 ?? o.w, t)
    }
    // across: front edge, front half, shaft, back half, back edge, under the shaft. The front half is narrow, as in a bird
    const cross = o.segs === 4 ? ([[-0.42, -0.1, 0], [0, 0.5, 0.5], [0.58, -0.14, 1], [0, -0.3, 0.5]] as const) : ([[-0.40, -0.10, 0], [-0.20, 0.42, 0.25], [0, 0.5, 0.5], [0.30, 0.40, 0.75], [0.60, -0.16, 1], [0, -0.42, 0.5]] as const)
    const M = cross.length
    const shaft = o.shaft === undefined ? null : new THREE.Color(o.shaft)
    T.forEach((t, r) => {
      const w = width(t), h = w * (o.thick ?? 0.1) + 0.0012, x = o.len * t, dy = (o.sweep ?? 0) * o.len * t * t, dz = (o.bend ?? 0) * o.len * t * t
      const tone = mix(o.dark ?? 1, 1, Math.min(1, t / 0.55))
      cross.forEach(([a, z, u], j) => {
        const y = -a * w + dy
        raw.p.push(new THREE.Vector3((at[0] + x * ca - y * sa) * o.side, at[1] + x * sa + y * ca, at[2] + f * (z * h + dz)))
        raw.u.push([u, t])
        const c = this.ramp(o.c, t)
        if (shaft && j === 2 && t < 0.95) c.lerp(shaft, 0.85)
        raw.c.push(c.multiplyScalar(tone * (u === 0 || u === 1 ? 1.06 : 1)))
      })
      if (r) for (let j = 0; j < M; j++) {
        const a = r * M + j, b = r * M + ((j + 1) % M)
        raw.i.push(a - M, b - M, b, a - M, b, a)
      }
    })
    const e = (T.length - 1) * M
    for (let j = 1; j < M - 1; j++) raw.i.push(0, j + 1, j, e, e + j, e + j + 1)
    this.fix(raw)
    this.put(raw, { kind: o.kind, flat: false, phase: this.rnd(), flutter: o.flutter ?? 0, erode: o.erode ?? 0.6, ink: o.ink ?? true })
  }

  private shape(raw: Raw, o: Shape, flat: boolean): void {
    const c = typeof o.c === 'number' ? [o.c] : o.c
    raw.c = raw.u.map(u => this.ramp(c, u[1]))
    if (o.at) for (const p of raw.p) p.add(vec(o.at))
    this.put(raw, { kind: o.kind ?? 'toon', flat: o.flat ?? flat, phase: this.rnd(), flutter: 0, erode: 0, ink: o.ink ?? true })
  }

  /** A shell around a limb. dir: along the limb. out: the middle of the plate. r: radius at the start and at the end. arc in degrees. */
  plate(o: Shape & { dir: V; out: V; r: readonly [number, number]; len: number; arc: number; thick?: number; /** arc along the length, 0..1 */ prof?: readonly number[] }): void {
    const nu = 7, nv = o.prof?.length === 2 ? 1 : 5 // a plain band needs no rows
    const d = vec(o.dir).normalize()
    const f = vec(o.out)
    f.addScaledVector(d, -f.dot(d)).normalize()
    const s = new THREE.Vector3().crossVectors(d, f)
    const prof = o.prof ?? [0.7, 1, 1, 0.8, 0.35]
    const raw: Raw = { p: [], u: [], c: [], i: [] }
    for (const skin of [1, 0]) for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) {
      const t = v / nv, x = t * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(x))
      const a = (u / nu - 0.5) * o.arc * (Math.PI / 180) * mix(prof[i]!, prof[i + 1]!, x - i)
      const r = mix(o.r[0], o.r[1], t) + (skin ? o.thick ?? 0.014 : 0)
      raw.p.push(new THREE.Vector3().addScaledVector(d, t * o.len).addScaledVector(f, Math.cos(a) * r).addScaledVector(s, Math.sin(a) * r))
      raw.u.push([u / nu, t])
    }
    const W = nu + 1, N = W * (nv + 1)
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      const a = v * W + u
      raw.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W, a + N, a + N + W + 1, a + N + 1, a + N, a + N + W, a + N + W + 1)
    }
    const rim = (a: number, b: number): void => void raw.i.push(a, a + N, b + N, a, b + N, b)
    for (let u = 0; u < nu; u++) {
      rim(u, u + 1)
      rim(nv * W + u + 1, nv * W + u)
    }
    for (let v = 0; v < nv; v++) {
      rim((v + 1) * W, v * W)
      rim(v * W + nu, (v + 1) * W + nu)
    }
    this.fix(raw)
    this.shape(raw, o, false)
  }

  /** Makes sure that the triangles look outward (test on the whole volume). */
  private fix(raw: Raw): void {
    let vol = 0
    for (let t = 0; t < raw.i.length; t += 3) {
      const a = raw.p[raw.i[t]!]!, b = raw.p[raw.i[t + 1]!]!, c = raw.p[raw.i[t + 2]!]!
      vol += a.x * (b.y * c.z - b.z * c.y) + a.y * (b.z * c.x - b.x * c.z) + a.z * (b.x * c.y - b.y * c.x)
    }
    if (vol < 0) for (let t = 0; t < raw.i.length; t += 3) [raw.i[t + 1], raw.i[t + 2]] = [raw.i[t + 2]!, raw.i[t + 1]!]
  }

  /** A crystal: n sides, a waist and a point. */
  crystal(o: Shape & { dir: V; len: number; r: number; sides?: number; /** where the point starts, 0..1 */ neck?: number }): void {
    const n = o.sides ?? 6
    const d = vec(o.dir).normalize()
    const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3().crossVectors(d, Y).normalize() : new THREE.Vector3().crossVectors(d, X).normalize()
    const b = new THREE.Vector3().crossVectors(d, a)
    const raw: Raw = { p: [], u: [], c: [], i: [] }
    const rot = this.rnd() * 6
    const neck = o.neck ?? 0.7
    for (const [t, r] of [[0, 0.7], [neck * 0.35, 1], [neck, 0.86]] as const) for (let i = 0; i < n; i++) {
      const w = rot + (i / n) * Math.PI * 2
      raw.p.push(d.clone().multiplyScalar(t * o.len).addScaledVector(a, Math.cos(w) * r * o.r).addScaledVector(b, Math.sin(w) * r * o.r))
      raw.u.push([i / n, t])
    }
    raw.p.push(d.clone().multiplyScalar(o.len), new THREE.Vector3())
    raw.u.push([0.5, 1], [0.5, 0])
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      for (const k of [0, n]) raw.i.push(k + i, k + j, k + n + j, k + i, k + n + j, k + n + i)
      raw.i.push(2 * n + i, 2 * n + j, 3 * n, i, 3 * n + 1, j)
    }
    this.fix(raw)
    this.shape(raw, { kind: 'glass', ...o }, true)
  }

  /** A rough ball: rock (flat) or cloud puff (flat: false, rough: 0). size: radii. */
  chunk(o: Shape & { size: V; rough?: number; detail?: 0 | 1 | 2 }): void {
    const g = new THREE.IcosahedronGeometry(1, o.detail ?? 1)
    const at = g.getAttribute('position')
    const raw: Raw = { p: [], u: [], c: [], i: [] }
    const seen = new Map<string, number>()
    const rough = o.rough ?? 0.22
    for (let i = 0; i < at.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(at, i)
      const key = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`
      let k = seen.get(key)
      if (k === undefined) {
        k = raw.p.length
        seen.set(key, k)
        raw.u.push([0.5, p.y * 0.5 + 0.5])
        raw.p.push(p.multiplyScalar(1 - rough * this.rnd()).multiply(vec(o.size)))
      }
      raw.i.push(k)
    }
    g.dispose()
    this.fix(raw)
    this.shape(raw, o, true)
  }

  /** A torus or a part of it. axis: the normal. from, to in degrees. Colour runs along the arc. */
  ring(o: Shape & { axis: V; r: number; tube: number; from?: number; to?: number; /** thin along the axis, 0..1 */ squash?: number; start?: V }): void {
    const d = vec(o.axis).normalize()
    const a = vec(o.start ?? (Math.abs(d.y) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
    a.addScaledVector(d, -a.dot(d)).normalize()
    const b = new THREE.Vector3().crossVectors(d, a)
    const A = (o.from ?? 0) * (Math.PI / 180), B = (o.to ?? 360) * (Math.PI / 180)
    const whole = B - A > 6.28
    const n = Math.max(6, Math.round(((B - A) / 6.283) * 30))
    const raw: Raw = { p: [], u: [], c: [], i: [] }
    const m = 4
    for (let i = 0; i <= n; i++) {
      const w = A + ((B - A) * i) / n
      const out = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w))
      const k = whole ? 1 : Math.sqrt(Math.max(0, Math.sin((i / n) * Math.PI))) * 0.9 + 0.1
      for (let j = 0; j < m; j++) {
        const v = (j / m) * Math.PI * 2
        raw.p.push(out.clone().multiplyScalar(o.r + Math.cos(v) * o.tube * k).addScaledVector(d, Math.sin(v) * o.tube * k * (o.squash ?? 1)))
        raw.u.push([j / m, i / n])
      }
      if (i) for (let j = 0; j < m; j++) {
        const p = i * m + j, q = i * m + ((j + 1) % m)
        raw.i.push(p - m, p, q, p - m, q, q - m)
      }
    }
    this.fix(raw)
    this.shape(raw, o, false)
  }

  /** A ribbon of light. */
  strip(o: Strip): void {
    const b = this.light
    const segs = o.segs ?? (o.on ? o.on.n * 2 : 6)
    const ph = this.rnd()
    const idx: number[] = []
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const l = this.line(o, t)
      const c = this.ramp(o.c, t)
      let a = this.cur, z = this.cur, w = 0
      if (o.on) {
        const x = clamp((t * o.len) / o.on.seg - 0.5, 0, o.on.n - 1.001)
        a = o.on.first + Math.floor(x)
        z = Math.min(a + 1, o.on.first + o.on.n - 1)
        w = x - Math.floor(x)
      }
      const n: V = [l.face.x, l.face.y, l.face.z]
      for (const s of [-0.5, 0.5]) {
        const p = l.p.clone().addScaledVector(l.side, l.w * s)
        idx.push(b.point([p.x, p.y, p.z], n, [c.r, c.g, c.b, KIND[o.kind]], s + 0.5, t, [0, ph, o.flutter ?? 0, o.power ?? 1], a, z, w))
      }
    }
    const tri: number[] = []
    for (let i = 0; i < segs; i++) {
      const [p, q, r, s] = [idx[i * 2]!, idx[i * 2 + 1]!, idx[i * 2 + 2]!, idx[i * 2 + 3]!]
      tri.push(p, q, s, p, s, r)
    }
    b.tris.push({ piece: o.on ? o.on.first : this.cur, idx: tri })
  }

  /** A flat square of light, mostly for soft glows. */
  card(o: { at?: V; face: V; size: number; c: number; kind?: Light; power?: number; up?: V }): void {
    const f = vec(o.face).normalize()
    const up = vec(o.up ?? (Math.abs(f.y) < 0.9 ? [0, 1, 0] : [0, 0, 1]))
    up.addScaledVector(f, -up.dot(f)).normalize()
    const at = o.at ?? [0, 0, 0]
    this.strip({ at: [at[0] - up.x * o.size / 2, at[1] - up.y * o.size / 2, at[2] - up.z * o.size / 2], dir: [up.x, up.y, up.z], face: o.face, len: o.size, w: o.size, prof: [1, 1], segs: 1, c: [o.c], kind: o.kind ?? 'soft', power: o.power })
  }

  /** Two folding wings. Feathers are drawn from the origin along +X * side, broad side to Z. */
  wing(w: Wing): void {
    both(side => {
      const bone = w.bone ?? 'spine_03'
      const at: V = [w.at[0] * side, w.at[1], w.at[2]]
      const back = w.back ?? [12, 50], small = w.small ?? 0.8, beat = (w.beat ?? 34) * (Math.PI / 180)
      const D = Math.PI / 180
      // the angle of the arm parts now
      // on the way back the wing folds a little at the elbow, on the stroke it is wide: that is what makes a beat strong
      const fold = (s: FormState): number => clamp(-s.beatV, 0, 1) * clamp(s.open, 0, 1)
      const arm = (i: 0 | 1, s: FormState): number => (mix(w.shut[i], w.open[i], s.open) + (i ? -26 : 12) * fold(s) + (i ? 5 : 9) * s.beat * clamp(s.open, 0, 1)) * D
      const size = (s: FormState): number => mix(small, 1.18, s.open)
      const place = (o: Live, s: FormState, on: number, u: number, ang: number, z: number, lag: number): void => {
        const k = size(s)
        const a0 = arm(0, s), a1 = arm(1, s)
        const l0 = on === 0 ? u : 1, l1 = on === 0 ? 0 : on === 1 ? u : 1
        o.p.set(side * k * (Math.cos(a0) * w.arm[0] * l0 + Math.cos(a1) * w.arm[1] * l1), k * (Math.sin(a0) * w.arm[0] * l0 + Math.sin(a1) * w.arm[1] * l1), z)
        const yaw = -(mix(back[1], back[0], s.open) * D - s.beat * beat - lag * s.beatV * 0.35)
        // out from the back and swept: the whole wing turns about the shoulder
        o.p.applyAxisAngle(Y, side * yaw)
        turnY(o, side * yaw)
        turnZ(o, side * ang)
        o.s.setScalar(k)
      }
      for (const i of [0, 1] as const) {
        this.piece({ bone, at, from: w.from, to: w.to, delay: (w.delay ?? 0) + i * 0.05, move: (o, s) => place(o, s, i, 0, arm(i, s), 0, 0) })
        w.bones?.(i, side)
      }
      w.feathers.forEach((f, n) => {
        this.piece({
          bone, at, from: w.from, to: w.to, delay: (w.delay ?? 0) + 0.08 + n * 0.02,
          move: (o, s) => place(o, s, f.on, f.u, (mix(f.shut, f.open, s.open) - (f.on === 2 ? 20 : 8) * fold(s) - (f.on === 2 ? 7 : 3) * s.beatV * clamp(s.open, 0, 1)) * D, (f.z ?? 0) + 0.004 * (n % 3), 0.25 * f.on * (0.4 + f.u)),
        })
        f.draw(side)
      })
    })
  }

  /** Ready vertices from form-geo.ts: position, normal, colour with kind, u, v, fx, slot, second slot, its weight. */
  raw(light: boolean, piece: number, verts: readonly Parameters<Bag['point']>[], tris: readonly number[]): void {
    const b = light ? this.light : this.solid
    const at = verts.map(v => b.point(...v))
    b.tris.push({ piece, idx: tris.map(i => at[i]!) })
  }

  /** Triangles of a level: solid, light. */
  count(level: number): [number, number] {
    return this.geos(level).map(g => g.index!.count / 3) as [number, number]
  }

  /** Geometry with the pieces of one level. level < 0: all pieces, for changes. */
  geos(level: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
    let g = this.cache.get(level)
    if (!g) {
      this.shared ??= [this.solid.attrs(), this.light.attrs()]
      const use = (i: number): boolean => level < 0 || (this.pieces[i]!.from <= level && level <= this.pieces[i]!.to)
      g = [this.solid.geo(use, this.shared[0]!), this.light.geo(use, this.shared[1]!)]
      this.cache.set(level, g)
    }
    return g
  }
}

// ---- materials ------------------------------------------------------------------------------
type Direct = { lightDirection: Nd; lightColor: Nd; reflectedLight: { directDiffuse: Nd } }
/** The same steps of light as on the heroes (actor-look.ts), for one surface. */
class FormLighting extends THREE.LightingModel {
  constructor(private s: { albedo: Nd; glass: Nd }) {
    super()
  }
  override direct(d: unknown): void {
    const { normalView, positionViewDirection, normalize, saturate, smoothstep, dot, vec3, mix } = tsl as Record<string, Nd>
    const { lightDirection, lightColor: raw, reflectedLight } = d as Direct
    const light = mix(vec3(dot(raw, vec3(0.3, 0.5, 0.2))), raw, 0.5)
    const n = dot(normalView, lightDirection)
    const lit = smoothstep(0, 0.035, n).mul(0.86).add(smoothstep(0.52, 0.56, n).mul(0.14))
    const f = saturate(dot(normalView, positionViewDirection)).oneMinus()
    const rim = smoothstep(0.6, 0.7, f).mul(smoothstep(-0.15, 0.25, n)).mul(0.34)
    const h = saturate(dot(normalView, normalize(lightDirection.add(positionViewDirection))))
    const glint = smoothstep(0.95, 0.96, h).mul(this.s.glass.mul(1.1).add(0.3))
    reflectedLight.directDiffuse.addAssign(this.s.albedo.mul(lit).add(this.s.albedo.add(0.08).mul(rim.add(glint))).mul(light).mul(0.235))
  }
  override indirect(b: unknown): void {
    const { irradiance, reflectedLight } = (b as { context: { irradiance: Nd; reflectedLight: { indirectDiffuse: Nd } } }).context
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(this.s.albedo).mul(tsl['vec3'](0.92, 0.88, 1.1)).mul(0.34))
  }
}
class FormMaterial extends THREE.MeshToonNodeMaterial {
  lightModel!: FormLighting
  override setupLightingModel(): THREE.LightingModel {
    return this.lightModel
  }
}

/** 1 = white hot, right after a change of level. One value per mesh. */
const heatOf = (): Nd => (tsl['uniform'](0) as Nd).onObjectUpdate(({ object }: { object: THREE.Object3D }) => (object.userData['heat'] as number | undefined) ?? 0)

function wave(p: Nd, fx: Nd, v: Nd): Nd {
  const { sin, cos, vec3 } = tsl
  const a = uTime.mul(11).add(fx.y.mul(43)).sub(v.mul(4.2))
  return p.add(vec3(sin(a), cos(a.mul(0.73)).mul(0.35), cos(a.mul(0.81).add(1))).mul(fx.z.mul(v.mul(v))))
}

function solidMaterial(): THREE.Material {
  const { attribute, uv, vec2, vec3, vec4, step, smoothstep, saturate, dot, normalView, positionViewDirection, positionLocal, normalLocal, modelViewMatrix, mix, abs, max } = tsl as Record<string, Nd>
  const m = new FormMaterial()
  const C = attribute('color', 'vec4'), F = attribute('fx', 'vec4'), U = uv()
  const is = (k: number): Nd => step(k - 0.1, C.a).mul(step(C.a, k + 0.1))
  const glow = is(0.25), fire = is(0.5), glass = is(0.75)
  const ink = step(0.5, F.x)
  const heat = heatOf()
  // --- fire
  const n = nz(vec2(U.x.mul(0.22).add(F.y.mul(3.1)), U.y.mul(0.42).sub(uTime.mul(0.62)).add(F.y))).r
  const n2 = nz(vec2(U.x.mul(0.5).add(F.y.mul(5.7)), U.y.mul(0.9).sub(uTime.mul(1.05)))).b
  const mid = abs(U.x.sub(0.5)).mul(2).oneMinus()
  const nn = n.sub(0.5).mul(1.5).add(n2.sub(0.5).mul(0.35))
  // the tip and the edges are eaten by the noise
  const eat = U.y.mul(1.02).add(nn.mul(0.55)).sub(mid.mul(0.12))
  m.maskNode = fire.mul(F.w).mul(step(1.0, eat.add(F.w.mul(0.12)))).lessThan(0.05)
  const hot = mid.mul(0.75).add(U.y.oneMinus().mul(0.45)).add(nn.mul(0.8))
  const rgb = C.rgb
  // three flat bands: a deep edge, the colour itself, a bright heart
  const burn = mix(mix(rgb.mul(vec3(0.92, 0.42, 0.34)), rgb, smoothstep(0.38, 0.44, hot)), rgb.add(vec3(0.1, 0.3, 0.09)), smoothstep(0.86, 0.94, hot))
  // --- glass
  const f = saturate(dot(normalView, positionViewDirection)).oneMinus()
  const edge = smoothstep(0.72, 0.95, abs(U.x.sub(0.5)).mul(2))
  const shine = nz(vec2(U.x.mul(0.3).add(U.y.mul(0.25)).add(F.y), U.y.mul(0.12).sub(uTime.mul(0.05)))).r
  const ice = rgb.mul(f.mul(f).mul(0.8).add(0.2)).add(rgb.add(0.1).mul(edge.mul(0.55).add(smoothstep(0.6, 0.63, shine).mul(0.28))))
  // ---
  const albedo = rgb.mul(is(0).add(glass.mul(0.85))).mul(ink.oneMinus())
  m.colorNode = vec4(albedo, 1)
  m.lightModel = new FormLighting({ albedo, glass })
  const line = rgb.mul(0.09).add(vec3(0.006, 0.003, 0.006)).add(rgb.mul(glow.add(fire)).mul(0.16))
  const face = rgb.mul(glow).mul(f.mul(-0.25).add(1.35)).add(burn.mul(fire).mul(1.08)).add(ice.mul(glass))
  m.emissiveNode = mix(face, line, ink).add(vec3(1.5, 1.35, 1.1).mul(heat).mul(ink.mul(0.6).oneMinus()))
  const p = wave(positionLocal, F, U.y)
  const w = max(modelViewMatrix.mul(vec4(p, 1)).z.negate(), 0).mul(0.0016).clamp(0.0016, 0.02).mul(fire.add(glow).mul(0.2).oneMinus())
  m.positionNode = p.add(normalLocal.normalize().mul(w.mul(ink)))
  return m
}

function lightMaterial(): THREE.Material {
  const { attribute, uv, vec2, vec3, vec4, step, smoothstep, saturate, positionLocal, mix, abs, max, floor, fract, sin, length } = tsl as Record<string, Nd>
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const C = attribute('color', 'vec4'), F = attribute('fx', 'vec4'), U = uv()
  const is = (k: number): Nd => step(k - 0.1, C.a).mul(step(C.a, k + 0.1))
  const heat = heatOf()
  const mid = abs(U.x.sub(0.5)).mul(2).oneMinus()
  const n = nz(vec2(U.x.mul(0.3).add(F.y.mul(3.3)), U.y.mul(0.4).sub(uTime.mul(0.8)).add(F.y))).r
  // flame: hard steps, open at the top
  const fl = mid.mul(1.15).sub(U.y.mul(U.y).mul(0.75)).add(n.sub(0.5).mul(1.5)).mul(smoothstep(0, 0.12, U.y))
  const flameA = smoothstep(0.3, 0.38, fl)
  const flameC = mix(C.rgb, C.rgb.add(vec3(0.3, 0.45, 0.2)), smoothstep(0.75, 0.85, fl))
  // soft round glow
  const d = length(U.sub(0.5).mul(2))
  const soft = saturate(d.oneMinus())
  // lightning: a thin line that jumps
  const beat = floor(uTime.mul(16).add(F.y.mul(9)))
  const jig = nz(vec2(U.y.mul(0.55).add(beat.mul(0.371)), beat.mul(0.173).add(F.y))).r.sub(0.5).mul(1.5).mul(smoothstep(0, 0.15, U.y)).mul(smoothstep(0, 0.15, U.y.oneMinus()))
  const bd = abs(U.x.sub(0.5).add(jig.mul(0.8))).mul(2)
  const on = step(0.45, fract(sin(beat.mul(12.9898).add(F.y.mul(78.2))).mul(437.5)))
  const bolt = smoothstep(0.16, 0.06, bd).add(smoothstep(0.55, 0.1, bd).mul(0.3)).mul(on)
  // wind: streaks that run along the strip
  const g = nz(vec2(U.x.mul(0.55).add(F.y.mul(7.7)), U.y.mul(0.16).sub(uTime.mul(0.75)).add(F.y))).r
  const ends = smoothstep(0, 0.2, U.y).mul(smoothstep(0, 0.35, U.y.oneMinus()))
  const gust = smoothstep(0.42, 0.56, g.add(mid.mul(0.12))).mul(ends).mul(smoothstep(0, 0.3, mid))
  // water: a body of one colour, foam at the edges and in streaks that run along the strip
  const wn = nz(vec2(U.x.mul(0.3).add(F.y.mul(5.1)), U.y.mul(0.5).sub(uTime.mul(0.42)).add(F.y))).r
  const foam = max(smoothstep(0.56, 0.6, wn), smoothstep(0.24, 0.16, mid.add(wn.sub(0.5).mul(0.5))))
  const wet = foam.mul(0.45).add(0.5)
  const a = is(1).mul(wet).add(is(0).mul(flameA)).add(is(0.25).mul(soft.mul(soft))).add(is(0.5).mul(saturate(bolt))).add(is(0.75).mul(gust)).mul(F.w)
  const rgb = mix(mix(C.rgb, flameC, is(0)), C.rgb.add(vec3(0.5, 0.42, 0.3)), foam.mul(is(1))).add(is(0.5).mul(smoothstep(0.16, 0.05, bd)).mul(0.8))
  const cover = is(0).mul(0.8).add(is(0.25).mul(0.05)).add(is(0.5).mul(0.7)).add(is(0.75).mul(0.65)).add(is(1).mul(0.9))
  m.colorNode = rgb.mul(heat.mul(1.2).add(1.15))
  m.outputNode = vec4(rgb.mul(heat.mul(1.2).add(1.15)).mul(a), saturate(a).mul(cover))
  m.positionNode = wave(positionLocal, F, U.y)
  return m
}

let mats: [THREE.Material, THREE.Material] | null = null
const materials = (): [THREE.Material, THREE.Material] => (mats ??= [solidMaterial(), lightMaterial()])

// ---- one fighter ------------------------------------------------------------------------------
/** The colours that a form gives to the hero himself. The Actor applies them (actor.form), when it can. */
export type FormTint = { hair: number; hairMix: number; eye: number; eyeMix: number; glow: number; glowMix: number; skin: number; skinMix: number }
type Colours = { hair: THREE.Color; hairMix: number; eye: THREE.Color; eyeMix: number; glow: THREE.Color; glowMix: number; skin: THREE.Color; skinMix: number }
export type FormBuilder = { build: (k: Kit) => void; tint: readonly Partial<FormTint>[] }

const kits = new Map<string, Kit>()
export function kitOf(hero: string): Kit | null {
  const b = BUILDERS[hero]
  if (!b) return null
  let k = kits.get(hero)
  if (!k) {
    k = new Kit()
    b.build(k)
    kits.set(hero, k)
  }
  return k
}

type Shard = { m: THREE.Matrix4; v: THREE.Vector3; w: THREE.Vector3; t: number; life: number }

const J = new THREE.Matrix4()
const L = new THREE.Matrix4()
const inv = new THREE.Matrix4()
const v0 = new THREE.Vector3()
const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const q0 = new THREE.Quaternion()
const q1 = new THREE.Quaternion()
const one = new THREE.Vector3(1, 1, 1)
const live: Live = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }

class Slots extends THREE.Skeleton {
  constructor() {
    super(Array.from({ length: SLOTS }, () => new THREE.Bone()), Array.from({ length: SLOTS }, () => new THREE.Matrix4()))
    for (let i = 0; i < SLOTS; i++) this.hide(i)
  }
  /** the matrices are written by FormLook */
  override update(): void {}
  hide(i: number): void {
    this.boneMatrices!.fill(0, i * 16, i * 16 + 16)
    this.boneMatrices![i * 16 + 13] = -500
    this.boneMatrices![i * 16 + 15] = 1
  }
}

const GROW = 0.42
/** Overshoot: 0 -> 1.25 -> 1. */
const pop = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2)

export class FormLook {
  level = 0
  readonly state: FormState = { dt: 0, t: Math.random() * 9, level: 0, air: 0, fly: 0, run: 0, hit: 0, guard: 0, wind: 0, vy: 0, open: 0, beat: 0, beatV: 0, flat: 0, tilt: -1.3 }
  private readonly kit: Kit
  private readonly slots = new Slots()
  private readonly solid: THREE.SkinnedMesh
  private readonly light: THREE.SkinnedMesh
  /** seconds since a piece came, < 0 = not here */
  private readonly age: Float32Array
  private readonly shards: (Shard | null)[]
  private readonly tails: { cur: THREE.Vector3[]; old: THREE.Vector3[] }[]
  private heat = 0
  private warm = 3
  private geo = -2
  private phase = 0
  private openV = 0
  private shown = 0
  private colours: Colours | null = null

  /** null when the hero has no form parts yet. */
  static make(hero: string, actor: Actor): FormLook | null {
    const k = kitOf(hero)
    return k ? new FormLook(k, hero, actor) : null
  }

  private constructor(kit: Kit, readonly hero: string, private readonly actor: Actor) {
    this.kit = kit
    this.age = new Float32Array(kit.pieces.length).fill(-1)
    this.shards = kit.pieces.map(() => null)
    this.tails = kit.chains.map(c => ({ cur: Array.from({ length: c.n }, () => new THREE.Vector3()), old: Array.from({ length: c.n }, () => new THREE.Vector3()) }))
    const [a, b] = materials()
    const [ga, gb] = kit.geos(-1)
    this.geo = -1
    this.solid = new THREE.SkinnedMesh(ga, a)
    this.light = new THREE.SkinnedMesh(gb, b)
    this.solid.castShadow = true
    this.light.renderOrder = 2
    for (const m of [this.solid, this.light]) {
      m.bindMode = 'detached'
      m.bind(this.slots, new THREE.Matrix4())
      m.frustumCulled = false
      m.userData['heat'] = 0
      actor.mount.add(m)
    }
  }

  /** false: not drawn (the camera sits in his head) */
  shownTo(on: boolean): void {
    if (this.off === !on) return
    this.off = !on
    this.solid.layers.mask = this.light.layers.mask = on ? 1 : 0
  }
  private off = false

  /** A higher level grows its parts, a lower one breaks them off. snap: no show (start, respawn, lab). */
  setLevel(n: number, snap = false): void {
    if (n === this.level) return
    const up = n > this.level
    const had = this.level
    this.level = n
    this.kit.pieces.forEach((p, i) => {
      const was = had >= p.from && had <= p.to, is = n >= p.from && n <= p.to
      if (is && !was) {
        this.age[i] = snap ? 9 : -p.delay - 0.0001 // waits, see update
        this.shards[i] = null
      } else if (was && !is) {
        if (snap) this.age[i] = -1e9
        else this.fling(i, up ? 0.45 : 1)
      } else if (!is) this.age[i] = -1e9
    })
    if (!snap) this.heat = 1
    for (const [k, c] of this.kit.chains.entries()) if (n >= c.from && !(had >= c.from && had <= c.to)) this.tails[k]!.cur[0]!.set(0, -1e6, 0)
  }

  /** All parts break off (death). */
  shatter(): void {
    this.setLevel(0)
  }

  private fling(i: number, power: number): void {
    const p = this.kit.pieces[i]!
    this.age[i] = -1e9
    const a = this.slots.boneMatrices!
    if (a[i * 16 + 13]! < -400 || (p.link > 0 && p.link % 2)) return
    const m = new THREE.Matrix4().fromArray(a, i * 16).premultiply(this.actor.mount.matrixWorld)
    v0.setFromMatrixPosition(m)
    v1.setFromMatrixPosition(this.actor.mount.matrixWorld)
    v1.y += 1
    const v = v0.sub(v1).normalize().multiplyScalar(2.2 + Math.random() * 3.5).clone()
    v.y += 1.6 + Math.random() * 2.2
    this.shards[i] = { m, v: v.multiplyScalar(power), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16), t: 0, life: 0.55 + Math.random() * 0.45 }
  }

  /** Reads a fighter. Call after Actor.update. shown: the hero is visible. */
  update(f: Fighter, dt: number): void {
    const s = this.state
    const dead = f.act === ACT.DEAD
    this.setLevel(dead ? 0 : formLevel(f), this.warm === 3 && f.cast !== 9)
    const hs = Math.hypot(f.vel.x, f.vel.z)
    const st = this.actor.state
    const attack = st === 'attack' || st === 'attack_b' || st === 'light1' || st === 'light2' || st === 'light3' || st === 'release' || st === 'cast' || st === 'cast_wind' || st === 'pound_fall' || st === 'victory'
    const go = (k: 'air' | 'fly' | 'run' | 'hit' | 'guard', x: number, r: number): void => void (s[k] += (x - s[k]) * near(dt, r))
    go('air', f.grounded ? 0 : 1, 10)
    go('fly', f.fly > 0 ? 1 : 0, 9)
    go('run', clamp(hs / 9, 0, 1), 8)
    go('hit', attack ? 1 : 0, attack ? 22 : 5)
    go('guard', f.act === ACT.GUARD ? 1 : 0, 16)
    s.wind = f.cast === 9 ? clamp((f.castT / 60) / 0.95, 0, 1) : s.wind * (1 - near(dt, 6))
    s.vy = f.vel.y
    s.level = this.level
    this.step(dt, formDef(f)?.fly === true)
  }

  /** One frame from the state alone. */
  step(dt: number, wings = this.level >= 3): void {
    const s = this.state
    s.dt = dt
    s.t += dt
    // wings: a spring that opens past the end, and a beat
    const want = wings ? clamp(Math.max(s.fly, s.hit * 0.92, s.air * 0.6, s.wind * 1.05, s.guard * 0.35) - s.run * (1 - Math.max(s.fly, s.hit)) * 0.04 + 0.03 * Math.sin(s.t * 1.7), 0, 1.1) : clamp(Math.max(s.hit * 0.8, s.air * 0.55, s.wind), 0, 1)
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90)
      this.openV += ((want - s.open) * 210 - this.openV * 19) * h
      s.open += this.openV * h
    }
    const rate = s.fly > 0.3 ? 1.5 + clamp(s.vy * 0.12, -0.6, 1.2) + (1 - s.run) * 0.5 : 0.5
    this.phase += dt * rate * Math.PI * 2
    const amp = mix(0.12, mix(0.95, 0.55, s.run), s.fly) * clamp(s.open, 0.15, 1)
    const b = (Math.sin(this.phase) + 0.25 * Math.sin(this.phase * 2 + 0.6)) * amp - s.hit * (1 - s.fly) * 0.35
    s.flat += (clamp(s.fly * 0.9 + s.air * (1 - s.fly) * 0.25, 0, 0.9) - s.flat) * near(dt, 6)
    s.beatV = dt > 0 ? clamp((b - s.beat) / dt / 9, -1, 1) : 0
    s.beat = b
    this.heat *= Math.exp(-dt * 5.5)
    const heat = Math.max(this.heat < 0.004 ? 0 : this.heat, s.wind * s.wind * 0.35 * (0.75 + 0.25 * Math.sin(s.t * 40)))
    this.solid.userData['heat'] = this.light.userData['heat'] = heat
    this.tint(dt)
    this.place(dt)
  }

  private tint(dt: number): void {
    const s = this.state
    const a = this.actor as unknown as { form?: Colours }
    if (!a.form) return
    const list = BUILDERS[this.hero]!.tint
    this.shown += (this.level - this.shown) * near(dt, 7)
    const c = (this.colours ??= a.form)
    const t = list[Math.max(0, this.level - 1)]!
    const on = this.level > 0 ? 1 : 0
    for (const k of ['hair', 'eye', 'glow', 'skin'] as const) {
      const hex = t[k]
      if (hex !== undefined && on) c[k].lerp(tc.set(hex), near(dt, 9))
      const to = Math.max(on * (t[`${k}Mix`] ?? (hex === undefined ? 0 : 1)), k === 'skin' ? 0 : s.wind * 0.7)
      c[`${k}Mix`] += (to - c[`${k}Mix`]) * near(dt, 8)
    }
  }

  private place(dt: number): void {
    const s = this.state
    const { pieces, chains } = this.kit
    const out = this.slots.boneMatrices!
    const world = this.actor.mount.matrixWorld
    let busy = false
    inv.copy(world).invert()
    {
      // which way is up for his back? Upright: a quarter turn. He lies on the air: none
      this.actor.joint(BI.spine_03!, J)
      L.multiplyMatrices(world, J)
      const e = L.elements, l = Math.hypot(e[4]!, e[5]!, e[6]!) || 1
      const to = clamp(Math.atan2(-e[5]! / l, e[9]! / l), -1.75, 0.35)
      s.tilt += (to - s.tilt) * near(dt, 12)
    }
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!
      const sh = this.shards[i]
      if (sh) {
        busy = true
        sh.t += dt
        if (sh.t > sh.life) this.shards[i] = null
        else {
          sh.v.y -= 11 * dt
          sh.v.multiplyScalar(1 - 1.4 * dt)
          sh.m.decompose(v0, q0, v1)
          v0.addScaledVector(sh.v, dt)
          q0.premultiply(q1.set(sh.w.x * dt * 0.5, sh.w.y * dt * 0.5, sh.w.z * dt * 0.5, 1).normalize())
          sh.m.compose(v0, q0, v1)
          const k = 1 - smooth((sh.t / sh.life - 0.35) / 0.65)
          L.copy(inv).multiply(sh.m).scale(v1.setScalar(Math.max(0.001, k))).toArray(out, i * 16)
          continue
        }
      }
      if (this.level < p.from || this.level > p.to || this.age[i]! < -1e8) {
        if (this.geo < 0) this.slots.hide(i)
        continue
      }
      if (p.link >= 0) continue
      const g = this.grown(i, dt)
      if (g < 1) busy = true
      if (g <= 0) {
        this.slots.hide(i)
        continue
      }
      live.p.set(0, 0, 0)
      live.q.identity()
      live.s.set(1, 1, 1)
      p.move?.(live, s)
      // the transformation pulls at the parts that are already there
      const k = pop(g) * (1 + s.wind * 0.08)
      live.s.multiplyScalar(k)
      const r = p.hang ? p.at : this.rest(p.bone)
      if (!p.hang || !this.actor.swinging(p.hang, J)) this.actor.joint(p.bone, J)
      if (p.free) J.makeTranslation(J.elements[12]!, J.elements[13]!, J.elements[14]!)
      L.compose(live.p.set(live.p.x + p.at[0] - r[0]!, live.p.y + p.at[1] - r[1]!, live.p.z + p.at[2] - r[2]!), live.q, live.s)
      if (p.upright) {
        // the pivot stays on the body, the piece itself turns back
        v0.copy(live.p).applyMatrix4(J)
        q0.setFromRotationMatrix(J).slerp(q1.identity(), p.upright).multiply(live.q)
        L.compose(v0, q0, live.s).toArray(out, i * 16)
        continue
      }
      J.multiply(L).toArray(out, i * 16)
    }
    chains.forEach((c, i) => {
      if (this.level < c.from || this.level > c.to || this.age[c.first]! < -1e8) return
      const g = this.grown(c.first, dt)
      if (g < 1) busy = true
      if (g <= 0) for (let k = 0; k < c.n; k++) this.slots.hide(c.first + k)
      else this.swing(c, this.tails[i]!, pop(g), dt, world)
    })
    const want = busy || this.warm > 0 ? -1 : this.level
    if (this.warm > 0) this.warm--
    if (want !== this.geo) {
      this.geo = want
      ;[this.solid.geometry, this.light.geometry] = this.kit.geos(want)
    }
    this.solid.visible = this.light.visible = this.warm > 0 || this.level > 0 || busy
  }

  /** Where the parts of this kit expect a joint: the body that they were drawn on. */
  private rest(bone: number): ArrayLike<number> {
    return (this.joints[bone] ??= drawnFor(this.hero, BONES[bone]!) ?? this.actor.rest(bone))
  }
  private readonly joints: (ArrayLike<number> | undefined)[] = []

  private grown(i: number, dt: number): number {
    const a = (this.age[i]! += dt)
    return clamp(a / GROW, 0, 1)
  }

  /** A chain in the world: every link follows the one before it, is pulled to its rest direction and waves. */
  private swing(c: ChainDef, t: { cur: THREE.Vector3[]; old: THREE.Vector3[] }, k: number, dt: number, world: THREE.Matrix4): void {
    const bone = BI[c.bone]!
    const r = this.rest(bone)
    this.actor.joint(bone, J)
    q0.setFromRotationMatrix(J)
    // rest direction in the model, turned back to level as far as the chain wants
    if (c.level > 0) q0.slerp(q1.identity(), c.level)
    const rest = v2.copy(c.u).applyQuaternion(q0).transformDirection(world)
    const root = v0.set(c.at[0] - r[0]!, c.at[1] - r[1]!, c.at[2] - r[2]!).applyMatrix4(J)
    const size = world.getMaxScaleOnAxis()
    const seg = c.seg * k * size
    root.applyMatrix4(world)
    const first = t.cur[0]!
    if (first.y < -1e5 || first.distanceToSquared(root) > 9) t.cur.forEach((p, i) => {
      p.copy(root).addScaledVector(rest, seg * (i + 1))
      t.old[i]!.copy(p)
    })
    const h = Math.min(dt, 1 / 30)
    const out = this.slots.boneMatrices!
    dir.copy(rest)
    let px = root.x, py = root.y, pz = root.z
    for (let i = 0; i < c.n; i++) {
      const p = t.cur[i]!, o = t.old[i]!
      const w = this.state.t * 5.6 - i * 0.7 + c.phase
      const a = c.wave * (0.3 + i * 0.1)
      // goal: half the rest direction, half the direction of the link before, plus a wave across
      const e = i ? 0.45 : 0
      const gx = px + (mix(rest.x, dir.x, e) + Math.sin(w) * a * 0.55) * seg, gy = py + (mix(rest.y, dir.y, e) + Math.sin(w * 0.8 + 1) * a * 0.6) * seg, gz = pz + (mix(rest.z, dir.z, e) + Math.cos(w * 0.9) * a * 0.55) * seg
      if (h > 0) {
        const pull = Math.min(0.9, c.stiff * (1 - i * 0.45 / c.n) * h * 42)
        const keep = Math.exp(-h * 5)
        const vx = (p.x - o.x) * keep, vy = (p.y - o.y) * keep - c.grav * h * h, vz = (p.z - o.z) * keep
        o.copy(p)
        p.set(p.x + vx + (gx - p.x) * pull, p.y + vy + (gy - p.y) * pull, p.z + vz + (gz - p.z) * pull)
      }
      v1.set(p.x - px, p.y - py, p.z - pz)
      const l = v1.length() || 1
      v1.multiplyScalar(1 / l)
      // no sharp corner between two links: 27 degrees, 80 at the root
      const cos = v1.dot(dir), lim = i ? 0.89 : 0.17
      if (cos < lim) {
        v1.addScaledVector(dir, -cos)
        if (v1.lengthSq() < 1e-6) v1.set(dir.z, 0, -dir.x)
        v1.normalize().multiplyScalar(Math.sqrt(1 - lim * lim)).addScaledVector(dir, lim)
      }
      dir.copy(v1)
      p.set(px + v1.x * seg, py + v1.y * seg, pz + v1.z * seg)
      // the matrix of this link: rest frame -> now, in the model
      v1.transformDirection(inv)
      q1.setFromUnitVectors(v3.copy(c.u).applyQuaternion(this.jq(J)), v1).multiply(this.jq(J))
      v3.set(px, py, pz).applyMatrix4(inv)
      // vertices are stored from the root of the chain: step back along the link
      L.compose(v3, q1, one).scale(v4.setScalar(k)).multiply(back.makeTranslation(-c.u.x * c.seg * i, -c.u.y * c.seg * i, -c.u.z * c.seg * i)).toArray(out, (c.first + i) * 16)
      px = p.x
      py = p.y
      pz = p.z
    }
  }
  private jq(m: THREE.Matrix4): THREE.Quaternion {
    return jq0.setFromRotationMatrix(m)
  }

  dispose(): void {
    this.solid.removeFromParent()
    this.light.removeFromParent()
  }
}
const tc = new THREE.Color()
const v3 = new THREE.Vector3()
const v4 = new THREE.Vector3()
const dir = new THREE.Vector3()
const jq0 = new THREE.Quaternion()
const back = new THREE.Matrix4()

/** Hero -> parts. A hero without an entry keeps his normal look. */
const BUILDERS: Record<string, FormBuilder> = { ember: emberForm, gale: galeForm, tide: tideForm, boulder: boulderForm, volt: voltForm, umbra: umbraForm }
