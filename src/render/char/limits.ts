// What a joint of a human body can do. Everything that moves the bones (key poses, blends, springs, blows, the ragdoll) ends here:
// knees and elbows are hinges that never bend to the wrong side and never fold flat, hips and shoulders stay in their sockets,
// the spine and the neck do not turn too far. No three.js: the same flat arrays as actor-rig.ts.
import { BI, qInvMul, qMul, type Arr, type Body, type Bones } from './actor-rig'

/** radians. bend: 0 = straight. twist, roll: about the long axis of the bone. roll 0: the knee looks ahead, the elbow back */
export const LIMIT = {
  /** roll: [turned in, turned out] */
  knee: { max: 2.44, twist: 0.3, roll: [-0.8, 1.6] },
  elbow: { max: 2.5, twist: 1.1, roll: [-1.9, 2.0] },
  hip: { back: 0.9, front: 2.5, out: 1.45, in: 0.75 },
  shoulder: { back: 0.8, in: 0.8 },
} as const

type Limb = { up: number; lo: number; end: number; arm: boolean; s: number; /** rest direction of the upper, the lower bone, and the hinge */ u: number[]; v: number[]; h: number[]; o: number[]; f0: number }
const cross = (a: Arr, b: Arr): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
const dot = (a: Arr, b: Arr): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
const unit = (a: number[]): number[] => {
  const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1
  return [a[0]! / l, a[1]! / l, a[2]! / l]
}
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x))

const books = new WeakMap<Body, Limb[]>()
function limbs(b: Body): Limb[] {
  let l = books.get(b)
  if (!l) {
    l = (['upperarm_r', 'upperarm_l', 'thigh_r', 'thigh_l'] as const).map(name => {
      const up = BI[name]!, arm = name[0] === 'u'
      const u = unit([...b.off.subarray((up + 1) * 3, (up + 1) * 3 + 3)]), v = unit([...b.off.subarray((up + 2) * 3, (up + 2) * 3 + 3)])
      const h = unit(cross(u, [0, 0, arm ? 1 : -1]))
      return { up, lo: up + 1, end: up + 2, arm, s: name.endsWith('_r') ? 1 : -1, u, v, h, o: cross(h, u), f0: Math.atan2(-dot(cross(u, v), h), dot(u, v)) }
    })
    books.set(b, l)
  }
  return l
}

const D = new Float64Array(3), E = new Float64Array(3)
const A = new Float64Array(4), B = new Float64Array(4), C = new Float64Array(4)
function turn(o: Float64Array, q: Arr, i: number, v: Arr): void {
  const x = q[i]!, y = q[i + 1]!, z = q[i + 2]!, w = q[i + 3]!
  const tx = 2 * (y * v[2]! - z * v[1]!), ty = 2 * (z * v[0]! - x * v[2]!), tz = 2 * (x * v[1]! - y * v[0]!)
  const a = v[0]! + w * tx + y * tz - z * ty, b = v[1]! + w * ty + z * tx - x * tz, c = v[2]! + w * tz + x * ty - y * tx
  o[0] = a
  o[1] = b
  o[2] = c
}
function axis(o: Float64Array, v: Arr, a: number): void {
  const s = Math.sin(a / 2)
  o[0] = v[0]! * s
  o[1] = v[1]! * s
  o[2] = v[2]! * s
  o[3] = Math.cos(a / 2)
}
/** shortest turn from a to b */
function arc(o: Float64Array, a: Arr, b: Arr): void {
  const w = 1 + dot(a, b)
  if (w < 1e-6) return axis(o, unit(Math.abs(a[0]!) < 0.8 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])), Math.PI)
  const c = cross(a, b), l = 1 / Math.hypot(c[0]!, c[1]!, c[2]!, w)
  o[0] = c[0]! * l
  o[1] = c[1]! * l
  o[2] = c[2]! * l
  o[3] = w * l
}
/** twist of q about its own rest axis v, with `base` as the turn without twist */
function twistOf(base: Float64Array, q: Arr, i: number, v: Arr): number {
  qInvMul(C, 0, base, 0, q, i)
  return 2 * Math.atan2(C[0]! * v[0]! + C[1]! * v[1]! + C[2]! * v[2]!, C[3]!)
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

export type Joint = { bend: number; side: number; twist: number; front: number; out: number; back: number; roll: number }
/** what `look` finds: directions of both bones in the frame of the parent, bend, roll of the hinge */
const S = { bend: 0, roll: 0, side: 0, twist: 0, wrong: false }
const U = new Float64Array(3), W = new Float64Array(3), H = new Float64Array(3)

/** Reads limb m. The roll comes from the plane of the two bones, so it says where the joint really points, however the skin turns. */
function look(m: Limb, q: Arr): void {
  const i = m.up * 4, j = m.lo * 4
  turn(D, q, j, m.v)
  S.side = Math.asin(clamp(dot(D, m.h), -1, 1))
  S.wrong = Math.atan2(-dot(D, m.o), dot(D, m.u)) < -0.02
  turn(U, q, i, m.u)
  turn(W, q, i, D)
  S.bend = Math.acos(clamp(dot(U, W), -1, 1))
  arc(A, m.u, U)
  // the hinge as the bone has it
  const own = wrap(twistOf(A, q, i, m.u))
  // the hinge that the plane needs: normal n = lower x upper
  turn(H, A, 0, m.h)
  turn(E, A, 0, m.o)
  const n = cross(W, U), l = Math.hypot(n[0]!, n[1]!, n[2]!)
  // o, h, u: roll turns h towards u x h
  const uh = cross(U, H)
  const need = l > 1e-6 ? Math.atan2(dot(n, uh), dot(n, H)) : own
  const k = clamp((l - 0.05) / 0.3, 0, 1) // nearly straight: the plane says nothing, the bone keeps its roll
  S.roll = wrap(own + wrap(need - own) * k * k * (3 - 2 * k))
  // twist of the lower bone about itself, against a plain bend
  base(m, S.bend)
  const c = Math.cos(S.roll / 2), s = Math.sin(S.roll / 2)
  B[0] = m.u[0]! * s
  B[1] = m.u[1]! * s
  B[2] = m.u[2]! * s
  B[3] = c
  qMul(F, 0, A2(m), 0, B, 0) // the new upper bone
  qMul(G, 0, q, i, q, j) // the lower bone in the frame of the parent
  qInvMul(G, 0, F, 0, G, 0)
  S.twist = wrap(twistOf(A, G, 0, m.v))
}
const F = new Float64Array(4), G = new Float64Array(4), P = new Float64Array(4)
function A2(m: Limb): Float64Array {
  arc(P, m.u, U)
  return P
}

/** The angles of one limb as they are (tests). 0 right arm, 1 left arm, 2 right leg, 3 left leg. */
export function readJoint(body: Body, b: Bones, k: number): Joint {
  const m = limbs(body)[k]!
  look(m, b.q)
  return { bend: S.wrong ? -S.bend : S.bend, side: S.side, twist: S.twist, front: Math.atan2(-U[2]!, -U[1]!), out: Math.asin(clamp(U[0]! * m.s, -1, 1)), back: Math.asin(clamp(U[2]!, -1, 1)), roll: S.roll * m.s }
}

/** The turn of the lower bone for a bend without twist -> A. */
function base(m: Limb, bend: number): void {
  axis(A, m.h, -(bend - m.f0))
}

/** The nearest roll that a body can do: past the dead middle on the other side it stops at the other limit. */
function legal(r: number, [a, b]: readonly [number, number], last = 9): number {
  if (r >= a && r <= b) return r
  if (last < 9) return last - a < b - last ? a : b // it stays at the side where it was
  return Math.abs(wrap(r - a)) < Math.abs(wrap(r - b)) ? a : b
}

/** How far the hinge of an upper bone (index `up`, no bend needed) is turned out of its range, about the bone; 0 = fine. For the IK. */
export function overRoll(body: Body, q: Arr, up: number): number {
  const m = limbs(body).find(l => l.up === up)!
  turn(U, q, up * 4, m.u)
  arc(A, m.u, U)
  const r = wrap(twistOf(A, q, up * 4, m.u)) * m.s
  return wrap(r - legal(r, (m.arm ? LIMIT.elbow : LIMIT.knee).roll)) * m.s
}

/** rolls: memory of the last frame, one number for each limb (9 = none).
 * Local rotations of `b`, changed in place. A joint that would break stops at its limit; bent to the wrong side it comes out straight. */
export function limitJoints(body: Body, b: Bones, rolls?: Float64Array): void {
  const all = limbs(body)
  for (let n = 0; n < 4; n++) {
    const m = all[n]!
    look(m, b.q)
    let { bend } = S
    const { twist } = S
    const L = m.arm ? LIMIT.elbow : LIMIT.knee
    const side = legal(S.roll * m.s, L.roll, rolls ? rolls[n]! : 9)
    if (rolls) rolls[n] = side
    const roll = side * m.s, over = Math.abs(wrap(S.roll - roll))
    // turned a little too far: the joint stops there. Turned to the wrong side: straight
    if (over > 0) bend *= Math.cos((over * Math.PI) / (Math.PI * 2 - L.roll[1] + L.roll[0]))
    bend = clamp(bend, 0, L.max)
    if (m.arm) {
      const Z = LIMIT.shoulder
      if (U[2]! > Math.sin(Z.back)) put(2, Math.sin(Z.back))
      if (U[0]! * m.s < -Math.sin(Z.in)) put(0, -Math.sin(Z.in) * m.s)
    } else {
      const Z = LIMIT.hip
      const out = Math.asin(clamp(U[0]! * m.s, -1, 1)), o = clamp(out, -Z.in, Z.out)
      const front = Math.atan2(-U[2]!, -U[1]!), near = Math.min(1, Math.cos(out) / 0.35) // a leg straight to the side has no front
      const f = front + ((front < -2.2 ? Z.front : clamp(front, -Z.back, Z.front)) - front) * near
      if (f !== front || o !== out) {
        U[0] = Math.sin(o) * m.s
        U[1] = -Math.cos(f) * Math.cos(o)
        U[2] = -Math.sin(f) * Math.cos(o)
      }
    }
    axis(B, m.u, roll)
    qMul(b.q, m.up * 4, A2(m), 0, B, 0)
    base(m, bend)
    axis(B, m.v, clamp(twist, -L.twist, L.twist))
    qMul(b.q, m.lo * 4, A, 0, B, 0)
  }
}
/** Holds one part of the direction U, the rest keeps its proportion. */
function put(k: number, v: number): void {
  const a = (k + 1) % 3, c = (k + 2) % 3
  const l = Math.sqrt(1 - v * v) / (Math.hypot(U[a]!, U[c]!) || 1)
  U[a]! *= l
  U[c]! *= l
  U[k] = v
}
