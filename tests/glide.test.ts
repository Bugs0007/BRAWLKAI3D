// The film camera travels between two shots: no jump, no jerk, and it arrives.
import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { Glide, TRAVEL } from '../src/render/glide'

const open = (_o: THREE.Vector3, _d: THREE.Vector3, max: number): number => max
const shots: [number[], number[], number, number][] = [ // place, look at, fov, roll
  [[6, 2, 0], [0, 1, 0], 40, 0], [[-5, 1, 3], [0, 1.2, 0], 52, 0.1], [[0.2, 1.6, -0.6], [0, 1.2, 4], 80, 0], [[0, 14, 3], [0, 1, 0], 48, -0.1], [[-7, 1.4, -4], [1, 1, 1], 36, 0.05],
]

it('goes from shot to shot without a jump, on a way that a hand could film', () => {
  const g = new Glide(), cam = new THREE.PerspectiveCamera(40, 16 / 9), mid = new THREE.Vector3()
  const was = new THREE.Vector3(), q = new THREE.Quaternion()
  let jump = 0, turn = 0, near = 9
  for (let k = 0; k < 60 * 16; k++) {
    const n = Math.floor(k / 190) % shots.length, [p, l, fov, roll] = shots[n]!
    mid.set(k * 0.05, 0, 0) // the fight moves
    cam.position.set(p[0]! + mid.x, p[1]!, p[2]!)
    cam.up.set(0, 1, 0)
    cam.lookAt(l[0]! + mid.x, l[1]!, l[2]!)
    cam.rotateZ(roll)
    cam.fov = fov
    cam.updateMatrixWorld()
    const goal = cam.position.clone(), gq = cam.quaternion.clone()
    g.apply(cam, mid, String(n), 1 / 60, open, () => -5)
    const rel = cam.position.clone().sub(mid)
    if (k > 0) {
      jump = Math.max(jump, rel.distanceTo(was))
      turn = Math.max(turn, q.angleTo(cam.quaternion) * 60)
    }
    was.copy(rel)
    q.copy(cam.quaternion)
    if (n !== 2) near = Math.min(near, rel.distanceTo(new THREE.Vector3(0, 1.1, 0)))
    if (k % 190 > TRAVEL * 60 + 2) {
      expect(cam.position.distanceTo(goal)).toBeLessThan(1e-3)
      expect(cam.quaternion.angleTo(gq)).toBeLessThan(1e-3)
    }
  }
  expect(jump).toBeLessThan(0.4) // 24 m/s on the longest way (15 m)
  expect(turn).toBeLessThan(4) // rad/s
  expect(near).toBeGreaterThan(0.3)
})

it('a place far away is a cut, and the first picture is not a move', () => {
  const g = new Glide(), cam = new THREE.PerspectiveCamera(40, 16 / 9), mid = new THREE.Vector3()
  const go = (x: number, key: string): number => {
    cam.position.set(x, 2, 5)
    cam.lookAt(x, 1, 0)
    cam.updateMatrixWorld()
    g.apply(cam, mid, key, 1 / 60, open, () => -5)
    return cam.position.x
  }
  expect(go(0, 'a')).toBe(0)
  expect(go(90, 'b')).toBe(90)
  expect(g.moving).toBe(false)
  expect(go(95, 'c')).toBeLessThan(91)
  expect(g.moving).toBe(true)
})
