// See-through props for the film camera. Whatever stands between the lens and a fighter (house, tree, wall, rubble)
// becomes translucent in a wide window around him, soft at the edge. Render only.
// It is a screen-door pattern in the mask of the material, so it works for every solid without sorting.
import * as THREE from 'three/webgpu'
import { tsl, type Nd } from './fx/gpu'

const { bool, dot, float, Fn, fract, max, min, positionWorld, saturate, screenCoordinate, smoothstep, uniform, vec2 } = tsl

const eye = uniform(new THREE.Vector3())
/** what must stay visible: xyz = middle of the body, w = radius of the window there */
const spots = [0, 1, 2].map(() => uniform(new THREE.Vector4(0, -900, 0, 1)))
/** below this height nothing fades: the floor stays */
const floorY = uniform(-900)
const on = uniform(0)
/** props nearer to the lens than this are never in the picture, metres */
const close = uniform(2.8)
/** how much of a faded prop stays: 0 = gone */
const LEFT = 0.2

/** true = draw this pixel. */
export const seeMask = Fn(() => {
  const p = positionWorld as Nd
  const rel = p.sub(eye)
  let hide: Nd = float(0)
  for (const s of spots) {
    const d = (s as Nd).xyz.sub(eye)
    const L = d.length().max(0.5)
    const along = dot(rel, d).div(L)
    const t = saturate(along.div(L))
    const off = rel.sub(d.mul(t)).length()
    // a cone from the lens to him; it ends a little before him, so props at his side and behind him stay whole
    const r = (s as Nd).w.mul(t).add(0.35)
    hide = max(hide, smoothstep(r.mul(1.25), r.mul(0.8), off).mul(smoothstep(L.sub(0.7), L.sub(1.7), along)))
  }
  // a leaf, a post or a banner right in front of the lens
  hide = max(hide, smoothstep(close, (close as Nd).mul(0.65), rel.length()))
  hide = hide.mul(on).mul(smoothstep((floorY as Nd).add(0.12), (floorY as Nd).add(0.4), p.y))
  const sc = (screenCoordinate as Nd).xy.floor()
  const grain = fract(fract(dot(sc, vec2(0.06711056, 0.00583715))).mul(52.9829189))
  return min(float(1).sub(hide.mul(1 - LEFT)), 1).greaterThan(grain.mul(0.999))
})

/** Let the solid parts of a group fade. skip: floors and far things. */
export function fadeProps(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): number {
  const done = new Set<THREE.Material>()
  const walk = (o: THREE.Object3D): void => {
    if (skip.has(o)) return
    const m = (o as THREE.Mesh).material as THREE.MeshStandardNodeMaterial | undefined
    for (const q of Array.isArray(m) ? m : m ? [m] : []) {
      if (done.has(q) || q.transparent || !(q as { isNodeMaterial?: boolean }).isNodeMaterial) continue
      done.add(q)
      const old = q.maskNode as Nd | null
      // the shadow stays whole
      if (!q.maskShadowNode) q.maskShadowNode = (old ?? bool(true)) as never
      q.maskNode = (old ? old.and(seeMask()) : seeMask()) as never
      q.needsUpdate = true
    }
    o.children.forEach(walk)
  }
  walk(root)
  return done.size
}

/** Every frame of the film camera. a, b: feet of the two fighters. */
export function aimSee(cam: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, strength: number, dt: number): void {
  eye.value.copy(cam)
  const apart = a.distanceTo(b)
  spots[0]!.value.set(a.x, a.y + 1.05, a.z, 2.1)
  spots[1]!.value.set(b.x, b.y + 1.05, b.z, 2.1)
  // the space between them belongs to the fight, when they are near
  if (apart < 14) spots[2]!.value.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 1.2, (a.z + b.z) / 2, 1.8 + apart * 0.42)
  else spots[2]!.value.copy(spots[0]!.value)
  floorY.value = Math.min(a.y, b.y)
  close.value = Math.max(2.8, Math.min(8, Math.min(cam.distanceTo(a), cam.distanceTo(b)) * 0.45))
  on.value += (strength - on.value) * (1 - Math.exp(-dt * 8))
}
