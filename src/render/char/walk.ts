// A clean walk (heroes with look.walk = 'clean'): the CMU walk clip, tidied for a calm anime fighter.
// - torso: pelvis and spine turns cut to WALK.torso of the clip (upright, small sway); head nearly level;
// - arms: the code-built standing arms (stand.ts), swung front to back only, opposite the leg on the same
//   side, at most WALK.arm; wrists straight;
// - feet: hip width, no crossing (done after the pose is applied, by the animator's leg IK: walkFeetX).
// Works on a pose in clip space (world rotation of each bone's convention frame). Render only.
import * as THREE from 'three/webgpu'
import type { Pose } from './anim'
import { BONE_NAMES, type BoneName, type Rig } from './rig'
import { standRotations } from './stand'

export const WALK = {
  /** share of the clip's pelvis and spine turn that is kept */
  torso: 0.3,
  /** share of the clip's head turn that is kept (head nearly level: under 2 degrees) */
  head: 0.03,
  /** peak arm swing, front and back (radians) */
  arm: (15 * Math.PI) / 180,
  /** arm swing per radian of thigh swing (the clip's thighs swing about 25 degrees) */
  armPerThigh: 0.6,
  /** half distance between the ankles (m): hip width */
  footHalf: 0.115,
}

const X = new THREE.Vector3(1, 0, 0)
const idx = (n: BoneName): number => BONE_NAMES.indexOf(n)
const qd = new THREE.Quaternion()
const qc = new THREE.Quaternion()
const qi = new THREE.Quaternion()
const v = new THREE.Vector3()

/** World rotation of a bone in the pose (relative to its rest). */
function worldOf(p: Pose, rig: Rig, n: BoneName, out: THREE.Quaternion): THREE.Quaternion {
  const i = idx(n)
  return out.fromArray(p.q, i * 4).multiply(rig.convInv[i]!)
}
/** Set the world rotation of a bone in the pose. */
function setWorld(p: Pose, rig: Rig, n: BoneName, w: THREE.Quaternion): void {
  const i = idx(n)
  qc.copy(rig.convInv[i]!).invert()
  qd.copy(w).multiply(qc).toArray(p.q, i * 4)
}

/** Thigh swing forward (radians, + = foot ahead) in the pose. */
export function thighSwing(p: Pose, rig: Rig, s: 'l' | 'r'): number {
  const r = rig.rest
  v.copy(r[`calf_${s}`]).sub(r[`thigh_${s}`]).normalize().applyQuaternion(worldOf(p, rig, `thigh_${s}`, qd))
  return Math.atan2(-v.z, -v.y)
}

/** Arm swing (radians, + = hand forward) for each side, from the opposite thigh. */
export function armSwing(p: Pose, rig: Rig): { l: number; r: number } {
  const c = (x: number): number => Math.max(-WALK.arm, Math.min(WALK.arm, x))
  return { l: c(thighSwing(p, rig, 'r') * WALK.armPerThigh), r: c(thighSwing(p, rig, 'l') * WALK.armPerThigh) }
}

/** How a locomotion state is tidied. */
export type LocoStyle = {
  /** share of the clip's pelvis and spine side sway and twist that is kept */
  torso: number
  /** share of the clip's forward lean that is kept (running leans forward) */
  lean: number
  /** share of the clip's head turn that is kept */
  head: number
  /** peak arm swing (radians) and swing per radian of thigh swing */
  arm: number
  armPerThigh: number
  /** elbow bend (radians), and extra bend per radian of forward swing */
  elbow: number
  elbowFwd: number
  /** half distance between the ankles (m) */
  footHalf: number
}

const D = Math.PI / 180
export const LOCO: Record<'walk' | 'run' | 'sprint', LocoStyle> = {
  walk: { torso: WALK.torso, lean: WALK.torso, head: WALK.head, arm: WALK.arm, armPerThigh: WALK.armPerThigh, elbow: 15 * D, elbowFwd: 0.6, footHalf: WALK.footHalf },
  // run: forward lean kept, sway cut; arms bent near 80 deg pump front to back
  run: { torso: 0.3, lean: 1, head: 0.03, arm: 40 * D, armPerThigh: 1, elbow: 80 * D, elbowFwd: 0.3, footHalf: 0.09 },
  // sprint: bigger pump, elbows at 90 deg
  sprint: { torso: 0.3, lean: 1, head: 0.03, arm: 55 * D, armPerThigh: 1.2, elbow: 90 * D, elbowFwd: 0.1, footHalf: 0.085 },
}

let cache: { rig: Rig; rot: Record<BoneName, THREE.Quaternion> } | null = null

/** Tidy a sampled walk pose in place. */
export function cleanWalk(p: Pose, rig: Rig): void {
  cleanLoco(p, rig, LOCO.walk)
}

const qa = new THREE.Quaternion()
const qr = new THREE.Quaternion()
const up = new THREE.Vector3()

/** Head and neck level again (the state layers lean the spine and only part-correct the head). */
export function levelHead(p: Pose, rig: Rig, st: LocoStyle): void {
  for (const n of ['neck_01', 'head'] as const) {
    worldOf(p, rig, n, qd)
    setWorld(p, rig, n, qd.slerp(qi.identity(), 1 - st.head))
  }
}

/** Tidy a sampled locomotion pose in place (walk, run or sprint style). */
export function cleanLoco(p: Pose, rig: Rig, st: LocoStyle, drive?: { w: number; c: number }): void {
  if (!cache || cache.rig !== rig) cache = { rig, rot: standRotations(rig).rot }
  const stand = cache.rot
  for (const n of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] as const) {
    worldOf(p, rig, n, qd)
    const head = n === 'head' || n === 'neck_01'
    // split the turn: forward lean (about x) and the rest (side sway and twist)
    up.set(0, 1, 0).applyQuaternion(qd)
    const lean = Math.atan2(-up.z, up.y)
    qa.setFromAxisAngle(X, -lean) // the lean as a turn about x
    qr.copy(qa).invert().multiply(qd) // the rest
    qr.slerp(qi.identity(), 1 - (head ? st.head : st.torso))
    qa.setFromAxisAngle(X, -lean * (head ? st.head : st.lean))
    setWorld(p, rig, n, qa.multiply(qr))
  }
  // the clavicles follow the chest (no shrug)
  for (const s of ['l', 'r'] as const) setWorld(p, rig, `clavicle_${s}`, worldOf(p, rig, 'spine_03', new THREE.Quaternion()))
  const c = (x: number): number => st.arm * Math.tanh(x / st.arm) // smooth limit: no kink at the peak
  const sw = { l: c(thighSwing(p, rig, 'r') * st.armPerThigh), r: c(thighSwing(p, rig, 'l') * st.armPerThigh) }
  if (drive && drive.w > 0) {
    // fast gait (IK legs): a smooth wave on the gait phase (c = cos of the phase), the clip's thighs are not the legs shown
    // the left foot is forward at phase 0 (gait strike), so the left arm is back there
    sw.l += (-st.arm * drive.c - sw.l) * drive.w
    sw.r += (st.arm * drive.c - sw.r) * drive.w
  }
  // arms hang from the chest: the chest lean carries them
  const chest = worldOf(p, rig, 'spine_03', new THREE.Quaternion())
  up.set(0, 1, 0).applyQuaternion(chest)
  const chestLean = new THREE.Quaternion().setFromAxisAngle(X, -Math.atan2(-up.z, up.y))
  for (const s of ['l', 'r'] as const) {
    const a = sw[s]
    const swing = chestLean.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, a))
    const upper = swing.clone().multiply(stand[`upperarm_${s}`])
    // extra bend on the forward swing: a smooth max(0, a), no kink as the arm passes the body
    const bend = new THREE.Quaternion().setFromAxisAngle(X, st.elbow + 0.5 * (a + Math.sqrt(a * a + 0.01)) * st.elbowFwd)
    const fore = swing.clone().multiply(bend).multiply(stand[`upperarm_${s}`])
    setWorld(p, rig, `upperarm_${s}`, upper)
    setWorld(p, rig, `lowerarm_${s}`, fore)
    setWorld(p, rig, `hand_${s}`, fore) // wrist straight
  }
}

/**
 * Clean sprint (look.walk = 'clean'): the whole upper body is built in code on the gait phase
 * (phase 0 = left foot strike; the IK gait places the legs).
 * - torso: forward lean (chest about 14 deg with the animator's lean layer), hips turn with the legs,
 *   the chest turns the other way and lags a little; head level and forward;
 * - arms: swing from the shoulder opposite the legs, elbows near 90 deg opening a little on the backswing,
 *   hands from the hip to the chin, wrists nearly straight and lagging a little; fists (morph target).
 */
export const SPRINT = {
  /** world forward lean of pelvis, spine_01, spine_02, spine_03 (radians); the lean layer adds about 3 deg */
  lean: [11 * D, 11.5 * D, 12 * D, 12 * D],
  /** hip turn and chest counter-turn (radians), share of the chest turn per spine bone */
  hipYaw: 8 * D,
  chestYaw: 10 * D,
  yawShare: [0, 0.35, 0.7, 1],
  /** chest and wrist lag behind the legs (share of a cycle) */
  chestLag: 0.04,
  wristLag: 0.06,
  /** arm swing from the shoulder: forward and back peaks (radians, from hanging, in the chest frame) */
  armFwd: 74 * D,
  armBack: 48 * D,
  /** elbow bend (radians) and how much it opens at the back peak */
  elbow: 90 * D,
  elbowOpen: 18 * D,
  /** how much the elbow closes at the front peak (the hand comes up close to the chin) */
  elbowClose: 16 * D,
  /** wrist bend from the lag (radians): nearly straight */
  wrist: 6 * D,
}

const Yax = new THREE.Vector3(0, 1, 0)

/** The torso turn (world, relative to rest) of a spine bone at gait phase ph. */
function spineRot(i: number, ph: number, out: THREE.Quaternion): THREE.Quaternion {
  const c = Math.cos(2 * Math.PI * ph)
  const cc = Math.cos(2 * Math.PI * (ph - SPRINT.chestLag))
  // left foot forward at phase 0: left hip forward (negative yaw), right shoulder forward (positive yaw)
  const hip = -SPRINT.hipYaw * c
  const chest = SPRINT.chestYaw * cc
  const s = SPRINT.yawShare[i]!
  const yaw = hip * (1 - s) + chest * s
  return out.setFromAxisAngle(Yax, yaw).multiply(qi.setFromAxisAngle(X, -SPRINT.lean[i]!))
}

/** Arm swing (radians, + = forward) of a side at phase ph: smooth, forward and back peaks differ. */
export function sprintArm(s: 'l' | 'r', ph: number, k = 1): number {
  // the left arm is back at phase 0 (left foot forward)
  const w = (s === 'l' ? -1 : 1) * Math.cos(2 * Math.PI * ph) // +1 = forward peak
  const m = (SPRINT.armFwd + SPRINT.armBack) / 2, h = (SPRINT.armFwd - SPRINT.armBack) / 2
  return (m * w + h * w * w) * k
}

export function cleanSprint(p: Pose, rig: Rig, ph: number, hs = 10): void {
  // above 10 m/s the cadence is so high that the full swing jerks the hands: 5% less by 12.5 m/s
  const k = 1 - 0.05 * Math.max(0, Math.min(1, (hs - 10) / 2.5))
  if (!cache || cache.rig !== rig) cache = { rig, rot: standRotations(rig).rot }
  const stand = cache.rot
  const q = new THREE.Quaternion()
  ;(['pelvis', 'spine_01', 'spine_02', 'spine_03'] as const).forEach((n, i) => setWorld(p, rig, n, spineRot(i, ph, q)))
  for (const n of ['neck_01', 'head'] as const) setWorld(p, rig, n, q.identity())
  const chest = spineRot(3, ph, new THREE.Quaternion())
  for (const s of ['l', 'r'] as const) setWorld(p, rig, `clavicle_${s}`, chest)
  for (const s of ['l', 'r'] as const) {
    const a = sprintArm(s, ph - 0.02, k)
    const w = (s === 'l' ? -1 : 1) * Math.cos(2 * Math.PI * (ph - 0.02))
    // the elbow opens toward the back peak and closes a little toward the front peak (0 in the middle)
    const open = (SPRINT.elbowOpen * (w * w - w)) / 2 - (SPRINT.elbowClose * (w * w + w)) / 2
    // wrist lag: the hand trails the swing (behind when the arm moves forward)
    const vel = (s === 'l' ? 1 : -1) * Math.sin(2 * Math.PI * (ph - SPRINT.wristLag))
    const swing = chest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, a))
    const upper = swing.clone().multiply(stand[`upperarm_${s}`])
    const fore = swing.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, SPRINT.elbow - open)).multiply(stand[`upperarm_${s}`])
    const hand = swing.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, SPRINT.elbow - open - SPRINT.wrist * vel)).multiply(stand[`upperarm_${s}`])
    setWorld(p, rig, `upperarm_${s}`, upper)
    setWorld(p, rig, `lowerarm_${s}`, fore)
    setWorld(p, rig, `hand_${s}`, hand)
  }
}

const Z = new THREE.Vector3(0, 0, 1)

/**
 * Arms in a jump or a fall. The CMU jump clip throws both hands over the head, which reads as a surrender.
 * Rising: one arm drives forward, one trails, elbows bent. Falling: both arms open to the sides for balance.
 * k: 0 = rising, 1 = falling.
 */
export function cleanAir(p: Pose, rig: Rig, k: number): void {
  if (!cache || cache.rig !== rig) cache = { rig, rot: standRotations(rig).rot }
  const stand = cache.rot
  const chest = worldOf(p, rig, 'spine_03', new THREE.Quaternion())
  for (const s of ['l', 'r'] as const) {
    const side = s === 'l' ? -1 : 1
    setWorld(p, rig, `clavicle_${s}`, chest.clone())
    const fwdA = (s === 'l' ? 0.85 : -0.35) * (1 - k) + 0.25 * k
    const outA = 0.22 * (1 - k) + 0.95 * k
    const elbow = 1.35 * (1 - k) + 0.6 * k
    const turn = (a: number): THREE.Quaternion => chest.clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(Z, side * outA))
      .multiply(new THREE.Quaternion().setFromAxisAngle(X, a))
    const upper = turn(fwdA).multiply(stand[`upperarm_${s}`])
    const lower = turn(fwdA + elbow).multiply(stand[`lowerarm_${s}`])
    setWorld(p, rig, `upperarm_${s}`, upper)
    setWorld(p, rig, `lowerarm_${s}`, lower)
    setWorld(p, rig, `hand_${s}`, turn(fwdA + elbow).multiply(stand[`hand_${s}`]))
  }
}
