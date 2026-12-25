// A good place for a film camera: from there you see the fighters and their way, and no wall, tree or hill is before the lens.
// And the keeper: the last look at every picture before it is shown. A picture without a fighter never stays.
import * as THREE from 'three/webgpu'
import { ACT } from '../sim/fighter'
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'

export type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
type Floor = (x: number, z: number) => number
type At = (i: number, out: THREE.Vector3) => THREE.Vector3
const V = (): THREE.Vector3 => new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const CHEST = 1.1
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const d0 = V(), c0 = V(), p0 = V()

/** Is the way from a to b open? skip: metres before b that do not count (his own body, the wall that he leans on). */
export function open(a: THREE.Vector3, b: THREE.Vector3, clear: Clear, skip = 0.8): boolean {
  const l = d0.copy(b).sub(a).length()
  return l < skip + 0.2 || clear(a, d0.divideScalar(l), l) >= l - skip
}

export type Place = { at: THREE.Vector3; /** 0..1: how much of the points it sees */ sees: number; mid: THREE.Vector3; far: number }
/**
 * points: what must be seen, the first one counts most. near: the least distance. from: the camera now (stay on its side).
 * side: a direction that the way runs along (look at it from the side), or null.
 */
export function vantage(points: readonly THREE.Vector3[], near: number, from: THREE.Vector3 | null, side: THREE.Vector3 | null, clear: Clear, floor: Floor): Place {
  const mid = V()
  for (const p of points) mid.add(p)
  mid.divideScalar(points.length)
  let r = 0
  for (const p of points) r = Math.max(r, p.distanceTo(mid))
  const now = from ? Math.atan2(from.x - mid.x, from.z - mid.z) : 0, way = side ? Math.atan2(side.x, side.z) : 0
  let best: Place = { at: V().copy(mid).add(c0.set(0, near, near * 0.3)), sees: 0, mid, far: near }, top = -1e9
  const all = points.reduce((a, _p, i) => a + (i === 0 ? 2 : 1), 0)
  for (const [el, len] of [[0.24, 1], [0.5, 1], [0.24, 0.72], [0.9, 1.05], [1.25, 1.1]] as const) {
    const D = Math.max(near, r * 1.3 + 4) * len
    for (let n = 0; n < 12; n++) {
      const az = now + ((n % 2 ? 1 : -1) * ((n + 1) >> 1) * Math.PI) / 6
      p0.set(mid.x + Math.sin(az) * Math.cos(el) * D, mid.y + Math.sin(el) * D, mid.z + Math.cos(az) * Math.cos(el) * D)
      const g = floor(p0.x, p0.z) + 0.7
      if (p0.y < g) p0.y = g
      let sees = 0
      for (let i = 0; i < points.length; i++) {
        // from the fighter to the lens: so a lens inside a house is out too
        if (open(points[i]!, p0, clear, 0) && open(p0, points[i]!, clear)) sees += i === 0 ? 2 : 1
        else if (i === 0) sees -= 1
      }
      const score = (6 * sees) / all - (from ? 0.5 * Math.abs(wrap(az - now)) : 0) - Math.abs(el - 0.35) * 1.1 - (side ? 1.4 * Math.abs(Math.cos(az - way)) : 0)
      if (score > top) {
        top = score
        best = { at: p0.clone(), sees: Math.max(0, sees) / all, mid, far: D }
      }
    }
    // the low ones are the better pictures: do not climb without need
    if (best.sees > 0.99 && el >= 0.24) break
  }
  return best
}

/** seconds until the dust of a house is gone */
const DUST = 3

/**
 * Two jobs. before(): a picture that showed nobody for a moment is replaced by a wide one from a good place, and that one stays
 * for some seconds. after(): on the way between two pictures the lens turns just enough to keep a fighter in the frame.
 */
export class Keeper {
  /** seconds without anybody in the picture */
  blind = 0
  /** the wide picture that replaces the shot, its age; -1 = none */
  age = -1
  /** goes up with every change: a key for the travelling camera */
  turn = 0
  /** the picture showed nobody: change it at once, there is nothing to travel from */
  snap = false
  private readonly place = V()
  private readonly off = V()
  private readonly look = V()
  private readonly a = V()
  private readonly b = V()
  private readonly f = V()
  private readonly r = V()
  private readonly u = V()
  private yaw = 0
  private pitch = 0
  /** the one in the wide picture */
  who = 0
  /** seconds without anybody in the picture before it steps in */
  patience = 0.3
  private good = 0
  /** houses that fell a moment ago */
  private falls: { x: number; y: number; z: number; t: number; house: boolean }[] = []

  /** every tick: what breaks */
  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) {
      const house = e.kind === 'demolish' || (e.kind === 'collapse' && e.a > 8)
      if (house || e.kind === 'collapse' || e.kind === 'through') this.falls.push({ x: e.x, y: e.y, z: e.z, t: DUST, house })
    }
    if (this.falls.length > 40) this.falls.splice(0, this.falls.length - 40)
  }
  /** every frame, in every view */
  pass(dt: number): void {
    for (const q of this.falls) q.t -= dt
    this.falls = this.falls.filter(q => q.t > 0)
  }
  /** Did something break near p just now? */
  crash(p: { x: number; y: number; z: number }): boolean {
    return this.falls.some(q => q.t > DUST - 0.3 && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 10)
  }

  /** He lies on the ground, or a house comes down near one of them: his eyes see only sky, dust and planks. */
  private dazed(w: World, own: number, foe: number): boolean {
    return w.fighters[own]?.crit === 2 || [own, foe].some(i => {
      const f = w.fighters[i]
      return !!f && this.falls.some(q => q.house && Math.hypot(q.x - f.pos.x, q.y - f.pos.y, q.z - f.pos.z) < 12)
    })
  }

  reset(): void {
    this.blind = 0
    this.age = -1
    this.yaw = this.pitch = 0
  }

  private there(w: World, i: number): boolean {
    const f = w.fighters[i]
    return !!f && (f.act !== ACT.DEAD || f.corpse > 0 || f.born === 1)
  }

  /** in the frame, not hidden, not a dot */
  private shows(cam: THREE.PerspectiveCamera, p: THREE.Vector3, clear: Clear): boolean {
    const l = this.r.copy(p).sub(cam.position).length()
    cam.getWorldDirection(this.f)
    const z = this.r.dot(this.f)
    if (z < 0.3 || l > 60) return false
    const tv = Math.tan((cam.fov * Math.PI) / 360)
    this.u.set(0, 1, 0).applyQuaternion(cam.quaternion)
    const y = this.r.dot(this.u) / z / tv, x = this.r.dot(this.u.set(1, 0, 0).applyQuaternion(cam.quaternion)) / z / tv / cam.aspect
    return Math.abs(x) < 0.97 && Math.abs(y) < 0.97 && 1.8 / (l * 2 * tv) > 0.03 && open(cam.position, p, clear)
  }

  /**
   * cam holds the shot. own: the fighter whose eyes these are, or -1. a, b: the two that matter. key: the shot. Returns the key for
   * the travelling camera.
   */
  before(w: World, at: At, a: number, b: number, own: number, key: string, dt: number, cam: THREE.PerspectiveCamera, clear: Clear, floor: Floor): string {
    const dazed = own >= 0 && this.dazed(w, own, own === a ? b : a)
    const list = [a, b].filter((i, n, l) => (i !== own || dazed) && l.indexOf(i) === n && this.there(w, i))
    this.snap = false
    if (list.length === 0) {
      this.age = -1
      return key
    }
    const point = (i: number, out: THREE.Vector3): THREE.Vector3 => {
      at(i, out).y += CHEST
      return out
    }
    if (this.patience > 100) this.age = -1
    if (this.age < 0) {
      if (this.blind < (own >= 0 ? 0.07 : this.patience) && !dazed) return key
      // nobody to see for a third of a second: a wide picture of the one who moves most, and the other one if he is near
      const speed = (i: number): number => Math.hypot(w.fighters[i]!.vel.x, w.fighters[i]!.vel.z)
      list.sort((p, q) => speed(q) - speed(p))
      this.who = list[0]!
      const f = w.fighters[this.who]!, pts = [point(this.who, V())]
      if (list.length > 1 && point(list[1]!, this.b).distanceTo(pts[0]!) < 24) pts.push(this.b.clone())
      if (speed(this.who) > 6) pts.push(pts[0]!.clone().add(this.r.set(f.vel.x, Math.max(-6, f.vel.y * 0.4), f.vel.z).multiplyScalar(0.55)))
      const v = vantage(pts, dazed ? 15 : 8, cam.position, null, clear, floor)
      this.place.copy(v.at)
      this.off.copy(v.at).sub(pts[0]!)
      this.look.copy(pts[0]!).lerp(v.mid, 0.4)
      this.age = 0
      this.good = 0
      this.blind = 0
      this.turn++
      // out of the head of a fighter the lens flies; from a picture of nothing it cuts
      this.snap = own < 0
    }
    this.age += dt
    // does the shot itself show the fight again? Then back to it, but not before the eye has had its rest
    this.good = !dazed && list.some(i => this.shows(cam, point(i, this.a), clear)) ? this.good + dt : 0
    if ((this.age > 2.6 && this.good > 0.5) || (this.age > 0.9 && this.blind > 0.3 && !dazed)) {
      this.age = -1
      this.turn++
      if (this.blind > 0.3) this.blind = 0.31 // still nothing: another place in the next frame
      return `${key} k${this.turn}`
    }
    const p = point(this.who, this.a)
    if (!this.there(w, this.who)) this.who = list[0]!
    // the place goes with him, slowly: he moves in the picture
    const pull = this.r.copy(p).add(this.off)
    const gap = pull.distanceTo(this.place)
    this.place.lerp(pull, 1 - Math.exp(-dt * Math.min(5, 0.5 + Math.max(0, gap - 4) * 0.35)))
    const g = floor(this.place.x, this.place.z) + 0.6
    if (this.place.y < g) this.place.y = g
    const goal = this.r.copy(p)
    if (list.length > 1) {
      const o = point(list.find(i => i !== this.who)!, this.b)
      if (o.distanceTo(p) < 20) goal.lerp(o, 0.4)
    }
    this.look.lerp(goal, 1 - Math.exp(-dt * 7))
    cam.position.copy(this.place)
    cam.up.copy(UP)
    cam.lookAt(this.look)
    cam.fov = 48
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    return `keep ${this.turn}`
  }

  /** cam: the picture as it will be shown. spot: something else that is worth the picture (two dragons), or null. */
  after(w: World, at: At, a: number, b: number, own: number, spot: THREE.Vector3 | null, dt: number, cam: THREE.PerspectiveCamera, clear: Clear, turns: boolean): void {
    const list = [a, b].filter((i, n, l) => i !== own && l.indexOf(i) === n && this.there(w, i))
    if (list.length === 0 || dt <= 0) {
      this.blind = 0
      return
    }
    // --- turn to the one who needs the smaller turn
    if (turns) {
      const tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * cam.aspect, lx = Math.atan(th * 0.72), ly = Math.atan(tv * 0.66)
      cam.getWorldDirection(this.f)
      const Y = Math.atan2(-this.f.x, -this.f.z), P = Math.asin(Math.max(-1, Math.min(1, this.f.y)))
      let ty = 0, tp = 0, least = 1e9
      const want = (p: THREE.Vector3, bias: number): void => {
        const d = this.r.copy(p).sub(cam.position), flat = Math.hypot(d.x, d.z)
        const dy = wrap(Math.atan2(-d.x, -d.z) - Y), dp = Math.atan2(d.y, flat) - P
        const ey = flat < 0.6 ? 0 : dy - Math.max(-lx, Math.min(lx, dy)), ep = dp - Math.max(-ly, Math.min(ly, dp))
        const n = Math.hypot(ey, ep) + bias
        if (n < least) {
          least = n
          ty = ey
          tp = ep
        }
      }
      if (spot) want(spot, 0)
      else for (const i of list) {
        at(i, this.a).y += CHEST
        want(this.a, i === a ? 0 : 0.35)
      }
      const more = Math.abs(ty) > Math.abs(this.yaw) || Math.abs(tp) > Math.abs(this.pitch), k = 1 - Math.exp(-dt / (more ? 0.09 : 0.35))
      this.yaw += (ty - this.yaw) * k
      this.pitch += (tp - this.pitch) * k
      if (Math.abs(this.yaw) + Math.abs(this.pitch) > 1e-3) {
        const y = Y + this.yaw, e = Math.max(-1.5, Math.min(1.5, P + this.pitch))
        this.u.set(0, 1, 0).applyQuaternion(cam.quaternion)
        const roll = Math.atan2(-this.u.dot(this.r.crossVectors(this.f, UP).normalize()), this.u.dot(this.r.cross(this.f)))
        this.look.copy(this.age < 0 ? cam.position : this.look)
        cam.up.copy(UP)
        cam.lookAt(this.r.set(cam.position.x - Math.sin(y) * Math.cos(e), cam.position.y + Math.sin(e), cam.position.z - Math.cos(y) * Math.cos(e)))
        cam.rotateZ(roll)
        cam.updateMatrixWorld()
      }
    }
    // --- is anybody there?
    const any = (spot !== null && this.shows(cam, spot, clear)) || list.some(i => {
      at(i, this.a).y += CHEST
      return this.shows(cam, this.a, clear)
    })
    this.blind = any ? Math.max(0, this.blind - dt * 3) : this.blind + dt
  }
}
