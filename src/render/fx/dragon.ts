// Element dragons. One modelled dragon (head, jaw, horns, mane, whiskers, legs, tail) is bent along the path
// that the sim keeps in world.dragons. The bend runs on the CPU, so all dragons share one buffer per material:
// solid (fire, earth) and see-through (water, air). Nothing is made during play.
// The dragon grows with the form of its owner (Dragon.lv): 1 larger antlers, 2 wings, 3 a crown of spikes and blades on the tail,
// 4 a second pair of wings, gold light and a halo. All parts are in the model; a part above the level is folded to a point.
import * as THREE from 'three/webgpu'
import { BREATH, DM, DRAGON_DIVE, DRAGON_RISE, GROW, type Dragon } from '../../sim/abilities/dragon'
import type { World } from '../../sim/world'
import type { Vfx } from '../vfx'
import type { Attacks } from './attacks'
import { MODE } from './cards'
import { at4, nz, toCam, toCamLen, tsl, uSun, uTime, type Nd } from './gpu'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, BY_ELEM, DIRT, FIRE, HIT, ICE, STORM, WATER, type Pal } from './palette'

const { abs, Discard, dot, Fn, float, floor, fract, If, length, max, mix, normalize, positionWorld, pow, saturate, screenCoordinate, select, sin, smoothstep, step, vec2, vec3, vec4 } = tsl
const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u

const CAP = 8
const RINGS = 76
const SIDES = 14
const LENGTH = 17
const STRIDE = 16
const HEAD = 1.3
/** surface kinds, read by the shader */
const PART = { BODY: 0, MANE: 1, HORN: 2, EYE: 3, MOUTH: 4, HEAD: 5 } as const

// --- the model, in body space ---------------------------------------------------------------------
type Model = {
  n: number
  /** metres from the head, and a share of the body length */
  m: Float32Array; f: Float32Array
  o: Float32Array // offset: right, up, forward
  nrm: Float32Array
  part: Float32Array
  /** around the body 0..1, or 0 root .. 1 tip on manes */
  a: Float32Array
  /** 0 fixed, 1 jaw, 2..5 legs, 6 whisker, 7 waving mane, 8 body ring */
  move: Uint8Array
  /** the first level that has this part */
  lvl: Uint8Array
  idx: number[]
}

function buildModel(): Model {
  const m: number[] = [], f: number[] = [], o: number[] = [], nrm: number[] = [], part: number[] = [], a: number[] = [], move: number[] = [], lvl: number[] = [], idx: number[] = []
  let from = 0
  const add = (pos: number[], tri: number[], p: number, mv: number, mm: (k: number) => number, ff: (k: number) => number, aa: (k: number) => number): void => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(tri)
    g.computeVertexNormals()
    const N = g.getAttribute('normal'), base = part.length
    for (let k = 0; k < pos.length / 3; k++) {
      o.push(pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]!)
      nrm.push(N.getX(k), N.getY(k), N.getZ(k))
      part.push(p)
      move.push(mv)
      lvl.push(from)
      m.push(mm(k))
      f.push(ff(k))
      a.push(aa(k))
    }
    for (const t of tri) idx.push(base + t)
  }
  const zero = (): number => 0

  // body rings: the offset holds only the direction, the radius comes from the profile at run time
  {
    const pos: number[] = [], tri: number[] = []
    const W = SIDES + 1
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < W; i++) {
      const t = (i / SIDES) * 6.28318
      pos.push(Math.sin(t), -Math.cos(t), 0)
      if (j < RINGS - 1 && i < SIDES) {
        const q = j * W + i
        tri.push(q, q + 1, q + W, q + 1, q + W + 1, q + W)
      }
    }
    const base = part.length
    for (let k = 0; k < pos.length / 3; k++) {
      o.push(pos[k * 3]!, pos[k * 3 + 1]!, 0)
      nrm.push(pos[k * 3]!, pos[k * 3 + 1]!, 0)
      part.push(PART.BODY)
      move.push(8)
      lvl.push(0)
      m.push(0)
      f.push(Math.floor(k / W) / (RINGS - 1))
      a.push((k % W) / SIDES)
    }
    for (const t of tri) idx.push(base + t)
  }
  /** Tube through sections along z: half width, top, bottom. */
  const loft = (sec: number[][], p: number, mv: number, sides = 14, box = 0.72): void => {
    const pos: number[] = [], tri: number[] = [], ar: number[] = []
    for (const [z, w, t, b] of sec as [number, number, number, number][]) for (let i = 0; i <= sides; i++) {
      const q = (i / sides) * 6.28318, c = -Math.cos(q), s = Math.sin(q)
      const cy = (t + b) / 2, hy = (t - b) / 2
      pos.push(Math.sign(s) * Math.abs(s) ** box * w * HEAD, (cy + Math.sign(c) * Math.abs(c) ** box * hy) * HEAD, z * HEAD)
      ar.push(i / sides)
    }
    for (let j = 0; j < sec.length - 1; j++) for (let i = 0; i < sides; i++) {
      const q = j * (sides + 1) + i, n = q + sides + 1
      tri.push(q, q + 1, n, q + 1, n + 1, n)
    }
    add(pos, tri, p, mv, zero, zero, k => ar[k]!)
  }
  /** A flat pointed blade: root, a wide middle and a tip. */
  const blade = (mm: number, ff: number, root: number[], dir: number[], len: number, wide: number, thick: number, across: number[], p: number, mv: number): void => {
    const pos: number[] = []
    const cr = [dir[1]! * across[2]! - dir[2]! * across[1]!, dir[2]! * across[0]! - dir[0]! * across[2]!, dir[0]! * across[1]! - dir[1]! * across[0]!]
    for (const [u, w] of [[0, 0.62], [0.4, 1], [0.74, 0.55]] as const) for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const)
      for (let c = 0; c < 3; c++) pos.push(root[c]! + dir[c]! * len * u + across[c]! * x * wide * w + cr[c]! * y * thick * w)
    for (let c = 0; c < 3; c++) pos.push(root[c]! + dir[c]! * len)
    const tri: number[] = []
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      const q = j * 4 + i, r = j * 4 + ((i + 1) % 4)
      if (j === 2) tri.push(q, r, 12)
      else tri.push(q, r, q + 4, r, r + 4, q + 4)
    }
    add(pos, tri, p, mv, () => mm, () => ff, k => (k === 12 ? 1 : [0, 0.4, 0.74][Math.floor(k / 4)]!))
  }
  const tube = (path: (u: number) => [number, number, number], rad: (u: number) => number, p: number, mv: number, segs: number, mm: (u: number) => number = () => 0, ff = 0): void => {
    const pos: number[] = [], tri: number[] = [], us: number[] = []
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3()
    for (let j = 0; j <= segs; j++) {
      const u = j / segs, c = path(u), n = path(Math.min(1, u + 0.02)), q = path(Math.max(0, u - 0.02))
      T.set(n[0] - q[0], n[1] - q[1], n[2] - q[2]).normalize()
      A.set(0.31, 0.9, 0.2).cross(T).normalize()
      B.crossVectors(T, A)
      for (let i = 0; i < 6; i++) {
        const an = (i / 6) * 6.28318, r = rad(u)
        pos.push(c[0] + (A.x * Math.cos(an) + B.x * Math.sin(an)) * r, c[1] + (A.y * Math.cos(an) + B.y * Math.sin(an)) * r, c[2] + (A.z * Math.cos(an) + B.z * Math.sin(an)) * r)
        us.push(u)
      }
      if (j < segs) for (let i = 0; i < 6; i++) {
        const a0 = j * 6 + i, b0 = j * 6 + ((i + 1) % 6)
        tri.push(a0, b0, a0 + 6, b0, b0 + 6, a0 + 6)
      }
    }
    add(pos, tri, p, mv, k => mm(us[k]!), () => ff, k => us[k]!)
  }
  const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, p: number, mv = 0): void => {
    const g = new THREE.SphereGeometry(1, 10, 7), P = g.getAttribute('position')
    const pos: number[] = []
    for (let k = 0; k < P.count; k++) pos.push((x + P.getX(k) * rx) * HEAD, (y + P.getY(k) * ry) * HEAD, (z + P.getZ(k) * rz) * HEAD)
    add(pos, [...(g.index!.array as Uint16Array)], p, mv, zero, zero, zero)
  }
  const H = (v: number[]): number[] => v.map(c => c * HEAD)

  // head: long skull, step down to the snout, flared nose
  loft([[-0.62, 0.36, 0.34, -0.36], [-0.3, 0.46, 0.44, -0.4], [0.02, 0.54, 0.54, -0.24], [0.3, 0.55, 0.6, -0.12], [0.48, 0.47, 0.52, -0.1], [0.62, 0.36, 0.34, -0.1], [0.9, 0.33, 0.27, -0.11], [1.15, 0.37, 0.31, -0.1], [1.32, 0.33, 0.27, -0.06], [1.42, 0.2, 0.18, 0.0], [1.44, 0.02, 0.08, 0.06]], PART.HEAD, 0)
  // lower jaw, hinge at the back
  loft([[-0.2, 0.4, -0.2, -0.44], [0.15, 0.42, -0.15, -0.42], [0.6, 0.3, -0.13, -0.34], [1.0, 0.27, -0.12, -0.3], [1.2, 0.2, -0.1, -0.25], [1.28, 0.02, -0.12, -0.18]], PART.HEAD, 1)
  // inside of the mouth and tongue
  loft([[-0.1, 0.36, -0.02, -0.2], [0.5, 0.3, -0.03, -0.19], [1.0, 0.24, -0.04, -0.14], [1.16, 0.02, -0.07, -0.09]], PART.MOUTH, 1, 8)
  tube(u => [Math.sin(u * 5) * 0.05, (-0.1 + Math.sin(u * 3.1) * 0.12) * HEAD, (0.2 + u * 1.25) * HEAD], u => 0.1 * (1 - u * 0.85), PART.MOUTH, 1, 6)
  for (const s of [-1, 1]) {
    ball(s * 0.45, 0.34, 0.36, 0.115, 0.1, 0.17, PART.EYE)
    ball(s * 0.2, 0.31, 1.24, 0.12, 0.09, 0.14, PART.HEAD)
    // heavy brow over the eye: an angry look
    blade(0, 0, H([s * 0.5, 0.44, 0.62]), nrm3([-s * 0.05, 0.42, -1]), 0.85 * HEAD, 0.13, 0.09, [1, 0, 0], PART.HORN, 0)
    // cheek spikes
    for (let k = 0; k < 4; k++) blade(0, 0, H([s * 0.48, 0.12 - k * 0.15, 0.02 - k * 0.07]), nrm3([s * 0.75, 0.25 - k * 0.3, -1]), (0.75 - k * 0.09) * HEAD, 0.13, 0.05, [0, 1, 0], PART.MANE, 7)
    // teeth
    for (let k = 0; k < 7; k++) {
      const big = k === 6 || k === 3, z = 0.42 + k * 0.125, w = k === 6 ? 0.3 : 0.31
      blade(0, 0, H([s * w, -0.07, z]), [0, -1, 0], (big ? 0.3 : 0.15) * HEAD, 0.05, 0.045, [0, 0, 1], PART.HORN, 0)
      if (k < 6) blade(0, 0, H([s * (w - 0.06), -0.16, z - 0.05]), [0, 1, 0], (k === 5 ? 0.27 : 0.12) * HEAD, 0.045, 0.04, [0, 0, 1], PART.HORN, 1)
    }
    // antlers with two branches
    const horn = (u: number): [number, number, number] => [s * (0.26 + u * 0.42 + Math.sin(u * 3) * 0.1) * HEAD, (0.5 + u * 0.85 - u * u * 0.18) * HEAD, (0.05 - u * 1.45) * HEAD]
    tube(horn, u => 0.115 * (1 - u) ** 0.8 + 0.012, PART.HORN, 0, 9)
    for (const [at, up, len] of [[0.35, 0.9, 0.55], [0.62, 0.7, 0.42]] as const) {
      const c = horn(at)
      tube(u => [c[0] + s * u * len * 0.55, c[1] + u * len * up, c[2] - u * len * 0.25 + u * u * 0.12], u => 0.065 * (1 - u) + 0.008, PART.HORN, 0, 4)
    }
    // whiskers: thin, long, they swim behind the snout
    tube(u => [s * (0.36 + Math.sin(u * 1.9) * 1.15), 0.18 + u * 0.35, u < 0.3 ? (1.15 - u * 3.83) * HEAD : 0], u => 0.05 * (1 - u) ** 0.7 + 0.008, PART.MANE, 6, 22, u => (u < 0.3 ? 0 : (u - 0.3) * 5.6))
    // chin beard
    for (let k = 0; k < 2; k++) blade(0, 0, H([s * (0.06 + k * 0.1), -0.27, 0.95 - k * 0.22]), nrm3([s * 0.12, -0.8, -0.75]), 0.62 * HEAD, 0.09, 0.04, [0, 0, 1], PART.MANE, 1)
  }
  // mane: three collars around the neck, longest on top
  for (let c = 0; c < 4; c++) for (let k = 0; k < 11; k++) {
    const t = -2.35 + (k / 10) * 4.7, x = Math.sin(t), y = Math.cos(t), r = 0.5 + c * 0.02
    blade(0.05 + c * 0.42 + (k % 2) * 0.14, 0, [x * r, y * r + 0.04, 0], nrm3([x * 0.62, y * 0.62 + 0.1, -1]), (0.8 + Math.max(0, y) * 0.55) * (1 - c * 0.1), 0.17, 0.05, [y, -x, 0], PART.MANE, 7)
  }
  // back fins, big at the shoulders, small at the tail
  for (let k = 0; k < 34; k++) {
    const u = 0.1 + (k / 33) * 0.84, s = 0.35 + Math.sin(Math.min(1, u * 1.5) * 3.14) * 0.55
    blade(0, u, [0, profile(u) * 1.02 - 0.06, 0], nrm3([0, 0.82, -1]), 0.55 + s * 0.6, 0.2 + s * 0.1, 0.045, [0, 0.77, 0.64], PART.MANE, 7)
  }
  // tail plume
  for (let k = 0; k < 9; k++) {
    const t = (k / 9) * 6.283
    blade(0, 0.975, [0, 0, 0], nrm3([Math.sin(t) * 0.42, Math.cos(t) * 0.42, -1]), 1.5 + (k % 3) * 0.35, 0.2, 0.05, [Math.cos(t), -Math.sin(t), 0], PART.MANE, 7)
  }
  // four legs: thigh, shin, four claws; folded back like a swimmer
  ;[[0.2, -1], [0.2, 1], [0.56, -1], [0.56, 1]].forEach(([u, s], i) => {
    const r = profile(u!) * 0.72, x0 = s! * r, mv = 2 + i
    const hip = [x0, -r * 0.45, 0], knee = [x0 + s! * 0.42, -r * 0.45 - 0.5, -0.32], foot = [x0 + s! * 0.5, -r * 0.45 - 0.88, 0.22]
    const line = (p: number[], q: number[]) => (w: number): [number, number, number] => [lerp(p[0]!, q[0]!, w), lerp(p[1]!, q[1]!, w), lerp(p[2]!, q[2]!, w)]
    tube(line(hip, knee), w => 0.27 - w * 0.11, PART.HEAD, mv, 4, zero, u!)
    tube(line(knee, foot), w => 0.16 - w * 0.05, PART.HEAD, mv, 4, zero, u!)
    blade(0, u!, knee, nrm3([s! * 0.4, 0.35, -1]), 0.55, 0.12, 0.04, [0, 1, 0], PART.MANE, mv)
    for (let k = 0; k < 4; k++) blade(0, u!, foot, nrm3([(k - 1) * 0.5 * (k === 3 ? 0 : 1), -0.55, k === 3 ? -1 : 1]), 0.4, 0.075, 0.07, [1, 0, 0], PART.HORN, mv)
  })
  // --- what the forms add
  from = 1
  for (const s of [-1, 1]) {
    // the antlers grow: a long outer branch with points
    const long = (u: number): [number, number, number] => [s * (0.3 + u * 0.95 + Math.sin(u * 3) * 0.16) * HEAD, (0.52 + u * 0.95 - u * u * 0.3) * HEAD, (0.12 - u * 1.9) * HEAD]
    tube(long, u => 0.1 * (1 - u) ** 0.7 + 0.012, PART.HORN, 0, 9)
    for (const at of [0.3, 0.52, 0.74]) {
      const c = long(at)
      tube(u => [c[0] + s * u * 0.32, c[1] + u * (0.62 - at * 0.3), c[2] + u * 0.1], u => 0.055 * (1 - u) + 0.008, PART.HORN, 0, 3)
    }
    for (let k = 0; k < 3; k++) blade(0.5 + k * 0.5, 0, [s * 0.42, 0.3, 0], nrm3([s * 0.9, 0.55, -1]), 0.75, 0.14, 0.05, [0, 1, 0], PART.MANE, 7)
  }
  // wings: an arm, four long fingers and the skin between them. The skin is a mane part: fire, water or wind at the rim
  const wing = (u: number, k: number, mv: number): void => {
    for (const s of [-1, 1]) {
      const V = (x: number, y: number, z: number): [number, number, number] => [s * (0.35 + x * k), 0.3 + y * k, z * k]
      const sh = V(0, 0, 0), el = V(1.25, 0.5, 0.55), wr = V(2.5, 0.62, 1.0)
      const tips = [V(5.6, 0.4, 0.1), V(5.0, 0.2, -1.7), V(3.7, 0.05, -2.9), V(2.1, 0, -3.2), V(0.5, 0, -2.6)]
      const go = (p: number[], q: number[], sag: number) => (w: number): [number, number, number] => [lerp(p[0]!, q[0]!, w), lerp(p[1]!, q[1]!, w) + Math.sin(w * 3.14) * sag, lerp(p[2]!, q[2]!, w)]
      tube(go(sh, el, 0.05), w => (0.2 - w * 0.06) * k, PART.HORN, mv, 3, zero, u)
      tube(go(el, wr, 0.05), w => (0.14 - w * 0.04) * k, PART.HORN, mv, 3, zero, u)
      blade(0, u, wr, nrm3([s * 0.5, 0.5, 1]), 0.6 * k, 0.08, 0.07, [1, 0, 0], PART.HORN, mv)
      const root = [wr, wr, wr, el, sh]
      tips.forEach((q, i) => tube(go(root[i]!, q, 0.12 * k), w => (0.085 * (1 - w) + 0.012) * k, PART.HORN, mv, 5, zero, u))
      for (let i = 0; i < 4; i++) {
        const pos: number[] = [], tri: number[] = [], tp: number[] = [], NU = 5, NV = 4
        for (let a0 = 0; a0 <= NU; a0++) for (let b0 = 0; b0 <= NV; b0++) {
          const w = a0 / NU, c = b0 / NV
          // the rim between two fingers hangs in
          const e = w * (1 - 0.2 * Math.sin(c * 3.1416) * w)
          const A = go(root[i]!, tips[i]!, 0.12 * k)(e), B = go(root[i + 1]!, tips[i + 1]!, 0.12 * k)(e)
          pos.push(lerp(A[0], B[0], c), lerp(A[1], B[1], c) - Math.sin(c * 3.1416) * w * 0.12 * k, lerp(A[2], B[2], c))
          tp.push(0.1 + w * 0.72)
          if (a0 < NU && b0 < NV) {
            const q = a0 * (NV + 1) + b0
            tri.push(q, q + 1, q + NV + 1, q + 1, q + NV + 2, q + NV + 1)
          }
        }
        add(pos, tri, PART.MANE, mv, zero, () => u, g => tp[g]!)
      }
    }
  }
  from = 2
  wing(0.2, 1, 9)
  from = 3
  // a crown of spikes behind the head, spikes along the shoulders, three blades on the tail
  for (let k = 0; k < 7; k++) {
    const t = -1.25 + (k / 6) * 2.5
    blade(0, 0, H([Math.sin(t) * 0.46, 0.18 + Math.cos(t) * 0.4, -0.28]), nrm3([Math.sin(t) * 0.75, Math.cos(t) * 0.8, -0.55]), (1.25 - Math.abs(t) * 0.25) * HEAD, 0.12, 0.08, [Math.cos(t), -Math.sin(t), 0], PART.HORN, 0)
  }
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
    const u = 0.1 + k * 0.085, r = profile(u)
    blade(0, u, [s * r * 0.8, r * 0.55, 0], nrm3([s * 0.85, 0.7, -0.8]), 0.95 - Math.abs(k - 2) * 0.09, 0.13, 0.09, [0, 0, 1], PART.HORN, 0)
  }
  for (const s of [-1, 0, 1]) blade(0, 0.95, [0, 0.05, 0], nrm3([s * 0.55, s === 0 ? 0.35 : 0, -1]), 2.1, 0.32, 0.06, s === 0 ? [0, 1, 0] : [0, 1, 0], PART.HORN, 0)
  from = 4
  wing(0.44, 0.72, 10)
  return { n: part.length, lvl: Uint8Array.from(lvl), m: Float32Array.from(m), f: Float32Array.from(f), o: Float32Array.from(o), nrm: Float32Array.from(nrm), part: Float32Array.from(part), a: Float32Array.from(a), move: Uint8Array.from(move), idx }
}
function nrm3(v: number[]): number[] {
  const l = Math.hypot(v[0]!, v[1]!, v[2]!)
  return [v[0]! / l, v[1]! / l, v[2]! / l]
}
/** Body radius at a share of the length: neck, deep chest, long tail. */
function profile(u: number): number {
  if (u < 0.3) return lerp(0.47, 0.72, Math.sin((u / 0.3) * 1.571))
  return 0.68 * (1 - ((u - 0.3) / 0.7) ** 1.7) + 0.04
}

// --- skin ------------------------------------------------------------------------------------------
function skin(clear: boolean): THREE.MeshBasicNodeMaterial {
  const P = at4('gP'), N4 = at4('gN'), Q = at4('gQ'), W = at4('gW')
  // gP position, part | gN normal, metres along | gQ around or tip, element (1..4), seed, melt 0..1 | gW flash, belly, -, -
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: clear, depthWrite: true })
  m.positionNode = P.xyz
  m.colorNode = Fn(() => {
    const V = toCam(positionWorld)
    const n0 = normalize(N4.xyz)
    const N = n0.mul(select(dot(n0, V).lessThan(0), -1, 1))
    const face = saturate(dot(N, V))
    const rim = pow(float(1).sub(face), 2.2)
    const part = P.w, al = N4.w, ar = Q.x, seed = Q.z
    const isBody = part.lessThan(0.5), isMane = abs(part.sub(1)).lessThan(0.5), isHorn = abs(part.sub(2)).lessThan(0.5), isEye = abs(part.sub(3)).lessThan(0.5), isMouth = abs(part.sub(4)).lessThan(0.5)
    // 0 on the back, 1 on the belly
    const belly = select(isBody, abs(ar.sub(0.5)).mul(2), select(part.greaterThan(4.5), W.y, 0))
    const under = smoothstep(0.7, 0.74, belly)
    // overlapping scales
    const g = vec2(ar.mul(16), al.mul(3.1))
    const row = floor(g.y)
    const c = vec2(fract(g.x.add(fract(row.mul(0.5)))).sub(0.5), fract(g.y))
    const arc = length(vec2(c.x.mul(1.35), c.y.mul(0.85)))
    const gap = smoothstep(0.1, 0.03, abs(arc.sub(0.66))).mul(float(1).sub(under))
    const tone = saturate(c.y.mul(0.9).add(0.1))
    // belly plates
    const plate = fract(al.mul(2.3))
    const seam = smoothstep(0.13, 0.06, plate)
    const sun = dot(N, uSun).mul(0.5).add(0.5)
    const nA = nz(vec2(ar.mul(1).add(seed), al.mul(0.16).add(seed)))
    const flow = nz(vec2(ar.mul(1).add(seed), al.mul(0.11).add(uTime.mul(0.55)))).r
    const flow2 = nz(vec2(ar.mul(2).add(seed), al.mul(0.2).add(uTime.mul(0.9)))).b
    const lit = sun.add(nA.r.sub(0.5).mul(0.35))
    const L1 = smoothstep(0.36, 0.42, lit), L2 = smoothstep(0.66, 0.72, lit)
    const tip = ar
    let col: Nd, a: Nd = float(1), cut: Nd = float(1)
    const lick = nz(vec2(tip.mul(0.35).sub(uTime.mul(1.3)).add(al.mul(0.3)), al.mul(0.23).add(seed))).r
    if (!clear) {
      // FIRE: black crust over a molten body
      const pulse = sin(al.mul(1.1).add(uTime.mul(7))).mul(0.5).add(0.5)
      const hot = mix(vec3(1.1, 0.17, 0.012), vec3(1.5, 0.62, 0.06), saturate(flow.mul(1.3).add(pulse.mul(0.3)).sub(0.4)))
      const crust = mix(vec3(0.075, 0.018, 0.018), mix(vec3(0.17, 0.032, 0.022), vec3(0.34, 0.075, 0.035), L2), L1).mul(tone.mul(0.6).add(0.7))
      const open = max(gap, smoothstep(0.66, 0.72, flow))
      const fBelly = mix(mix(vec3(0.85, 0.15, 0.015), vec3(1.35, 0.55, 0.06), smoothstep(0.3, 0.75, plate)), vec3(0.3, 0.05, 0.02), seam)
      const fBody = mix(mix(crust, hot, open), fBelly, under).add(vec3(0.8, 0.14, 0.01).mul(rim.mul(0.5)))
      const fh = tip.add(lick.sub(0.5).mul(0.8))
      const fMane = mix(mix(vec3(1.6, 1.0, 0.2), vec3(1.4, 0.45, 0.04), smoothstep(0.16, 0.2, fh)), mix(vec3(1.0, 0.15, 0.015), vec3(0.32, 0.025, 0.012), smoothstep(0.86, 0.9, fh)), smoothstep(0.5, 0.54, fh))
      const fHorn = mix(vec3(0.05, 0.02, 0.025).add(L2.mul(0.09)), vec3(1.3, 0.3, 0.03), smoothstep(0.55, 1, tip))
      const fire = select(isMane, fMane, select(isHorn, fHorn, select(isEye, vec3(2.4, 1.9, 0.7), select(isMouth, vec3(1.5, 0.6, 0.08), fBody))))
      // EARTH: plates of rock, green light in the cracks
      const block = fract(al.mul(1.15))
      const groove = smoothstep(0.1, 0.04, block).add(smoothstep(0.94, 0.99, block)).min(1)
      const crack = smoothstep(0.075, 0.03, nz(vec2(ar.mul(1), al.mul(0.12)).add(seed)).a)
      const stone0 = mix(vec3(0.17, 0.14, 0.15), mix(vec3(0.27, 0.235, 0.2), vec3(0.44, 0.38, 0.3), L2), L1).mul(nz(vec2(ar.mul(2), al.mul(0.4))).r.mul(0.6).add(0.72)).mul(mix(1, 0.8, floor(al.mul(1.15)).mul(0.5).fract().mul(2)))
      const moss = smoothstep(0.68, 0.74, nA.r.add(N.y.mul(0.2)))
      const top = mix(stone0, mix(vec3(0.045, 0.09, 0.025), vec3(0.085, 0.15, 0.035), L1), moss.mul(float(1).sub(under)))
      const glow = vec3(0.25, 1.5, 0.14).mul(sin(al.mul(0.9).add(uTime.mul(4))).mul(0.3).add(0.85))
      const eBody = mix(mix(top, stone0.mul(1.15), under), glow, max(crack, groove.mul(0.3)).mul(mix(1, 0.6, under))).add(rim.mul(0.1))
      const eMane = mix(mix(vec3(0.02, 0.045, 0.014), vec3(0.05, 0.105, 0.025), L1), vec3(0.16, 0.27, 0.06), smoothstep(0.45, 0.6, tip.add(lick.sub(0.5).mul(0.5))))
      const eHorn = mix(vec3(0.32, 0.28, 0.24), vec3(0.95, 0.86, 0.7), L1)
      const earth = select(isMane, eMane, select(isHorn, eHorn, select(isEye, vec3(0.6, 2.2, 0.4), select(isMouth, vec3(0.3, 1.5, 0.2), eBody))))
      // SHADOW: black scales, violet light on them, a rose fire in the gaps, a mane of night
      const sBeat = sin(al.mul(0.8).sub(uTime.mul(3))).mul(0.35).add(0.75)
      const sHot = mix(vec3(0.5, 0.05, 0.75), vec3(1.5, 0.3, 0.85), saturate(flow.mul(1.2).sub(0.2))).mul(sBeat)
      const sScale = mix(vec3(0.022, 0.012, 0.05), mix(vec3(0.05, 0.028, 0.12), vec3(0.16, 0.085, 0.34), L2), L1).mul(tone.mul(0.6).add(0.7))
      const sBelly = mix(mix(vec3(0.16, 0.05, 0.3), vec3(0.42, 0.14, 0.6), smoothstep(0.3, 0.75, plate)), vec3(0.03, 0.01, 0.06), seam)
      const sBody = mix(mix(sScale, sHot, max(gap, smoothstep(0.7, 0.76, flow))), sBelly, under).add(vec3(0.42, 0.1, 0.75).mul(rim.mul(0.7)))
      const sMane = mix(mix(vec3(1.5, 0.45, 1.0), vec3(0.6, 0.12, 0.95), smoothstep(0.1, 0.16, fh)), mix(vec3(0.2, 0.05, 0.45), vec3(0.03, 0.012, 0.07), smoothstep(0.7, 0.75, fh)), smoothstep(0.36, 0.42, fh))
      const sHorn = mix(vec3(0.5, 0.33, 0.1), vec3(1.25, 0.9, 0.34), L1)
      const shadow = select(isMane, sMane, select(isHorn, sHorn, select(isEye, vec3(2.4, 1.5, 0.5), select(isMouth, vec3(1.3, 0.25, 0.9), sBody))))
      const night = Q.y.greaterThan(4.5)
      col = select(Q.y.lessThan(2), fire, select(night, shadow, earth))
      cut = select(isMane, select(Q.y.lessThan(2).or(Q.y.greaterThan(4.5)), lick.sub(smoothstep(0.5, 1.1, tip).mul(0.62)), 1), 1)
    } else {
      // WATER: clear blue with foam that runs along it
      const foam = max(smoothstep(0.62, 0.66, flow.mul(0.62).add(flow2.mul(0.46))), smoothstep(0.62, 0.7, rim.add(flow.sub(0.5).mul(0.3))))
      const deep = mix(vec3(0.015, 0.14, 0.42), mix(vec3(0.04, 0.42, 0.86), vec3(0.26, 0.76, 1.1), L2), L1)
      const wBody = mix(mix(deep, vec3(0.3, 0.85, 1.15), gap.mul(0.75)), mix(vec3(0.5, 0.9, 1.05), vec3(0.16, 0.55, 0.9), seam), under)
      const wSkin = mix(wBody, vec3(0.88, 0.98, 1.04), foam)
      const wMane = mix(mix(vec3(0.05, 0.36, 0.8), vec3(0.3, 0.8, 1.1), smoothstep(0.25, 0.4, tip)), vec3(0.92, 1.02, 1.08), smoothstep(0.62, 0.68, tip.add(lick.sub(0.5).mul(0.6))))
      const water = select(isMane, wMane, select(isHorn, mix(vec3(0.7, 0.92, 1.05), vec3(1.2, 1.25, 1.3), L1), select(isEye, vec3(1.2, 2.0, 2.2), select(isMouth, vec3(0.05, 0.25, 0.6), wSkin))))
      const wa = select(isMane, mix(0.95, 0.72, tip), select(isBody, saturate(mix(0.72, 1, rim).add(foam)), 0.97))
      // AIR: pale jade, made of running wind
      const run = nz(vec2(ar.mul(2).add(seed), al.mul(0.07).add(uTime.mul(1.0)))).b
      const lines = smoothstep(0.6, 0.68, run)
      const jade = mix(vec3(0.1, 0.3, 0.32), mix(vec3(0.27, 0.6, 0.56), vec3(0.52, 0.82, 0.74), L2), L1)
      const aSkin = mix(mix(jade, vec3(0.42, 0.78, 0.72), gap.mul(0.6)), vec3(0.82, 0.93, 0.9), max(lines.mul(0.85), under.mul(float(1).sub(seam)).mul(0.65)))
      const aMane = mix(vec3(0.42, 0.68, 0.72), vec3(0.8, 0.92, 0.94), smoothstep(0.3, 0.5, lit.add(tip.mul(0.2))))
      const air = select(isMane, aMane, select(isHorn, mix(vec3(0.45, 0.27, 0.07), vec3(1.0, 0.7, 0.22), L1), select(isEye, vec3(0.7, 2.0, 1.8), select(isMouth, vec3(0.2, 0.42, 0.46), aSkin.add(rim.mul(0.18))))))
      const aa = select(isMane, mix(0.95, 0.35, tip), select(isBody, saturate(lines.mul(0.4).add(0.66).add(rim.mul(0.4))), 0.96))
      const isWater = Q.y.lessThan(3)
      // LIGHTNING: a dark blue body, yellow veins that jump, a mane of sparks, golden horns
      const jump = floor(uTime.mul(14))
      const vein = nz(vec2(ar.mul(2).add(jump.mul(0.37)), al.mul(0.26).add(jump.mul(0.61)).add(seed))).a
      const veins = smoothstep(0.1, 0.03, vein)
      const lDeep = mix(vec3(0.02, 0.025, 0.09), mix(vec3(0.045, 0.06, 0.2), vec3(0.13, 0.18, 0.44), L2), L1)
      const lSkin = mix(mix(lDeep, vec3(1.5, 0.95, 0.12), gap.mul(0.8)), mix(vec3(1.3, 0.85, 0.16), vec3(0.4, 0.2, 0.03), seam), under)
      const lBody = mix(lSkin, vec3(2.3, 2.1, 1.3), veins).add(vec3(1.1, 0.7, 0.1).mul(rim.mul(0.7)))
      const lMane = mix(vec3(2.2, 2.0, 1.3), vec3(1.5, 0.75, 0.04), smoothstep(0.2, 0.7, tip.add(lick.sub(0.5).mul(0.7))))
      const volt = select(isMane, lMane, select(isHorn, mix(vec3(0.6, 0.36, 0.05), vec3(1.5, 1.05, 0.25), L1), select(isEye, vec3(2.4, 2.2, 1.0), select(isMouth, vec3(1.9, 1.4, 0.4), lBody))))
      const la = select(isMane, mix(1, 0.5, tip), 0.97)
      const isBolt = Q.y.greaterThan(4.5)
      col = select(isWater, water, select(isBolt, volt, air))
      a = select(isWater, wa, select(isBolt, la, aa))
      cut = select(isWater.or(isBolt.and(isMane.not())), 1, select(isBody, run.add(0.62).sub(smoothstep(4, 17, al).mul(0.55)), select(isMane, lick.sub(smoothstep(0.35, 1.1, tip).mul(0.6)), 1)))
    }
    // it melts away at the end
    const melt = nz(vec2(ar.mul(1).add(seed.mul(2)), al.mul(0.19))).r
    If(cut.lessThan(0.06).or(melt.lessThan(Q.w.mul(1.05).sub(0.02))), () => {
      Discard()
    })
    const edge = step(melt, Q.w.mul(1.05).add(0.05)).mul(step(0.01, Q.w))
    col = mix(col, select(Q.y.lessThan(1.5), vec3(1.6, 0.7, 0.08), select(Q.y.greaterThan(5.5), vec3(1.4, 0.35, 1.1), vec3(1.0, 1.2, 1.1))), edge).add(W.x.mul(0.12))
    // the light of the higher forms
    col = col.mul(W.z.mul(0.12).add(1)).add(mix(col, vec3(1.3, 0.95, 0.4), 0.45).mul(rim).mul(W.z.mul(W.z)).mul(0.4))
    // close to the camera it turns see-through, so it never hides the fight
    const near = smoothstep(2.2, 2.8, toCamLen(positionWorld))
    const sc = (screenCoordinate as Nd).xy.floor()
    const dither = fract(fract(dot(sc, vec2(0.06711056, 0.00583715))).mul(52.9829189))
    If(near.lessThan(clear ? float(0.02) : dither.mul(0.98).add(0.015)), () => {
      Discard()
    })
    return vec4(col, clear ? a.mul(near) : a)
  })()
  return m
}

class Skin {
  readonly mesh: THREE.Mesh
  n = 0
  private arr: Float32Array
  private buf: THREE.InterleavedBuffer
  private geo = new THREE.BufferGeometry()
  constructor(private md: Model, clear: boolean) {
    this.arr = new Float32Array(CAP * md.n * STRIDE)
    for (let i = 0; i < CAP * md.n; i++) this.arr[i * STRIDE + 1] = -500
    this.buf = new THREE.InterleavedBuffer(this.arr, STRIDE)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    ;['gP', 'gN', 'gQ', 'gW'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    this.geo.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0))
    const ix = new Uint32Array(CAP * md.idx.length)
    for (let c = 0; c < CAP; c++) for (let k = 0; k < md.idx.length; k++) ix[c * md.idx.length + k] = md.idx[k]! + c * md.n
    this.geo.setIndex(new THREE.BufferAttribute(ix, 1))
    this.geo.setDrawRange(0, md.idx.length)
    this.mesh = new THREE.Mesh(this.geo, skin(clear))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = clear ? 2 : 0
    this.mesh.castShadow = !clear
  }
  slot(): { d: Float32Array; o: number } | null {
    return this.n >= CAP ? null : { d: this.arr, o: this.n++ * this.md.n * STRIDE }
  }
  end(): void {
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.geo.setDrawRange(0, this.n * this.md.idx.length)
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, this.n * this.md.n * STRIDE)
    this.buf.needsUpdate = true
  }
}

type Vis = {
  id: number; elem: number; pal: Pal; seed: number
  /** smooth head and the tick it belongs to */
  x: number; y: number; z: number; px: number; py: number; pz: number; tick: number
  pts: Float32Array; n: number
  len: number
  jaw: number; bite: number; side: THREE.Vector3; roar: boolean
  gone: number // seconds since the end, -1 while alive
  t: number; life: number; ox: number; oy: number; oz: number
  step: number
  /** size: small beside its owner, big when it attacks */
  big: number
  lv: number
  /** how far the wings are open, 0..1 */
  open: number
  /** metres of body it may have (the leviathan), 0 = the usual */
  long?: number
}

export class Dragons {
  readonly group = new THREE.Group()
  private md = buildModel()
  private solid = new Skin(this.md, false)
  private clear = new Skin(this.md, true)
  private vis = new Map<number, Vis>()
  // frames along the body: position, right, up, forward
  private fp = new Float32Array(RINGS * 3)
  private fr = new Float32Array(RINGS * 3)
  private fu = new Float32Array(RINGS * 3)
  private ft = new Float32Array(RINGS * 3)

  constructor(private h: Hub, private v: Vfx, private atk: Attacks) {
    this.group.add(this.solid.mesh, this.clear.mesh)
  }

  /** a: 0 called, 1 bite, 2 end, 6 roar */
  event(a: number, x: number, y: number, z: number, owner: number, elem: number): void {
    const h = this.h, v = this.v
    const pal = BY_ELEM[elem] ?? HIT
    if (a === 6) {
      // the roar of a grown dragon: rings of sound, dust runs away over the floor
      const g = h.groundAt(x, z, y - 2)
      for (let k = 0; k < 5; k++) h.cards.ring.add(x, y, z, { life: 0.55, delay: k * 0.08, w0: 1, w1: 13 + k * 2, a: pal.core, b: pal.edge, add: 0.4, alpha: 0.7 })
      v.groundRing(x, g, z, 9, pal, 0.6)
      for (let k = 0; k < 8; k++) v.dust(x + Math.cos(k * 0.785) * 3, g, z + Math.sin(k * 0.785) * 3, 1.3)
      h.flash(x, y, z, pal.light, 160, 20, 0.5)
      h.punch = Math.max(h.punch, 0.7)
    } else if (a === 3) {
      h.cards.ring.add(x, y, z, { life: 0.4, w0: 1, w1: 8, a: pal.core, b: pal.edge, add: 0.5 })
      h.flash(x, y, z, pal.light, 90, 14, 0.4)
    } else if (a === 0) {
      const g = h.groundAt(x, z, y - 1)
      h.decals.add(x, g, z, { tile: TILE.RUNE, r: 4.2, life: 3.4, color: [0, 0, 0], alpha: 0, glow: pal.mid, glowLife: 3.2, rot: 0 })
      h.decals.add(x, g, z, { tile: TILE.RUNE, r: 2.3, life: 2.6, color: [0, 0, 0], alpha: 0, glow: pal.core, glowLife: 2.4, rot: 0.6 })
      h.decals.add(x, g, z, { tile: elem === 2 ? TILE.WET : elem === 1 ? TILE.SCORCH : TILE.CRACK, r: 3.6, life: 8, color: [0.03, 0.022, 0.025], alpha: 0.85, glow: pal.edge, glowLife: 2.4 })
      v.groundRing(x, g, z, 5, pal, 0.6)
      v.dust(x, g, z, 1.8)
      v.pieces(x, g + 0.4, z, 1, pal, 0, 1, 0)
      h.flash(x, y + 1, z, pal.light, 110, 15, 0.9)
      if (elem === 3) for (let k = 0; k < 10; k++) this.atk.stone(x + Math.cos(k * 0.628) * 2.6, g, z + Math.sin(k * 0.628) * 2.6, 1.571 - k * 0.628, 0.4 + R() * 0.25, 1.4, 0.5)
      if (elem === 1) this.atk.wave(x, g, z, 0.8, 3.4, 0.4, 0.7, 1.6)
    } else if (a === 5) {
      // jaw against jaw
      for (const s of this.vis.values()) s.bite = 0.45
      v.hit(x, y, z, 1, HIT, 0, 0.3, 0)
      v.pieces(x, y, z, 1, pal, 0, 0.6, 0)
      h.cards.star.add(x, y, z, { life: 0.16, w0: 2.4, w1: 4.2, a: HIT.core, b: pal.mid, rot: R() * 6, add: 0.3 })
      v.shell(x, y, z, 2.6, pal, 0.28)
      v.dust(x, h.groundAt(x, z, y), z, 1.4)
      h.flash(x, y, z, pal.light, 120, 16, 0.35)
      h.punch = Math.max(h.punch, 0.4)
    } else if (a === 1) {
      for (const s of this.vis.values()) if (s.id === owner) s.bite = 0.35
      v.hit(x, y, z, 0.85, pal, 0, 0.3, 0)
      h.cards.ring.add(x, y, z, { life: 0.3, w0: 0.6, w1: 4.6, a: pal.core, b: pal.edge, add: 0.4 })
    } else {
      const g = h.groundAt(x, z, y - 0.9)
      if (a === 4) {
        // two dragons crash: a bigger ball, rings that stand across each other
        v.ballBurst(x, y, z, 5.6, pal)
        if (!h.air(x, y, z)) for (let k = 0; k < 3; k++) h.cards.ring.add(x, y, z, { life: 0.6 + k * 0.12, w0: 2, w1: 16 + k * 5, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: S(), ay: 0.4 + R(), az: S(), add: 0.6 })
      }
      const up = h.air(x, y - 0.5, z)
      v.ballBurst(x, y, z, 3.6, pal, a !== 4)
      if (up) {
        h.punch = Math.max(h.punch, 0.8)
        return
      }
      v.groundRing(x, g, z, 7, pal, 0.6)
      h.cards.ring.add(x, y, z, { life: 0.5, w0: 1.5, w1: 13, a: pal.core, b: pal.edge, add: 0.5 })
      this.atk.column(x, g, z, pal, 1.8)
      if (elem === 1) this.atk.wave(x, g, z, 1.4, 6.2, 0.5, 1.1, 2.2)
      if (elem === 2) for (let k = 0; k < 7; k++) v.splash(x + Math.cos(k * 0.9) * 2.6, g, z + Math.sin(k * 0.9) * 2.6, 1.3)
      if (elem === 3) for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 9 + ring * 5; k++) {
        const q = (k / (9 + ring * 5)) * 6.283, d = 2 + ring * 2.2
        this.atk.stone(x + Math.cos(q) * d, g, z + Math.sin(q) * d, 1.571 - q, 1.1 - ring * 0.3 + R() * 0.3, 1.5 + R() * 0.5, 0.5)
      }
      if (elem >= 5) v.energyBlast(x, y + 0.5, z, 6, pal)
      if (elem === 4) {
        for (let k = 0; k < 12; k++) v.swirl(x, g + 0.3 + k * 0.35, z, 1.5 + R() * 3.4, AIR, 0.6, true, 0.14)
        v.leaves(x, y, z, 30, 9)
      }
      h.punch = Math.max(h.punch, 0.8)
      h.flash(x, y + 1, z, pal.light, 190, 22, 0.7)
    }
  }

  private readonly giants = new Map<number, Vis>()
  private readonly now: { s: Vis; grow: number; melt: number }[] = []
  /** A giant one of a super scene (render/finale). It has no life in the sim: call it in every frame, before update(). pts: head first. */
  serpent(id: number, elem: number, lv: number, big: number, long: number, pts: Float32Array, n: number, jaw: number, grow: number, melt: number): void {
    let s = this.giants.get(id)
    if (!s) this.giants.set(id, (s = { id, elem, pal: BY_ELEM[elem] ?? HIT, seed: 1.3, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, tick: 0, pts, n, len: 0, jaw: 0, bite: 0, side: new THREE.Vector3(1, 0, 0), roar: true, gone: -1, t: 60, life: 999, ox: 0, oy: 0, oz: 0, step: 0, big, lv, open: 0.25 }))
    Object.assign(s, { pts, n, big, lv, long, jaw: s.jaw + (jaw - s.jaw) * 0.25 })
    this.now.push({ s, grow, melt })
  }

  update(world: World, dt: number, alpha: number): void {
    this.solid.n = this.clear.n = 0
    for (const q of this.now) this.draw(q.s, q.grow, q.melt)
    this.now.length = 0
    for (const d of world.dragons) this.live(world, d, dt, alpha)
    for (const [id, s] of this.vis) {
      if (world.dragons.some(d => d.id === id)) continue
      if (s.gone < 0) s.gone = 0
      s.gone += dt
      if (s.gone > 0.6) {
        this.vis.delete(id)
        continue
      }
      this.draw(s, 1, clamp01(s.gone / 0.6))
      // it breaks into its element from tail to head
      const p = Math.floor(R() * s.n) * 3
      if (s.n > 2) for (let k = emitN(dt * 40); k > 0; k--) this.v.pieces(s.pts[p]! + S(), s.pts[p + 1]!, s.pts[p + 2]! + S(), 0.3, s.pal)
    }
    this.solid.end()
    this.clear.end()
  }

  private live(world: World, d: Dragon, dt: number, alpha: number): void {
    const h = this.h
    let s = this.vis.get(d.id)
    if (!s) {
      s = { id: d.owner, elem: d.elem, pal: BY_ELEM[d.elem] ?? HIT, seed: (d.id * 0.37) % 7, x: d.x, y: d.y, z: d.z, px: d.x, py: d.y, pz: d.z, tick: d.t, pts: new Float32Array(44 * 3), n: 0, len: 0, jaw: 0, bite: 0, side: new THREE.Vector3(Math.cos(world.fighters[d.owner]!.facing + 0.2), 0, Math.sin(world.fighters[d.owner]!.facing + 0.2)).multiplyScalar(-1), roar: false, gone: -1, t: 0, life: 1, ox: d.x, oy: d.y, oz: d.z, step: 0, big: 0.45, lv: d.lv, open: 0.2 }
      this.vis.set(d.id, s)
    }
    if (d.t !== s.tick) {
      const k = d.t - s.tick
      s.px = d.x - (d.x - s.ox) / k
      s.py = d.y - (d.y - s.oy) / k
      s.pz = d.z - (d.z - s.oz) / k
      s.ox = d.x
      s.oy = d.y
      s.oz = d.z
      s.tick = d.t
    }
    s.x = lerp(s.px, d.x, alpha)
    s.y = lerp(s.py, d.y, alpha)
    s.z = lerp(s.pz, d.z, alpha)
    s.t = d.t
    s.life = d.life
    // path: smooth head, then the sim's trail
    s.pts[0] = s.x
    s.pts[1] = s.y
    s.pts[2] = s.z
    let n = 1
    for (let i = 0; i + 2 < d.trail.length && n < 42; i += 3) {
      const x = d.trail[i]!, y = d.trail[i + 1]!, z = d.trail[i + 2]!
      if (n === 1 && Math.hypot(x - s.x, y - s.y, z - s.z) < 0.35) continue
      s.pts[n * 3] = x
      s.pts[n * 3 + 1] = y
      s.pts[n * 3 + 2] = z
      n++
    }
    s.n = n
    // jaw: open near an enemy, on the roar and on a bite
    let near = 99
    const own = world.fighters[d.owner]!
    for (const f of world.fighters) if (f.team !== own.team && f.hp > 0) near = Math.min(near, Math.hypot(f.pos.x - d.x, f.pos.y + 0.9 - d.y, f.pos.z - d.z))
    s.bite = Math.max(0, s.bite - dt)
    const calm = d.t >= DRAGON_RISE && d.mode <= DM.BREATH
    const o = world.fighters[d.owner]!.pos
    // slim beside its owner; it grows on the way to the enemy
    const away = clamp01((Math.hypot(d.x - o.x, d.z - o.z) - 2.4) / 4)
    let goal = d.t < DRAGON_RISE ? 0.5 : d.mode === DM.GUARD ? 0.33 : d.mode === DM.BREATH ? 0.46 : calm ? 0.4 : d.mode === DM.BACK || d.mode === DM.STRIKE ? 0.4 + 0.36 * away : 1
    // every form makes it larger, most of all when it attacks
    goal *= 1 + d.lv * (calm ? 0.05 : GROW.size)
    const wide = d.t < DRAGON_RISE + 26 && d.t > DRAGON_RISE - 14 ? 1 : d.mode === DM.GUARD ? 0.12 : calm ? 0.24 : 1
    s.open += (wide - s.open) * (1 - Math.exp(-dt * 7))
    s.big += (goal - s.big) * (1 - Math.exp(-dt * (goal > s.big ? 9 : 4)))
    const roar = d.t > DRAGON_RISE - 6 && d.t < DRAGON_RISE + 24
    const want = d.mode === DM.BREATH ? (d.mt < 6 ? 0.2 : d.mt < BREATH.ticks - 4 ? 1.1 : 0.3) : s.bite > 0.2 ? 0 : s.bite > 0 ? 0.5 : roar ? 1 : !calm && near < 8 ? 0.95 : 0.22 + Math.sin(h.time * 3) * 0.08
    s.jaw += (want - s.jaw) * (1 - Math.exp(-dt * (s.bite > 0 ? 40 : 12)))
    if (!s.roar && d.t >= DRAGON_RISE) {
      s.roar = true
      for (let k = 0; k < 4; k++) h.cards.ring.add(d.x + d.dx * k * 0.7, d.y + d.dy * k * 0.7, d.z + d.dz * k * 0.7, { life: 0.4 + k * 0.05, delay: k * 0.07, w0: 0.7, w1: 4.5 + k * 0.9, a: s.pal.core, b: s.pal.edge, mode: MODE.FLAT, ax: d.dx, ay: d.dy + 0.001, az: d.dz, vx: d.dx * 9, vy: d.dy * 9, vz: d.dz * 9, drag: 1.5, add: 0.4, alpha: 0.8 })
      h.punch = Math.max(h.punch, 0.4)
      h.flash(d.x, d.y, d.z, s.pal.light, 120, 16, 0.4)
    }
    this.draw(s, clamp01(d.t / 12), 0)
    this.gives(s, d, dt)
  }

  /** Bend the model along the path and write it to the buffer. */
  private draw(s: Vis, grow: number, melt: number): void {
    if (s.n < 2) return
    const out = (s.elem === 1 || s.elem === 3 || s.elem === 6 ? this.solid : this.clear).slot()
    if (!out) return
    const { fp, fr, fu, ft, md } = this
    const P = s.pts, n = s.n, t = this.h.time
    // length table of the path
    CUM[0] = 0
    for (let i = 1; i < n; i++) CUM[i] = CUM[i - 1]! + Math.hypot(P[i * 3]! - P[i * 3 - 3]!, P[i * 3 + 1]! - P[i * 3 - 2]!, P[i * 3 + 2]! - P[i * 3 - 1]!)
    const L = Math.max(0.5, Math.min(s.long || LENGTH * (0.36 + 0.64 * Math.min(1.1, s.big)), CUM[n - 1]!))
    s.len = L
    const size = (0.35 + 0.65 * grow) * (0.55 + 0.45 * Math.min(1, L / (8 * Math.min(1, s.big)))) * s.big
    let seg = 0
    for (let j = 0; j < RINGS; j++) {
      const want = (j / (RINGS - 1)) * L
      while (seg < n - 2 && CUM[seg + 1]! < want) seg++
      const u = clamp01((want - CUM[seg]!) / Math.max(1e-4, CUM[seg + 1]! - CUM[seg]!))
      const i0 = Math.max(0, seg - 1) * 3, i1 = seg * 3, i2 = (seg + 1) * 3, i3 = Math.min(n - 1, seg + 2) * 3
      for (let c = 0; c < 3; c++) {
        const a = P[i0 + c]!, b = P[i1 + c]!, e = P[i2 + c]!, g = P[i3 + c]!
        fp[j * 3 + c] = 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - g) * u * u + (3 * b - a - 3 * e + g) * u * u * u)
      }
    }
    // soften corners, then let the body swim
    for (let pass = 0; pass < 3; pass++) for (let j = 1; j < RINGS - 1; j++) for (let c = 0; c < 3; c++) fp[j * 3 + c] = fp[j * 3 + c]! * 0.5 + (fp[j * 3 - 3 + c]! + fp[j * 3 + 3 + c]!) * 0.25
    for (let j = 0; j < RINGS; j++) {
      const a = Math.max(0, j - 1) * 3, b = Math.min(RINGS - 1, j + 1) * 3
      T.set(fp[a]! - fp[b]!, fp[a + 1]! - fp[b + 1]!, fp[a + 2]! - fp[b + 2]!).normalize()
      // right side: carry it along the body, pull it to level so the back stays up
      X.addScaledVector(T, -X.dot(T))
      if (j === 0) X.copy(s.side).addScaledVector(T, -s.side.dot(T))
      LV.set(-T.z, 0, T.x)
      const lv = LV.length()
      if (lv > 0.25) {
        LV.divideScalar(lv)
        // on its back: roll over the side (a straight blend would get stuck)
        if (LV.dot(X) < -0.6) X.addScaledVector(AX.crossVectors(X, T), 0.35)
        X.lerp(LV, j === 0 ? 0.16 : 0.12 * lv)
      }
      if (X.lengthSq() < 1e-5) X.set(1, 0, 0)
      X.normalize()
      if (j === 0) s.side.copy(X)
      U.crossVectors(X, T)
      const u = j / (RINGS - 1), wave = Math.sin(u * 17 - t * 7.5 + s.seed) * 0.34 * Math.min(1, u * 3) * size
      const wave2 = Math.cos(u * 12 - t * 5.2) * 0.2 * Math.min(1, u * 3) * size
      for (let c = 0; c < 3; c++) {
        fr[j * 3 + c] = X.getComponent(c)
        fu[j * 3 + c] = U.getComponent(c)
        ft[j * 3 + c] = T.getComponent(c)
      }
      WX[j] = wave
      WY[j] = wave2
    }
    for (let j = 0; j < RINGS; j++) for (let c = 0; c < 3; c++) fp[j * 3 + c] = fp[j * 3 + c]! + fr[j * 3 + c]! * WX[j]! + fu[j * 3 + c]! * WY[j]!
    const d = out.d
    const jaw = -s.jaw * 0.62, jc = Math.cos(jaw), js = Math.sin(jaw)
    const flash = s.bite > 0 ? s.bite * 2 : 0
    // the wings beat up and down: slow and wide in free flight
    const beat = Math.sin(t * 5.2), beat2 = Math.sin(t * 5.2 - 0.9), fold = s.open, gold = s.lv / 4
    for (let k = 0; k < md.n; k++) {
      const mv = md.move[k]!
      let ox = md.o[k * 3]!, oy = md.o[k * 3 + 1]!, oz = md.o[k * 3 + 2]!
      if (md.lvl[k]! > s.lv) ox = oy = oz = 0
      let nx = md.nrm[k * 3]!, ny = md.nrm[k * 3 + 1]!, n3 = md.nrm[k * 3 + 2]!
      const m = md.m[k]! * size + md.f[k]! * L
      const a = md.a[k]!
      if (mv === 8) {
        const r = profile(md.f[k]!) * (1 + 0.03 * Math.sin(m * 9))
        ox *= r
        oy *= r * (oy < 0 ? 0.86 : 1.06)
      } else if (mv === 1) {
        // jaw: turn around the hinge behind the mouth
        const y0 = -0.1 * HEAD, z0 = -0.1 * HEAD, y = oy - y0, z = oz - z0
        oy = y0 + y * jc + z * js
        oz = z0 + z * jc - y * js
        const q = ny
        ny = q * jc + n3 * js
        n3 = n3 * jc - q * js
      } else if (mv >= 2 && mv <= 5) {
        const sw = Math.sin(t * 6.5 + mv * 1.7) * 0.4 - 0.45, c = Math.cos(sw), q = Math.sin(sw)
        const y = oy + 0.3
        oy = -0.3 + y * c + oz * q
        oz = oz * c - y * q
        const y2 = ny
        ny = y2 * c + n3 * q
        n3 = n3 * c - y2 * q
      } else if (mv === 6) {
        const w = a * a
        ox += Math.sin(t * 5 - a * 6 + (ox > 0 ? 1.4 : 0)) * 0.5 * w
        oy += Math.sin(t * 6.2 - a * 7.5) * 0.55 * a
      } else if (mv >= 9) {
        // from the shoulder: the tip comes later than the arm. A closed wing lies back along the body
        const sd = ox < 0 ? -1 : 1, out1 = Math.max(0, Math.abs(ox) - 0.35), far = Math.min(1, out1 / 5), lead = mv === 9 ? beat : beat2
        const ang = fold * (0.2 + 0.52 * (lead - 0.45 * far * Math.cos(t * 5.2 - (mv === 9 ? 0 : 0.9)))) + (1 - fold) * 0.75
        const ca = Math.cos(ang), sa = Math.sin(ang), x = out1 * (0.34 + 0.66 * fold), y = oy - 0.3
        oz -= out1 * (1 - fold) * 0.75
        ox = sd * (0.35 + x * ca - y * sa)
        oy = 0.3 + y * ca + x * sa
        const nq = nx * sd
        nx = sd * (nq * ca - ny * sa)
        ny = ny * ca + nq * sa
      } else if (mv === 7) {
        const w = a * a * 0.26
        ox += Math.sin(t * 8 - m * 1.6 + oy * 2) * w
        oy += Math.cos(t * 9.4 - m * 1.9 + ox * 3) * w * 0.7
      }
      const at = Math.min(RINGS - 1.001, (m / L) * (RINGS - 1)), j = Math.floor(at), w = at - j
      const i = j * 3, e = i + 3, o = out.o + k * STRIDE
      ox *= size
      oy *= size
      oz *= size
      for (let c = 0; c < 3; c++) {
        const rx = fr[i + c]! + (fr[e + c]! - fr[i + c]!) * w, ux = fu[i + c]! + (fu[e + c]! - fu[i + c]!) * w, tx = ft[i + c]! + (ft[e + c]! - ft[i + c]!) * w
        d[o + c] = fp[i + c]! + (fp[e + c]! - fp[i + c]!) * w + rx * ox + ux * oy + tx * oz
        d[o + 4 + c] = rx * nx + ux * ny + tx * n3
      }
      d[o + 3] = md.part[k]!
      d[o + 7] = mv === 8 ? m : m - oz
      d[o + 8] = a
      d[o + 9] = s.elem
      d[o + 10] = s.seed
      d[o + 11] = melt
      d[o + 12] = flash
      d[o + 13] = md.part[k] === PART.HEAD && (ny < -0.6 || mv === 1) ? 0.9 : 0
      d[o + 14] = gold
      d[o + 15] = 0
    }
  }

  /** The breath: a jet out of the mouth, in the colour and the weight of the element. */
  private breath(s: Vis, d: Dragon, dt: number): void {
    const h = this.h, v = this.v
    const x = s.x + d.dx * 0.9, y = s.y + d.dy * 0.9, z = s.z + d.dz * 0.9
    const go = (sp: number, wide: number): { vx: number; vy: number; vz: number } => ({ vx: d.dx * sp + S() * wide, vy: d.dy * sp + S() * wide, vz: d.dz * sp + S() * wide })
    h.light(x + d.dx * 2, y + d.dy * 2, z + d.dz * 2, s.pal.light, d.elem === 1 ? 70 : 26, 11)
    const n = emitN(dt * (d.elem === 3 ? 40 : 95) * h.amount)
    for (let q = 0; q < n; q++) {
      const sp = 17 + R() * 9
      if (d.elem === 1) h.blobs.add(x, y, z, { pal: FIRE, r0: 0.16, r1: 0.42 + R() * 0.26, life: 0.42 + R() * 0.2, ...go(sp, 2.4), drag: 1.6, g: -2, stretch: 0.7, heat: 0.15, hold: 0.3 })
      else if (d.elem === 2) h.blobs.add(x, y, z, { pal: q % 4 ? WATER : ICE, r0: 0.17, r1: 0.3 + R() * 0.2, life: 0.55 + R() * 0.2, ...go(sp + 3, 1.7), drag: 0.6, g: 6, stretch: 1, amp: 0.25, heat: 0.2, hold: 0.7 })
      else if (d.elem === 3) h.blobs.add(x, y, z, { pal: DIRT, lit: 1, r0: 0.2, r1: 0.8 + R() * 0.4, life: 0.6 + R() * 0.3, ...go(sp * 0.7, 2.4), drag: 2, amp: 0.4, flow: 0.12, hold: 0.2 })
      else h.blobs.add(x, y, z, { pal: STORM, lit: 1, r0: 0.18, r1: 0.7 + R() * 0.4, life: 0.4 + R() * 0.2, ...go(sp + 6, 2.2), drag: 1.4, stretch: 0.5, amp: 0.4, flow: 0.14, hold: 0.2 })
    }
    if (d.elem === 1 && emitN(dt * 30)) v.embers(x + d.dx * 3, y + d.dy * 3, z + d.dz * 3, 1, 3, 1)
    if (d.elem === 3 && emitN(dt * 26)) v.pebbles(x + d.dx, y + d.dy, z + d.dz, 1, 6, 0.14, h.groundAt(x, z, y - 1))
    if (d.elem !== 3 && emitN(dt * 11)) h.cards.ring.add(x, y, z, { life: 0.3, w0: 0.4, w1: 2.4, a: s.pal.core, b: s.pal.edge, mode: MODE.FLAT, ax: d.dx, ay: d.dy + 0.001, az: d.dz, vx: d.dx * 15, vy: d.dy * 15, vz: d.dz * 15, add: 0.4, alpha: 0.6 })
  }

  /** What the living body gives off: fire, spray, dust, wind, light. */
  private gives(s: Vis, d: Dragon, dt: number): void {
    const h = this.h, v = this.v, P = s.pts, pal = s.pal
    // beside his owner he gives off little: the player must see the fight
    const calm = d.t >= DRAGON_RISE && d.mode <= DM.BREATH
    const k = h.amount * (calm ? 0.3 : 1)
    if (d.mode === DM.BREATH && d.mt > BREATH.start - 3 && d.mt < BREATH.ticks) this.breath(s, d, dt)
    const spot = (o: THREE.Vector3): THREE.Vector3 => {
      const i = Math.floor(R() * Math.max(1, s.n * 0.75)) * 3
      return o.set(P[i]!, P[i + 1]!, P[i + 2]!)
    }
    const g = h.groundAt(d.x, d.z, d.y - 1.5), low = d.y - g < 2.6
    const dive = d.life - d.t < DRAGON_DIVE
    h.light(s.x, s.y + 0.5, s.z, pal.light, (d.elem === 1 ? 90 : 42) * (calm ? 0.22 : 1), 14)
    const mid = Math.min(s.n - 1, 14) * 3
    if (!calm) h.light(P[mid]!, P[mid + 1]!, P[mid + 2]!, pal.light, d.elem === 1 ? 60 : 24, 12)
    if (d.elem === 1) {
      for (let q = emitN(dt * 70 * k); q > 0; q--) {
        spot(X)
        h.blobs.add(X.x + S() * 0.45, X.y + 0.35 + R() * 0.4, X.z + S() * 0.45, { pal: FIRE, r0: 0.3 + R() * 0.16, r1: 0.12, life: 0.35 + R() * 0.25, vx: S(), vy: 2 + R() * 2, vz: S(), g: -3, stretch: 0.9, hold: 0.2 })
      }
      for (let q = emitN(dt * (calm ? 9 : 40)); q > 0; q--) {
        spot(X)
        v.embers(X.x, X.y, X.z, 1, 1.5, 2)
      }
      if (!calm && emitN(dt * 7)) {
        spot(X)
        v.smoke(X.x, X.y + 0.9, X.z, 0.6)
      }
      // fire in the throat
      if (!calm && s.jaw > 0.5) h.blobs.add(s.x + d.dx * 1.6, s.y + d.dy * 1.6, s.z + d.dz * 1.6, { pal: FIRE, r0: 0.24, r1: 0.5, life: 0.28, vx: d.dx * 24 + S() * 2, vy: d.dy * 24 + S() * 2, vz: d.dz * 24 + S() * 2, drag: 2, stretch: 0.6, heat: 0.2, hold: 0.2 })
    } else if (d.elem === 2) {
      for (let q = emitN(dt * 60 * k); q > 0; q--) {
        spot(X)
        h.blobs.add(X.x + S() * 0.6, X.y + S() * 0.5, X.z + S() * 0.6, { pal: WATER, r0: 0.06 + R() * 0.09, r1: 0.03, life: 0.6, vx: S() * 2, vy: R() * 1.5, vz: S() * 2, g: 11, stretch: 0.8, amp: 0.2, hold: 0.8 })
      }
      if (!calm && emitN(dt * 8)) {
        spot(X)
        v.steam(X.x, X.y, X.z, 0.6)
      }
      if (emitN(dt * 14)) {
        spot(X)
        h.cards.dot.add(X.x + S(), X.y + S(), X.z + S(), { life: 0.6, w0: 0.1, w1: 0.03, a: ICE.core, b: ICE.mid })
      }
    } else if (d.elem === 3) {
      for (let q = emitN(dt * (calm ? 5 : 24)); q > 0; q--) {
        spot(X)
        v.pebbles(X.x, X.y - 0.4, X.z, 1, 1.6, 0.12, h.groundAt(X.x, X.z, X.y - 1))
        h.blobs.add(X.x + S() * 0.5, X.y - 0.3, X.z + S() * 0.5, { pal: DIRT, lit: 1, r0: 0.2, r1: 0.6, life: 0.7, vy: -0.6, vx: S() * 0.6, vz: S() * 0.6, amp: 0.4, flow: 0.1, hold: 0.2 })
      }
    } else if (d.elem === 5) {
      if (emitN(dt * (calm ? 5 : 26))) {
        spot(X)
        v.bolt(X.x, X.y, X.z, X.x + S() * 2.4, X.y + S() * 2.4, X.z + S() * 2.4, pal, 0.07, 0.1)
      }
      if (!calm && emitN(dt * 7)) {
        spot(X)
        const gy = h.groundAt(X.x, X.z, X.y - 1)
        if (X.y - gy < 14) v.bolt(X.x, X.y, X.z, X.x + S() * 1.5, gy + 0.05, X.z + S() * 1.5, pal, 0.1, 0.12)
      }
      if (emitN(dt * (calm ? 6 : 26))) {
        spot(X)
        v.sparks(X.x, X.y, X.z, 2, 4, pal)
      }
    } else if (d.elem === 6) {
      for (let q = emitN(dt * (calm ? 7 : 34)); q > 0; q--) {
        spot(X)
        h.blobs.add(X.x + S() * 0.5, X.y + S() * 0.5, X.z + S() * 0.5, { pal, r0: 0.26, r1: 0.04, life: 0.6 + R() * 0.3, vx: S(), vy: 0.8 + R(), vz: S(), amp: 0.5, flow: 1.2, stretch: 0.6 })
      }
      if (emitN(dt * (calm ? 5 : 20))) {
        spot(X)
        v.wisps(X.x, X.y, X.z, 3, 1.4)
      }
    } else {
      if (emitN(dt * (calm ? 4 : 18))) {
        spot(X)
        v.swirl(X.x, X.y, X.z, 0.9 + R() * 0.7, AIR, 0.4, false, 0.08)
      }
      if (emitN(dt * (calm ? 3 : 12))) {
        spot(X)
        v.leaves(X.x, X.y, X.z, 1, 3)
      }
      for (let q = emitN(dt * (calm ? 5 : 20)); q > 0; q--) {
        spot(X)
        h.blobs.add(X.x + S() * 0.5, X.y + S() * 0.5, X.z + S() * 0.5, { pal: STORM, lit: 1, r0: 0.25, r1: 0.6, life: 0.6, amp: 0.4, flow: 0.12, hold: 0.2 })
      }
    }
    if (d.lv >= GROW.king && d.t > DRAGON_RISE) {
      // the last form: a halo behind the head, and light that runs along the body
      const r = 1.5 * s.big
      h.cards.ring.now(s.x - d.dx * 0.9 * s.big, s.y - d.dy * 0.9 * s.big + 0.2, s.z - d.dz * 0.9 * s.big, r * 2.2, r * 2.2, MODE.FLAT, d.dx, d.dy + 0.001, d.dz, h.time * 0.8, 0.15, s.seed, pal.core, pal.mid, 0.6, calm ? 0.35 : 0.85)
      if (emitN(dt * (calm ? 6 : 26))) {
        spot(X)
        h.cards.star.add(X.x + S() * 0.7, X.y + S() * 0.7, X.z + S() * 0.7, { life: 0.4, w0: 0.1, w1: 0.7, a: [1.4, 1.15, 0.6], b: pal.mid, rot: R() * 3, add: 0.8 })
      }
    }
    // the ground feels it pass
    s.step += dt * d.speed
    if (low && !calm && d.mode !== DM.BACK && d.t > DRAGON_RISE && s.step > 1.7) {
      s.step = 0
      if (d.elem === 1) h.decals.add(d.x, g, d.z, { tile: TILE.SCORCH, r: 1.7, life: 7, color: [0.012, 0.009, 0.012], alpha: 0.85, glow: FIRE.edge, glowLife: 2 })
      else if (d.elem === 2) h.decals.add(d.x, g, d.z, { tile: TILE.WET, r: 1.7, life: 5, color: [0.03, 0.07, 0.12], alpha: 0.5 })
      else if (d.elem === 3) {
        h.decals.add(d.x, g, d.z, { tile: TILE.CRACK, r: 2.1, life: 8, color: [0.05, 0.035, 0.03], alpha: 0.95, glow: [0.3, 1.8, 0.2], glowLife: 1.4 })
        v.pebbles(d.x, g, d.z, 8, 5, 0.18)
        const sx = -d.dz, sz = d.dx
        for (const q of [-1, 1]) this.atk.stone(d.x + sx * q * 1.1, g, d.z + sz * q * 1.1, R() * 6, 0.55 + R() * 0.35, 1, 0.45)
      }
      v.dust(d.x, g, d.z, d.elem === 3 ? 1.2 : 0.6)
    }
    if (d.t < DRAGON_RISE) {
      if (emitN(dt * 14)) v.swirl(d.x, d.y, d.z, 1.4, pal, 0.35, true, 0.1)
    }
    if (dive) {
      // comet: a cone of light around the head and long lines behind it
      const n = Math.min(s.n, 14)
      for (let q = 0; q < 3; q++) {
        const a = h.time * 9 + q * 2.094
        for (let i = 0; i < n; i++) {
          const j = (n - 1 - i) * 3, w = 1.05 * (1 - (n - 1 - i) / 16), b = a - (n - 1 - i) * 0.55
          LINE[i * 3] = P[j]! + Math.cos(b) * w
          LINE[i * 3 + 1] = P[j + 1]! + Math.sin(b) * w
          LINE[i * 3 + 2] = P[j + 2]! + Math.sin(b + 1) * w * 0.6
        }
        h.strips.lineNow(LINE, n, 0.24, pal, s.seed + q, d.elem === 2 ? 2 : 1, 0.5, 0.9)
      }
      for (let q = emitN(dt * 70 * k); q > 0; q--) h.cards.streak.add(d.x + S() * 1.5, d.y + S() * 1.5, d.z + S() * 1.5, { life: 0.22, w0: 0.1, w1: 0.02, h0: 2.2, h1: 3, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: d.dx, ay: d.dy, az: d.dz, vx: d.dx * 6, vy: d.dy * 6, vz: d.dz * 6, add: 0.5 })
      if (emitN(dt * 12)) h.cards.ring.add(d.x + d.dx * 1.6, d.y + d.dy * 1.6, d.z + d.dz * 1.6, { life: 0.3, w0: 1.2, w1: 4.4, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: d.dx, ay: d.dy + 0.001, az: d.dz, add: 0.4, alpha: 0.8 })
    }
  }
}
const T = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), U = new THREE.Vector3(), LV = new THREE.Vector3()
const AX = new THREE.Vector3()
const CUM = new Float32Array(48)
const WX = new Float32Array(RINGS), WY = new Float32Array(RINGS)
const LINE = new Float32Array(16 * 3)
