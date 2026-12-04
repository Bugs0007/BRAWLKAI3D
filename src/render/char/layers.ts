// Procedural pose layers. A pose holds the WORLD rotation of every bone, so a
// layer that turns a bone turns the whole sub-tree under it, about that bone.
// Axes are character space: +x right, +y up, +z back (the body faces -z).
// Render only.
import * as THREE from 'three/webgpu'
import { BONE_NAMES, type BoneName } from './rig'
import type { Pose } from './anim'

/** [bone, rotation about x, about y, about z] in radians, applied in world axes. */
export type Layer = readonly [BoneName, number, number, number]

const IDX: Record<string, number> = {}
BONE_NAMES.forEach((n, i) => (IDX[n] = i))
const PARENT: Record<BoneName, BoneName | null> = {
  pelvis: null, spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01',
  clavicle_l: 'spine_03', upperarm_l: 'clavicle_l', lowerarm_l: 'upperarm_l', hand_l: 'lowerarm_l',
  clavicle_r: 'spine_03', upperarm_r: 'clavicle_r', lowerarm_r: 'upperarm_r', hand_r: 'lowerarm_r',
  thigh_l: 'pelvis', calf_l: 'thigh_l', foot_l: 'calf_l', ball_l: 'foot_l',
  thigh_r: 'pelvis', calf_r: 'thigh_r', foot_r: 'calf_r', ball_r: 'foot_r',
}
/** Bone indices of the sub-tree under each bone (the bone itself first). */
export const SUBTREE: number[][] = BONE_NAMES.map((n, i) => {
  const out = [i]
  for (let k = 0; k < BONE_NAMES.length; k++) {
    let p = PARENT[BONE_NAMES[k]!]
    while (p) {
      if (IDX[p] === i) {
        out.push(k)
        break
      }
      p = PARENT[p]
    }
  }
  void n
  return out
})

const qd = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const eu = new THREE.Euler(0, 0, 0, 'XYZ')

/** Add layers to a pose, each scaled by w. */
export function applyLayers(p: Pose, layers: readonly Layer[], w = 1): void {
  if (w <= 0) return
  for (const [bone, x, y, z] of layers) {
    if (x === 0 && y === 0 && z === 0) continue
    qd.setFromEuler(eu.set(x * w, y * w, z * w))
    for (const j of SUBTREE[IDX[bone]!]!) {
      qb.fromArray(p.q, j * 4)
      qb.premultiply(qd)
      qb.toArray(p.q, j * 4)
    }
  }
}

// small readable helpers: positive numbers mean "more of the named thing"
export const R = (b: BoneName, x = 0, y = 0, z = 0): Layer => [b, x, y, z]
/** Lean the bone forward (+) or back (-). */
export const fwd = (b: BoneName, a: number): Layer => [b, -a, 0, 0]
/** Turn the bone to the left (+) or right (-). */
export const yaw = (b: BoneName, a: number): Layer => [b, 0, a, 0]
/** Lean to the left (+) or right (-). */
export const roll = (b: BoneName, a: number): Layer => [b, 0, 0, a]
/** Raise an arm or leg forward from hanging (+). */
export const swing = (b: BoneName, a: number): Layer => [b, a, 0, 0]
/** Raise an arm out to the side (+), either side. */
export const out = (b: BoneName, a: number): Layer => [b, 0, 0, b.endsWith('_l') ? -a : a]
