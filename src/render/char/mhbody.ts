// MakeHuman bodies (CC0, MPFB 2): the anatomy under every hero. Exported by tools/export-bodies.py to
// public/bodies/<name>.bin + bodies.json. The mesh is skinned to the game rig with MakeHuman's own weights,
// and the rig's rest pose is the MakeHuman skeleton (T-pose). Clothes are code-built shells cut from the
// body mesh itself (so they always fit), eyes and brows are code-built too (CLAUDE.md rule 5).
// Render only. When the bodies are not loaded, look.ts falls back to the old code-built body.
import * as THREE from 'three/webgpu'
import type { Look } from '../../data/heroes/look'
import { BONE_NAMES, type BoneName, type Build } from './rig'
import { coatSkirt } from './outfits/coat'
import { clothShell, type ShellSpec } from './outfits/shell'
import { stylizeBody } from './stylize'

export type BodyName = 'male_slim' | 'male_normal' | 'male_heavy' | 'female_slim' | 'female_normal'

type Manifest = {
  format: string
  bones: string[]
  bodies: Record<string, {
    verts: number
    indices: number
    /** fist morph target: number of vertices that move */
    fist?: number
    height: number
    bones: Record<string, [number, number, number]>
    eyes: { l: [number, number, number]; r: [number, number, number]; radius: number }
    mouth: [number, number, number]
    headBox: [[number, number, number], [number, number, number]]
  }>
}

export type MHBody = {
  name: string
  height: number
  rest: Record<BoneName, THREE.Vector3>
  build: Build
  pos: Float32Array
  nrm: Float32Array
  /** 4 per vertex, index into BONE_NAMES */
  joints: Uint16Array
  weights: Float32Array
  index: Uint16Array
  eyes: { l: THREE.Vector3; r: THREE.Vector3; radius: number }
  mouth: THREE.Vector3
  /** skull above the eyes: centre (world rest) and half sizes, for fitting the code-built hair */
  skull: { c: THREE.Vector3; r: THREE.Vector3 }
  /** face surface points on the midline (world rest): nose tip, front of the lips; chin height */
  face: { nose: THREE.Vector3; lips: THREE.Vector3; chinY: number; eyeZ: number; browZ: number }
  /** fist morph target (sparse, both hands): vertex index, position and normal deltas (3 per vertex) */
  fist?: { idx: Uint32Array; dp: Float32Array; dn: Float32Array }
}

let BODIES: Partial<Record<BodyName, MHBody>> = {}

/** Parse the manifest and the .bin files (shared by the browser loader and the test loader). */
export function parseBodies(manifest: Manifest, bins: Record<string, ArrayBuffer>): Partial<Record<BodyName, MHBody>> {
  if (manifest.format !== 'brawlkai-mhbody-1') throw new Error(`unknown body format ${manifest.format}`)
  if (manifest.bones.join() !== BONE_NAMES.join()) throw new Error('body bone order does not match the rig')
  const out: Partial<Record<BodyName, MHBody>> = {}
  for (const [name, m] of Object.entries(manifest.bodies)) {
    const buf = bins[name]
    if (!buf) continue
    const nv = m.verts
    let o = 0
    let pos = new Float32Array(buf, o, nv * 3); o += nv * 12
    let nrm = new Float32Array(buf, o, nv * 3); o += nv * 12
    const joints = new Uint16Array(buf, o, nv * 4); o += nv * 8
    const weights = new Float32Array(buf, o, nv * 4); o += nv * 16
    const index = new Uint16Array(buf, o, m.indices); o += m.indices * 2
    o += o % 4 // padding before the Float32 data
    let fist: MHBody['fist']
    if (m.fist) {
      const idx = new Uint32Array(buf, o, m.fist); o += m.fist * 4
      const dp = new Float32Array(buf, o, m.fist * 3); o += m.fist * 12
      const dn = new Float32Array(buf, o, m.fist * 3); o += m.fist * 12
      fist = { idx, dp, dn }
    }
    const rest = {} as Record<BoneName, THREE.Vector3>
    for (const b of BONE_NAMES) rest[b] = new THREE.Vector3(...m.bones[b]!)
    const eyes = { l: new THREE.Vector3(...m.eyes.l), r: new THREE.Vector3(...m.eyes.r), radius: m.eyes.radius }
    ;({ pos, nrm } = stylizeBody({ pos, nrm, joints, weights, index, eyeY: eyes.l.y, eyeX: Math.abs(eyes.l.x), rest: b => rest[b], male: name.startsWith('male') }) as { pos: Float32Array<ArrayBuffer>; nrm: Float32Array<ArrayBuffer> })
    out[name as BodyName] = {
      name, height: m.height, rest, build: buildOf(rest), pos, nrm, joints, weights, index, eyes,
      mouth: new THREE.Vector3(...m.mouth), skull: skullOf(pos, joints, weights, eyes.l.y),
      face: faceOf(pos, joints, weights, eyes.l, eyes.radius, m.mouth[1]),
      fist,
    }
  }
  return out
}

/** Load public/bodies once (call before building heroes). A failure leaves the code-built bodies in use. */
export async function loadBodies(base = '/bodies/'): Promise<void> {
  const manifest = (await (await fetch(`${base}bodies.json`)).json()) as Manifest
  const bins: Record<string, ArrayBuffer> = {}
  await Promise.all(Object.keys(manifest.bodies).map(async n => (bins[n] = await (await fetch(`${base}${n}.bin`)).arrayBuffer())))
  BODIES = parseBodies(manifest, bins)
}

export function setBodies(b: Partial<Record<BodyName, MHBody>>): void {
  BODIES = b
}

/** The body for a look: sex and build. null when the bodies are not loaded. */
export function bodyFor(L: Look): MHBody | null {
  const sex = L.sex ?? 'male'
  const build = sex === 'female' && L.build === 'heavy' ? 'normal' : L.build
  return BODIES[`${sex}_${build}` as BodyName] ?? BODIES[`${sex}_normal` as BodyName] ?? null
}

/** Build numbers the code-built parts read, measured from the MakeHuman skeleton. */
function buildOf(r: Record<BoneName, THREE.Vector3>): Build {
  const hip = r.pelvis.y
  return {
    hip,
    hipW: Math.abs(r.thigh_l.x),
    shoulderW: Math.abs(r.upperarm_l.x),
    chest: r.spine_03.y - hip,
    neck: r.neck_01.y - hip,
    arm: r.upperarm_l.distanceTo(r.lowerarm_l),
    fore: r.lowerarm_l.distanceTo(r.hand_l),
    hand: 0.09,
    foot: r.foot_l.y,
    toe: Math.abs(r.ball_l.z - r.foot_l.z),
    limb: 1,
    torso: 1,
  }
}

/** Bounds of the head-weighted vertices above the eyes (the cranium). */
function skullOf(pos: Float32Array, joints: Uint16Array, weights: Float32Array, eyeY: number): { c: THREE.Vector3; r: THREE.Vector3 } {
  const head = BONE_NAMES.indexOf('head')
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.length / 3; i++) {
    if (pos[i * 3 + 1]! < eyeY) continue
    let w = 0
    for (let k = 0; k < 4; k++) if (joints[i * 4 + k] === head) w += weights[i * 4 + k]!
    if (w > 0.5) box.expandByPoint(v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!))
  }
  const c = box.getCenter(new THREE.Vector3())
  const r = box.getSize(new THREE.Vector3()).multiplyScalar(0.5)
  // the box starts at the eyes: the skull centre sits lower, its height radius is the crown above the centre
  c.y = eyeY + 0.01
  r.y = box.max.y - c.y
  return { c, r }
}

/** Front-most midline points of the nose and the lips, and the chin height (lowest front head vertex). */
function faceOf(pos: Float32Array, joints: Uint16Array, weights: Float32Array, eye: THREE.Vector3, er: number, mouthY: number): MHBody['face'] {
  const head = BONE_NAMES.indexOf('head')
  const eyeY = eye.y
  const nose = new THREE.Vector3(0, 0, 9), lips = new THREE.Vector3(0, 0, 9)
  let chinY = 9, eyeZ = 9, browZ = 9
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!
    let w = 0
    for (let k = 0; k < 4; k++) if (joints[i * 4 + k] === head) w += weights[i * 4 + k]!
    if (w < 0.5) continue
    if (Math.abs(x) < 0.004 && y < eyeY - 0.01 && y > eyeY - 0.06 && z < nose.z) nose.set(x, y, z)
    if (Math.abs(x) < 0.004 && Math.abs(y - mouthY) < 0.012 && z < lips.z) lips.set(x, y, z)
    if (z < -0.04 && Math.abs(x) < 0.03) chinY = Math.min(chinY, y)
    // the face surface over the eye opening (lids included) and over the brow, left side (mirror for the right)
    if (Math.abs(x - eye.x) < er * 0.9 && Math.abs(y - eyeY) < er * 0.45) eyeZ = Math.min(eyeZ, z)
    if (Math.abs(x - eye.x) < er * 0.9 && Math.abs(y - (eyeY + er * 1.35)) < er * 0.3) browZ = Math.min(browZ, z)
  }
  nose.x = lips.x = 0
  return { nose, lips, chinY, eyeZ, browZ }
}

const LIMB_CHILD: Partial<Record<BoneName, BoneName>> = {
  upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r',
  thigh_l: 'calf_l', calf_l: 'foot_l', thigh_r: 'calf_r', calf_r: 'foot_r',
}

/**
 * The skin of a limb at a point (rest, world): the bone axis point next to it and the skin radius there,
 * in the direction of the point (dir) or, without a direction, the radius a ring must have to go round it.
 * null when the bone is not a limb.
 */
export function limbSurface(mh: MHBody, bone: BoneName, p: THREE.Vector3, ring: boolean): { axis: THREE.Vector3; dir: THREE.Vector3; r: number } | null {
  const child = LIMB_CHILD[bone]
  if (!child) return null
  const a = mh.rest[bone], ax = mh.rest[child].clone().sub(a)
  const len = ax.length()
  ax.divideScalar(len)
  const t = Math.max(0, Math.min(len, p.clone().sub(a).dot(ax)))
  const axis = a.clone().addScaledVector(ax, t)
  const dir = p.clone().sub(axis)
  dir.addScaledVector(ax, -dir.dot(ax))
  const hasDir = dir.lengthSq() > 1e-8
  dir.normalize()
  const bi = ids(bone)
  const v = new THREE.Vector3()
  let best = 0, bestDot = -2
  const radii: number[] = []
  // a thin slab across the limb; wider where the mesh rings are far apart (lower shin, forearm)
  for (const slab of [0.012, 0.025, 0.04]) {
    radii.length = 0
    best = 0
    bestDot = -2
    for (let i = 0; i < mh.pos.length / 3; i++) {
      v.set(mh.pos[i * 3]!, mh.pos[i * 3 + 1]!, mh.pos[i * 3 + 2]!).sub(axis)
      if (Math.abs(v.dot(ax)) > slab || weightOn(mh, i, bi) < 0.3) continue
      v.addScaledVector(ax, -v.dot(ax))
      const r = v.length()
      radii.push(r)
      if (hasDir && !ring) {
        const d = v.dot(dir) / Math.max(r, 1e-6)
        if (d > bestDot) (bestDot = d), (best = r)
      }
    }
    if (radii.length >= 8) break
  }
  if (!radii.length) return null
  radii.sort((x, y) => x - y)
  return { axis, dir, r: ring || !hasDir ? radii[Math.floor(radii.length * 0.95)]! : best }
}

/** Darker skin just under the jaw (anime neck shadow): makes the jaw line read from the front. */
export function jawShadow(mh: MHBody): THREE.BufferGeometry | null {
  const neck = ids('neck_01', 'spine_03'), head = ids('head')
  const top = mh.face.chinY + 0.004, bottom = mh.face.chinY - 0.05
  return bodyShell(mh, i => {
    const x = mh.pos[i * 3]!, y = mh.pos[i * 3 + 1]!, z = mh.pos[i * 3 + 2]!
    if (y > top || y < bottom || z > -0.005 || Math.abs(x) > 0.06) return -1
    return weightOn(mh, i, neck) + weightOn(mh, i, head) > 0.5 ? 0.0012 : -1
  })
}

// ---- geometry ---------------------------------------------------------------------------

/** Weight of vertex i on the given bones. */
function weightOn(mh: MHBody, i: number, bones: readonly number[]): number {
  let w = 0
  for (let k = 0; k < 4; k++) if (bones.includes(mh.joints[i * 4 + k]!)) w += mh.weights[i * 4 + k]!
  return w
}
const ids = (...names: BoneName[]): number[] => names.map(n => BONE_NAMES.indexOf(n))

/**
 * A skinned shell of the body: the triangles whose three vertices are selected, pushed out along the normals by
 * `out(i)` metres. out(i) < 0 drops the vertex. Positions are in the rig's rest space (skinIndex = BONE_NAMES index).
 */
export function bodyShell(mh: MHBody, out: (i: number) => number): THREE.BufferGeometry | null {
  const nv = mh.pos.length / 3
  const keep = new Int32Array(nv).fill(-1)
  const off = new Float32Array(nv)
  let n = 0
  for (let i = 0; i < nv; i++) {
    const d = out(i)
    if (d >= 0) {
      keep[i] = n++
      off[i] = d
    }
  }
  const idx: number[] = []
  for (let t = 0; t < mh.index.length; t += 3) {
    const a = keep[mh.index[t]!]!, b = keep[mh.index[t + 1]!]!, c = keep[mh.index[t + 2]!]!
    if (a >= 0 && b >= 0 && c >= 0) idx.push(a, b, c)
  }
  if (!idx.length) return null
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
  for (let i = 0; i < nv; i++) {
    const j = keep[i]!
    if (j < 0) continue
    for (let d = 0; d < 3; d++) {
      nrm[j * 3 + d] = mh.nrm[i * 3 + d]!
      pos[j * 3 + d] = mh.pos[i * 3 + d]! + mh.nrm[i * 3 + d]! * off[i]!
    }
    for (let k = 0; k < 4; k++) {
      si[j * 4 + k] = mh.joints[i * 4 + k]!
      sw[j * 4 + k] = mh.weights[i * 4 + k]!
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1))
  if (mh.fist) {
    // fist morph target (morph 0): the shell moves with the hand; its offset along the normal turns with the normal
    const mp = new Float32Array(n * 3), mn = new Float32Array(n * 3)
    const f = mh.fist
    for (let k = 0; k < f.idx.length; k++) {
      const j = keep[f.idx[k]!]!
      if (j < 0) continue
      for (let d = 0; d < 3; d++) {
        mp[j * 3 + d] = f.dp[k * 3 + d]! + f.dn[k * 3 + d]! * off[f.idx[k]!]!
        mn[j * 3 + d] = f.dn[k * 3 + d]!
      }
    }
    g.morphAttributes.position = [new THREE.BufferAttribute(mp, 3)]
    g.morphAttributes.normal = [new THREE.BufferAttribute(mn, 3)]
    g.morphTargetsRelative = true // deltas, not absolute positions
  }
  return g
}

const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type Outfit = {
  /** shirt colour: covers the torso (no sleeves); undefined = bare chest */
  top?: number
  /** how far the shirt covers the shoulder cap: the arm skin weight it may reach above the armpit (0.45 = none) */
  shoulder?: number
  pants: number
  /** 1 = tight; the look's pantsBaggy */
  baggy: number
  shoes?: number
  sole?: number
  glove?: number
  /** open jacket over the top: sleeve end 0 (shoulder) to 1 (wrist), rolled cuff colour, hem below the waist (m), half front gap (m) */
  jacket?: { color: number; sleeve: number; roll?: number; hem: number; open: number; trim?: number; fit?: boolean }
  /** long coat skirt from the waist: length (m), hem flare (m), half front gap at the hem (radians), trim colour */
  coat?: { color: number; len: number; flare: number; open: number; trim?: number }
  /** trousers gathered into a ribbed cuff at the ankle */
  cuff?: boolean
  /** boot shaft height above the ankle (m); wraps: ridges of wrapped cloth */
  boots?: { h: number; wraps?: boolean }
}

/** How far the trousers stand off the skin at height y (leg: the vertex's weight on the leg bones, 0..1). */
export function pantsOffset(mh: MHBody, baggy: number, y: number, leg = 1): number {
  const r = mh.rest
  const waist = r.pelvis.y + 0.09, knee = r.calf_l.y, cuff = r.foot_l.y + 0.05
  const puff = Math.max(0, baggy - 1)
  // Cloth hangs from the hip and the knee: it stands off most where the leg is thinnest (behind the knee
  // and above the ankle), so the outline falls in one line instead of following each muscle.
  const hipFade = 1 - ss(knee + 0.12, waist, y)
  const knees = 1 - ss(0.0, 0.16, Math.abs(y - knee))
  const shin = ss(cuff, cuff + 0.14, y) * (1 - ss(knee - 0.12, knee + 0.02, y))
  return 0.008 + puff * leg * (0.026 * hipFade + 0.012 * knees + 0.03 * shin)
}

/** A clothing shell: geometry, colour, and whether it gets an outline hull (linings do not). */
export type OutfitShell = [THREE.BufferGeometry, number, boolean]

/**
 * The clothing shells of an outfit. Shirt and trousers are cloth with thickness (outer surface, lining, rim),
 * cut along smooth lines and standing off the skin, looser toward the hems. Shoes, soles and gloves hug the body.
 */
export function outfitShells(mh: MHBody, o: Outfit): OutfitShell[] {
  const r = mh.rest
  const y = (i: number): number => mh.pos[i * 3 + 1]!
  const armB = ids('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r')
  const handB = ids('hand_l', 'hand_r')
  const footB = ids('foot_l', 'foot_r', 'ball_l', 'ball_r')
  const legB = ids('thigh_l', 'thigh_r', 'calf_l', 'calf_r')
  const ankle = r.foot_l.y
  const bootTop = o.boots && o.shoes !== undefined ? ankle + o.boots.h : -1
  // the trouser hem: just above the ankle, or tucked into a tall boot
  const cuff = bootTop > ankle + 0.07 ? bootTop - 0.025 : ankle + 0.05
  const waist = r.pelvis.y + 0.09
  const out: OutfitShell[] = []
  const push = (g: THREE.BufferGeometry | null, c: number, outline = true): void => {
    if (g) out.push([g, c, outline])
  }
  const cloth = (spec: ShellSpec, c: number): void => {
    const sh = clothShell(mh, spec)
    if (!sh) return
    push(sh.outer, c)
    push(sh.inner, new THREE.Color(c).multiplyScalar(0.62).getHex(), false)
  }
  const kneeD = (i: number): number => Math.min(dist(mh, i, r.calf_l), dist(mh, i, r.calf_r))
  // joggers: the leg bunches a little above a gathered cuff, then pulls in to it
  const gather = (yy: number): number => (o.cuff ? 0.012 * ss(cuff + 0.03, cuff + 0.07, yy) * (1 - ss(cuff + 0.1, cuff + 0.2, yy)) - 0.01 * (1 - ss(cuff, cuff + 0.05, yy)) : 0)
  // trousers: hip to just above the ankle, a finger's width off the skin; baggy trousers puff out at mid-thigh and mid-calf
  cloth({
    thick: 0.005,
    field: i => Math.min(waist - y(i), y(i) - cuff, 0.3 - weightOn(mh, i, armB)),
    off: i => Math.max(0.006, pantsOffset(mh, o.baggy, y(i), weightOn(mh, i, legB)) + 0.007 + 0.006 * (1 - ss(0.04, 0.12, kneeD(i))) * weightOn(mh, i, legB) + gather(y(i)) * weightOn(mh, i, legB)),
    // loose cloth does not pinch at the crotch and the knees
    smooth: i => (weightOn(mh, i, legB) > 0.3 ? 0.25 + 0.45 * (1 - ss(0.05, 0.12, kneeD(i))) : 0.2),
  }, o.pants)
  // shirt: waist band to the base of the neck, no sleeves. Above the armpit it may cover the shoulder cap (o.shoulder).
  if (o.top !== undefined) {
    const neck = r.neck_01.y - 0.025
    const armpit = r.upperarm_l.y - 0.07
    const cap = Math.max(0.45, o.shoulder ?? 0.45)
    const chest = r.spine_03.y
    cloth({
      thick: 0.005,
      field: i => {
        const yy = y(i)
        // the arm limit rises smoothly from the armpit to the shoulder cap (no step at the armpit line)
        const limit = 0.45 + (cap - 0.45) * ss(armpit - 0.02, armpit + 0.02, yy)
        return Math.min(yy - (waist - 0.04), neck - yy, (limit - weightOn(mh, i, armB)) * 0.25)
      },
      // close at the shoulders and the neck, looser over the belly, a little flare at the hem
      off: i => 0.013 + 0.008 * ss(chest + 0.05, waist + 0.02, y(i)) + 0.006 * ss(waist + 0.03, waist - 0.04, y(i)),
      smooth: i => 0.35 * ss(chest, waist, y(i)),
    }, o.top)
  }
  // ribbed cuff at the trouser hem
  if (o.cuff)
    cloth({
      thick: 0.004,
      field: i => Math.min(y(i) - (cuff - 0.012), cuff + 0.035 - y(i), weightOn(mh, i, legB) + weightOn(mh, i, footB) - 0.5),
      off: i => 0.011 + 0.0015 * Math.cos(Math.atan2(mh.pos[i * 3]! - r.calf_l.x * Math.sign(mh.pos[i * 3]!), mh.pos[i * 3 + 2]! - r.calf_l.z) * 14),
    }, new THREE.Color(o.pants).multiplyScalar(0.8).getHex())
  // an open jacket over the top: sleeves to o.jacket.sleeve along the arm, an open front, hem below the waist
  if (o.jacket) {
    const J = o.jacket
    const neck = r.neck_01.y - 0.01
    const hem = waist - J.hem
    const sides = (['l', 'r'] as const).map(sd => ({ a: r[`upperarm_${sd}`], w: r[`hand_${sd}`], sx: Math.sign(r[`upperarm_${sd}`].x) }))
    const along = (i: number): number => {
      const x = mh.pos[i * 3]!
      const s = sides.find(q => Math.sign(x) === q.sx) ?? sides[0]!
      const ax = s.w.clone().sub(s.a)
      const p = new THREE.Vector3(x - s.a.x, y(i) - s.a.y, mh.pos[i * 3 + 2]! - s.a.z)
      return p.dot(ax) / ax.lengthSq()
    }
    const front = r.spine_03.z - 0.03
    const jacketField = (i: number, end: number): number => {
      const yy = y(i), armW = weightOn(mh, i, armB)
      const arm = Math.max((0.45 - armW) * 0.25, end - along(i))
      // the open front: a gap of J.open each side of the middle, a little wider toward the hem
      const gapHalf = J.open * (1 + 0.6 * ss(waist + 0.15, hem, yy))
      const opening = J.open > 0 ? Math.max(Math.abs(mh.pos[i * 3]!) - gapHalf, mh.pos[i * 3 + 2]! - front, armW - 0.3) : 1
      return Math.min(yy - hem, neck + 0.02 * ss(0.02, 0.08, mh.pos[i * 3 + 2]! - front) - yy, arm, opening)
    }
    // over the shirt (a fitted jacket closer to it); the sleeves open out a little toward the cuff
    const jOff = (i: number): number =>
      (J.fit ? 0.019 : 0.028) + (J.fit ? 0.005 : 0.008) * ss(r.spine_03.y, waist, y(i)) + (J.fit ? 0.003 : 0.01) * ss(0.25, J.sleeve, along(i)) * weightOn(mh, i, armB)
    const jSmooth = (i: number): number => 0.3 * ss(r.spine_03.y, waist, y(i)) + 0.2 * weightOn(mh, i, armB)
    cloth({ thick: 0.006, field: i => jacketField(i, J.sleeve), off: jOff, smooth: jSmooth }, J.color)
    // trim: the wrap edge (a diagonal from the left of the neck to the right hip), the collar, the hem and the sleeve ends
    if (J.trim !== undefined) {
      const rx = Math.sign(r.upperarm_r.x - r.upperarm_l.x) || 1
      const p0 = new THREE.Vector2(-rx * 0.035, neck), p1 = new THREE.Vector2(rx * 0.11, hem)
      const dir = p1.clone().sub(p0).normalize()
      const band = 0.011
      cloth({
        thick: 0.004,
        field: i => {
          const x = mh.pos[i * 3]!, yy = y(i), z = mh.pos[i * 3 + 2]!
          const q = new THREE.Vector2(x, yy).sub(p0)
          const front2 = z < front + 0.02 && weightOn(mh, i, armB) < 0.3
          // closed jacket: the wrap edge, a diagonal; open jacket: a band along each side of the opening
          const gapHalf = J.open * (1 + 0.6 * ss(waist + 0.15, hem, yy))
          const edge = !front2 ? -1 : J.open > 0 ? gapHalf + band - Math.abs(x) : band - Math.abs(q.x * dir.y - q.y * dir.x)
          const collar = yy - (neck - 0.018)
          const hemB = hem + 0.018 - yy
          // sleeve end band: only on a sleeve (a sleeveless vest has none)
          const cuffB = J.sleeve > 0.1 ? Math.min(along(i) - (J.sleeve - 0.04), weightOn(mh, i, armB) - 0.5) : -1
          return Math.min(jacketField(i, J.sleeve) + 0.002, Math.max(edge, collar, hemB, cuffB))
        },
        off: i => jOff(i) + 0.0025,
        smooth: jSmooth,
      }, J.trim)
    }
    // rolled cuff: a thick band at the sleeve end
    if (J.roll !== undefined)
      cloth({
        thick: 0.008,
        field: i => Math.min(weightOn(mh, i, armB) - 0.6, along(i) - (J.sleeve - 0.075), J.sleeve + 0.012 - along(i)),
        off: i => 0.045 + 0.004 * ss(J.sleeve - 0.075, J.sleeve, along(i)),
        smooth: () => 0.4,
      }, J.roll)
  }
  // long coat skirt: its own cloth tube over both legs
  if (o.coat) {
    const C = o.coat
    const g = coatSkirt(mh, { top: waist - 0.03, len: C.len, flare: C.flare, open: C.open, trim: C.trim !== undefined ? 0.03 : 0, pad: yy => pantsOffset(mh, o.baggy, yy) + 0.01 })
    push(g.outer, C.color)
    if (g.trim && C.trim !== undefined) push(g.trim, C.trim)
    push(g.inner, new THREE.Color(C.color).multiplyScalar(0.55).getHex(), false)
  }
  // shoes (or boots) and a darker sole; bare feet keep the skin
  if (o.shoes !== undefined && bootTop > 0) {
    const ridges = o.boots?.wraps ?? false
    cloth({
      thick: 0.005,
      field: i => Math.min(bootTop - y(i), weightOn(mh, i, legB) + weightOn(mh, i, footB) - 0.5),
      off: i => {
        const yy = y(i)
        const base = y(i) > ankle ? Math.max(0.01, pantsOffset(mh, o.baggy, Math.min(cuff, yy), weightOn(mh, i, legB)) + 0.007) + 0.004 : 0.009
        // wraps: slanted ridges of cloth round the shin
        const ang = Math.atan2(mh.pos[i * 3]! - r.calf_l.x * Math.sign(mh.pos[i * 3]!), mh.pos[i * 3 + 2]! - r.calf_l.z)
        return base + (ridges && yy > ankle ? 0.0035 * Math.max(0, Math.sin((yy + ang * 0.006) * 170)) : 0)
      },
      smooth: () => 0.3,
    }, o.shoes)
    if (o.sole !== undefined) push(bodyShell(mh, i => (y(i) < 0.022 ? 0.013 : -1)), o.sole)
  } else if (o.shoes !== undefined) {
    push(bodyShell(mh, i => (y(i) < cuff - 0.005 && weightOn(mh, i, footB) + (y(i) < ankle + 0.02 ? 1 : 0) > 0.4 ? 0.009 : -1)), o.shoes)
    if (o.sole !== undefined) push(bodyShell(mh, i => (y(i) < 0.022 ? 0.013 : -1)), o.sole)
  }
  if (o.glove !== undefined) push(bodyShell(mh, i => (weightOn(mh, i, handB) > 0.5 ? 0.004 : -1)), o.glove)
  return out
}

const dist = (mh: MHBody, i: number, p: THREE.Vector3): number => Math.hypot(mh.pos[i * 3]! - p.x, mh.pos[i * 3 + 1]! - p.y, mh.pos[i * 3 + 2]! - p.z)

/**
 * Anime eye painted on the face: dark almond outline with a thick upper lash, white, iris, pupil, highlight.
 * Flat, facing -z, centred on the eye; w is the eye width. Vertex colours, for an unlit material.
 */
export function eyeDecal(w: number, iris: number, pupil: number, lash = 0x1c1416, open = 0.46): THREE.BufferGeometry {
  const h = w * open
  const almond = (sx: number, top: number, bot: number, dy = 0): THREE.Shape => {
    const s = new THREE.Shape()
    s.moveTo(-sx / 2, dy)
    s.quadraticCurveTo(-sx * 0.1, dy + top * 1.25, sx / 2, dy + top * 0.25)
    s.quadraticCurveTo(sx * 0.15, dy - bot * 1.2, -sx / 2, dy)
    return s
  }
  const layers: [THREE.BufferGeometry, number, number][] = [
    [new THREE.ShapeGeometry(almond(w * 1.12, h * 0.95, h * 0.62, h * 0.06), 10), lash, 0],
    [new THREE.ShapeGeometry(almond(w, h * 0.7, h * 0.5), 10), 0xf6f1ea, 1],
    [new THREE.CircleGeometry(h * 0.52, 16).translate(w * 0.04, h * 0.05, 0), iris, 2],
    [new THREE.CircleGeometry(h * 0.27, 12).translate(w * 0.04, h * 0.05, 0), pupil, 3],
    [new THREE.CircleGeometry(h * 0.11, 8).translate(w * 0.12, h * 0.2, 0), 0xffffff, 4],
  ]
  const parts = layers.map(([g, c, k]) => {
    const gi = g.toNonIndexed()
    // a little toward the viewer per layer; the shapes face +z, turn them to face -z
    gi.translate(0, 0, k * 0.00025)
    gi.rotateY(Math.PI)
    const col = new THREE.Color(c)
    const n = gi.getAttribute('position').count
    const cols = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) cols.set([col.r, col.g, col.b], i * 3)
    gi.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    gi.deleteAttribute('uv')
    return gi
  })
  const out = new THREE.BufferGeometry()
  const pos: number[] = [], col: number[] = [], nrm: number[] = []
  for (const g of parts) {
    pos.push(...(g.getAttribute('position').array as Float32Array))
    col.push(...(g.getAttribute('color').array as Float32Array))
    for (let i = 0; i < g.getAttribute('position').count; i++) nrm.push(0, 0, -1)
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return out
}

/** Eyeball: a sphere with the iris and pupil painted in vertex colours, looking toward -z. */
export function eyeGeometry(radius: number, iris: number, pupil: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, 16, 12)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const col = new Float32Array(p.count * 3)
  const white = new THREE.Color(0xf4f1ec), ic = new THREE.Color(iris), pc = new THREE.Color(pupil)
  for (let i = 0; i < p.count; i++) {
    const fwd = -p.getZ(i) / radius // 1 at the front
    const c = fwd > 0.93 ? pc : fwd > 0.8 ? ic : white
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}
