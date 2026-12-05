// Clip player. Clips (public/anims/*.json, baked from CMU mocap by
// tools/anim/bake.mjs) hold, per frame and bone, the world rotation of the
// bone's convention frame. Poses are blended in that world space, then turned
// into local rotations for our rig: world = F(t) * convRest^-1, local =
// parentWorld^-1 * world. Render only: never touches the sim.
import * as THREE from 'three/webgpu'
import { BONE_NAMES, type Rig } from './rig'

export type Clip = {
  name: string
  loop: boolean
  fps: number
  frames: Float32Array[]
  hip: Float32Array
  /** gait loops: ground speed of the mocap actor (m/s) and the actor's leg length (m). The cycle starts at a left-foot strike. */
  speed?: number
  legLen?: number
}

export const CLIP_NAMES = ['idle', 'run', 'sprint', 'jump', 'land', 'jump_fwd', 'kick', 'spin_kick', 'cartwheel', 'backflip', 'walk', 'crouch_idle', 'crouch_walk', 'fall', 'getup', 'hit', 'ko', 'victory', 'punch1', 'punch2', 'guard', 'roll', 'hard_land'] as const
export type ClipName = (typeof CLIP_NAMES)[number]
export type Clips = Record<ClipName, Clip>

const NB = BONE_NAMES.length

export async function loadClips(base = '/anims/'): Promise<Clips> {
  const out = {} as Clips
  await Promise.all(
    CLIP_NAMES.map(async n => {
      const r = await fetch(`${base}${n}.json`)
      const j = (await r.json()) as { name: string; loop: boolean; fps: number; bones: string[]; frames: number[][]; hip: number[]; speed?: number; legLen?: number }
      // remap bone order defensively
      const idx = BONE_NAMES.map(b => j.bones.indexOf(b))
      const frames = j.frames.map(f => {
        const a = new Float32Array(NB * 4)
        for (let i = 0; i < NB; i++) {
          const k = idx[i]!
          if (k < 0) {
            a[i * 4 + 3] = 1
            continue
          }
          a.set(f.slice(k * 4, k * 4 + 4), i * 4)
        }
        return a
      })
      out[n] = { name: n, loop: j.loop, fps: j.fps, frames, hip: new Float32Array(j.hip), speed: j.speed, legLen: j.legLen }
    }),
  )
  return out
}

/** A pose: world convention rotations (xyzw per bone) + hip offset (in leg lengths). */
export class Pose {
  q = new Float32Array(NB * 4)
  hip = 0
  copy(p: Pose): this {
    this.q.set(p.q)
    this.hip = p.hip
    return this
  }
}

const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()

/** Sample a clip at time t (seconds) into out. */
export function sample(c: Clip, t: number, out: Pose): Pose {
  const n = c.frames.length
  let f = t * c.fps
  if (c.loop) f = ((f % n) + n) % n
  else f = Math.max(0, Math.min(n - 1, f))
  const i0 = Math.floor(f)
  const i1 = c.loop ? (i0 + 1) % n : Math.min(n - 1, i0 + 1)
  const k = f - i0
  const A = c.frames[i0]!
  const B = c.frames[i1]!
  for (let i = 0; i < NB; i++) {
    qa.fromArray(A, i * 4)
    qb.fromArray(B, i * 4)
    qa.slerp(qb, k)
    qa.toArray(out.q, i * 4)
  }
  out.hip = c.hip[i0]! + (c.hip[i1]! - c.hip[i0]!) * k
  return out
}

/** out = a blended toward b by w (0..1). */
export function blend(a: Pose, b: Pose, w: number, out: Pose): Pose {
  if (w <= 0) return out === a ? out : out.copy(a)
  if (w >= 1) return out === b ? out : out.copy(b)
  for (let i = 0; i < NB; i++) {
    qa.fromArray(a.q, i * 4)
    qb.fromArray(b.q, i * 4)
    qa.slerp(qb, w)
    qa.toArray(out.q, i * 4)
  }
  out.hip = a.hip + (b.hip - a.hip) * w
  return out
}

const world: THREE.Quaternion[] = BONE_NAMES.map(() => new THREE.Quaternion())
const inv = new THREE.Quaternion()

/** Apply a pose to a rig: local bone rotations and the pelvis height. */
export function applyPose(rig: Rig, p: Pose): void {
  for (let i = 0; i < NB; i++) {
    const w = world[i]!
    w.fromArray(p.q, i * 4).multiply(rig.convInv[i]!)
    const pi = rig.parentIndex[i]!
    const bone = rig.bones[BONE_NAMES[i]!]
    if (pi < 0) bone.quaternion.copy(w)
    else bone.quaternion.copy(inv.copy(world[pi]!).invert().multiply(w))
  }
  const pelvis = rig.bones.pelvis
  pelvis.position.y = rig.rest.pelvis.y + p.hip * rig.legLen
}
