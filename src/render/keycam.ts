// The camera of the two big moments in a match (lifepace.ts): the enemy turns into his element, and he comes back out of it. The lens
// leaves the shoulder of the player, goes to him, and is back before he strikes. Time is slow, so nothing happens behind the player's
// back. Also the place for the same pictures in WATCH and in replays (skyView). Render only.
import { ME } from '../me'
import * as THREE from 'three/webgpu'
import { ACT, type Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import { FADE, FORM, type LifePace } from './lifepace'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
type At = (i: number, out: THREE.Vector3) => THREE.Vector3
const V = (): THREE.Vector3 => new THREE.Vector3()
const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * k * (k * (6 * k - 15) + 10))
const CHEST = 1.05

const E1 = V(), S1 = V()
/**
 * He comes together in the sky. The lens stands in the air before him, a little under him and to one side: he stands against the
 * sky. When he dives, the lens stays there, turns after him and draws him near, down to the enemy.
 * top: where he forms (feet). land: where he comes down. now: his feet now. side: 1 or -1. Returns the lens angle.
 */
export function skyView(top: THREE.Vector3, land: THREE.Vector3, now: THREE.Vector3, side: number, size: number, pos: THREE.Vector3, look: THREE.Vector3): number {
  E1.copy(land).sub(top).setY(0)
  if (E1.lengthSq() < 0.5) E1.set(0, 0, 1)
  E1.normalize()
  S1.set(-E1.z, 0, E1.x).multiplyScalar(side)
  pos.copy(top).addScaledVector(E1, 5.4 * size).addScaledVector(S1, 3.6 * size)
  pos.y += 0.35 * size
  look.copy(now)
  look.y += CHEST * size
  const far = pos.distanceTo(look)
  return Math.max(17, Math.min(44, (Math.atan(2.35 / Math.max(1, far)) * 360) / Math.PI))
}

export class KeyCam {
  /** 0: the camera of the player, 1: only this one */
  weight = 0
  /** the fighter it shows, or -1 */
  who = -1
  private kind: 'fade' | 'form' = 'fade'
  private k = 0
  private len = 0.6
  private az = 0
  private side = 1
  private fov = 42
  private readonly pos = V()
  private readonly look = V()
  private readonly top = V()
  private readonly land = V()
  private readonly p = V()
  private readonly d = V()
  private readonly q = new THREE.Quaternion()
  private readonly m = new THREE.Matrix4()

  /** Whose moment is it? Nobody may be near who could hit the player meanwhile. */
  private pick(w: World, life: LifePace): Fighter | null {
    const me = w.fighters[ME.id]!
    const all = w.fighters.filter(f => f.clone === 0)
    let best: Fighter | null = null
    for (const f of all) {
      const l = life.of(w, f)
      if (!l) continue
      const on = l.kind === 'fade' ? l.t > (l.last ? 62 : 24) && l.t < (l.last ? FADE.lastTo : FADE.to) - 6 : l.t < FORM.to - 2
      if (!on) continue
      const mine = f === me || f.lastHitBy === me.id
      if (all.length > 2 && f !== me) {
        if (!mine || (l.kind === 'form' && f.team === me.team)) continue
        if (all.some(o => o !== f && o.team !== me.team && o.act !== ACT.DEAD && Math.hypot(o.pos.x - me.pos.x, o.pos.y - me.pos.y, o.pos.z - me.pos.z) < 15)) continue
      }
      if (!best || f === me) best = f
    }
    return best
  }

  /** After the camera of the player did its frame. dt: real seconds. on: the setting. True while this one holds the lens. */
  update(w: World, life: LifePace, on: boolean, at: At, dt: number, cam: THREE.PerspectiveCamera, size: (i: number) => number, clear: Clear, floor: (x: number, z: number) => number): boolean {
    const f = on ? this.pick(w, life) : null
    if (f) {
      const kind = life.of(w, f)!.kind
      if (this.who !== f.id || this.kind !== kind || this.weight === 0) this.begin(w, f, kind, at, cam, clear)
    }
    const goal = f && f.id === this.who ? 1 : 0
    this.k = Math.max(0, Math.min(1, this.k + (goal ? dt / this.len : -dt / Math.min(0.5, this.len))))
    this.weight = ease(this.k)
    if (this.k === 0) {
      this.who = -1
      return false
    }
    const s = size(this.who)
    at(this.who, this.p)
    if (this.kind === 'form') this.fov = skyView(this.top, this.land, this.p, this.side, s, this.pos, this.look)
    else {
      // slowly nearer and a little around him
      this.az += dt * 0.16 * this.side
      this.look.copy(this.p)
      this.look.y += (w.fighters[this.who]!.grounded ? 0.75 : CHEST) * s
      this.d.set(Math.sin(this.az) * 0.95, 0.31, Math.cos(this.az) * 0.95).normalize()
      const want = 4.3 * s, room = Math.max(1.5, clear(this.look, this.d, want + 0.4) - 0.35)
      this.pos.copy(this.look).addScaledVector(this.d, Math.min(want, room))
      const g = floor(this.pos.x, this.pos.z)
      if (this.pos.y < g + 0.35 && this.pos.y > g - 3) this.pos.y = g + 0.35
      this.fov = 44
    }
    this.q.setFromRotationMatrix(this.m.lookAt(this.pos, this.look, UP))
    cam.position.lerp(this.pos, this.weight)
    cam.quaternion.slerp(this.q, this.weight)
    cam.fov += (this.fov - cam.fov) * this.weight
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return true
  }

  private begin(w: World, f: Fighter, kind: 'fade' | 'form', at: At, cam: THREE.PerspectiveCamera, clear: Clear): void {
    this.who = f.id
    this.kind = kind
    at(f.id, this.p)
    if (kind === 'form') {
      this.top.set(f.pos.x, f.pos.y, f.pos.z)
      this.land.set(f.mkx, f.mky, f.mkz)
      // the side on which the player's camera is: no turn through the picture
      this.d.copy(this.land).sub(this.top).setY(0)
      this.side = -this.d.z * (cam.position.x - this.top.x) + this.d.x * (cam.position.z - this.top.z) >= 0 ? 1 : -1
      this.look.copy(this.top)
    } else {
      this.look.copy(this.p).y += 0.9
      const a0 = Math.atan2(cam.position.x - this.p.x, cam.position.z - this.p.z)
      let best = -1
      for (const o of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]) {
        const v = clear(this.look, this.d.set(Math.sin(a0 + o) * 0.95, 0.31, Math.cos(a0 + o) * 0.95).normalize(), 5) - Math.abs(o) * 0.4
        if (v > best) {
          best = v
          this.az = a0 + o
          this.side = o < 0 ? -1 : 1
        }
      }
    }
    this.k = Math.min(this.k, 0.3)
    // far away: a longer way, but never slower than the moment
    this.len = Math.max(0.55, Math.min(1.05, cam.position.distanceTo(this.look) / 34))
    void w
  }
}
const UP = new THREE.Vector3(0, 1, 0)
