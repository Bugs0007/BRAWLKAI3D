// Turns any humanoid .glb scene into a Character on our 22-bone rig.
// Render only, no DOM and no loader here, so it runs in node tests.
//
// What it does (docs/ADDING-A-HERO-MODEL.md):
//  1. maps GLB bones to BONE_NAMES by name (Mixamo, VRM, game-engine, Rigify-like),
//  2. turns the model to face -z, puts the feet on y = 0 and the pelvis on x = z = 0,
//  3. adds empty helper bones for missing ones (spine_02, neck, clavicle, ball),
//  4. folds the rest rotations of skipped bones into their children, so that a mapped
//     bone is a direct child (in rotation) of its mapped parent. applyPose then works unchanged,
//  5. computes convInv = conventionFrame(restDir)^-1 * restWorldRotation for any rest pose.
import * as THREE from 'three/webgpu'
import type { Look } from '../../data/heroes/look'
import type { HeroModel } from '../../data/heroes/types'
import type { Character, Spring } from './look'
import { BONE_NAMES, conventionFrame, PARENT, restDirections, type Build, type BoneName, type Rig } from './rig'

export type RetargetOpts = HeroModel & { look: Look }
export type RigStyle = 'mixamo' | 'vrm' | 'game' | 'humanoid'
export type RetargetInfo = {
  style: RigStyle
  /** bones that the model did not have; empty helper bones were added for them */
  virtual: BoneName[]
  /** true when the model faced +z and was turned */
  turned: boolean
  nativeHeight: number
  warnings: string[]
}
export type ModelCharacter = Character & { info: RetargetInfo }

type Side = 'l' | 'r' | null

/** Lower-case a bone name, cut the rig prefix and the side tag. */
export function parseBoneName(raw: string): { side: Side; core: string } {
  let n = raw.toLowerCase()
  n = n.slice(n.lastIndexOf(':') + 1)
  let side: Side = null
  const vrm = /^j_bip_([clr])_/.exec(n)
  if (vrm) {
    side = vrm[1] === 'c' ? null : (vrm[1] as Side)
    n = n.slice(vrm[0].length)
  } else n = n.replace(/^(mixamorig\d*[:_]?|armature[:_|]|bip01[_ ]?|def[-_]|cc_base_|rig[_]|char[_])/, '')
  if (!side) {
    let m: RegExpExecArray | null
    if ((m = /^(left|right)[_.\- ]?/.exec(n))) {
      side = m[1] === 'left' ? 'l' : 'r'
      n = n.slice(m[0].length)
    } else if ((m = /[_.\- ]?(left|right)$/.exec(n))) {
      side = m[1] === 'left' ? 'l' : 'r'
      n = n.slice(0, m.index)
    } else if ((m = /[_.\-](l|r)$/.exec(n))) {
      side = m[1] as Side
      n = n.slice(0, m.index)
    } else if ((m = /^(l|r)[_.\- ]/.exec(n))) {
      side = m[1] as Side
      n = n.slice(m[0].length)
    }
  }
  return { side, core: n.replace(/[^a-z0-9]/g, '') }
}

// Names (after parseBoneName) in order of preference.
const SIDED: Record<string, string[]> = {
  clavicle: ['clavicle', 'shoulder', 'collar', 'collarbone', 'clav'],
  upperarm: ['upperarm', 'uparm', 'arm'],
  lowerarm: ['lowerarm', 'forearm', 'lowarm', 'loarm'],
  hand: ['hand'],
  thigh: ['thigh', 'upleg', 'upperleg'],
  calf: ['calf', 'shin', 'lowerleg', 'leg', 'lowleg'],
  foot: ['foot', 'ankle'],
  ball: ['ball', 'toebase', 'toe', 'toes', 'toe0'],
}
const CENTRE: Record<string, string[]> = { pelvis: ['pelvis', 'hips', 'hip'], head: ['head'] }

export const isSpringName = (name: string): boolean => /spring/i.test(name) || /^(hair|cloth|tail)_/i.test(name)

const depthOf = (o: THREE.Object3D): number => {
  let d = 0
  for (let p = o.parent; p; p = p.parent) d++
  return d
}

function isBone(o: THREE.Object3D): boolean {
  return (o as THREE.Bone).isBone === true
}

/** Find the GLB node for each of our bones. Missing optional ones are null. Throws when a required bone is missing. */
export function mapBones(scene: THREE.Object3D, override: HeroModel['boneMap'] = {}): { map: Partial<Record<BoneName, THREE.Object3D>>; style: RigStyle } {
  const bones: THREE.Object3D[] = []
  scene.traverse(o => {
    if (isBone(o) && !isSpringName(o.name)) bones.push(o)
  })
  const names = bones.map(b => b.name).join(' ')
  const style: RigStyle = /mixamorig/i.test(names) ? 'mixamo' : /j_bip/i.test(names) ? 'vrm' : /pelvis/i.test(names) && /thigh_l/i.test(names) ? 'game' : 'humanoid'
  const parsed = new Map(bones.map(b => [b, parseBoneName(b.name)]))
  const map: Partial<Record<BoneName, THREE.Object3D>> = {}
  const pick = (list: string[], side: Side): THREE.Object3D | undefined => {
    let best: THREE.Object3D | undefined
    let score = Infinity
    for (const b of bones) {
      const p = parsed.get(b)!
      if (p.side !== side) continue
      const i = list.indexOf(p.core)
      if (i < 0) continue
      const s = i * 1000 + depthOf(b)
      if (s < score) ((score = s), (best = b))
    }
    return best
  }
  for (const [base, list] of Object.entries(CENTRE)) {
    const o = pick(list, null)
    if (o) map[base as BoneName] = o
  }
  for (const [base, list] of Object.entries(SIDED)) {
    for (const s of ['l', 'r'] as const) {
      const o = pick(list, s)
      if (o) map[`${base}_${s}` as BoneName] = o
    }
  }
  // neck and spine from the path pelvis -> head
  const pelvis = map.pelvis
  const head = map.head
  if (pelvis && head) {
    const path: THREE.Object3D[] = []
    for (let o = head.parent; o && o !== pelvis; o = o.parent) path.unshift(o)
    const isNeck = (o: THREE.Object3D): boolean => parsed.get(o)?.core.includes('neck') ?? false
    const necks = path.filter(isNeck)
    if (necks[0]) map.neck_01 = necks[0]
    const spine = path.filter(o => isBone(o) && !isNeck(o) && !isSpringName(o.name))
    const n = spine.length
    if (n >= 3) {
      map.spine_01 = spine[0]
      map.spine_02 = spine[Math.floor((n - 1) / 2)]
      map.spine_03 = spine[n - 1]
    } else if (n === 2) {
      map.spine_01 = spine[0]
      map.spine_03 = spine[1]
    } else if (n === 1) map.spine_02 = spine[0]
  }
  for (const [k, v] of Object.entries(override)) {
    const o = scene.getObjectByName(v)
    if (o) map[k as BoneName] = o
  }
  const required: BoneName[] = ['pelvis', 'head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r']
  const missing = required.filter(r => !map[r])
  if (missing.length) throw new Error(`model is missing humanoid bones: ${missing.join(', ')}`)
  // a node must not serve two of our bones
  const seen = new Map<THREE.Object3D, BoneName>()
  for (const n of BONE_NAMES) {
    const o = map[n]
    if (!o) continue
    const other = seen.get(o)
    if (other) throw new Error(`bone "${o.name}" is mapped to both ${other} and ${n}`)
    seen.set(o, n)
  }
  return { map, style }
}

const wp = (o: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)

/** Insert an empty node (no rotation, no scale) directly above `child`, at fraction t from `from` to `child`. */
function insertAbove(child: THREE.Object3D, from: THREE.Vector3, t: number, name: string): THREE.Object3D {
  const x = new THREE.Object3D()
  x.name = name
  const parent = child.parent!
  parent.add(x)
  x.position.copy(parent.worldToLocal(from.clone().lerp(wp(child), t)))
  parent.updateMatrixWorld(true)
  x.updateMatrixWorld(true)
  x.attach(child) // keeps the world transform of the child
  return x
}

/** Move the rest rotation and scale of a skipped node into its children. The node keeps its position only. */
function fold(node: THREE.Object3D): void {
  const R = node.quaternion
  const S = node.scale
  if (Math.abs(R.w) > 0.999999 && Math.abs(S.x - 1) + Math.abs(S.y - 1) + Math.abs(S.z - 1) < 1e-6) return
  for (const c of node.children) {
    c.position.multiply(S).applyQuaternion(R)
    c.quaternion.premultiply(R)
    c.scale.multiply(S)
  }
  node.quaternion.identity()
  node.scale.set(1, 1, 1)
}

function meshBounds(scene: THREE.Object3D): THREE.Box3 | null {
  const box = new THREE.Box3()
  let any = false
  scene.updateMatrixWorld(true)
  scene.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const g = m.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    const b = g.boundingBox!.clone()
    // a skinned mesh stands where its bind matrix puts it
    b.applyMatrix4((m as THREE.SkinnedMesh).isSkinnedMesh ? (m as THREE.SkinnedMesh).bindMatrix : m.matrixWorld)
    box.union(b)
    any = true
  })
  return any ? box : null
}

export function retargetModel(scene: THREE.Object3D, opts: RetargetOpts): ModelCharacter {
  const warnings: string[] = []
  const root = new THREE.Group()
  root.name = 'model-rig-root'
  const wrapper = new THREE.Group()
  root.add(wrapper)
  wrapper.add(scene)
  root.updateMatrixWorld(true)

  const { map, style } = mapBones(scene, opts.boneMap)
  const pelvis0 = map.pelvis!

  // native height in the bind pose
  const box = meshBounds(scene)
  const headTop = wp(map.head!).y + 0.12
  const minY = box ? box.min.y : 0
  const nativeHeight = Math.max(0.1, box ? box.max.y - box.min.y : headTop)

  // face -z (our rest). The character's left must sit at -x.
  const dx = wp(map.upperarm_l!).x - wp(map.upperarm_r!).x
  let turn = dx > 1e-3
  if (Math.abs(dx) <= 1e-3 && map.ball_l) turn = wp(map.ball_l).z > wp(map.foot_l!).z // toes point to +z
  if (turn) wrapper.rotation.y = Math.PI
  root.updateMatrixWorld(true)

  // feet on y = 0, pelvis on x = z = 0, then the hero's own offset
  const p0 = wp(pelvis0)
  const off = opts.offset ?? {}
  wrapper.position.set(-p0.x + (off.x ?? 0), -minY + (off.y ?? 0), -p0.z + (off.z ?? 0))
  root.updateMatrixWorld(true)

  // empty helper bones for the missing ones
  const virtual: BoneName[] = []
  const add = (n: BoneName, child: THREE.Object3D, from: THREE.Vector3, t: number): void => {
    map[n] = insertAbove(child, from, t, `v_${n}`)
    virtual.push(n)
  }
  const top = map.spine_03 ?? map.spine_02 ?? map.spine_01 ?? map.pelvis!
  if (!map.neck_01) add('neck_01', map.head!, wp(top), 0.55)
  const neck = map.neck_01!
  if (!map.spine_03) {
    const s = map.spine_02 ?? map.spine_01
    if (s) add('spine_03', neck, wp(s), 0.5)
    else {
      add('spine_03', neck, wp(map.pelvis!), 0.75)
    }
  }
  if (!map.spine_02) add('spine_02', map.spine_03!, wp(map.spine_01 ?? map.pelvis!), 0.5)
  if (!map.spine_01) add('spine_01', map.spine_02!, wp(map.pelvis!), 0.5)
  for (const s of ['l', 'r'] as const) {
    if (!map[`clavicle_${s}`]) add(`clavicle_${s}`, map[`upperarm_${s}`]!, wp(map.spine_03!), 0.75)
  }
  for (const s of ['l', 'r'] as const) {
    if (!map[`ball_${s}`]) {
      const foot = map[`foot_${s}`]!
      const fp = wp(foot)
      const b = new THREE.Object3D()
      b.name = `v_ball_${s}`
      foot.add(b)
      const toe = Math.max(0.05, nativeHeight * 0.08)
      b.position.copy(foot.worldToLocal(new THREE.Vector3(fp.x, Math.max(0.01, fp.y * 0.35), fp.z - toe)))
      map[`ball_${s}`] = b
      virtual.push(`ball_${s}`)
    }
  }
  root.updateMatrixWorld(true)
  const nodes = map as Record<BoneName, THREE.Object3D>

  // make every mapped bone a rotation-direct child of its mapped parent
  for (const n of BONE_NAMES) {
    const pn = PARENT[n]
    const c = nodes[n]
    if (!pn) {
      root.attach(c)
      continue
    }
    const parent = nodes[pn]
    const chain: THREE.Object3D[] = []
    let a: THREE.Object3D | null = c.parent
    while (a && a !== parent) {
      chain.push(a)
      a = a.parent
    }
    if (!a) {
      warnings.push(`${n}: "${parent.name}" is not above "${c.name}" in the model; moved under it`)
      parent.attach(c)
      continue
    }
    for (let k = chain.length - 1; k >= 0; k--) fold(chain[k]!)
  }
  root.updateMatrixWorld(true)

  // bind pose = this rest pose
  const skins: THREE.SkinnedMesh[] = []
  scene.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = false
    }
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
      const sk = o as THREE.SkinnedMesh
      sk.frustumCulled = false
      sk.skeleton.calculateInverses()
      sk.bind(sk.skeleton, sk.matrixWorld)
      skins.push(sk)
    }
  })
  if (!skins.length) warnings.push('the model has no skinned mesh')

  // rest data
  const rest = {} as Record<BoneName, THREE.Vector3>
  const restQ = {} as Record<BoneName, THREE.Quaternion>
  for (const n of BONE_NAMES) {
    rest[n] = wp(nodes[n])
    restQ[n] = nodes[n].getWorldQuaternion(new THREE.Quaternion())
  }
  const d = (a: BoneName, b: BoneName): number => rest[a].distanceTo(rest[b])
  const build: Build = {
    hip: rest.pelvis.y,
    hipW: Math.abs(rest.thigh_l.x - rest.thigh_r.x) / 2,
    shoulderW: Math.abs(rest.upperarm_l.x - rest.upperarm_r.x) / 2,
    chest: rest.spine_03.y - rest.pelvis.y,
    neck: rest.neck_01.y - rest.pelvis.y,
    arm: d('upperarm_l', 'lowerarm_l'),
    fore: d('lowerarm_l', 'hand_l'),
    hand: d('lowerarm_l', 'hand_l') * 0.4,
    foot: rest.foot_l.y,
    toe: Math.hypot(rest.ball_l.x - rest.foot_l.x, rest.ball_l.z - rest.foot_l.z),
    limb: 1,
    torso: 1,
  }
  const dirs = restDirections(rest, build)
  const convInv = BONE_NAMES.map(n => conventionFrame(dirs[n]).invert().multiply(restQ[n]))
  const legLen = d('thigh_l', 'calf_l') + d('calf_l', 'foot_l')

  const rig: Rig = {
    root,
    bones: nodes,
    order: [...BONE_NAMES],
    parentIndex: BONE_NAMES.map(n => (PARENT[n] ? BONE_NAMES.indexOf(PARENT[n]!) : -1)),
    convInv,
    build,
    legLen,
    rest,
  }

  // spring bones: named *spring* or with prefix hair_, cloth_, tail_
  const springs: Spring[] = []
  scene.traverse(o => {
    if (isBone(o) && isSpringName(o.name)) springs.push({ obj: o, base: o.quaternion.clone(), vel: new THREE.Vector2(), ang: new THREE.Vector2(), stiff: 30 })
  })

  const heightM = opts.heightM ?? 1.7
  return {
    rig,
    root,
    look: opts.look,
    springs,
    heroScale: heightM / nativeHeight,
    nativeHeight,
    fromModel: true,
    info: { style, virtual, turned: turn, nativeHeight, warnings },
  }
}
