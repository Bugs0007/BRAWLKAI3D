// The generic code-built body: smooth lofted torso, joints that blend into the torso, neck,
// head with a curved face decal, hands with grouped fingers, shoes with soles, hair as
// connected clumps with a root-to-tip colour gradient. Fits the rig of rig.ts (bone positions
// and BUILDS stay the single source of the proportions). Render only: nothing here touches the sim.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Look } from '../../data/heroes/look'
import { alongDir, attach, ellipsoid, faceTexture, FACE_H, FACE_TOP, FACE_W, loft, rbox, toon, type Ring } from './parts'
import { torsoK, type BoneName, type Build, type Rig } from './rig'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ZERO = new THREE.Vector3()
const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** Outline widths in metres: one rule for the whole body. */
const OL = 0.009
const OL_FINE = 0.006

/** Head (bone-local, the head bone sits at the chin). Old look data was made for a head of radius 0.155 around y 0.15. */
export const HEAD = { rx: 0.118, ry: 0.126, rz: 0.12, cy: 0.115 }
export const HEAD_FIT = 0.76
export const OLD_HEAD_CY = 0.15

const taper = (ny: number): number => (ny < 0 ? 1 - 0.3 * Math.pow(-ny, 1.4) : 1)
/** Point on the head ellipsoid (with a narrower jaw). phi: 0 at the crown, pi at the chin. theta 3pi/2 is the face. */
function headPoint(phi: number, theta: number, k = 1): THREE.Vector3 {
  const ny = Math.cos(phi)
  const tp = taper(ny)
  const r = Math.sin(phi)
  return V(r * Math.cos(theta) * HEAD.rx * tp * k, HEAD.cy + ny * HEAD.ry * k, r * Math.sin(theta) * HEAD.rz * tp * k)
}

// ---- torso -------------------------------------------------------------------------------

type Prof = { rx: number; rz: number; cz: number }
/** Cross-section of the torso at height y above the pelvis bone: hips, waist, ribs, chest, shoulder slope. */
export function torsoProfile(b: Build): (y: number) => Prof {
  const sw = b.shoulderW
  const hw = b.hipW
  const t = b.torso
  const T: [number, number, number, number][] = [
    [-0.1, hw + 0.03, 0.092 * t, 0.01],
    [-0.03, hw + 0.052, 0.105 * t, 0.012],
    [0.06, hw + 0.04, 0.1 * t, 0.006],
    [0.13, sw * 0.6, 0.086 * t, 0],
    [0.21, sw * 0.76, 0.098 * t, -0.006],
    [0.3, sw - 0.026, 0.108 * t, -0.012],
    [0.355, sw - 0.034, 0.1 * t, -0.006],
    [0.4, sw * 0.5, 0.082 * t, 0],
    [0.44, 0.066 * Math.sqrt(t), 0.068 * Math.sqrt(t), 0],
  ]
  return y => {
    if (y <= T[0]![0]) return { rx: T[0]![1], rz: T[0]![2], cz: T[0]![3] }
    for (let i = 0; i < T.length - 1; i++) {
      const a = T[i]!
      const c = T[i + 1]!
      if (y <= c[0]) {
        const u = ss(a[0], c[0], y)
        return { rx: lerp(a[1], c[1], u), rz: lerp(a[2], c[2], u), cz: lerp(a[3], c[3], u) }
      }
    }
    const e = T[T.length - 1]!
    return { rx: e[1], rz: e[2], cz: e[3] }
  }
}

/** Torso pieces by bone: each spans a height range above the pelvis. Neighbours overlap a little. */
const PIECES: [BoneName, number, number][] = [
  ['pelvis', -0.1, 0.08],
  ['spine_01', 0.08, 0.19],
  ['spine_02', 0.19, 0.31],
  ['spine_03', 0.31, 0.44],
]

function torsoRings(rig: Rig, bone: BoneName, lo: number, hi: number, grow: (y: number) => number, step = 0.035): Ring[] {
  const prof = torsoProfile(rig.build)
  const by = rig.rest[bone].y - rig.build.hip
  const n = Math.max(2, Math.ceil((hi - lo) / step))
  const rings: Ring[] = []
  for (let i = 0; i <= n; i++) {
    const y = lo + ((hi - lo) * i) / n
    const p = prof(y)
    const g = grow(y)
    rings.push({ y: y * torsoK(rig.build) - by, rx: p.rx + g, rz: p.rz + g, cz: p.cz })
  }
  return rings
}

/** A shell around the torso for y in [lo, hi] above the pelvis, built per bone so it follows the spine. */
function torsoShell(rig: Rig, mat: THREE.Material, lo: number, hi: number, grow: (y: number) => number, o: { startCap?: 'flat' | 'round' | 'none'; endCap?: 'flat' | 'round' | 'none'; outline?: number } = {}): void {
  for (const [bone, a, c] of PIECES) {
    const l0 = Math.max(lo, a - 0.012)
    const h0 = Math.min(hi, c + 0.012)
    if (h0 - l0 < 0.02) continue
    const first = l0 <= lo + 1e-6
    const last = h0 >= hi - 1e-6
    const g = loft(torsoRings(rig, bone, l0, h0, grow), { seg: 10, power: 2.4, start: first ? (o.startCap ?? 'flat') : 'none', end: last ? (o.endCap ?? 'flat') : 'none' })
    attach(rig, bone, g, mat, ZERO, { skin: true, outline: o.outline ?? OL })
  }
}

/** Elliptical belt / sash ring that hugs the pelvis section at height yRel (above the pelvis bone). */
export function beltRing(rig: Rig, mat: THREE.Material, yRel: number, h: number, extra: number): void {
  const prof = torsoProfile(rig.build)
  const rings: Ring[] = []
  for (const dy of [-h / 2, -h / 2 + h * 0.15, h / 2 - h * 0.15, h / 2]) {
    const p = prof(yRel + dy)
    const g = hemGrow(yRel + dy) + 0.008 + extra - (Math.abs(dy) > h * 0.4 ? 0.003 : 0)
    rings.push({ y: (yRel + dy) * torsoK(rig.build), rx: p.rx + g, rz: p.rz + g, cz: p.cz })
  }
  attach(rig, 'pelvis', loft(rings, { seg: 12, power: 2.4, start: 'flat', end: 'flat' }), mat, ZERO, { skin: true, outline: OL_FINE })
}

// ---- limbs -------------------------------------------------------------------------------

/** A smooth tube along a bone to its child. prof: [t along the bone, radius]. */
function tube(rig: Rig, bone: BoneName, child: BoneName, prof: [number, number][], mat: THREE.Material, o: { seg?: number; start?: 'flat' | 'round' | 'none'; end?: 'flat' | 'round' | 'none'; outline?: number } = {}): void {
  const dir = rig.rest[child].clone().sub(rig.rest[bone])
  const len = dir.length()
  const g = loft(prof.map(([t, r]) => ({ y: t * len, rx: r, rz: r })), { seg: o.seg ?? 8, start: o.start ?? 'round', end: o.end ?? 'round' })
  g.applyQuaternion(alongDir(dir))
  attach(rig, bone, g, mat, ZERO, { skin: true, outline: o.outline ?? OL })
}

/** Fist with grouped fingers, in hand-bone space (outward is +x for the right hand). */
function fistGeometry(k: number, hs: number): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = []
  // box with u along the arm, h up, w across; k mirrors the left hand
  const box = (u: number, h: number, w: number, cu: number, cy: number, cz: number, tilt = 0): void => {
    const g = rbox(h * hs, u * hs, w * hs, 4, 6, true)
    g.rotateZ(-k * Math.PI / 2)
    if (tilt) g.rotateZ(tilt)
    g.translate(k * cu * hs, cy * hs, cz * hs)
    pieces.push(g)
  }
  box(0.068, 0.046, 0.078, 0.022, 0, 0) // palm and back of the hand
  const len = [0.05, 0.054, 0.052, 0.044]
  for (let i = 0; i < 4; i++) box(0.03, len[i]!, 0.0195, 0.062, -0.008 - (len[i]! - 0.05) * 0.3, -0.0295 + 0.0195 * i) // four curled fingers
  box(0.05, 0.024, 0.024, 0.04, -0.02, -0.049, -k * 0.2) // thumb across the front
  return mergeGeometries(pieces, false)!
}

/** Gloved or bare fist on a hand bone. */
export function fist(rig: Rig, side: 'l' | 'r', mat: THREE.Material): void {
  const k = side === 'l' ? -1 : 1
  const hs = Math.max(0.8, rig.build.hand / 0.09)
  attach(rig, `hand_${side}`, fistGeometry(k, hs), mat, ZERO, { skin: true, outline: OL_FINE })
}

// ---- head --------------------------------------------------------------------------------

function headGeometry(): THREE.BufferGeometry {
  const rings: Ring[] = []
  for (const deg of [16, 36, 58, 80, 100, 122, 144, 162]) {
    const phi = (deg * Math.PI) / 180
    const p = headPoint(phi, 0)
    // headPoint at theta 0 gives the +x extent of this height
    rings.push({ y: p.y, rx: p.x, rz: Math.abs(p.x) * (HEAD.rz / HEAD.rx) })
  }
  return loft(rings.reverse(), { seg: 18, start: 'flat', end: 'flat' })
}

/** The face decal: a curved patch that hugs the front of the head. */
function facePatch(L: Look): THREE.Mesh {
  const nx = 18
  const ny = 10
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= ny; j++) {
    const v = j / ny
    const y = FACE_TOP - v * FACE_H // relative to the head centre
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * FACE_W
      const nyy = y / HEAD.ry
      const tp = taper(nyy)
      const dx = x / (HEAD.rx * tp)
      const dz = -Math.sqrt(Math.max(0.03, 1 - nyy * nyy - dx * dx))
      pos.push(x, HEAD.cy + y, dz * HEAD.rz * tp - 0.0045)
      uv.push((FACE_W / 2 - x) / FACE_W, 1 - v)
    }
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i
      idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m = new THREE.MeshBasicMaterial({ map: faceTexture({ ...L.eyes, skin: L.skin }), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  return new THREE.Mesh(g, m)
}

// ---- hair --------------------------------------------------------------------------------

const hex = (n: number): THREE.Color => new THREE.Color(n)
const shade = (c: THREE.Color, k: number): THREE.Color => c.clone().multiplyScalar(k)

/** Lowest hair line (degrees from the crown) by angle from the face: high forehead, clear ears, low nape. */
function cutDeg(az: number): number {
  const T: [number, number][] = [[0, 54], [1.0, 66], [1.4, 78], [1.75, 100], [2.2, 122], [2.7, 134], [3.1416, 140]]
  for (let i = 0; i < T.length - 1; i++) if (az <= T[i + 1]![0]) return lerp(T[i]![1], T[i + 1]![1], ss(T[i]![0], T[i + 1]![0], az))
  return 138
}

function hairCap(top: THREE.Color, root: THREE.Color): THREE.BufferGeometry {
  const N = 16
  const M = 6
  const pos: number[] = []
  const col: number[] = []
  const uv: number[] = [0.5, 0]
  const idx: number[] = []
  const front = (3 * Math.PI) / 2
  const crown = headPoint(0, 0, 1.08)
  pos.push(crown.x, crown.y, crown.z)
  col.push(top.r, top.g, top.b)
  for (let i = 1; i <= M; i++)
    for (let j = 0; j < N; j++) {
      const th = (j / N) * Math.PI * 2
      const az = Math.abs(((th - front + Math.PI * 3) % (Math.PI * 2)) - Math.PI) // 0 at the face, pi at the back
      const cut = (cutDeg(az) * Math.PI) / 180
      const phi = cut * (i / M)
      const p = headPoint(phi, th, 1.05 + 0.03 * Math.max(0, Math.cos(phi)))
      pos.push(p.x, p.y, p.z)
      uv.push(j / N, i / M)
      const c = top.clone().lerp(root, ss(0.5, 1, i / M))
      col.push(c.r, c.g, c.b)
    }
  const at = (i: number, j: number): number => 1 + (i - 1) * N + (j % N)
  for (let j = 0; j < N; j++) idx.push(0, at(1, j + 1), at(1, j))
  for (let i = 1; i < M; i++)
    for (let j = 0; j < N; j++) idx.push(at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), at(i, j + 1))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A fringe strand: a flat pointed ribbon that follows the forehead from the hairline down to tipY. */
function fringeStrand(az: number, sweep: number, tipY: number, w: number, root: THREE.Color, mid: THREE.Color, tip: THREE.Color): THREE.BufferGeometry {
  const phi0 = 0.55
  const phi1 = Math.acos(Math.max(-1, Math.min(1, (tipY - HEAD.cy) / (HEAD.ry * 1.13))))
  const N = 6
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const phi = phi0 + (phi1 - phi0) * t
    const th = (3 * Math.PI) / 2 + az + sweep * t * t
    const k = 1.08 + 0.07 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.75)
    const half = (w * (1 - Math.pow(t, 2.2)) + 0.0008) / Math.max(0.05, HEAD.rx * Math.sin(phi))
    const c = root.clone().lerp(mid, ss(0, 0.5, t)).lerp(tip, ss(0.55, 1, t))
    // left edge, raised spine, right edge
    for (const [o, lift] of [[-half, 0], [0, 0.05], [half, 0]] as const) {
      const p = headPoint(phi, th + o, k + lift * (1 - t))
      pos.push(p.x, p.y, p.z)
      col.push(c.r, c.g, c.b)
      uv.push(t, o)
    }
  }
  for (let i = 0; i < N; i++)
    for (let e = 0; e < 2; e++) {
      const a = i * 3 + e, b = a + 1, c = a + 3, d = a + 4
      idx.push(a, b, c, b, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // make sure the front faces look away from the head
  const n = g.getAttribute('normal')
  if (n.getZ(4) > 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  return g
}

/** One blade of hair: rooted on the scalp, flat, curved back and down, ending in a point. */
function hairBlade(yaw: number, pitch: number, len: number, w: number, tipFrac: number, root: THREE.Color, mid: THREE.Color, tip: THREE.Color): THREE.BufferGeometry {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
  const inv = q.clone().invert()
  const dir = V(0, 1, 0).applyQuaternion(q)
  const phi = Math.acos(Math.max(-1, Math.min(1, dir.y)))
  const theta = Math.atan2(dir.z, dir.x)
  const base = headPoint(phi, theta, 0.93)
  // the flow of the hair: down, and back over the head for the locks on top
  const flow = V(0, -1, dir.y > 0.55 ? 0.75 : 0.2).normalize().applyQuaternion(inv)
  const bend = (0.46 + 0.34 * Math.min(1, Math.abs(pitch) / 1.1)) * len
  const T = [-0.03 / Math.max(len, 0.05), 0.22, 0.48, 0.76, 1]
  const W = [0.85, 1.05, 0.9, 0.52, 0.02]
  const rings: Ring[] = T.map((t, i) => {
    const tt = Math.max(0, t)
    return { y: t * len * (1 - 0.12 * tt * Math.max(0, -flow.y)), rx: w * W[i]!, rz: w * 0.5 * W[i]!, cx: flow.x * bend * tt * tt, cz: flow.z * bend * tt * tt }
  })
  const tf = Math.max(0.3, tipFrac)
  const g = loft(rings, {
    seg: 4,
    start: 'flat',
    end: 'flat',
    color: t => {
      const a = 1 - tf
      return t < a ? root.clone().lerp(mid, ss(0, a, t)) : mid.clone().lerp(tip, ss(a, 1, t))
    },
  })
  g.applyQuaternion(q)
  g.translate(base.x, base.y, base.z)
  return g
}

/**
 * Where hair may go, in the head space the hair is authored in (HEAD units, before the MakeHuman head fit).
 * hairline: hair in front of the face stops at this height (the forehead stays visible).
 * hat: hair inside the hat volume is pulled under the crown, so no lock pokes through the hat.
 */
export type HairFit = {
  hairline?: number
  hat?: { bottom: number; top: number; cx: number; cz: number; radius: (y: number) => number }
}

/** Squash hair vertices into the allowed space. Front bangs end at the hairline; nothing leaves the hat. */
export function fitHair(g: THREE.BufferGeometry, fit: HairFit): void {
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    if (fit.hairline !== undefined && y < fit.hairline && z < 0) {
      // front of the face (z < 0); temples and sides keep their length
      const w = ss(-0.15 * HEAD.rz, -0.55 * HEAD.rz, z) * (1 - ss(0.55 * HEAD.rx, 0.72 * HEAD.rx, Math.abs(x))) // full strength over both eyes
      y += (fit.hairline - (fit.hairline - y) * 0.12 - y) * w
    }
    const h = fit.hat
    if (h && y > h.bottom) {
      const yy = Math.min(y, h.top - 0.004)
      const R = h.radius(yy) * (y > h.top - 0.004 ? 0.8 : 0.88) // inside the faceted hat sides (8 sides: cos(pi/8) = 0.92)
      const dx = x - h.cx, dz = z - h.cz
      const r = Math.hypot(dx, dz)
      if (r > R) {
        x = h.cx + (dx * R) / r
        z = h.cz + (dz * R) / r
      }
      y = yy
    }
    pos.setXYZ(i, x, y, z)
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
}

export function buildHair(rig: Rig, L: Look, fit: HairFit = {}): void {
  const mat = toon(0xffffff, { vertexColors: true })
  const hair = hex(L.hair)
  const tip0 = hex(L.hairTip)
  const root = shade(hair, 0.72)
  // when tip and base colour match, still lighten the tips a little
  const tip = tip0.getHex() === hair.getHex() ? tip0.clone().lerp(new THREE.Color(0xffffff), 0.12) : tip0
  const cap = hairCap(shade(hair, 1.04), root)
  fitHair(cap, fit)
  attach(rig, 'head', cap, mat, ZERO, { skin: true, outline: OL_FINE })
  // every lock of the data becomes a tuft: one long blade and two shorter ones beside it, so the hair reads
  // as strands and not as solid cones. The offsets are fixed by the lock's index (no randomness).
  let n = 0
  for (const [yaw, pitch, len, r, tf] of L.hairLocks ?? []) {
    const j = ((n++ * 0.618) % 1) - 0.5
    const spread = Math.min(0.75, (r * 0.75) / HEAD.rx / Math.max(0.35, Math.abs(Math.sin(pitch))))
    const tuft: [number, number, number, number][] = [
      [yaw + j * 0.16, pitch + j * 0.12, len * (1.05 + j * 0.2), r * 1.12],
      [yaw + spread, pitch + 0.14 - j * 0.1, len * (0.84 - j * 0.16), r * 0.88],
      [yaw - spread, pitch - 0.08 + j * 0.1, len * (0.76 + j * 0.14), r * 0.82],
    ]
    // the ink outline only on the leading blade: it doubles the triangles
    // heads with many data locks are dense already: two blades per lock are enough there
    ;(L.hairLocks!.length > 16 ? tuft.slice(0, 2) : tuft).forEach(([ty, tp, tl, tw], i) => {
      const g = hairBlade(ty, tp, tl, tw, tf, root, hair, tip)
      fitHair(g, fit)
      attach(rig, 'head', g, mat, ZERO, { skin: true, outline: i === 0 ? 0.0032 : 0 })
    })
  }
  // a fringe for every head whose data has locks that fall forward: uneven pointed strands down to the brows
  if ((L.hairLocks ?? []).some(([yaw, pitch]) => pitch < -0.1 && Math.abs(yaw) < 1)) {
    const low = (fit.hairline ?? HEAD.cy + 0.03) - 0.012
    // [azimuth from the nose, how far below the hairline, half width, sideways sweep]
    const fringe: [number, number, number, number][] = [
      [0.04, 1, 0.03, 0.22], [0.34, 0.55, 0.027, 0.2], [-0.3, 0.75, 0.028, -0.06], [0.64, 0.8, 0.025, 0.14], [-0.62, 0.9, 0.025, -0.16],
      [0.92, 1.5, 0.022, 0.06], [-0.92, 1.6, 0.022, -0.06],
    ]
    for (const [az, drop, w, sweep] of fringe) {
      const g = fringeStrand(az, sweep, low - (drop - 0.8) * 0.022, w, root, hair, tip)
      if (fit.hat) fitHair(g, { hat: fit.hat })
      attach(rig, 'head', g, mat, ZERO, { skin: true, outline: 0.0028 })
    }
  }
}

// ---- the body ----------------------------------------------------------------------------

export type BodyOpts = {
  /** colour of the torso garment (a shell over the chest); omitted = bare chest */
  garment?: number
  /** glove colour for the fists; omitted = skin */
  glove?: number
}

export function buildBody(rig: Rig, L: Look, o: BodyOpts = {}): void {
  const b = rig.build
  const lt = b.limb
  const skin = toon(L.skin)
  // head, ears, nose, face
  attach(rig, 'head', headGeometry(), skin, ZERO, { skin: true, outline: OL })
  const ear = ellipsoid(0.011, 0.03, 0.02, 7)
  for (const k of [-1, 1]) attach(rig, 'head', ear.clone(), skin, V(k * HEAD.rx * 0.97, HEAD.cy - 0.006, 0.006), { skin: true, outline: OL_FINE })
  attach(rig, 'head', ellipsoid(0.011, 0.016, 0.014, 6), skin, V(0, HEAD.cy - 0.034, -HEAD.rz * 0.93), { skin: true, outline: 0 })
  rig.bones.head.add(facePatch(L))
  // neck: flares into the shoulders
  const ts = Math.sqrt(b.torso)
  const nb = rig.rest.head.y - rig.rest.neck_01.y
  attach(rig, 'neck_01', loft([{ y: -0.05, rx: 0.07 * ts, rz: 0.066 * ts }, { y: 0.02, rx: 0.058 * ts, rz: 0.056 * ts }, { y: nb + 0.03, rx: 0.054 * ts, rz: 0.054 * ts }], { seg: 8 }), skin, ZERO, { skin: true, outline: OL })
  // torso under the clothes
  torsoShell(rig, skin, o.garment !== undefined ? 0.31 : 0.07, 0.44, () => 0, { startCap: 'none', endCap: 'flat', outline: o.garment !== undefined ? OL : OL })
  // arms: shoulder cap blends into the torso, elbow ball hides the bend
  for (const s of ['l', 'r'] as const) {
    tube(rig, `upperarm_${s}`, `lowerarm_${s}`, [[0, 0.05 * lt], [0.1, 0.054 * lt], [0.4, 0.044 * lt], [0.8, 0.04 * lt], [1, 0.039 * lt]], skin, { start: 'round', end: 'round' })
    tube(rig, `lowerarm_${s}`, `hand_${s}`, [[0, 0.039 * lt], [0.25, 0.042 * lt], [0.6, 0.036 * lt], [1.05, 0.03 * lt]], skin, { start: 'round', end: 'flat' })
    fist(rig, s, o.glove !== undefined ? toon(o.glove) : skin)
  }
  if (o.garment !== undefined) garment(rig, o.garment)
}

/** Torso garment: a shell with thickness, a loose flared hem and a hem band. */
function garment(rig: Rig, colour: number): void {
  const mat = toon(colour)
  torsoShell(rig, mat, 0.04, 0.43, hemGrow, { startCap: 'flat', endCap: 'flat' })
}

/** How far the garment stands off the body at height y: thickness plus a loose flare at the hem. */
const hemGrow = (y: number): number => 0.009 + 0.012 * (1 - ss(0.04, 0.1, y))

export function buildLegs(rig: Rig, L: Look): void {
  const b = rig.build
  const lt = b.limb
  const baggy = 1 + ((L.pantsBaggy ?? 1.2) - 1) * 0.55 // M6: less sack, more leg
  const pants = toon(L.pants)
  const shoeCol = L.bare ? L.skin : L.shoes
  const upper = toon(shoeCol)
  const sole = toon(L.bare ? L.skin : new THREE.Color(L.shoes).multiplyScalar(0.45).getHex())
  // pelvis: the pants top, continuous with the legs
  torsoShell(rig, pants, -0.1, 0.092, () => 0.007, { startCap: 'round', endCap: 'none', outline: 0.007 })
  const ctl = (c: number[], t: number): number => {
    const x = t * (c.length - 1)
    const i = Math.min(c.length - 2, Math.floor(x))
    return lerp(c[i]!, c[i + 1]!, ss(0, 1, x - i))
  }
  const knee = (0.074 + 0.075 * (baggy - 1)) * lt
  const thigh = [0.09 * lt, 0.098 * (0.5 + baggy / 2) * lt, 0.092 * (0.4 + baggy * 0.6) * lt, knee]
  const calf = [knee, 0.098 * baggy * lt, 0.086 * baggy * lt, 0.054 * lt]
  const fold = (t: number, ph: number): number => 1 + 0.03 * Math.max(0, baggy - 0.95) * Math.sin(t * Math.PI * 3.2 + ph)
  for (const s of ['l', 'r'] as const) {
    const k = s === 'l' ? -1 : 1
    const tp: [number, number][] = [0, 0.17, 0.34, 0.5, 0.67, 0.84, 1].map(t => [t, ctl(thigh, t) * fold(t, 0.4)])
    tube(rig, `thigh_${s}`, `calf_${s}`, tp, pants, { seg: 9, start: 'round', end: 'round' })
    const len = rig.rest[`calf_${s}`].distanceTo(rig.rest[`foot_${s}`])
    const ext = 0.012 / len
    const cp: [number, number][] = [0, 0.17, 0.34, 0.5, 0.67, 0.86].map(t => [t, ctl(calf, t) * fold(t, 2.2)])
    cp.push([0.9, calf[3]! + 0.008], [1 + ext, calf[3]! + 0.008])
    tube(rig, `calf_${s}`, `foot_${s}`, cp, pants, { seg: 9, start: 'round', end: 'flat' })
    shoe(rig, s, upper, sole, L.bare === true)
    void k
  }
}

/** Shoe: shaped upper with a toe cap rise and a thick sole. Heel behind the ankle, toes toward -z. */
function shoe(rig: Rig, s: 'l' | 'r', upper: THREE.Material, sole: THREE.Material, bare: boolean): void {
  const lt = Math.sqrt(rig.build.limb)
  const bot = -0.05
  // d forward from the heel, half width, top height (relative to the ankle bone)
  const T: [number, number, number][] = [
    [0.0, 0.03, 0.016],
    [0.035, 0.042, 0.034],
    [0.09, 0.042, 0.022],
    [0.14, 0.045, -0.004],
    [0.2, 0.049, -0.026],
    [0.245, 0.043, -0.032],
    [0.275, 0.03, -0.038],
  ]
  const rings = T.map(([d, w, top]) => ({ y: d * 0.8, rx: w * lt, rz: (top - bot) / 2, cz: (top + bot) / 2 }))
  const g = loft(rings, { seg: 8, power: 2.6, start: 'round', end: 'round' })
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0, 0.04)
  attach(rig, `foot_${s}`, g, upper, ZERO, { skin: true, outline: OL })
  if (!bare) {
    const sr = T.map(([d, w]) => ({ y: d * 0.8 + 0.003, rx: (w + 0.005) * lt, rz: 0.0105, cz: -0.0595 }))
    sr.unshift({ y: -0.006, rx: 0.026 * lt, rz: 0.0105, cz: -0.0595 })
    const sg = loft(sr, { seg: 8, power: 3, start: 'flat', end: 'flat' })
    sg.rotateX(-Math.PI / 2)
    sg.translate(0, 0, 0.04)
    attach(rig, `foot_${s}`, sg, sole, ZERO, { skin: true, outline: OL_FINE })
  }
}
