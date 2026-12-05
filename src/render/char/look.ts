// Interprets a data Look (src/data/heroes/look.ts) into toon meshes on the rig.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Col, Look, PartSpec } from '../../data/heroes/look'
import { beltRing, buildBody, buildHair, buildLegs, HEAD, HEAD_FIT, OLD_HEAD_CY, torsoProfile } from './body'
import { attach, blob, flushSkin, limb, spike, strip, toon } from './parts'
import { buildRig, BUILDS, OLD_ARMS, torsoK, type BoneName, type Rig } from './rig'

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
}
/** Cloth tails that swing with motion (scarf, sash, headband, ponytail). */
export type Spring = { obj: THREE.Object3D; base: THREE.Quaternion; vel: THREE.Vector2; ang: THREE.Vector2; stiff: number }

function tail(ch: Character, bone: BoneName, at: THREE.Vector3, w: number, len: number, mat: THREE.Material, rot: THREE.Euler, stiff = 30, segs = 2): void {
  let parent: THREE.Object3D = ch.rig.bones[bone]
  let pos = at.clone()
  for (let i = 0; i < segs; i++) {
    const pivot = new THREE.Object3D()
    pivot.position.copy(pos)
    if (i === 0) pivot.rotation.copy(rot)
    parent.add(pivot)
    const seg = len / segs
    const m = new THREE.Mesh(strip(w * (1 - i * 0.15), seg), mat)
    m.castShadow = true
    pivot.add(m)
    ch.springs.push({ obj: pivot, base: pivot.quaternion.clone(), vel: new THREE.Vector2(), ang: new THREE.Vector2(), stiff: stiff * (1 + i * 0.5) })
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
    default: return p
  }
}

function addPart(ch: Character, p0: PartSpec): void {
  const L = ch.look
  const colour = (c: Col): number => colourOf(L, c)
  const p = fitHead(p0)
  const mat = toon(colour(p.c), { emissive: p.glow ? colour(p.c) : undefined, transparent: p.alpha })
  const sides = p.bone.includes('{s}') ? (['l', 'r'] as const) : ([null] as const)
  for (const s of sides) {
    const k = s === 'l' ? -1 : 1
    const bone = (s ? p.bone.replace('{s}', s) : p.bone) as BoneName
    const at = V(s ? k * p.at[0] : p.at[0], p.at[1], p.at[2])
    if (p.k === 'tail' && p.bone === 'pelvis') {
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
    const rot = p.rot ? E(p.rot[0], p.rot[1], p.rot[2]) : undefined
    const outline = p.outline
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
        tail(ch, bone, at, p.w, p.len, mat, rot ?? E(0, 0, 0), p.stiff ?? 30, p.segs ?? 2)
        break
    }
  }
}

export function buildFromLook(L: Look): Character {
  const rig = buildRig(BUILDS[L.build])
  const ch: Character = { rig, root: rig.root, look: L, springs: [] }
  const shell = L.parts.filter(isShell).sort((a, b) => b.r * (b.sx ?? 1) - a.r * (a.sx ?? 1))[0]
  const glove = L.parts.find(isGlove)
  buildBody(rig, L, { garment: shell ? colourOf(L, shell.c) : undefined, glove: glove ? colourOf(L, glove.c) : undefined })
  buildLegs(rig, L)
  if (!L.bald) buildHair(rig, L)
  let belts = 0
  for (const p of L.parts) {
    if (isShell(p) || isGlove(p)) continue
    if (isBelt(p)) beltRing(rig, toon(colourOf(L, p.c)), p.at[1], Math.max(0.03, p.h), 0.003 * belts++)
    else addPart(ch, p)
  }
  flushSkin(rig)
  if (L.scale && L.scale !== 1) rig.root.scale.setScalar(L.scale)
  mergeStatic(ch)
  return ch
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
