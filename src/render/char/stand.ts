// A code-built standing pose (heroes with look.idle = 'stand'): relaxed, symmetric, feet at hip width.
// Replaces the CMU standing clip for those heroes. Rotations are given relative to the T-pose rest
// and turned into clip space (world rotation of each bone's convention frame), so the animator can
// blend it like any sampled clip. Render only.
import * as THREE from 'three/webgpu'
import { Pose } from './anim'
import { BONE_NAMES, type BoneName, type Rig } from './rig'

export type StandOpts = {
  /** upper arm angle out from the body (radians), 5 to 8 degrees */
  armOut: number
  /** elbow bend, hands forward (radians) */
  elbow: number
  /** half the distance between the ankles (m) */
  footHalf: number
  /** toes turned out (radians) */
  toeOut: number
}

export const STAND: StandOpts = { armOut: (6.5 * Math.PI) / 180, elbow: (15 * Math.PI) / 180, footHalf: 0.13, toeOut: (7 * Math.PI) / 180 }

const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)

/** World rotation of every bone relative to its T-pose rest, for the standing pose. */
export function standRotations(rig: Rig, o: StandOpts = STAND): { rot: Record<BoneName, THREE.Quaternion>; hip: number } {
  const r = rig.rest
  const rot = {} as Record<BoneName, THREE.Quaternion>
  for (const n of BONE_NAMES) rot[n] = new THREE.Quaternion()
  let drop = 0
  for (const [s, k] of [['l', -1], ['r', 1]] as const) {
    // arm: from straight out (T-pose) to hanging, armOut away from the body; minimal turn about the forward axis keeps the palm facing the thigh
    const armRest = r[`lowerarm_${s}`].clone().sub(r[`upperarm_${s}`]).normalize()
    const armDown = new THREE.Vector3(k * Math.sin(o.armOut), -Math.cos(o.armOut), 0)
    const upper = new THREE.Quaternion().setFromUnitVectors(armRest, armDown)
    rot[`upperarm_${s}`] = upper
    // elbow: the forearm swings forward (hand toward -z) about the side axis
    const fore = new THREE.Quaternion().setFromAxisAngle(X, o.elbow).multiply(upper)
    rot[`lowerarm_${s}`] = fore
    rot[`hand_${s}`] = fore.clone() // wrist straight
    // leg: one straight line from the hip joint to an ankle at hip width, under the hip front to back
    const hip = r[`thigh_${s}`], ankle = r[`foot_${s}`]
    const legRest = ankle.clone().sub(hip)
    const len = legRest.length()
    const want = new THREE.Vector3(k * o.footHalf - hip.x, 0, ankle.z - hip.z)
    want.y = -Math.sqrt(Math.max(0, len * len - want.x * want.x - want.z * want.z))
    const leg = new THREE.Quaternion().setFromUnitVectors(legRest.clone().normalize(), want.clone().normalize())
    rot[`thigh_${s}`] = leg
    rot[`calf_${s}`] = leg.clone()
    drop = Math.max(drop, -legRest.y - -want.y) // how much the pelvis lowers so the feet stay on the floor
    // foot flat on the floor, toes turned out
    const foot = new THREE.Quaternion().setFromAxisAngle(Y, -k * o.toeOut)
    rot[`foot_${s}`] = foot
    rot[`ball_${s}`] = foot.clone()
  }
  return { rot, hip: -drop / rig.legLen }
}

/** The standing pose in clip space. */
export function standPose(rig: Rig, out = new Pose(), o: StandOpts = STAND): Pose {
  const { rot, hip } = standRotations(rig, o)
  const conv = new THREE.Quaternion()
  BONE_NAMES.forEach((n, i) => {
    conv.copy(rig.convInv[i]!).invert()
    rot[n].clone().multiply(conv).toArray(out.q, i * 4)
  })
  out.hip = hip
  return out
}
