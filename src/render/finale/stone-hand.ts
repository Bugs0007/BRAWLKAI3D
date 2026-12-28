// Two shapes for WORLD FIST: an open hand and a fist with its arm, both cut out of rough blocks. Made in code, one mesh each.
import * as THREE from 'three/webgpu'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { rand } from '../fx/noise'

type V = [number, number, number]
/** A block with broken corners. c: middle, h: half sizes, y: the way it stands, tip: how much thinner the far end is */
function block(c: V, h: V, y: V, z: V, tip: number, seed: number): THREE.BufferGeometry {
  const r = rand(seed), ps: THREE.Vector3[] = []
  const Y = new THREE.Vector3(...y).normalize(), X = new THREE.Vector3().crossVectors(Y, new THREE.Vector3(...z)).normalize(), Z = new THREE.Vector3().crossVectors(X, Y)
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) {
    const t = b > 0 ? 1 - tip : 1, j = (): number => 0.9 + r() * 0.16
    // every corner is cut off: three points for one
    for (const [p, q, s] of [[0.68, 1, 1], [1, 0.72, 1], [1, 1, 0.68]] as const) ps.push(new THREE.Vector3(...c).addScaledVector(X, a * h[0] * t * p * j()).addScaledVector(Y, b * h[1] * q * j()).addScaledVector(Z, d * h[2] * t * s * j()))
  }
  return new ConvexGeometry(ps)
}
function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = []
  for (const g of list) pos.push(...(g.index ? g.toNonIndexed() : g).getAttribute('position').array)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return g
}

/** An open hand: the middle of the palm at 0, fingers up (+y), it looks to +z. About 4 high. side: 1 or -1, where the thumb is. */
export function openHand(side: number): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = []
  l.push(block([0, 0, 0], [0.98, 0.95, 0.36], [0, 1, 0], [0, 0, 1], 0.02, 3))
  l.push(block([0, -1.35, -0.05], [0.66, 0.6, 0.36], [0, 1, 0], [0, 0, 1], 0.1, 5))
  l.push(block([side * -0.5, -0.35, 0.3], [0.42, 0.55, 0.26], [side * -0.15, 1, 0], [0, 0, 1], 0.2, 8)) // ball of the thumb
  for (let f = 0; f < 4; f++) {
    const x = (f - 1.5) * 0.52, long = [0.86, 1.06, 1, 0.78][side > 0 ? f : 3 - f]!, out = (f - 1.5) * 0.07
    let y = 0.98, z = 0, a = 0.06
    for (let j = 0; j < 3; j++) {
      const h = [0.42, 0.35, 0.3][j]! * long
      const dy = Math.cos(a), dz = Math.sin(a)
      y += dy * h
      z += dz * h
      l.push(block([x + out * (y - 0.9), y, z], [0.245 - j * 0.02, h * 0.97, 0.26 - j * 0.03], [out, dy, dz], [0, -dz, dy], 0.12, 20 + f * 5 + j))
      y += dy * h
      z += dz * h
      a += 0.24
    }
  }
  l.push(block([side * -1.2, 0.1, 0.18], [0.29, 0.5, 0.29], [side * -0.62, 1, 0.12], [0, 0, 1], 0.1, 50))
  l.push(block([side * -1.6, 0.82, 0.3], [0.25, 0.42, 0.25], [side * -0.32, 1, 0.25], [0, 0, 1], 0.2, 51))
  return join(l)
}

/** A fist that strikes down (-y): knuckles at the bottom, the bent fingers look to +z, the arm goes up. About 2 wide, 5.5 high. */
export function stoneFist(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = []
  l.push(block([0, 0, -0.12], [1.02, 0.82, 0.62], [0, 1, 0], [0, 0, 1], 0.12, 4)) // back of the hand
  for (let f = 0; f < 4; f++) {
    const x = (f - 1.5) * 0.52
    l.push(block([x, -0.86, 0.08], [0.255, 0.3, 0.6], [0, 1, 0], [0, 0, 1], 0.05, 10 + f)) // knuckles and first bones
    l.push(block([x, -0.55, 0.72], [0.245, 0.5, 0.28], [0, 1, 0.1], [0, 0, 1], 0.06, 20 + f)) // second bones
    l.push(block([x, 0.02, 0.56], [0.23, 0.24, 0.34], [0, 1, 0], [0, 0, 1], 0.05, 30 + f)) // tips, in the palm
  }
  l.push(block([-0.86, 0.12, 0.72], [0.3, 0.52, 0.3], [0.5, -1, 0.3], [0, 0, 1], 0.05, 40)) // thumb over the fingers
  l.push(block([-0.3, -0.28, 1.02], [0.25, 0.46, 0.24], [1, -0.32, 0], [0, 0, 1], 0.15, 41))
  l.push(block([0, 1.15, -0.1], [0.72, 0.5, 0.56], [0, 1, 0], [0, 0, 1], -0.12, 42)) // wrist
  l.push(block([0, 2.15, -0.12], [0.86, 0.68, 0.72], [0, 1, 0], [0, 0, 1], -0.14, 43)) // arm: three drums
  l.push(block([0, 3.35, -0.14], [1.0, 0.66, 0.86], [0, 1, 0], [0, 0, 1], -0.06, 44))
  l.push(block([0, 4.4, -0.16], [0.9, 0.56, 0.78], [0, 1, 0], [0, 0, 1], 0.45, 45))
  for (let k = 0; k < 6; k++) { // plates that stand off the arm
    const a = k * 1.05 + 0.4, x = Math.cos(a), z = Math.sin(a)
    l.push(block([x * 0.98, 2.3 + (k % 3) * 0.72, z * 0.86 - 0.12], [0.3, 0.5, 0.16], [x * 0.45, 1, z * 0.45], [x, 0, z], 0.35, 60 + k))
  }
  return join(l)
}
