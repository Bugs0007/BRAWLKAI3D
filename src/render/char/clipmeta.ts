// Facts measured from the baked clips with forward kinematics on the generic
// rig: how fast the planted foot moves (natural ground speed), where in the
// cycle the left foot is furthest forward, and when a strike reaches furthest.
// Used to match clip speed to ground speed and to time attacks. Render only.
import * as THREE from 'three/webgpu'
import { applyPose, CLIP_NAMES, Pose, sample, type Clip, type Clips } from './anim'
import { buildRig, BUILDS, type Rig } from './rig'

export type ClipMeta = {
  len: number // seconds
  /** natural ground speed (m/s) at rate 1, from the planted foot; 0 when not a cycle */
  speed: number
  /** cycle fraction where the left foot is furthest forward */
  contact: number
  /** seconds of the furthest reach of a hand or foot, and that reach (m) */
  peakT: number
  peakReach: number
}

let REF: Rig | null = null
const cache = new WeakMap<Clips, Record<string, ClipMeta>>()
const v = new THREE.Vector3()

/** Leg length of the generic normal body; model leg lengths are compared to this. */
export function refLegLen(): Rig['legLen'] {
  REF ??= buildRig(BUILDS.normal)
  return REF.legLen
}

export function clipMeta(clips: Clips): Record<string, ClipMeta> {
  const hit = cache.get(clips)
  if (hit) return hit
  REF ??= buildRig(BUILDS.normal)
  const out: Record<string, ClipMeta> = {}
  for (const n of CLIP_NAMES) {
    const c = clips[n]
    if (c) out[n] = measure(REF, c)
  }
  cache.set(clips, out)
  return out
}

function measure(rig: Rig, c: Clip): ClipMeta {
  const len = c.frames.length / c.fps
  const N = c.frames.length * 4 // oversample: the clips are 30 fps
  const p = new Pose()
  const lz: number[] = []
  const rz: number[] = []
  const ly: number[] = []
  const ry: number[] = []
  const reach: number[] = []
  for (let k = 0; k < N; k++) {
    sample(c, (k / N) * len, p)
    applyPose(rig, p)
    rig.root.updateMatrixWorld(true)
    const pel = rig.bones.pelvis.getWorldPosition(v.set(0, 0, 0)).clone()
    const fl = rig.bones.foot_l.getWorldPosition(v.set(0, 0, 0))
    lz.push(fl.z - pel.z)
    ly.push(fl.y)
    const fr = rig.bones.foot_r.getWorldPosition(v.set(0, 0, 0))
    rz.push(fr.z - pel.z)
    ry.push(fr.y)
    let r = 0
    for (const b of ['hand_l', 'hand_r', 'foot_l', 'foot_r'] as const) {
      const w = rig.bones[b].getWorldPosition(v.set(0, 0, 0))
      r = Math.max(r, Math.hypot(w.x - pel.x, w.z - pel.z))
    }
    reach.push(r)
  }
  // Planted foot speed: while a foot is near its lowest height it moves backward
  // in the pelvis frame at the speed the body would travel.
  const dt = len / N
  let sum = 0
  let cnt = 0
  for (const [zs, ys] of [[lz, ly], [rz, ry]] as const) {
    const low = Math.min(...ys)
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N
      if (ys[k]! < low + 0.02 && ys[k2]! < low + 0.02) {
        sum += (zs[k2]! - zs[k]!) / dt
        cnt++
      }
    }
  }
  const stance = cnt ? sum / cnt : 0
  // Gait clips carry the true speed of the mocap actor (root travel), scaled here to this rig's legs.
  // The planted-foot estimate is only a fallback: it under-reads runs by about 3x.
  const speed = c.speed && c.legLen ? c.speed * (rig.legLen / c.legLen) : c.loop && cnt > N * 0.2 && stance > 0 ? stance : 0
  let cz = Infinity
  let ck = 0
  for (let k = 0; k < N; k++) {
    if (lz[k]! < cz) {
      cz = lz[k]!
      ck = k
    }
  }
  let pk = 0
  let pr = 0
  for (let k = 0; k < N; k++) {
    if (reach[k]! > pr) {
      pr = reach[k]!
      pk = k
    }
  }
  // gait clips start at a left-foot strike
  return { len, speed, contact: c.speed ? 0 : ck / N, peakT: (pk / N) * len, peakReach: pr }
}
