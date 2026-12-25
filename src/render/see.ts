// See-through props for the film camera: the last resort. A thing between the lens and a fighter stays solid, and first the camera
// looks for a better place (director.ts, vantage.ts). Only when he stays hidden for a while, a small window opens around him. Plants open theirs at once. When
// somebody flies, or a wall or a house near him breaks, everything is solid: the crash is the picture (Window). Render only.
// It is a screen-door pattern in the mask of the material, so it works for every solid without sorting.
import * as THREE from 'three/webgpu'
import type { World } from '../sim/world'
import { tsl, type Nd } from './fx/gpu'

const { bool, dot, float, Fn, fract, max, min, positionWorld, saturate, screenCoordinate, smoothstep, uniform, vec2 } = tsl

const eye = uniform(new THREE.Vector3())
/** the two fighters: xyz = middle of the body, w = radius of the window there */
const spots = [0, 1].map(() => uniform(new THREE.Vector4(0, -900, 0, 1)))
/** how far each window is open, 0..1 */
const wide = [0, 1].map(() => uniform(0))
/** below this height nothing fades: the floor stays */
const floorY = uniform(-900)
const on = uniform(0)
/** props nearer to the lens than this are never in the picture, metres */
const close = uniform(1.8)
/** how much of a faded prop stays: 0 = gone */
const LEFT = 0.3

/** true = draw this pixel. green: a plant. Nobody misses a bush, so it makes room at once. */
const mask = (green: boolean): Nd => Fn(() => {
  const p = positionWorld as Nd
  const rel = p.sub(eye)
  let hide: Nd = float(0)
  spots.forEach((s, i) => {
    const d = (s as Nd).xyz.sub(eye)
    const L = d.length().max(0.5)
    const along = dot(rel, d).div(L)
    const t = saturate(along.div(L))
    const off = rel.sub(d.mul(t)).length()
    // a cone from the lens to him; it ends a little before him, so props at his side and behind him stay whole
    const r = (s as Nd).w.mul(t).add(0.35)
    hide = max(hide, smoothstep(r.mul(1.25), r.mul(0.8), off).mul(smoothstep(L.sub(0.7), L.sub(1.7), along)).mul(green ? 1 : (wide[i] as Nd)))
  })
  // a leaf, a post or a banner right in front of the lens
  hide = max(hide, smoothstep(close, (close as Nd).mul(0.65), rel.length()))
  hide = hide.mul(on).mul(smoothstep((floorY as Nd).add(0.12), (floorY as Nd).add(0.4), p.y))
  const sc = (screenCoordinate as Nd).xy.floor()
  const grain = fract(fract(dot(sc, vec2(0.06711056, 0.00583715))).mul(52.9829189))
  return min(float(1).sub(hide.mul(1 - LEFT)), 1).greaterThan(grain.mul(0.999))
})()
export const seeMask = (): Nd => mask(false)

/** Let the solid parts of a group fade. skip: floors and far things. */
export function fadeProps(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): number {
  const done = new Set<THREE.Material>()
  const walk = (o: THREE.Object3D, green: boolean): void => {
    if (skip.has(o)) return
    green ||= o.name === 'plants'
    const m = (o as THREE.Mesh).material as THREE.MeshStandardNodeMaterial | undefined
    for (const q of Array.isArray(m) ? m : m ? [m] : []) {
      if (done.has(q) || q.transparent || !(q as { isNodeMaterial?: boolean }).isNodeMaterial) continue
      done.add(q)
      const old = q.maskNode as Nd | null
      // the shadow stays whole
      if (!q.maskShadowNode) q.maskShadowNode = (old ?? bool(true)) as never
      q.maskNode = (old ? old.and(mask(green)) : mask(green)) as never
      q.needsUpdate = true
    }
    for (const c of o.children) walk(c, green)
  }
  walk(root, false)
  return done.size
}

/** When does a prop turn see-through for one fighter? Not in a flight, not in a crash, and only if he stays hidden. */
export class Window {
  /** 0 = all is solid, 1 = the window is open */
  open = 0
  private hid = 0
  private calm = 0
  private id = -1
  /** loud: he flies, or something near him breaks. hidden: nothing of him can be seen from the lens. dt: real seconds. */
  update(id: number, loud: boolean, hidden: boolean, dt: number): number {
    if (id !== this.id) {
      this.id = id
      this.hid = this.open = 0
    }
    this.calm = loud ? 0 : this.calm + dt
    this.hid = this.calm < CALM ? 0 : Math.max(0, Math.min(WAIT + 0.5, this.hid + (hidden ? dt : -dt)))
    const goal = this.hid >= WAIT || (this.open > 0.5 && this.hid > 0.05) ? 1 : 0
    const step = dt / (goal > this.open ? 0.4 : this.calm < CALM ? 0.12 : 0.3)
    this.open += Math.max(-step, Math.min(step, goal - this.open))
    return this.open
  }
}
/** seconds after a crash in which nothing fades, and how long he must be hidden */
const CALM = 1, WAIT = 0.6
const rules = [new Window(), new Window()]
const chest = new THREE.Vector3(), way = new THREE.Vector3()

/** Every frame of the film camera. a, b: the two fighters of the picture and their drawn feet. */
export function aimSee(cam: THREE.Vector3, w: World, a: number, b: number, feet: readonly THREE.Vector3[], clear: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number, crash: (p: THREE.Vector3) => boolean, strength: number, dt: number): void {
  eye.value.copy(cam)
  ;[a, b].forEach((id, i) => {
    const f = w.fighters[id], p = feet[i]!
    if (!f) return
    const loud = f.state === 'launched' || f.crit === 1 || f.crit === 4 || Math.hypot(f.vel.x, f.vel.y, f.vel.z) > 16
      || crash(p)
    // head and hips: if one of them is free, he is not hidden
    const hidden = [1.65, 0.8].every(h => {
      const l = way.copy(chest.copy(p).setY(p.y + h)).sub(cam).length()
      return clear(cam, way.divideScalar(l || 1), l) < l - 0.6
    })
    wide[i]!.value = rules[i]!.update(id, loud, hidden && strength > 0, dt)
    spots[i]!.value.set(p.x, p.y + 1.05, p.z, 1.35)
  })
  floorY.value = Math.min(feet[0]!.y, feet[1]!.y)
  close.value = 1.4
  on.value += (strength - on.value) * (1 - Math.exp(-dt * 8))
}
