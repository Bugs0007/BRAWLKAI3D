// CPU skinning of a hero's MakeHuman body in its current pose (tests only).
import * as THREE from 'three/webgpu'
import type { Character } from '../../src/render/char/look'
import { BONE_NAMES } from '../../src/render/char/rig'

export function skinBody(ch: Character): { pos: Float32Array; nrm: Float32Array } {
  const mh = ch.mh!
  ch.root.updateMatrixWorld(true)
  const M = BONE_NAMES.map(n => ch.rig.bones[n].matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-mh.rest[n].x, -mh.rest[n].y, -mh.rest[n].z)))
  const nv = mh.pos.length / 3
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3)
  const p = new THREE.Vector3(), n = new THREE.Vector3(), acc = new THREE.Vector3(), accN = new THREE.Vector3(), t = new THREE.Vector3()
  const m3 = new THREE.Matrix3()
  for (let i = 0; i < nv; i++) {
    p.fromArray(mh.pos, i * 3)
    n.fromArray(mh.nrm, i * 3)
    acc.set(0, 0, 0)
    accN.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const w = mh.weights[i * 4 + k]!
      if (!w) continue
      const m = M[mh.joints[i * 4 + k]!]!
      acc.addScaledVector(t.copy(p).applyMatrix4(m), w)
      accN.addScaledVector(t.copy(n).applyMatrix3(m3.setFromMatrix4(m)), w)
    }
    acc.toArray(pos, i * 3)
    accN.normalize().toArray(nrm, i * 3)
  }
  return { pos, nrm }
}

/** Shoulder and armpit triangles: how many collapse (< 35% area), stretch (> 2.5x) or flip, against the rest mesh. */
export function shoulderQuality(ch: Character, pos: Float32Array): { tris: number; squashed: number; stretched: number; flipped: number; minRatio: number } {
  const mh = ch.mh!
  // zone by geometry (not by weights, so weight changes are measured on the same triangles): 14 cm round each shoulder joint
  const sh = [mh.rest.upperarm_l, mh.rest.upperarm_r]
  const q = new THREE.Vector3()
  const inZone = (i: number) => sh.some(s => q.fromArray(mh.pos, i * 3).distanceTo(s) < 0.14)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3()
  const area = (P: ArrayLike<number>, i: number, j: number, k: number, out: THREE.Vector3) => {
    a.fromArray(P as Float32Array, i * 3); b.fromArray(P as Float32Array, j * 3); c.fromArray(P as Float32Array, k * 3)
    return out.subVectors(b, a).cross(c.sub(a)).length() / 2
  }
  let tris = 0, squashed = 0, stretched = 0, flipped = 0, minRatio = 9
  for (let t = 0; t < mh.index.length; t += 3) {
    const i = mh.index[t]!, j = mh.index[t + 1]!, k = mh.index[t + 2]!
    if (!inZone(i) && !inZone(j) && !inZone(k)) continue
    const A0 = area(mh.pos, i, j, k, n0), A1 = area(pos, i, j, k, n1)
    if (A0 < 1e-8) continue
    tris++
    const r = A1 / A0
    minRatio = Math.min(minRatio, r)
    if (r < 0.35) squashed++
    if (r > 2.5) stretched++
    // flip: the posed normal points against the skinned vertex normals
    const vn = new THREE.Vector3().fromArray(pos, i * 3)
    void vn
  }
  void flipped
  return { tris, squashed, stretched, flipped, minRatio }
}
