// Interprets a data Look (src/data/heroes/look.ts) into toon meshes on the rig.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Col, Look, PartSpec } from '../../data/heroes/look'
import { beltRing, buildBody, buildHair, buildLegs, fitHair, HEAD, HEAD_FIT, OLD_HEAD_CY, torsoProfile, type HairFit } from './body'
import { addSkinned, attach, blob, flushSkin, limb, loft, rbox, spike, strip, toon } from './parts'
import { bodyFor, bodyShell, eyeDecal, jawShadow, limbSurface, outfitShells, pantsOffset, type MHBody } from './mhbody'
import { BONE_NAMES, buildRig, BUILDS, OLD_ARMS, torsoK, type BoneName, type Rig } from './rig'
import { bodyCapsules } from './outfits/cloth'
import { mouthLine } from './outfits/face'
import { clothShell } from './outfits/shell'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const E = (x: number, y: number, z: number) => new THREE.Euler(x, y, z)

export type Character = {
  rig: Rig
  root: THREE.Group
  look: Look
  springs: Spring[]
  /** render scale of the whole view = heightM / native model height (1 for the generic 1.7 m body). Render only. */
  heroScale?: number
  /** native height of the body in metres before heroScale */
  nativeHeight?: number
  /** set when the body came from a .glb (not the generic code-built body) */
  fromModel?: boolean
  /** the MakeHuman body under this character (null: the old code-built body) */
  mh?: MHBody | null
}
/** Cloth tails that swing with motion (scarf, sash, headband, ponytail). */
export type Spring = { obj: THREE.Object3D; base: THREE.Quaternion; vel: THREE.Vector2; ang: THREE.Vector2; stiff: number; tip?: THREE.Vector3 }

function tail(ch: Character, bone: BoneName, at: THREE.Vector3, w: number, len: number, mat: THREE.Material, rot: THREE.Euler, stiff = 30, segs = 2, curl = 0, collide = false, strand = false): void {
  let parent: THREE.Object3D = ch.rig.bones[bone]
  let pos = at.clone()
  if (bone === 'head' && ch.rig.headXf) pos.applyMatrix4(ch.rig.headXf)
  for (let i = 0; i < segs; i++) {
    const pivot = new THREE.Object3D()
    pivot.position.copy(pos)
    if (i === 0) pivot.rotation.copy(rot)
    else if (curl) pivot.rotation.x = curl
    parent.add(pivot)
    const seg = len / segs
    // a strand tapers to a point over its length; a ribbon narrows evenly from top to bottom (each segment a
    // trapezoid that starts at the width the one above ends: no steps), to 1 - 0.15 (segs - 1) of its width
    const r0 = (w / 2) * (1 - (0.85 * i) / segs), r1 = (w / 2) * (1 - (0.85 * (i + 1)) / segs)
    const m = new THREE.Mesh(strand ? new THREE.CylinderGeometry(r0, r1, seg * 1.04, 7, 1).translate(0, -seg / 2, 0).scale(1, 1, 0.75) : strip(w * (1 - (0.15 * (segs - 1) * i) / segs), seg, 0.01, w * (1 - (0.15 * (segs - 1) * (i + 1)) / segs)), mat)
    m.castShadow = true
    pivot.add(m)
    ch.springs.push({ obj: pivot, base: pivot.quaternion.clone(), vel: new THREE.Vector2(), ang: new THREE.Vector2(), stiff: stiff * (1 + i * 0.5), tip: collide && ch.mh ? V(0, -seg, 0) : undefined })
    parent = pivot
    pos = V(0, -seg, 0)
  }
}

const colourOf = (L: Look, c: Col): number => (typeof c === 'number' ? c : L[c])

/** Old look data drew the shirt as a blob on spine_02, the belt as a pelvis cylinder and the fist as a hand blob. The body builder makes those. */
type K<T extends PartSpec['k']> = Extract<PartSpec, { k: T }>
const isShell = (p: PartSpec): p is K<'blob'> => p.k === 'blob' && p.bone === 'spine_02' && p.r >= 0.13
const isBelt = (p: PartSpec): p is K<'cyl'> => p.k === 'cyl' && p.bone === 'pelvis' && p.h <= 0.09 && p.rt >= 0.13 && p.at[1] >= 0.03 && !p.open
const isGlove = (p: PartSpec): p is K<'blob'> => p.k === 'blob' && p.bone.startsWith('hand_') && p.r <= 0.07 && !p.jit

/** Parts on the head were made for the old, bigger head: scale them about its old centre. */
function fitHead(p: PartSpec): PartSpec {
  if (p.bone !== 'head') return p
  const f = HEAD_FIT
  const at: [number, number, number] = [p.at[0] * f, HEAD.cy + (p.at[1] - OLD_HEAD_CY) * f, p.at[2] * f]
  switch (p.k) {
    case 'blob': return { ...p, at, r: p.r * f }
    case 'box': return { ...p, at, size: [p.size[0] * f, p.size[1] * f, p.size[2] * f] }
    case 'cyl': return { ...p, at, rt: p.rt * f, rb: p.rb * f, h: p.h * f }
    case 'torus': return { ...p, at, r: p.r * f, tube: p.tube * f }
    case 'spike': return { ...p, at, r: p.r * f, len: p.len * f }
    case 'tail': return { ...p, at, w: p.w * f }
    case 'sword': return { ...p, at, len: p.len * f }
    default: return p
  }
}

/** Sword pieces along local +y, centred on the origin, hilt at +y: [geometry, colour slot]. */
function swordPieces(p: K<'sword'>): [THREE.BufferGeometry, Col][] {
  const w = p.w ?? 0.034, t = p.t ?? Math.min(0.03, w * 0.8)
  const hl = p.hiltLen ?? Math.min(0.26, p.len * 0.24)
  const bl = p.len - hl
  const y0 = -p.len / 2
  const out: [THREE.BufferGeometry, Col][] = []
  // sheath or blade: a rounded bar, a little narrower toward the tip
  const blade = loftBar(w, t, bl, p.tip ?? 'round')
  blade.translate(0, y0, 0)
  out.push([blade, p.c])
  if (p.guard !== undefined) {
    const g = new THREE.CylinderGeometry(w * 1.25, w * 1.25, 0.012, 12)
    g.scale(1, 1, Math.max(0.75, t / w + 0.3))
    g.translate(0, y0 + bl + 0.006, 0)
    out.push([g, p.guard])
  }
  const h = rbox(w * 0.78, hl - 0.012, t * 0.95, 3, 6)
  h.translate(0, y0 + bl + 0.012 + (hl - 0.012) / 2, 0)
  out.push([h, p.hilt ?? 0x24202a])
  return out
}

/** A bar of width w, thickness t and length len from y 0 upward, rounded at the bottom (the tip). */
function loftBar(w: number, t: number, len: number, tip: 'round' | 'flat'): THREE.BufferGeometry {
  const rings = [0, 0.04, 0.5, 1].map(u => ({ y: u * len, rx: (w / 2) * (0.85 + 0.15 * u), rz: (t / 2) * (0.9 + 0.1 * u) }))
  return loft(rings, { seg: 10, power: 3.2, start: tip === 'round' ? 'round' : 'flat', end: 'flat' })
}

/** Body vertices a worn part may lean on: the torso, hips and legs (not the arms or the head, which move away). */
function leanable(mh: MHBody): Uint8Array {
  let m = leanCache.get(mh)
  if (m) return m
  const keep = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'clavicle_l', 'clavicle_r', 'thigh_l', 'thigh_r'].map(n => BONE_NAMES.indexOf(n as BoneName))
  m = new Uint8Array(mh.pos.length / 3)
  for (let i = 0; i < m.length; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) if (keep.includes(mh.joints[i * 4 + k]!)) w += mh.weights[i * 4 + k]!
    m[i] = w > 0.6 ? 1 : 0
  }
  leanCache.set(mh, m)
  return m
}
const leanCache = new WeakMap<MHBody, Uint8Array>()

/**
 * How far to move a set of points (rest, world) along the unit direction d so every point clears the body by `gap`.
 * Negative: the points float and move in. null: no body under the points.
 */
function leanOffset(mh: MHBody, pts: THREE.Vector3[], d: THREE.Vector3, gap: number, radius = 0.03): number | null {
  const ok = leanable(mh)
  const v = new THREE.Vector3()
  let off = -Infinity
  for (const p of pts) {
    let depth = -Infinity
    for (let i = 0; i < ok.length; i++) {
      if (!ok[i]) continue
      v.set(mh.pos[i * 3]! - p.x, mh.pos[i * 3 + 1]! - p.y, mh.pos[i * 3 + 2]! - p.z)
      const a = v.dot(d)
      if (v.lengthSq() - a * a < radius * radius && a > depth) depth = a
    }
    if (depth > -Infinity) off = Math.max(off, depth + gap)
  }
  return off > -Infinity ? off : null
}

/** Rest-space sample points of a geometry placed on a bone at `at` turned by q. */
function restPoints(rig: Rig, bone: BoneName, geos: THREE.BufferGeometry[], at: THREE.Vector3, q: THREE.Quaternion, max = 160): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  for (const g of geos) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const step = Math.max(1, Math.floor((pos.count * geos.length) / max))
    for (let i = 0; i < pos.count; i += step) out.push(V(pos.getX(i), pos.getY(i), pos.getZ(i)).applyQuaternion(q).add(at).add(rig.rest[bone]))
  }
  return out
}

const leans = new WeakMap<Character, Map<string, THREE.Vector3>>()
const groupLean = (ch: Character): Map<string, THREE.Vector3> => {
  let m = leans.get(ch)
  if (!m) leans.set(ch, (m = new Map()))
  return m
}

/** Gap from the skin a worn part keeps, by where it sits (clothes and belts are under it). */
const leanGap = (bone: BoneName): number => (bone === 'neck_01' ? 0.045 : bone === 'pelvis' ? 0.034 : 0.03)

function addPart(ch: Character, p0: PartSpec, fit: HairFit = {}): void {
  const L = ch.look
  const colour = (c: Col): number => colourOf(L, c)
  const p = fitHead(p0)
  const mat = toon(colour(p.c), { emissive: p.glow ? colour(p.c) : undefined, transparent: p.alpha })
  const sides = p.bone.includes('{s}') ? (['l', 'r'] as const) : ([null] as const)
  for (const s of sides) {
    const k = s === 'l' ? -1 : 1
    const bone = (s ? p.bone.replace('{s}', s) : p.bone) as BoneName
    const at = V(s ? k * p.at[0] : p.at[0], p.at[1], p.at[2])
    if (p.k === 'tail' && p.bone === 'pelvis' && !ch.mh) {
      // hang sashes from the body surface, not from the old round belt radius
      const pr = torsoProfile(ch.rig.build)(at.y)
      at.z = at.z < 0 ? Math.max(at.z, pr.cz - pr.rz - 0.016) : Math.min(at.z, pr.cz + pr.rz + 0.016)
      at.x = Math.sign(at.x) * Math.min(Math.abs(at.x), pr.rx + 0.01)
    }
    {
      // look data is in old units: map it to the new body
      const b = ch.rig.build
      const K = torsoK(b)
      if (bone === 'spine_03') at.y = (0.31 + at.y) * K - b.chest
      else if (bone === 'pelvis' || bone.startsWith('spine_')) at.y *= K
      const ob = OLD_ARMS[L.build]
      if (bone.startsWith('upperarm')) at.x *= b.arm / ob[0]
      else if (bone.startsWith('lowerarm')) at.x *= b.fore / ob[1]
    }
    let rot = p.rot ? E(p.rot[0], p.rot[1], p.rot[2]) : undefined
    // arm parts are authored for arms straight out (T-pose); turn them into the rig's rest arm direction (A-pose bodies)
    if (/^(upperarm|lowerarm|hand)_/.test(bone)) {
      const dir = restDir(ch.rig, bone)
      const q = new THREE.Quaternion().setFromUnitVectors(V(k, 0, 0), dir)
      at.applyQuaternion(q)
      rot = new THREE.Euler().setFromQuaternion(q.multiply(new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler())))
    }
    const outline = p.outline
    const mh = ch.mh
    const shared = p.group ? groupLean(ch).get(p.group) : undefined
    if (shared) at.add(shared)
    else if (mh && p.k === 'tail' && (bone === 'pelvis' || bone.startsWith('spine_') || bone === 'neck_01') && Math.hypot(at.x, at.z) < 0.22) {
      // a cloth tail hangs from the body surface (outside the belt, shirt or scarf), whatever the old radius was
      const d = V(at.x, 0, at.z)
      if (d.lengthSq() > 1e-6) {
        d.normalize()
        // cloth tails hang close: 1.8 cm off the hips (3.8 cm read as a board standing off them)
        const gap = bone === 'neck_01' && !L.parts.some(isNeckWrap) ? 0.016 : bone === 'pelvis' ? 0.018 : leanGap(bone) + 0.004
        const o = leanOffset(mh, [at.clone().add(ch.rig.rest[bone])], d, gap, 0.035)
        if (o !== null) at.addScaledVector(d, o)
      }
    }
    if (mh && p.rest && !shared) {
      // lean the part against the body along p.rest (mirrored for {s} pairs)
      const d = V(s ? k * p.rest[0] : p.rest[0], p.rest[1], p.rest[2]).normalize()
      const q = new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler())
      const geos = p.k === 'sword' ? swordPieces(p).map(x => x[0]) : p.k === 'box' ? [new THREE.BoxGeometry(...p.size, 6, 12, 6)] : p.k === 'cyl' ? [new THREE.CylinderGeometry(p.rt, p.rb, p.h, 10, 4)] : p.k === 'blob' ? [blob(p.r, 1, p.sx ?? 1, p.sy ?? 1, p.sz ?? 1)] : []
      const o = geos.length ? leanOffset(mh, restPoints(ch.rig, bone, geos, at, q), d, p.restGap ?? leanGap(bone), 0.022) : null
      if (o !== null) {
        at.addScaledVector(d, o)
        if (p.group) groupLean(ch).set(p.group, d.clone().multiplyScalar(o))
      }
    }
    if (ch.mh && ch.rig.headXf && bone === 'head' && p.k === 'box' && Math.max(...p.size) < 0.06 && p.c !== 'hair' && p.c !== 'hairTip') snapToFace(ch.mh, ch.rig.headXf, at)
    const snapped = ch.mh ? snapToLimb(ch.mh, bone, p, at, rot, L.pantsBaggy ?? 1.2) : null
    if (snapped) {
      attach(ch.rig, bone, snapped.geo, mat, at, { quat: snapped.quat ?? new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler()), outline: snapped.outline ?? outline })
      continue
    }
    // hair parts on the head (bangs, buns): same rules as the hair locks, so they never cover the eyes or leave a hat
    if (bone === 'head' && (p.c === 'hair' || p.c === 'hairTip') && (p.k === 'spike' || p.k === 'blob')) {
      const g = p.k === 'spike' ? spike(p.r, p.len, 4) : blob(p.r, p.detail ?? 1, p.sx ?? 1, p.sy ?? 1, p.sz ?? 1, p.jit ?? 0, p.seed ?? 1)
      g.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler()), new THREE.Vector3(1, 1, 1)))
      fitHair(g, fit)
      attach(ch.rig, bone, g, mat, V(0, 0, 0), { outline })
      continue
    }
    switch (p.k) {
      case 'blob':
        attach(ch.rig, bone, blob(p.r, p.detail ?? 1, p.sx ?? 1, p.sy ?? 1, p.sz ?? 1, p.jit ?? 0, p.seed ?? 1), mat, at, { rot, outline })
        break
      case 'box':
        attach(ch.rig, bone, new THREE.BoxGeometry(...p.size), mat, at, { rot, outline })
        break
      case 'cyl':
        attach(ch.rig, bone, new THREE.CylinderGeometry(p.rt, p.rb, p.h, p.seg ?? 8, 1, p.open ?? false), mat, at, { rot, outline })
        break
      case 'torus':
        attach(ch.rig, bone, new THREE.TorusGeometry(p.r, p.tube, 5, p.seg ?? 8), mat, at, { rot, outline })
        break
      case 'spike':
        attach(ch.rig, bone, spike(p.r, p.len, 4), mat, at, { rot, outline })
        break
      case 'limb':
        limb(ch.rig, bone, (s ? p.to.replace('{s}', s) : p.to) as BoneName, p.r0, p.r1, mat)
        break
      case 'tail':
      {
        // softer fabric on every hero (user): cloth ribbons swing at 0.55 of the data stiffness (not under 10);
        // hair strands keep theirs. On a MakeHuman body, waist and back tails rest on the body (collide) and curl
        // a little toward it when the data sets no curl (front flaps +, back flaps -: tested on Ember's loincloth)
        const cloth = !p.strand
        const stiff = cloth ? Math.max(10, (p.stiff ?? 30) * 0.55) : (p.stiff ?? 30)
        const torso = !!ch.mh && (bone === 'pelvis' || bone.startsWith('spine_'))
        const curl = p.curl ?? (torso && cloth ? (p.at[2] < 0 ? 0.08 : -0.08) : 0)
        tail(ch, bone, at, p.w, p.len, mat, rot ?? E(0, 0, 0), stiff, p.segs ?? 2, curl, p.collide ?? torso, p.strand ?? false)
      }
        break
      case 'sword':
        for (const [g, c] of swordPieces(p)) attach(ch.rig, bone, g, toon(colour(c)), at, { rot, outline: outline ?? 0.005, smooth: true })
        break
    }
  }
}

export function buildFromLook(L: Look): Character {
  const mh = bodyFor(L)
  const rig = mh ? buildRig(mh.build, mh.rest) : buildRig(BUILDS[L.build])
  const ch: Character = { rig, root: rig.root, look: L, springs: [], mh }
  const shell = L.parts.filter(isShell).sort((a, b) => b.r * (b.sx ?? 1) - a.r * (a.sx ?? 1))[0]
  const glove = L.parts.find(isGlove)
  const garment = shell ? colourOf(L, shell.c) : undefined
  const gloveC = glove ? colourOf(L, glove.c) : undefined
  if (mh) buildMakeHuman(ch, mh, garment, gloveC)
  else {
    buildBody(rig, L, { garment, glove: gloveC })
    buildLegs(rig, L)
  }
  const fit = hairFit(L, rig, mh)
  if (!L.bald) buildHair(rig, L, fit)
  let belts = 0
  for (const p of L.parts) {
    if (isShell(p) || isGlove(p)) continue
    if (isBelt(p)) {
      const mat = toon(colourOf(L, p.c))
      // over a jacket when there is one
      if (mh) beltBand(rig, mh, mat, p.at[1], Math.max(0.03, p.h), 0.003 * belts++ + (L.jacket ? (L.jacket.fit ? 0.024 : 0.034) : 0))
      else beltRing(rig, mat, p.at[1], Math.max(0.03, p.h), 0.003 * belts++)
    } else if (mh && isNeckWrap(p)) neckWrap(rig, mh, toon(colourOf(L, p.c)), p.tube)
    else addPart(ch, p, fit)
  }
  flushSkin(rig)
  if (L.scale && L.scale !== 1) rig.root.scale.setScalar(L.scale)
  mergeStatic(ch)
  return ch
}

/**
 * The MakeHuman body: skin, clothing shells cut from the body mesh, code-built eyes and brows, and the head fit
 * that maps the code-built hair and head parts onto the real skull.
 */
function buildMakeHuman(ch: Character, mh: MHBody, garment: number | undefined, glove: number | undefined): void {
  const L = ch.look
  const rig = ch.rig
  const OLF = 0.006 // outline width: thinner than the code-built parts, the body is smooth and detailed
  addSkinned(rig, bodyShell(mh, () => 0)!, toon(L.skin), OLF)
  const female = (L.sex ?? 'male') === 'female'
  const shoes = L.bare ? undefined : L.shoes
  for (const [g, c, ol] of outfitShells(mh, {
    // a woman with no shirt in her look data wears a top in her trouser colour
    top: garment ?? (female ? L.pants : undefined),
    shoulder: L.topShoulder,
    pants: L.pants,
    baggy: L.pantsBaggy ?? 1.2,
    shoes,
    sole: shoes !== undefined ? new THREE.Color(shoes).multiplyScalar(0.45).getHex() : undefined,
    glove,
    jacket: L.jacket && { color: colourOf(L, L.jacket.c), sleeve: L.jacket.sleeve ?? 0.45, roll: L.jacket.roll !== undefined ? colourOf(L, L.jacket.roll) : undefined, hem: L.jacket.hem ?? 0.04, open: L.jacket.open ?? 0.05, trim: L.jacket.trim !== undefined ? colourOf(L, L.jacket.trim) : undefined, fit: L.jacket.fit },
    coat: L.coat && { color: colourOf(L, L.coat.c), len: L.coat.len, flare: L.coat.flare ?? 0.06, open: L.coat.open ?? 0, trim: L.coat.trim !== undefined ? colourOf(L, L.coat.trim) : undefined },
    cuff: L.pantsCuff,
    boots: L.boots,
  })) addSkinned(rig, g, toon(c), ol ? OLF : 0)
  // head fit: the code-built head was an ellipsoid of radii HEAD about (0, HEAD.cy, 0) in head-bone space
  const hb = mh.rest.head
  const k = 1.06 // hair sits a little off the scalp
  rig.headXf = new THREE.Matrix4()
    .makeTranslation(mh.skull.c.x - hb.x, mh.skull.c.y - hb.y, mh.skull.c.z - hb.z)
    .multiply(new THREE.Matrix4().makeScale((mh.skull.r.x * k) / HEAD.rx, (mh.skull.r.y * k) / HEAD.ry, (mh.skull.r.z * k) / HEAD.rz))
    .multiply(new THREE.Matrix4().makeTranslation(0, -HEAD.cy, 0))
  // eyes painted on the face over the MakeHuman eye openings, brows on the brow surface (head-bone space, no head fit)
  const eyeMat = new THREE.MeshBasicNodeMaterial({ vertexColors: true, side: THREE.DoubleSide }) // the right eye is a mirror image (negative scale)
  const xf = rig.headXf
  rig.headXf = undefined
  const r = mh.eyes.radius
  const angry = L.eyes.angry ?? 0
  const soft = L.face === 'soft'
  const surf = faceSurface(mh)
  /** lay a flat shape (built around the origin, facing -z) on the face at (cx, cy), lift metres in front of it */
  const onFace = (g: THREE.BufferGeometry, cx: number, cy: number, lift: number): THREE.BufferGeometry => {
    const p = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cx, y = p.getY(i) + cy
      p.setXYZ(i, x - hb.x, y - hb.y, surf(x, y) - lift + p.getZ(i) - hb.z)
    }
    g.computeVertexNormals()
    return g
  }
  for (const e of [mh.eyes.l, mh.eyes.r]) {
    const side = Math.sign(e.x) // -1: the character's left
    const w = r * (soft ? 3.05 : 2.8)
    const eye = eyeDecal(w, L.eyes.iris, L.eyes.pupil ?? 0x15110f, 0x1c1416, soft ? 0.64 : 0.54 - angry * 0.08).scale(-side, 1, 1)
    eye.rotateZ(side * angry * 0.16)
    // the eye is large and flat: lay it on one tilted plane in front of the lids, so no part of it sinks in
    const cx = e.x + side * r * 0.08
    const k = (surf(cx + w * 0.45, e.y) - surf(cx - w * 0.45, e.y)) / (w * 0.9)
    let z0 = Infinity
    for (let ix = -6; ix <= 6; ix++)
      for (let iy = -3; iy <= 3; iy++) {
        const dx = (ix / 6) * w * 0.5, dy = (iy / 3) * w * 0.24
        z0 = Math.min(z0, surf(cx + dx, e.y + dy) - k * dx)
      }
    const ep = eye.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < ep.count; i++) {
      const dx = ep.getX(i)
      ep.setXYZ(i, cx + dx - hb.x, e.y + ep.getY(i) - hb.y, z0 + k * dx - 0.0012 + ep.getZ(i) - hb.z)
    }
    attach(rig, 'head', eye, eyeMat, V(0, 0, 0), { skin: true, outline: 0 })
    // brow: a tapered stroke, thick at the nose end, arched, lower at the nose when angry
    const browMat = toon(L.eyes.brow)
    const thick = r * (soft ? 0.24 : 0.5)
    const x0 = -w * 0.42, x1 = w * 0.6
    const y0 = r * (soft ? 1.45 : 1.45 - angry * 0.45), y1 = r * (soft ? 1.5 : 1.55 + angry * 0.2)
    const stroke = new THREE.PlaneGeometry(1, 1, 6, 1)
    const p = stroke.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) + 0.5
      const up = p.getY(i) > 0
      const arch = Math.sin(t * Math.PI) * r * (soft ? 0.22 : 0.12)
      p.setXY(i, side * (x0 + (x1 - x0) * t), y0 + (y1 - y0) * t + arch + (up ? 1 : -1) * thick * 0.5 * (1 - 0.72 * t))
    }
    // plane faces +z; turn the winding toward the viewer
    if (side > 0) {
      const ix = stroke.index!.array as Uint16Array
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2]!, ix[i + 1]!]
    }
    attach(rig, 'head', onFace(stroke, e.x, e.y, 0.0045), browMat, V(0, 0, 0), { skin: true, outline: 0 })
  }
  // mouth: one short line where the lips part, a small shadow under the nose, a soft shadow under the jaw
  const f = mh.face
  const stroke = (w: number, h: number, cy: number, colour: number): void => {
    const g = new THREE.PlaneGeometry(w, h, 6, 1).rotateY(Math.PI)
    const p = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - 0.8 * Math.abs(p.getX(i) / (w / 2)) ** 2))
    attach(rig, 'head', onFace(g, 0, cy, 0.0022), toon(colour), V(0, 0, 0), { skin: true, outline: 0 })
  }
  const mouth = mouthLine(mh)
  stroke(0.03, 0.0034, mouth.y, shadeOf(L.skin, 0.42))
  if (soft) stroke(0.018, 0.004, mouth.y - 0.0055, new THREE.Color(L.skin).lerp(new THREE.Color(0xc0605a), 0.4).getHex())
  stroke(0.009, 0.0026, f.nose.y - 0.008, shadeOf(L.skin, 0.66))
  const jaw = jawShadow(mh)
  if (jaw) addSkinned(rig, jaw, toon(shadeOf(L.skin, soft ? 0.9 : 0.84)))
  rig.headXf = xf
}

/** The front surface of the face (rest, world): z at (x, y), from the head mesh (the front-most triangle). */
function faceSurface(mh: MHBody): (x: number, y: number) => number {
  const P = mh.pos
  const tris: number[][] = []
  for (let t = 0; t < mh.index.length; t += 3) {
    const v = [mh.index[t]!, mh.index[t + 1]!, mh.index[t + 2]!].map(i => [P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!])
    if (v.some(q => Math.abs(q[1]! - mh.eyes.l.y) > 0.13 || q[2]! > 0 || Math.abs(q[0]!) > 0.09)) continue
    tris.push(v.flat())
  }
  return (x, y) => {
    let best = Infinity
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris as [number, number, number, number, number, number, number, number, number][]) {
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      if (Math.abs(d) < 1e-12) continue
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d
      if (u < -0.01 || v < -0.01 || u + v > 1.01) continue
      best = Math.min(best, u * az + v * bz + (1 - u - v) * cz)
    }
    return Number.isFinite(best) ? best : mh.face.eyeZ
  }
}

/** Direction a bone points in the rig's rest pose (to its child). */
function restDir(rig: Rig, bone: BoneName): THREE.Vector3 {
  const s = bone.slice(-1)
  const child = { upperarm: 'lowerarm', lowerarm: 'hand', hand: 'hand' }[bone.split('_')[0]!]
  if (child === 'hand' && bone.startsWith('hand')) return rig.rest[`hand_${s}` as BoneName].clone().sub(rig.rest[`lowerarm_${s}` as BoneName]).normalize()
  return rig.rest[`${child}_${s}` as BoneName].clone().sub(rig.rest[bone]).normalize()
}

/**
 * MakeHuman bodies: decorations on arms and legs sit on the real skin.
 * - a band round a limb gets the limb radius: skin + 3 mm on the arms (slim cuffs), just outside the trousers on the legs;
 * - a thin strip or mark becomes a flat plate lying on the skin (no block standing off the arm);
 * - a small blob moves onto the skin surface.
 * Changes `at` in place. Returns the geometry (and turn) to use, or null for parts it does not handle.
 */
function snapToLimb(mh: MHBody, bone: BoneName, p: PartSpec, at: THREE.Vector3, rot: THREE.Euler | undefined, baggy: number): { geo: THREE.BufferGeometry; quat?: THREE.Quaternion; outline?: number } | null {
  if (!/^(upperarm|lowerarm|thigh|calf)_/.test(bone)) return null
  const world = mh.rest[bone].clone().add(at)
  const child = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' }[bone.split('_')[0]!]!
  const ax = mh.rest[`${child}_${bone.slice(-1)}` as BoneName].clone().sub(mh.rest[bone]).normalize()
  const q0 = new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler())
  const arm = bone.startsWith('upperarm') || bone.startsWith('lowerarm')
  if (p.k === 'cyl' && p.rt < 0.1) {
    // a band: its axis (cylinder y) must run along the bone
    if (Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(q0).dot(ax)) < 0.9) return null
    const s = limbSurface(mh, bone, world, true)
    if (!s) return null
    at.copy(s.axis).sub(mh.rest[bone])
    const r = s.r + (arm ? 0.003 : pantsOffset(mh, baggy, s.axis.y) + 0.004)
    return { geo: new THREE.CylinderGeometry(r, r, p.h, Math.max(p.seg ?? 8, 12), 1, p.open ?? false), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax), outline: arm ? 0.003 : undefined }
  }
  if (p.k === 'box' && Math.min(...p.size) >= 0.04 && Math.max(...p.size) < 0.12) {
    // a chunky box round a limb (a wrist wrap): a slim band at its place along the bone
    const s = limbSurface(mh, bone, world, true)
    if (!s) return null
    at.copy(s.axis).sub(mh.rest[bone])
    const r = s.r + (arm ? 0.004 : pantsOffset(mh, baggy, s.axis.y) + 0.004)
    const h = Math.min(...p.size)
    return { geo: new THREE.CylinderGeometry(r, r, h, 12), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax), outline: 0.003 }
  }
  if (p.k === 'box' && Math.min(...p.size) <= 0.02 && Math.max(...p.size) < 0.1) {
    // a thin strip or mark
    const s = limbSurface(mh, bone, world, false)
    if (!s || s.dir.lengthSq() < 0.5) return null
    // flat plate on the skin: normal = out of the skin, long side = the part's own long axis laid onto the skin
    const sz = [...p.size].sort((a, b) => b - a)
    const longAxis = new THREE.Vector3(...([0, 1, 2].map(i => (p.size[i] === sz[0] ? 1 : 0)) as [number, number, number])).applyQuaternion(q0)
    const tangent = longAxis.addScaledVector(s.dir, -longAxis.dot(s.dir)).normalize()
    const side = new THREE.Vector3().crossVectors(s.dir, tangent)
    const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, side, s.dir))
    at.copy(s.axis).addScaledVector(s.dir, s.r + 0.001).sub(mh.rest[bone])
    return { geo: new THREE.BoxGeometry(sz[0]!, sz[1]!, 0.0015), quat, outline: 0 }
  }
  if (p.k === 'blob' && p.r < 0.04) {
    const s = limbSurface(mh, bone, world, false)
    if (!s || s.dir.lengthSq() < 0.5) return null
    at.copy(s.axis).addScaledVector(s.dir, s.r + p.r * 0.15).sub(mh.rest[bone])
    return null // keep its own geometry, only its place changes
  }
  return null
}

/** A small mark on the face (scar, whisker): onto the MakeHuman face surface. `at` is in head-fit space. */
function snapToFace(mh: MHBody, xf: THREE.Matrix4, at: THREE.Vector3): void {
  const w = at.clone().applyMatrix4(xf).add(mh.rest.head)
  const head = BONE_NAMES.indexOf('head')
  let z = Infinity
  for (let i = 0; i < mh.pos.length / 3; i++) {
    if (Math.abs(mh.pos[i * 3]! - w.x) > 0.006 || Math.abs(mh.pos[i * 3 + 1]! - w.y) > 0.006) continue
    let hw = 0
    for (let k = 0; k < 4; k++) if (mh.joints[i * 4 + k] === head) hw += mh.weights[i * 4 + k]!
    if (hw > 0.5) z = Math.min(z, mh.pos[i * 3 + 2]!)
  }
  if (!Number.isFinite(z)) return
  w.z = z - 0.0012
  at.copy(w.sub(mh.rest.head).applyMatrix4(xf.clone().invert()))
}

/** A hat is a wide cylinder on the head above the head centre (straw hat brim and crown, cap band and crown). */
const isHat = (p: PartSpec): p is K<'cyl'> => p.k === 'cyl' && p.bone === 'head' && Math.max(p.rt, p.rb) * HEAD_FIT >= 0.1 && HEAD.cy + (p.at[1] - OLD_HEAD_CY) * HEAD_FIT >= HEAD.cy

/** Where the hair may go (HEAD units): under the hat, and above the hairline on a MakeHuman face. */
function hairFit(L: Look, rig: Rig, mh: MHBody | null): HairFit {
  const fit: HairFit = {}
  const hats = L.parts.filter(isHat).map(p => fitHead(p) as K<'cyl'>)
  // a hat covers the crown; a band that stops low on the head (forehead protector, headband) is not a hat
  const coversCrown = hats.some(h => h.at[1] + h.h / 2 >= HEAD.cy + 0.55 * HEAD.ry)
  if (hats.length && coversCrown) {
    const span = hats.map(h => ({ y0: h.at[1] - h.h / 2, y1: h.at[1] + h.h / 2, rb: h.rb, rt: h.rt }))
    const crown = hats.reduce((a, b) => (b.h > a.h ? b : a))
    fit.hat = {
      bottom: Math.min(...span.map(s => s.y0)),
      top: Math.max(...span.map(s => s.y1)),
      cx: crown.at[0],
      cz: crown.at[2],
      radius: y => {
        let r = 0
        for (const s of span) if (y >= s.y0 - 1e-4 && y <= s.y1 + 1e-4) r = Math.max(r, s.rb + (s.rt - s.rb) * ((y - s.y0) / (s.y1 - s.y0)))
        return r || crown.rt
      },
    }
  }
  if (mh && rig.headXf) {
    // the forehead shows 3.5 cm above the brows (brows sit 1.35 eye radii above the eye centre)
    const brow = mh.eyes.l.y + mh.eyes.radius * 1.35 + 0.016
    const p = new THREE.Vector3(0, brow - mh.rest.head.y, mh.eyes.l.z - mh.rest.head.z).applyMatrix4(rig.headXf.clone().invert())
    fit.hairline = p.y
  }
  return fit
}

const shadeOf = (c: number, k: number): number => new THREE.Color(c).multiplyScalar(k).getHex()

const isNeckWrap = (p: PartSpec): p is K<'torus'> => p.k === 'torus' && p.bone === 'neck_01'

/**
 * A scarf or collar wrapped round the neck (the look's torus on neck_01), cut from the MakeHuman neck: thick soft rolls
 * with a lining, high at the back, under the chin at the front, resting on the shoulders. Fixed to the neck and the chest.
 */
function neckWrap(rig: Rig, mh: MHBody, mat: THREE.Material, tube: number): void {
  const r = mh.rest
  const neck = r.neck_01.y
  const X = (i: number): number => mh.pos[i * 3]!, Y = (i: number): number => mh.pos[i * 3 + 1]!, Z = (i: number): number => mh.pos[i * 3 + 2]!
  const arm = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'].map(n => BONE_NAMES.indexOf(n as BoneName))
  const armW = (i: number): number => {
    let w = 0
    for (let k = 0; k < 4; k++) if (arm.includes(mh.joints[i * 4 + k]!)) w += mh.weights[i * 4 + k]!
    return w
  }
  const top = (i: number): number => mh.face.chinY - 0.012 + 0.032 * ss(-0.05, 0.03, Z(i) - r.neck_01.z)
  const bottom = neck - 0.04 - tube * 0.6
  const NK = BONE_NAMES.indexOf('neck_01'), S3 = BONE_NAMES.indexOf('spine_03')
  const sh = clothShell(mh, {
    thick: Math.max(0.008, tube * 0.35),
    field: i => Math.min(Y(i) - bottom, top(i) - Y(i), 0.15 - armW(i), 0.145 - Math.abs(X(i))),
    off: i => 0.01 + tube * (0.45 + 0.35 * ss(neck, bottom, Y(i))) + 0.008 * Math.max(0, Math.sin((Y(i) - bottom) / 0.028 * Math.PI * 2 + Math.sin(Math.atan2(X(i), Z(i)) * 2) * 1.3)) ** 2,
    weights: i => (Y(i) > neck + 0.02 ? [[NK, 0.6], [S3, 0.4]] : [[S3, 0.65], [NK, 0.35]]),
  })
  if (!sh) return
  addSkinned(rig, sh.outer, mat, 0.006)
  addSkinned(rig, sh.inner, toon(new THREE.Color((mat as THREE.MeshToonNodeMaterial).color).multiplyScalar(0.62).getHex()), 0)
}

const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A belt as a band of the MakeHuman body at the look's belt height (old units above the pelvis). */
function beltBand(rig: Rig, mh: MHBody, mat: THREE.Material, yRel: number, h: number, extra: number): void {
  const y0 = mh.rest.pelvis.y + yRel * torsoK(rig.build)
  const g = bodyShell(mh, i => {
    const y = mh.pos[i * 3 + 1]!
    return Math.abs(y - y0) < h / 2 && Math.abs(mh.pos[i * 3]!) < 0.25 ? 0.02 + extra : -1
  })
  if (g) addSkinned(rig, g, mat, 0.006)
}

const tmpV = new THREE.Vector3()
const tmpQ = new THREE.Quaternion()
const lastPos = new WeakMap<THREE.Object3D, THREE.Vector3>()

/** Swing cloth tails against the body's motion (render-only spring). */
export function updateSprings(ch: Character, dt: number): void {
  if (dt <= 0) return
  for (const s of ch.springs) {
    const wp = s.obj.getWorldPosition(tmpV)
    const lp = lastPos.get(s.obj)
    if (!lp) {
      lastPos.set(s.obj, wp.clone())
      continue
    }
    const v = wp.clone().sub(lp).divideScalar(dt)
    lp.copy(wp)
    s.obj.parent!.getWorldQuaternion(tmpQ)
    v.applyQuaternion(tmpQ.invert())
    const tx = Math.max(-1.2, Math.min(1.2, v.z * 0.09))
    const tz = Math.max(-1.2, Math.min(1.2, -v.x * 0.09))
    const k = s.stiff
    s.vel.x += ((tx - s.ang.x) * k - s.vel.x * 2 * Math.sqrt(k)) * dt
    s.vel.y += ((tz - s.ang.y) * k - s.vel.y * 2 * Math.sqrt(k)) * dt
    s.ang.x += s.vel.x * dt
    s.ang.y += s.vel.y * dt
    s.obj.quaternion.copy(s.base).multiply(tmpQ.setFromEuler(new THREE.Euler(s.ang.x, 0, s.ang.y)))
  }
  collideSprings(ch)
}

const capsOf = new WeakMap<Character, ReturnType<typeof bodyCapsules>>()
const tipW = new THREE.Vector3(), segL = new THREE.Line3(), near = new THREE.Vector3(), scl = new THREE.Vector3()
/**
 * Tails marked collide (ponytail, sash): the tip of each segment stays out of the body capsules. The spring angle
 * is nudged out (a few small steps) and its speed is dropped, so it rests on the body instead of passing through.
 */
function collideSprings(ch: Character): void {
  if (!ch.mh || !ch.springs.some(s => s.tip)) return
  let caps = capsOf.get(ch)
  if (!caps) capsOf.set(ch, (caps = bodyCapsules(ch.mh)))
  const sc = ch.root.getWorldScale(scl).x
  for (const c of caps) {
    ch.rig.bones[c.a].getWorldPosition(c.pa)
    ch.rig.bones[c.b].getWorldPosition(c.pb)
  }
  const pad = 0.014
  for (const s of ch.springs) {
    if (!s.tip) continue
    const set = (): void => void s.obj.quaternion.copy(s.base).multiply(tmpQ.setFromEuler(new THREE.Euler(s.ang.x, 0, s.ang.y)))
    const pen = (): number => {
      s.obj.updateWorldMatrix(true, false)
      tipW.copy(s.tip!).applyMatrix4(s.obj.matrixWorld)
      let worst = 0
      for (const c of caps!) {
        segL.set(c.pa, c.pb).closestPointToPoint(tipW, true, near)
        worst = Math.max(worst, (c.r + pad) * sc - near.distanceTo(tipW))
      }
      return worst
    }
    let p = pen()
    for (let it = 0; it < 8 && p > 0; it++) {
      let best = p, bx = 0, by = 0
      for (const [dx, dy] of [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]] as const) {
        s.ang.x += dx; s.ang.y += dy; set()
        const q = pen()
        s.ang.x -= dx; s.ang.y -= dy
        if (q < best) (best = q), (bx = dx), (by = dy)
      }
      if (bx === 0 && by === 0) break
      s.ang.x += bx; s.ang.y += by
      s.vel.set(0, 0)
      p = best
    }
    set()
  }
}

/**
 * Draw-call cut: a hero is about 100 small meshes (parts and their outline hulls).
 * Fixed parts of one bone that share a material become one mesh. Spring pivots
 * (cloth tails) are not direct bone children, so they stay apart and keep moving.
 */
function mergeStatic(ch: Character): void {
  for (const bone of Object.values(ch.rig.bones)) {
    const groups = new Map<string, { mat: THREE.Material; shadow: boolean; geos: THREE.BufferGeometry[]; old: THREE.Mesh[] }>()
    const add = (m: THREE.Mesh, geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean): void => {
      m.updateMatrix()
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m.matrix)
      const sig = Object.keys(g.attributes).sort().join(',')
      const key = `${mat.uuid}|${shadow}|${sig}`
      let e = groups.get(key)
      if (!e) groups.set(key, (e = { mat, shadow, geos: [], old: [] }))
      e.geos.push(g)
    }
    const meshes = bone.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && !Array.isArray((c as THREE.Mesh).material))
    if (meshes.length < 2) continue
    const outlines = new Map<THREE.Mesh, THREE.Mesh[]>()
    for (const m of meshes) {
      add(m, m.geometry, m.material as THREE.Material, m.castShadow)
      const kids = m.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh)
      outlines.set(m, kids)
      for (const k of kids) {
        // the outline hull sits at the identity inside its part: carry the part matrix
        k.updateMatrix()
        k.matrix.premultiply(m.matrix)
        const g = (k.geometry.index ? k.geometry.toNonIndexed() : k.geometry.clone()).applyMatrix4(k.matrix)
        const key = `${(k.material as THREE.Material).uuid}|${k.castShadow}|${Object.keys(g.attributes).sort().join(',')}`
        let e = groups.get(key)
        if (!e) groups.set(key, (e = { mat: k.material as THREE.Material, shadow: k.castShadow, geos: [], old: [] }))
        e.geos.push(g)
      }
    }
    for (const m of meshes) bone.remove(m)
    for (const e of groups.values()) {
      const geo = e.geos.length === 1 ? e.geos[0]! : mergeGeometries(e.geos, false)
      if (!geo) continue
      const merged = new THREE.Mesh(geo, e.mat)
      merged.castShadow = e.shadow
      bone.add(merged)
    }
  }
}
