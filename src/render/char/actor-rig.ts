// Skeleton maths for the finished hero models. A pose is a list of numbers (hands and feet as targets, hips, chest and head
// as angles); solve() turns it into bone rotations with two-bone IK. Clips give bone rotations directly. Both write the same
// Bones buffer, so they can be blended. No three.js in here: plain arrays, no garbage per frame, easy to test.

import { LIMIT, overRoll } from './limits'

export const BONES = [
  'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head',
  'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r',
  ...(['l', 'r'] as const).flatMap(s => (['thumb', 'index', 'middle', 'ring', 'pinky'] as const).flatMap(f => [1, 2, 3].map(k => `${f}_0${k}_${s}`))),
] as const
export type Bone = (typeof BONES)[number]
export const NB = BONES.length
export const BI = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<string, number>
export const PARENT = BONES.map(b => {
  const s = b.slice(-2)
  if (b === 'pelvis') return -1
  if (b === 'spine_01' || b.startsWith('thigh')) return 0
  if (b === 'spine_02') return 1
  if (b === 'spine_03') return 2
  if (b === 'neck_01' || b.startsWith('clavicle')) return 3
  if (b === 'Head') return 4
  if (b.startsWith('upperarm')) return BI['clavicle' + s]!
  if (b.startsWith('lowerarm')) return BI['upperarm' + s]!
  if (b.startsWith('hand')) return BI['lowerarm' + s]!
  if (b.startsWith('calf')) return BI['thigh' + s]!
  if (b.startsWith('foot')) return BI['calf' + s]!
  if (b.startsWith('ball')) return BI['foot' + s]!
  return b.includes('_01_') ? BI['hand' + s]! : BI[b.replace(/_0(\d)_/, (_, d: string) => `_0${Number(d) - 1}_`)]!
})

/** Which stretch value moves a bone: see Body.stretch. */
const STRETCH = BONES.map(b => (/^(lowerarm|hand)_r$/.test(b) ? 0 : /^(lowerarm|hand)_l$/.test(b) ? 1 : /^(calf|foot)_r$/.test(b) ? 2 : /^(calf|foot)_l$/.test(b) ? 3 : -1))

// ---- small vector and quaternion helpers on flat arrays ----------------------
export type Arr = Float32Array | Float64Array | number[]
export const qMul = (o: Arr, oi: number, a: Arr, ai: number, b: Arr, bi: number): void => {
  const ax = a[ai]!, ay = a[ai + 1]!, az = a[ai + 2]!, aw = a[ai + 3]!
  const bx = b[bi]!, by = b[bi + 1]!, bz = b[bi + 2]!, bw = b[bi + 3]!
  o[oi] = aw * bx + ax * bw + ay * bz - az * by
  o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw
  o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** o = inverse(a) * b */
export const qInvMul = (o: Arr, oi: number, a: Arr, ai: number, b: Arr, bi: number): void => {
  const ax = -a[ai]!, ay = -a[ai + 1]!, az = -a[ai + 2]!, aw = a[ai + 3]!
  const bx = b[bi]!, by = b[bi + 1]!, bz = b[bi + 2]!, bw = b[bi + 3]!
  o[oi] = aw * bx + ax * bw + ay * bz - az * by
  o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw
  o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz
}
export const qRot = (o: Arr, oi: number, q: Arr, qi: number, x: number, y: number, z: number): void => {
  const qx = q[qi]!, qy = q[qi + 1]!, qz = q[qi + 2]!, qw = q[qi + 3]!
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
  o[oi] = x + qw * tx + qy * tz - qz * ty
  o[oi + 1] = y + qw * ty + qz * tx - qx * tz
  o[oi + 2] = z + qw * tz + qx * ty - qy * tx
}
/** Blend towards b by k, shortest way, normalised. */
export const qNlerp = (o: Arr, oi: number, a: Arr, ai: number, b: Arr, bi: number, k: number): void => {
  const d = a[ai]! * b[bi]! + a[ai + 1]! * b[bi + 1]! + a[ai + 2]! * b[bi + 2]! + a[ai + 3]! * b[bi + 3]!
  const s = d < 0 ? -k : k
  const x = a[ai]! * (1 - k) + b[bi]! * s, y = a[ai + 1]! * (1 - k) + b[bi + 1]! * s, z = a[ai + 2]! * (1 - k) + b[bi + 2]! * s, w = a[ai + 3]! * (1 - k) + b[bi + 3]! * s
  const l = 1 / (Math.hypot(x, y, z, w) || 1)
  o[oi] = x * l
  o[oi + 1] = y * l
  o[oi + 2] = z * l
  o[oi + 3] = w * l
}
/** Angles the way poses use them: pitch + leans forward, yaw + turns left, roll + tilts right. */
export const qAngles = (o: Arr, oi: number, pitch: number, yaw: number, roll: number): void => {
  const x = -pitch / 2, y = yaw / 2, z = -roll / 2
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z)
  // yaw, then pitch, then roll
  o[oi] = sx * cy * cz + cx * sy * sz
  o[oi + 1] = cx * sy * cz - sx * cy * sz
  o[oi + 2] = cx * cy * sz - sx * sy * cz
  o[oi + 3] = cx * cy * cz + sx * sy * sz
}
/** Rotation that carries the frame (d0, p0) to (d1, p1): first axis exact, second as near as possible. */
const F0 = new Float64Array(9)
const F1 = new Float64Array(9)
function frame(o: Float64Array, dx: number, dy: number, dz: number, px: number, py: number, pz: number): void {
  const l = 1 / (Math.hypot(dx, dy, dz) || 1)
  dx *= l
  dy *= l
  dz *= l
  let hx = dy * pz - dz * py, hy = dz * px - dx * pz, hz = dx * py - dy * px
  let m = Math.hypot(hx, hy, hz)
  if (m < 1e-5) {
    hx = dy
    hy = -dx
    hz = 0
    m = Math.hypot(hx, hy) || 1
  }
  hx /= m
  hy /= m
  hz /= m
  o[0] = dx
  o[1] = dy
  o[2] = dz
  o[3] = hx
  o[4] = hy
  o[5] = hz
  o[6] = dy * hz - dz * hy
  o[7] = dz * hx - dx * hz
  o[8] = dx * hy - dy * hx
}
function frameQuat(o: Arr, oi: number): void {
  // R = F1^T-rows: R = sum(col1_k * col0_k^T)
  const r = (i: number, j: number): number => F1[i]! * F0[j]! + F1[3 + i]! * F0[3 + j]! + F1[6 + i]! * F0[6 + j]!
  const m00 = r(0, 0), m11 = r(1, 1), m22 = r(2, 2)
  const t = m00 + m11 + m22
  let x: number, y: number, z: number, w: number
  if (t > 0) {
    const s = 0.5 / Math.sqrt(t + 1)
    w = 0.25 / s
    x = (r(2, 1) - r(1, 2)) * s
    y = (r(0, 2) - r(2, 0)) * s
    z = (r(1, 0) - r(0, 1)) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    w = (r(2, 1) - r(1, 2)) / s
    x = 0.25 * s
    y = (r(0, 1) + r(1, 0)) / s
    z = (r(0, 2) + r(2, 0)) / s
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    w = (r(0, 2) - r(2, 0)) / s
    x = (r(0, 1) + r(1, 0)) / s
    y = 0.25 * s
    z = (r(1, 2) + r(2, 1)) / s
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
    w = (r(1, 0) - r(0, 1)) / s
    x = (r(0, 2) + r(2, 0)) / s
    y = (r(1, 2) + r(2, 1)) / s
    z = 0.25 * s
  }
  const l = 1 / Math.hypot(x, y, z, w)
  o[oi] = x * l
  o[oi + 1] = y * l
  o[oi + 2] = z * l
  o[oi + 3] = w * l
}

// ---- pose parameters ----------------------------------------------------------
/**
 * Numbers of a key pose. Lengths: arms for hands, legs (hip to ankle) for hips and feet. Axes: right, up, forward.
 * p hips move · pr hips turn · R the whole body turns about the hips (flips) · s chest turn on top of the hips · h head turn (0 = looks ahead)
 * hr hl hand from its shoulder · er el where the elbow points · wr wl wrist (twist, bend) · g fists right, left (0 relaxed, 1 fist, -1 open palm)
 * fr fl ankle on the ground plane, height above its rest · ar al 0 = foot stands in the world, 1 = foot follows the body · kr kl knee sideways
 * tr tl foot (toe down, turn left)
 */
export type Key = Partial<Record<'p' | 'pr' | 'R' | 's' | 'h' | 'hr' | 'hl' | 'er' | 'el' | 'fr' | 'fl', [number, number, number]>> & Partial<Record<'wr' | 'wl' | 'g' | 'tr' | 'tl', [number, number]>> & Partial<Record<'ar' | 'al' | 'kr' | 'kl', number>>
const SIZE = { p: 3, pr: 3, R: 3, s: 3, h: 3, hr: 3, hl: 3, er: 3, el: 3, wr: 2, wl: 2, g: 2, fr: 3, fl: 3, tr: 2, tl: 2, ar: 1, al: 1, kr: 1, kl: 1 } as const
export type Param = keyof typeof SIZE
export const AT = {} as Record<Param, number>
let n = 0
for (const k of Object.keys(SIZE) as Param[]) {
  AT[k] = n
  n += SIZE[k]
}
export const NP = n
export type Params = Float64Array

/** Full parameters: the key on top of a base pose. */
export function pose(base: Params, key: Key): Params {
  const o = Float64Array.from(base)
  for (const k of Object.keys(key) as Param[]) {
    const v = key[k]!
    if (typeof v === 'number') o[AT[k]] = v
    else for (let i = 0; i < v.length; i++) o[AT[k] + i] = v[i]!
  }
  return o
}
/** Swap left and right. */
export function mirror(a: Params): Params {
  const o = Float64Array.from(a)
  const swap = (r: Param, l: Param, flip: number[]): void => {
    for (let i = 0; i < SIZE[r]; i++) {
      const f = flip.includes(i) ? -1 : 1
      o[AT[r] + i] = a[AT[l] + i]! * f
      o[AT[l] + i] = a[AT[r] + i]! * f
    }
  }
  o[AT.p] = -a[AT.p]!
  for (const k of ['pr', 'R', 's', 'h'] as const) {
    o[AT[k] + 1] = -a[AT[k] + 1]!
    o[AT[k] + 2] = -a[AT[k] + 2]!
  }
  swap('hr', 'hl', [0])
  swap('er', 'el', [0])
  swap('wr', 'wl', [])
  swap('fr', 'fl', [0])
  swap('tr', 'tl', [1])
  swap('ar', 'al', [])
  swap('kr', 'kl', [])
  const g = AT.g
  o[g] = a[g + 1]!
  o[g + 1] = a[g]!
  return o
}
export function lerpParams(o: Params, a: Params, b: Params, k: number): Params {
  for (let i = 0; i < NP; i++) o[i] = a[i]! + (b[i]! - a[i]!) * k
  return o
}

// ---- the body -------------------------------------------------------------------
export class Bones {
  /** local rotations, x y z w per bone */
  readonly q = new Float64Array(NB * 4)
  /** hips position in the model */
  readonly hips = new Float64Array(3)
  constructor() {
    for (let i = 0; i < NB; i++) this.q[i * 4 + 3] = 1
  }
  copy(b: Bones): this {
    this.q.set(b.q)
    this.hips.set(b.hips)
    return this
  }
  blend(b: Bones, k: number): this {
    if (k >= 1) return this.copy(b)
    if (k <= 0) return this
    for (let i = 0; i < NB; i++) qNlerp(this.q, i * 4, this.q, i * 4, b.q, i * 4, k)
    for (let i = 0; i < 3; i++) this.hips[i]! += (b.hips[i]! - this.hips[i]!) * k
    return this
  }
}

const THUMB = [[-0.1454, -0.0575, -0.111, 0.9815], [-0.145, -0.3189, -0.0897, 0.9323], [-0.3545, -0.5008, -0.3128, 0.725]]
const V = new Float64Array(12)
const Q = new Float64Array(16)

export class Body {
  readonly rest = new Float64Array(NB * 3) // model space
  readonly off = new Float64Array(NB * 3) // from the parent
  readonly pos = new Float64Array(NB * 3)
  readonly rot = new Float64Array(NB * 4)
  readonly leg: number
  readonly arm: number
  private readonly legA: number
  private readonly legB: number
  private readonly armA: number
  private readonly armB: number
  /** limb stretch for one or two strike frames: right arm, left arm, right leg, left leg (1 = none) */
  readonly stretch = new Float64Array([1, 1, 1, 1])
  /** ankle height at rest */
  readonly ankle: number

  constructor(rest: (name: Bone) => readonly [number, number, number]) {
    BONES.forEach((b, i) => {
      const p = rest(b)
      for (let k = 0; k < 3; k++) {
        this.rest[i * 3 + k] = p[k]!
        this.off[i * 3 + k] = p[k]! - (PARENT[i]! < 0 ? 0 : this.rest[PARENT[i]! * 3 + k]!)
      }
    })
    const d = (a: string, b: string): number => Math.hypot(...[0, 1, 2].map(k => this.rest[BI[a]! * 3 + k]! - this.rest[BI[b]! * 3 + k]!) as [number, number, number])
    this.legA = d('thigh_l', 'calf_l')
    this.legB = d('calf_l', 'foot_l')
    this.armA = d('upperarm_l', 'lowerarm_l')
    this.armB = d('lowerarm_l', 'hand_l')
    this.leg = this.legA + this.legB
    this.arm = this.armA + this.armB
    this.ankle = this.rest[BI['foot_l']! * 3 + 1]!
  }

  /** How much longer the step from the parent to bone i is now. Only elbow to hand and hip to foot stretch. */
  scaleOf(i: number): number {
    const k = STRETCH[i]!
    return k < 0 ? 1 : this.stretch[k]!
  }

  /** Model-space rotation and position of every bone. */
  forward(b: Bones, from = 0): void {
    for (let i = from; i < NB; i++) {
      const p = PARENT[i]!
      if (p < 0) {
        for (let k = 0; k < 4; k++) this.rot[k] = b.q[k]!
        for (let k = 0; k < 3; k++) this.pos[k] = b.hips[k]!
        continue
      }
      qMul(this.rot, i * 4, this.rot, p * 4, b.q, i * 4)
      const e = this.scaleOf(i)
      qRot(V, 0, this.rot, p * 4, this.off[i * 3]! * e, this.off[i * 3 + 1]! * e, this.off[i * 3 + 2]! * e)
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] = this.pos[p * 3 + k]! + V[k]!
    }
  }

  private setWorld(b: Bones, i: number, x: number): void {
    // model rotation Q[x..] of bone i -> local
    const p = PARENT[i]!
    for (let k = 0; k < 4; k++) this.rot[i * 4 + k] = Q[x + k]!
    qInvMul(b.q, i * 4, this.rot, p * 4, Q, x)
    const e = this.scaleOf(i)
    qRot(V, 0, this.rot, p * 4, this.off[i * 3]! * e, this.off[i * 3 + 1]! * e, this.off[i * 3 + 2]! * e)
    for (let k = 0; k < 3; k++) this.pos[i * 3 + k] = this.pos[p * 3 + k]! + V[k]!
  }

  /** Two-bone IK. up, lo: bone indices; the end bone sits at lo's child. pole: where the joint points. */
  private limb(b: Bones, up: number, end: number, tx: number, ty: number, tz: number, px: number, py: number, pz: number, arm: boolean): void {
    const lo = up + 1
    const e = this.scaleOf(end)
    const A = (arm ? this.armA : this.legA) * e, B = (arm ? this.armB : this.legB) * e
    // place the root joint first
    const p = PARENT[up]!
    qRot(V, 0, this.rot, p * 4, this.off[up * 3]!, this.off[up * 3 + 1]!, this.off[up * 3 + 2]!)
    const sx = this.pos[p * 3]! + V[0]!, sy = this.pos[p * 3 + 1]! + V[1]!, sz = this.pos[p * 3 + 2]! + V[2]!
    let dx = tx - sx, dy = ty - sy, dz = tz - sz
    let L = Math.hypot(dx, dy, dz) || 1e-4
    dx /= L
    dy /= L
    dz /= L
    L = Math.min(L, (A + B) * 0.997)
    // a knee and an elbow never fold flat
    L = Math.max(L, Math.sqrt(A * A + B * B + 2 * A * B * Math.cos(arm ? LIMIT.elbow.max : LIMIT.knee.max)))
    const c = (A * A + L * L - B * B) / (2 * A * L)
    const s = Math.sqrt(Math.max(0, 1 - c * c))
    // pole made square to the reach
    const k = px * dx + py * dy + pz * dz
    let ox = px - dx * k, oy = py - dy * k, oz = pz - dz * k
    const ol = Math.hypot(ox, oy, oz) || 1
    ox /= ol
    oy /= ol
    oz /= ol
    // rest frames: arms bend with the elbow back (+z), legs with the knee forward (-z)
    const rp = arm ? 1 : -1
    let ux = 0, uy = 0, uz = 0
    for (let n = 0; ; n++) {
      ux = dx * c + ox * s
      uy = dy * c + oy * s
      uz = dz * c + oz * s
      frame(F0, this.off[lo * 3]!, this.off[lo * 3 + 1]!, this.off[lo * 3 + 2]!, 0, 0, rp)
      frame(F1, ux, uy, uz, ox, oy, oz)
      frameQuat(Q, 0)
      this.setWorld(b, up, 0)
      if (n === 4) break
      // the hand or the foot stays where it is; the joint swings to a side where a shoulder or a hip allows it
      const over = overRoll(this, b.q, up)
      if (Math.abs(over) < 0.02) break
      const co = Math.cos(over), si = -Math.sin(over)
      const tx = ox * co + (dy * oz - dz * oy) * si, ty = oy * co + (dz * ox - dx * oz) * si
      oz = oz * co + (dx * oy - dy * ox) * si
      ox = tx
      oy = ty
    }
    const ex = dx * L - ux * A, ey = dy * L - uy * A, ez = dz * L - uz * A
    // the lower bone turns about the same hinge (h = reach x pole), so a deep bend never flips it
    const hx = dy * oz - dz * oy, hy = dz * ox - dx * oz, hz = dx * oy - dy * ox
    frame(F0, this.off[end * 3]!, this.off[end * 3 + 1]!, this.off[end * 3 + 2]!, 0, 0, rp)
    frame(F1, ex, ey, ez, hy * ez - hz * ey, hz * ex - hx * ez, hx * ey - hy * ex)
    frameQuat(Q, 0)
    this.setWorld(b, lo, 0)
  }

  /** Pose numbers -> bones. */
  solve(a: Params, b: Bones): void {
    const L = this.leg, M = this.arm
    b.hips[0] = this.rest[0]! + a[AT.p]! * L
    b.hips[1] = this.rest[1]! + a[AT.p + 1]! * L
    b.hips[2] = this.rest[2]! - a[AT.p + 2]! * L
    const R = 0, W = 4
    qAngles(Q, R, a[AT.R]!, a[AT.R + 1]!, a[AT.R + 2]!)
    qAngles(Q, 8, a[AT.pr]!, a[AT.pr + 1]!, a[AT.pr + 2]!)
    qMul(Q, W, Q, R, Q, 8)
    for (let k = 0; k < 4; k++) b.q[k] = this.rot[k] = Q[W + k]!
    for (let k = 0; k < 3; k++) this.pos[k] = b.hips[k]!
    const Rx = Q[0]!, Ry = Q[1]!, Rz = Q[2]!, Rw = Q[3]!
    // chest: a third on each spine bone
    qAngles(b.q, 4, a[AT.s]! * 0.3, a[AT.s + 1]! * 0.3, a[AT.s + 2]! * 0.3)
    qAngles(b.q, 8, a[AT.s]! * 0.35, a[AT.s + 1]! * 0.35, a[AT.s + 2]! * 0.35)
    qAngles(b.q, 12, a[AT.s]! * 0.35, a[AT.s + 1]! * 0.35, a[AT.s + 2]! * 0.35)
    this.chainTo(b, 1, 4)
    // head: looks where the body as a whole looks, the neck takes a part
    qAngles(Q, 8, a[AT.h]!, a[AT.h + 1]!, a[AT.h + 2]!)
    Q[12] = Rx
    Q[13] = Ry
    Q[14] = Rz
    Q[15] = Rw
    qMul(Q, 4, Q, 12, Q, 8)
    qNlerp(Q, 8, this.rot, 12, Q, 4, 0.5)
    this.setWorld(b, 4, 8)
    this.setWorld(b, 5, 4)
    // arms
    for (const right of [false, true]) {
      const h = right ? AT.hr : AT.hl, e = right ? AT.er : AT.el, w = right ? AT.wr : AT.wl
      const cl = right ? BI['clavicle_r']! : BI['clavicle_l']!
      const sg = right ? 1 : -1
      const hx = a[h]!, hy = a[h + 1]!, hf = a[h + 2]!
      // the collar bone follows a high or far hand
      const up = Math.max(-0.12, Math.min(0.55, 0.42 * hy)) , fw = Math.max(-0.35, Math.min(0.4, 0.30 * hf - 0.05))
      const z = (sg * up) / 2, y = (sg * fw) / 2
      b.q[cl * 4] = Math.sin(y) * Math.sin(z)
      b.q[cl * 4 + 1] = Math.sin(y) * Math.cos(z)
      b.q[cl * 4 + 2] = Math.cos(y) * Math.sin(z)
      b.q[cl * 4 + 3] = Math.cos(y) * Math.cos(z)
      this.chainTo(b, cl, cl + 1)
      const ua = cl + 1
      qRot(V, 0, this.rot, cl * 4, this.off[ua * 3]!, this.off[ua * 3 + 1]!, this.off[ua * 3 + 2]!)
      const sx = this.pos[cl * 3]! + V[0]!, sy = this.pos[cl * 3 + 1]! + V[1]!, sz = this.pos[cl * 3 + 2]! + V[2]!
      const st = this.stretch[right ? 0 : 1]! // a stretched arm reaches further
      qRot(V, 3, Q, 12, hx * M * st, hy * M * st, -hf * M * st)
      qRot(V, 6, Q, 12, a[e]!, a[e + 1]!, -a[e + 2]!)
      this.limb(b, ua, cl + 3, sx + V[3]!, sy + V[4]!, sz + V[5]!, V[6]!, V[7]!, V[8]!, true)
      // wrist: half of the twist is in the forearm
      const tw = a[w]! / 2, bend = a[w + 1]!
      twistX(b.q, (cl + 2) * 4, tw * 0.6)
      this.chainTo(b, cl + 2, cl + 3)
      const hd = (cl + 3) * 4
      const c1 = Math.cos((bend * sg) / 2), s1 = Math.sin((bend * sg) / 2)
      b.q[hd] = 0
      b.q[hd + 1] = 0
      b.q[hd + 2] = s1
      b.q[hd + 3] = c1
      twistX(b.q, hd, tw * 1.4)
      this.chainTo(b, cl + 3, cl + 4)
      this.fingers(b, right, a[AT.g + (right ? 0 : 1)]!)
    }
    // legs
    for (const right of [false, true]) {
      const f = right ? AT.fr : AT.fl, t = right ? AT.tr : AT.tl
      const th = right ? BI['thigh_r']! : BI['thigh_l']!
      const air = a[right ? AT.ar : AT.al]!
      const fx = a[f]! * L, fy = a[f + 1]! * L, ff = a[f + 2]! * L
      // standing: over the ground. following: the same place seen from the hips
      qRot(V, 3, Q, 12, fx, this.ankle + fy - this.rest[1]!, -ff - this.rest[2]!)
      const gx = fx, gy = this.ankle + fy, gz = -ff
      const tx = gx + (this.pos[0]! + V[3]! - gx) * air, ty = gy + (this.pos[1]! + V[4]! - gy) * air, tz = gz + (this.pos[2]! + V[5]! - gz) * air
      // knees point the way the foot points
      const yaw = a[t + 1]!, side = a[right ? AT.kr : AT.kl]! * (right ? 1 : -1)
      const kx = -Math.sin(yaw) + side, kz = -Math.cos(yaw)
      const e = this.stretch[right ? 2 : 3]!
      qRot(V, 6, Q, 12, kx, 0, kz)
      const hipX = this.pos[0]!, hipY = this.pos[1]!, hipZ = this.pos[2]!
      this.limb(b, th, th + 2, hipX + (tx - hipX) * e, hipY + (ty - hipY) * e, hipZ + (tz - hipZ) * e, kx + (V[6]! - kx) * air, V[7]! * air + 0.15, kz + (V[8]! - kz) * air, false)
      this.sole(b, th, a[t]!, yaw, air)
    }
  }

  /** Foot and toes. toe > 0 points the toe down; on the ground the toes stay flat. */
  private sole(b: Bones, th: number, toe: number, yaw: number, air: number): void {
    qAngles(Q, 4, toe, yaw, 0)
    if (air > 0) {
      qMul(Q, 8, Q, 12, Q, 4)
      qNlerp(Q, 4, Q, 4, Q, 8, air)
    }
    this.setWorld(b, th + 2, 4)
    const bend = Math.max(-0.9, Math.min(0.2, -toe)) * (1 - air) - 0.25 * air * Math.max(0, toe)
    qAngles(b.q, (th + 3) * 4, bend, 0, 0)
    this.chainTo(b, th + 3, th + 4)
  }

  private chainTo(b: Bones, from: number, to: number): void {
    for (let i = from; i < to; i++) {
      const p = PARENT[i]!
      qMul(this.rot, i * 4, this.rot, p * 4, b.q, i * 4)
      const e = this.scaleOf(i)
      qRot(V, 0, this.rot, p * 4, this.off[i * 3]! * e, this.off[i * 3 + 1]! * e, this.off[i * 3 + 2]! * e)
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] = this.pos[p * 3 + k]! + V[k]!
    }
  }

  /** g: 1 fist, 0 relaxed, -1 flat open hand with spread fingers. */
  fingers(b: Bones, right: boolean, g: number): void {
    const s = right ? 'r' : 'l', sg = right ? 1 : -1
    const fist = Math.max(0, g), open = Math.max(0, -g)
    const names = ['index', 'middle', 'ring', 'pinky']
    for (let f = 0; f < 4; f++) {
      const spread = (1.5 - f) * (0.05 + 0.13 * open) * (1 - fist)
      for (let k = 1; k <= 3; k++) {
        const relaxed = 0.28 + 0.06 * f
        const c = relaxed * (1 - fist) * (1 - open) - 0.06 * open + fist * (k === 1 ? 1.48 : k === 2 ? 1.75 : 1.15)
        const i = BI[`${names[f]}_0${k}_${s}`]! * 4
        const z = (-sg * c) / 2, y = k === 1 ? (sg * spread) / 2 : 0
        b.q[i] = Math.sin(y) * Math.sin(z)
        b.q[i + 1] = Math.sin(y) * Math.cos(z)
        b.q[i + 2] = Math.cos(y) * Math.sin(z)
        b.q[i + 3] = Math.cos(y) * Math.cos(z)
      }
    }
    // the thumb lies across the closed fingers (rotations solved on the hand model, right hand; the left is mirrored)
    for (let k = 0; k < 3; k++) {
      const i = BI[`thumb_0${k + 1}_${s}`]! * 4
      const t = THUMB[k]!
      const y = k === 0 ? sg * 0.12 * open : 0
      b.q[i] = 0
      b.q[i + 1] = Math.sin(y)
      b.q[i + 2] = 0
      b.q[i + 3] = Math.cos(y)
      V[0] = t[0]!
      V[1] = t[1]! * sg
      V[2] = t[2]! * sg
      V[3] = t[3]!
      if (fist > 0) qNlerp(b.q, i, b.q, i, V, 0, fist)
    }
  }

  /**
   * Keeps a clip's feet honest: hips drop by `sink`, no sole goes below the ground, and each foot keeps its own turn.
   * Needs forward() first. ground: height of the floor under each foot in the model (0 = flat).
   */
  plant(b: Bones, sink: number, groundL: number, groundR: number): void {
    const f = [BI['foot_l']!, BI['foot_r']!]
    const T: number[] = []
    for (let s = 0; s < 2; s++) {
      const i = f[s]!
      const g = s === 0 ? groundL : groundR
      // lowest point of the sole: heel or ball
      qRot(V, 0, this.rot, i * 4, 0, -this.ankle, 0.04)
      const heel = this.pos[i * 3 + 1]! + V[1]!
      qRot(V, 0, this.rot, i * 4, 0, -this.ankle, this.off[(i + 1) * 3 + 2]!)
      const toe = this.pos[i * 3 + 1]! + V[1]!
      const low = Math.min(heel, toe) - g
      T.push(this.pos[i * 3]!, this.pos[i * 3 + 1]! + Math.max(0, -low), this.pos[i * 3 + 2]!)
    }
    if (sink === 0 && T[1] === this.pos[f[0]! * 3 + 1] && T[4] === this.pos[f[1]! * 3 + 1]) return
    b.hips[1]! -= sink
    this.pos[1] = b.hips[1]!
    for (let s = 0; s < 2; s++) {
      const i = f[s]!, th = i - 2
      const keep = [this.rot[i * 4]!, this.rot[i * 4 + 1]!, this.rot[i * 4 + 2]!, this.rot[i * 4 + 3]!]
      // knee direction from the pose itself
      const kx = this.pos[(th + 1) * 3]! - (this.pos[th * 3]! + this.pos[i * 3]!) / 2, kz = this.pos[(th + 1) * 3 + 2]! - (this.pos[th * 3 + 2]! + this.pos[i * 3 + 2]!) / 2
      this.limb(b, th, i, T[s * 3]!, T[s * 3 + 1]!, T[s * 3 + 2]!, kx, 0.02, kz - 0.03, false)
      for (let k = 0; k < 4; k++) Q[k] = keep[k]!
      this.setWorld(b, i, 0)
      this.chainTo(b, i + 1, i + 2)
    }
  }
}
/** q = q * rotation about the bone's own x (arms lie along x). */
function twistX(q: Arr, i: number, half: number): void {
  const s = Math.sin(half), c = Math.cos(half)
  const x = q[i]!, y = q[i + 1]!, z = q[i + 2]!, w = q[i + 3]!
  q[i] = w * s + x * c
  q[i + 1] = y * c + z * s
  q[i + 2] = z * c - y * s
  q[i + 3] = w * c - x * s
}
