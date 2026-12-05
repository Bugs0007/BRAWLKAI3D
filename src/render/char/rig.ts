// The game rig: "game engine" bone names (shared with the baked CMU clips and
// the MPFB game_engine rig). Rest pose is a T-pose facing -z; the character's
// left is -x. Bones have identity rest rotations, so world rest rotation is
// identity and animation only sets rotations (bone lengths stay ours).
import * as THREE from 'three/webgpu'

export const BONE_NAMES = [
  'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
  'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
  'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l', 'ball_l',
  'thigh_r', 'calf_r', 'foot_r', 'ball_r',
] as const
export type BoneName = (typeof BONE_NAMES)[number]

export const PARENT: Record<BoneName, BoneName | null> = {
  pelvis: null, spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01',
  clavicle_l: 'spine_03', upperarm_l: 'clavicle_l', lowerarm_l: 'upperarm_l', hand_l: 'lowerarm_l',
  clavicle_r: 'spine_03', upperarm_r: 'clavicle_r', lowerarm_r: 'upperarm_r', hand_r: 'lowerarm_r',
  thigh_l: 'pelvis', calf_l: 'thigh_l', foot_l: 'calf_l', ball_l: 'foot_l',
  thigh_r: 'pelvis', calf_r: 'thigh_r', foot_r: 'calf_r', ball_r: 'foot_r',
}

/** Body build: proportions in metres. Height stays about 1.7 m (the sim capsule). */
export type Build = {
  hip: number // pelvis height
  hipW: number // half distance between the hips
  shoulderW: number // half distance between the shoulders
  chest: number // spine_03 height above the pelvis
  neck: number
  arm: number // upper arm length
  fore: number
  hand: number
  foot: number // ankle height
  toe: number // ankle to ball, forward
  limb: number // limb thickness scale
  torso: number // torso thickness scale
}

export const BUILDS: Record<'slim' | 'normal' | 'heavy', Build> = {
  // 2026-12-04 (M6): 7 to 7.3 heads tall, torso half the height above the crotch, wrist at mid-thigh.
  slim: { hip: 0.8, hipW: 0.085, shoulderW: 0.17, chest: 0.4, neck: 0.51, arm: 0.27, fore: 0.24, hand: 0.09, foot: 0.07, toe: 0.13, limb: 0.9, torso: 0.9 },
  normal: { hip: 0.82, hipW: 0.09, shoulderW: 0.19, chest: 0.41, neck: 0.52, arm: 0.28, fore: 0.25, hand: 0.09, foot: 0.07, toe: 0.14, limb: 1, torso: 1 },
  heavy: { hip: 0.82, hipW: 0.11, shoulderW: 0.25, chest: 0.43, neck: 0.53, arm: 0.29, fore: 0.26, hand: 0.1, foot: 0.075, toe: 0.15, limb: 1.3, torso: 1.25 },
}

/** Arm lengths of the old builds (look data was authored for these): upper arm, forearm. */
export const OLD_ARMS: Record<'slim' | 'normal' | 'heavy', [number, number]> = { slim: [0.24, 0.21], normal: [0.25, 0.22], heavy: [0.26, 0.23] }

/** Torso stretch: torso shapes and look data are authored for a torso 0.43 m to the neck; this maps them to the build. */
export const torsoK = (b: Build): number => b.neck / 0.43

/** Rest world positions of every bone for a build. */
export function restPositions(b: Build): Record<BoneName, THREE.Vector3> {
  const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)
  const sh = b.hip + b.chest + 0.02
  const p: Record<string, THREE.Vector3> = {
    pelvis: V(0, b.hip),
    spine_01: V(0, b.hip + 0.08 * torsoK(b)),
    spine_02: V(0, b.hip + 0.19 * torsoK(b)),
    spine_03: V(0, b.hip + b.chest),
    neck_01: V(0, b.hip + b.neck),
    head: V(0, b.hip + b.neck + 0.07),
  }
  for (const [s, k] of [['l', -1], ['r', 1]] as const) {
    p[`clavicle_${s}`] = V(k * 0.04, sh - 0.02)
    p[`upperarm_${s}`] = V(k * b.shoulderW, sh)
    p[`lowerarm_${s}`] = V(k * (b.shoulderW + b.arm), sh)
    p[`hand_${s}`] = V(k * (b.shoulderW + b.arm + b.fore), sh)
    p[`thigh_${s}`] = V(k * b.hipW, b.hip - 0.03)
    const knee = b.foot + (b.hip - 0.03 - b.foot) * 0.5
    p[`calf_${s}`] = V(k * b.hipW, knee)
    p[`foot_${s}`] = V(k * b.hipW, b.foot)
    p[`ball_${s}`] = V(k * b.hipW, 0.025, -b.toe)
  }
  return p as Record<BoneName, THREE.Vector3>
}

/** Leg length (thigh + calf) of the generic normal build, in metres. Clip stride refs scale by legLen / REF_LEG_LEN. */
export const REF_LEG_LEN = (() => {
  const r = restPositions(BUILDS.normal)
  return r.thigh_l.distanceTo(r.calf_l) + r.calf_l.distanceTo(r.foot_l)
})()

/** Direction each bone points in the rest pose (to its main child). */
export function restDirections(rest: Record<BoneName, THREE.Vector3>, b: Build): Record<BoneName, THREE.Vector3> {
  const d = (from: BoneName, to: BoneName) => rest[to].clone().sub(rest[from]).normalize()
  const out: Partial<Record<BoneName, THREE.Vector3>> = {
    pelvis: new THREE.Vector3(0, 1, 0),
    spine_01: d('spine_01', 'spine_02'),
    spine_02: d('spine_02', 'spine_03'),
    spine_03: d('spine_03', 'neck_01'),
    neck_01: d('neck_01', 'head'),
    head: new THREE.Vector3(0, 1, 0),
  }
  for (const s of ['l', 'r'] as const) {
    out[`clavicle_${s}`] = d(`clavicle_${s}`, `upperarm_${s}`)
    out[`upperarm_${s}`] = d(`upperarm_${s}`, `lowerarm_${s}`)
    out[`lowerarm_${s}`] = d(`lowerarm_${s}`, `hand_${s}`)
    out[`hand_${s}`] = out[`lowerarm_${s}`]!.clone()
    out[`thigh_${s}`] = d(`thigh_${s}`, `calf_${s}`)
    out[`calf_${s}`] = d(`calf_${s}`, `foot_${s}`)
    out[`foot_${s}`] = d(`foot_${s}`, `ball_${s}`)
    out[`ball_${s}`] = new THREE.Vector3(0, 0, -1)
  }
  void b
  return out as Record<BoneName, THREE.Vector3>
}

/** Same rule as tools/anim/cmu.mjs conventionFrame: Y along the bone, X from a fixed reference. */
export function conventionFrame(dir: THREE.Vector3): THREE.Quaternion {
  const y = dir.clone().normalize()
  const ref = Math.abs(y.z) > 0.8 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, -1)
  const x = new THREE.Vector3().crossVectors(y, ref).normalize()
  const z = new THREE.Vector3().crossVectors(x, y).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
}

export type Rig = {
  root: THREE.Group // placed at the feet point; holds the pelvis
  bones: Record<BoneName, THREE.Object3D>
  order: BoneName[] // parents before children
  parentIndex: number[]
  convInv: THREE.Quaternion[] // inverse rest convention frame per bone (index = BONE_NAMES order)
  build: Build
  legLen: number
  rest: Record<BoneName, THREE.Vector3>
  /** maps head parts authored for the code-built head onto the real skull (head-bone space); MakeHuman bodies only */
  headXf?: THREE.Matrix4
}

/** A rig for a build. rest: bone positions from a body (MakeHuman skeleton); default: the code-built proportions. */
export function buildRig(build: Build, rest0?: Record<BoneName, THREE.Vector3>): Rig {
  const rest = rest0 ?? restPositions(build)
  const dirs = restDirections(rest, build)
  const root = new THREE.Group()
  const bones = {} as Record<BoneName, THREE.Object3D>
  for (const n of BONE_NAMES) {
    const o = new THREE.Object3D()
    o.name = n
    bones[n] = o
  }
  for (const n of BONE_NAMES) {
    const p = PARENT[n]
    const o = bones[n]
    if (p) {
      o.position.copy(rest[n]).sub(rest[p])
      bones[p].add(o)
    } else {
      o.position.copy(rest[n])
      root.add(o)
    }
  }
  const legLen = rest.thigh_l.distanceTo(rest.calf_l) + rest.calf_l.distanceTo(rest.foot_l)
  return {
    root,
    bones,
    order: [...BONE_NAMES],
    parentIndex: BONE_NAMES.map(n => (PARENT[n] ? BONE_NAMES.indexOf(PARENT[n]!) : -1)),
    convInv: BONE_NAMES.map(n => conventionFrame(dirs[n]).invert()),
    build,
    legLen,
    rest,
  }
}
