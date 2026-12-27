// Dev only: the camera of the trailer. Every picture is told by the take (take.ts); nothing here is chosen by chance.
// The lens knows the whole fight before (record), so it moves early and softly.
import * as THREE from 'three/webgpu'
import { sound } from '../../audio/sound'
import { loadVoices } from '../../audio/voice'
import { CameraRig } from '../../render/camera'
import { Cine } from '../../render/cine/cine'
import { saveFilm } from '../../render/cine/save'
import type { Cut, Script } from '../../render/cine/script'
import type { Tape } from '../../render/cine/tape'
import type { SimEvent } from '../../sim/events'
import type { World } from '../../sim/world'
import { drive, record, seconds, speeds, type Shot, type Take } from './take'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
const V = (): THREE.Vector3 => new THREE.Vector3()
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const RAD = Math.PI / 180
const EASE = {
  lin: (k: number): number => k,
  io: (k: number): number => k * k * (3 - 2 * k),
  out: (k: number): number => 1 - (1 - k) ** 2.4,
  in: (k: number): number => k ** 2.2,
}
/** one point on a soft line through all points */
function along(pts: number[][], k: number): number[] {
  const n = pts.length - 1, x = Math.min(n - 1e-6, Math.max(0, k * n)), i = Math.floor(x), t = x - i
  const p = (j: number): number[] => pts[Math.min(n, Math.max(0, j))]!
  return pts[0]!.map((_, c) => {
    const a = p(i - 1)[c]!, b = p(i)[c]!, d = p(i + 1)[c]!, e = p(i + 2)[c]!
    return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t)
  })
}

export class Crew extends Cine {
  /** the lens is ours to the last step (app.ts) */
  override readonly bare: boolean
  private readonly sp: Float32Array
  private readonly tall: boolean
  private n = -1
  private course = 0
  private heading = 0
  private fresh = true
  private jol = 0
  private t = 0
  private readonly squeeze = [1]
  private clear: Clear = (_o, _d, m) => m
  private floor: (x: number, z: number) => number = () => -99
  private now = 0
  private base = 0
  /** the camera of a match, and where the player looks */
  private readonly match = new CameraRig(16 / 9)
  private handOn = -1
  private yaw = 0
  private pitch = -0.1
  private readonly him = V()
  /** the last tick is over */
  over = false

  constructor(readonly plan: Take, tape: Tape, tall: boolean) {
    super(tape, { cuts: [], speed: new Float32Array(1), skips: [], from: plan.from, to: plan.to, seconds: 1, moments: [] } satisfies Script)
    this.sp = speeds(plan)
    this.bare = !plan.bars
    this.tall = tall
    this.fade = 0
  }
  get length(): number {
    return seconds(this.sp, this.plan.from, this.plan.to)
  }
  private get shotNow(): Shot | undefined {
    const s = this.plan.shots[Math.max(0, this.n)]
    return s && this.tall && s.tall ? { ...s, ...s.tall } : s
  }
  override get cut(): Cut | undefined {
    const s = this.shotNow
    return s ? { t0: s.t0, t1: s.t1, kind: s.k === 'eyes' || s.k === 'play' ? s.k : 'side', who: s.on?.[0] ?? 0, foe: s.on?.[1] ?? 1, side: 1, flight: s.k === 'eyes' || s.k === 'play' } : undefined
  }
  override get held(): boolean {
    return this.shotNow?.k === 'eyes' || this.shotNow?.k === 'play'
  }
  override pace(tick: number, dt: number): void {
    this.film += dt
    this.card = null
    this.fade = 0
    const first = this.plan.from - (this.plan.pre ?? 30)
    this.skip = tick < first ? Math.min(60, first - tick) : 0
    this.time = this.sp[Math.min(this.sp.length - 1, tick)]!
    this.done = this.over = tick >= this.plan.to
  }
  override onEvents(events: readonly SimEvent[], w: World): void {
    if (this.skip > 0) return
    this.weigh(events, w)
    if (this.shotNow?.k === 'cam') this.feelHand(events)
    for (const e of events) {
      const near = Math.max(0, 1 - this.stood.distanceTo(this.tv.set(e.x, e.y, e.z)) / 40)
      const k = e.kind === 'hitfx' ? 0.12 + Math.min(0.4, e.a / 120) : e.kind === 'smash' || e.kind === 'throw' || e.kind === 'crit' ? 0.6 : e.kind === 'through' || e.kind === 'splat' || e.kind === 'crash' || e.kind === 'demolish' || e.kind === 'transform' ? 0.85 : e.kind === 'pound' || e.kind === 'dragon' || e.kind === 'blast' ? 0.45 : 0
      this.jol = Math.min(1.1, this.jol + k * near)
    }
  }
  override bump(k: number, x: number, y: number, z: number): void {
    this.jol = Math.min(1.1, this.jol + k * 0.5 * Math.max(0, 1 - this.stood.distanceTo(this.tv.set(x, y, z)) / 50))
  }
  override quake(k: number, x: number, y: number, z: number): void {
    this.jol = Math.min(1.3, this.jol + k * Math.max(0, 1 - this.stood.distanceTo(this.tv.set(x, y, z)) / 80))
  }
  /** what the match does to its camera (app.ts): his own hits, blasts, flights, landings */
  private feelHand(events: readonly SimEvent[]): void {
    const my = this.handOn, h = this.match
    for (const e of events) {
      const near = Math.max(0, 1 - h.camera.position.distanceTo(this.tv.set(e.x, e.y, e.z)) / 45)
      if (e.kind === 'hitfx' && (e.src === my || e.f === my)) {
        const a = Math.min(1, e.a / 90)
        h.shake(0.2 + 0.4 * a)
        if (e.a > 6) h.strike(1.5 + 4 * a, 0.3 + 0.9 * a)
      } else if (e.kind === 'land' && e.f === my) h.land(e.a)
      else if ((e.kind === 'pad' || e.kind === 'sky') && e.f === my) h.punch(9)
      else if (e.kind === 'blast' || e.kind === 'boom') h.shake(Math.min(0.7, 0.12 + e.a * 0.07) * near)
      else if (e.kind === 'demolish' || e.kind === 'crash') {
        h.shake(0.85 * near)
        h.quake(0.5 * near)
      } else if (e.f === my && (e.kind === 'firedash' || e.kind === 'rush' || e.kind === 'blinkstep' || e.kind === 'leap')) h.punch(9)
    }
  }
  /** The camera of a match. The enemy is locked: the same turn as in input/lock.ts. */
  private holdHand(w: World, who: number, foe: number, dt: number, clear: Clear): void {
    const me = this.feet[0]!, him = this.him.copy(this.feet[1]!), f = w.fighters[who]!
    const dx = him.x - me.x, dy = him.y - me.y, dz = him.z - me.z, d = Math.hypot(dx, dz)
    const want = Math.atan2(-dx, -dz), up = Math.max(-0.75, Math.min(0.7, Math.atan2(dy, Math.max(d, 3)) - 0.1))
    if (this.handOn !== who || this.fresh) {
      this.handOn = who
      this.yaw = want
      this.pitch = up
      this.match.cut()
      this.match.feel = 0.4
      this.match.camera.aspect = this.tall ? 9 / 16 : 16 / 9
    } else if (d >= 0.7) {
      const k = 1 - Math.exp(-9 * Math.min(1, d / 2.5) * dt), cap = 7 * dt, lim = (v: number): number => Math.max(-cap, Math.min(cap, v))
      this.yaw += lim(Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * k)
      this.pitch += lim((up - this.pitch) * k * 0.7)
    }
    void foe
    const prof = w.profiles[f.hero]!.base
    this.match.update(me, this.yaw, this.pitch, Math.hypot(f.vel.x, f.vel.z), prof.run_speed, prof.sprint_speed, dt, clear, null, f.vel.x * Math.cos(this.yaw) - f.vel.z * Math.sin(this.yaw))
    this.fresh = false
  }
  private readonly stood = V()
  private readonly tv = V()

  private where(i: number, t: number, w: number, out: THREE.Vector3): THREE.Vector3 {
    const P = this.tape.pos[i]!, n = this.tape.n
    out.set(0, 0, 0)
    let sum = 0
    for (let k = -8; k <= 8; k++) {
      const x = Math.min(n - 1.001, Math.max(0, t + (k / 8) * w)), a = Math.floor(x), f = x - a, g = Math.cos((k / 9) * 1.5708) ** 2
      out.x += mix(P[a * 3]!, P[a * 3 + 3]!, f) * g
      out.y += mix(P[a * 3 + 1]!, P[a * 3 + 4]!, f) * g
      out.z += mix(P[a * 3 + 2]!, P[a * 3 + 5]!, f) * g
      sum += g
    }
    return out.multiplyScalar(1 / sum)
  }

  override update(w: World, seen: (i: number, out: THREE.Vector3) => THREE.Vector3, dt: number, _cam: THREE.PerspectiveCamera, clear: Clear, floor: (x: number, z: number) => number, _hard: Clear): void {
    const T = w.tick, S = this.plan.shots
    let i = Math.max(0, this.n)
    while (i + 1 < S.length && T >= S[i + 1]!.t0) i++
    if (i !== this.n) {
      this.n = i
      this.fresh = true
      this.squeeze[0] = -1
      this.cuts++
      this.jol *= 0.4
    }
    const s = this.shotNow!
    this.clear = clear
    this.floor = floor
    this.jol *= Math.exp(-dt * 4.2)
    this.recoil.update(dt)
    const a = s.on?.[0] ?? 0, b = s.on?.[1] ?? (a === 0 ? 1 : 0)
    seen(a, this.feet[0]!)
    seen(Math.min(b, w.fighters.length - 1), this.feet[1]!)
    // the tick with its part, from what is drawn
    const P = this.tape.pos[a]!, k1 = Math.min(this.tape.n - 1, Math.max(1, T - 1)), k0 = k1 - 1
    const span = Math.hypot(P[k1 * 3]! - P[k0 * 3]!, P[k1 * 3 + 1]! - P[k0 * 3 + 1]!, P[k1 * 3 + 2]! - P[k0 * 3 + 2]!)
    // our own clock is smoother than the ticks: it runs with the speed of the fight
    if (this.skip > 0 || this.base === 0 || Math.abs(T - this.base) > 3) this.base = T
    this.base += dt * 60 * this.time + (T - this.base) * 0.04
    this.now = this.base
    void span
    this.shot = { ...this.shot, kind: 'side', a, b: Math.min(b, w.fighters.length - 1) }
    this.who = a
    this.mode = s.k === 'eyes' || s.k === 'play' ? s.k : 'director'
    this.focus.copy(this.feet[0]!).setY(this.feet[0]!.y + 1.1)
    this.t += dt
    if (s.k === 'cam') this.holdHand(w, a, b, dt, clear)
  }

  /** The last word (app.ts): the lens stands here. */
  override finish(cam: THREE.PerspectiveCamera): void {
    const s = this.shotNow
    if (!s) return
    if (s.k === 'cam') {
      const h = this.match.camera
      cam.position.copy(h.position)
      cam.quaternion.copy(h.quaternion)
      cam.near = h.near
      cam.fov = this.tall ? Math.min(92, h.fov * 1.2) : h.fov
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      this.stood.copy(h.position)
      return
    }
    if (s.k === 'eyes' || s.k === 'play') {
      if (this.tall) {
        cam.fov = Math.min(100, cam.fov * 1.25)
        cam.updateProjectionMatrix()
      }
      this.stood.copy(cam.position)
      return
    }
    const len = Math.max(0.05, seconds(this.sp, s.t0, s.t1)), T = this.now
    const f = Math.floor(T), did = seconds(this.sp, s.t0, Math.min(s.t1, Math.max(s.t0, f))) + ((T - f) / 60) / this.sp[Math.min(this.sp.length - 1, Math.max(0, f))]!
    const k = EASE[s.ease ?? 'lin'](Math.min(1, Math.max(0, did / len)))
    const val = (p: Pair | undefined, d: number): number => (p ? mix(p[0], p[1], k) : d)
    const p = V(), l = V()
    let fov = val(s.fov, 42)
    if (s.k === 'fly') {
      const q = along(s.pts!, k)
      p.set(q[0]!, q[1]!, q[2]!)
      l.set(q[3]!, q[4]!, q[5]!)
    } else {
      const lag = s.lag ?? 12, on = s.on ?? [0], when = T + (s.lead ?? 0)
      if (s.at) l.set(...s.at)
      else {
        const who = s.ref === 'chase' ? on.slice(0, 1) : on
        for (const i of who) l.add(this.where(i, when, lag, V()))
        l.multiplyScalar(1 / who.length)
      }
      const a = this.where(on[0]!, s.t0, 0, V())
      let ref = 0
      if (typeof s.ref === 'number') ref = s.ref * RAD
      else if (s.ref === 'way') {
        const e = this.where(on[0]!, s.t1, 0, V()).sub(a)
        ref = Math.atan2(-e.x, -e.z)
      } else if (s.ref === 'chase') {
        const e = this.where(on[1] ?? (on[0] === 0 ? 1 : 0), T + 4, 26, V()).sub(this.where(on[0]!, T + 4, 26, V()))
        if (Math.hypot(e.x, e.z) > 0.8) this.course = Math.atan2(-e.x, -e.z)
        // it never turns at once
        const by = Math.atan2(Math.sin(this.course - this.heading), Math.cos(this.course - this.heading))
        this.heading = this.fresh ? this.course : this.heading + by * 0.09
        ref = this.heading
      } else if (s.ref === 'axis') {
        const e = this.where(on[1] ?? (on[0] === 0 ? 1 : 0), s.t0, 0, V()).sub(a)
        ref = Math.atan2(-e.x, -e.z)
      } else ref = this.tape.face[on[0]!]![Math.min(this.tape.n - 1, s.t0)]!
      const y = ref + val(s.az, 30) * RAD, el = val(s.el, 8) * RAD, d = val(s.d, 5)
      l.y += val(s.h, 1.1)
      const dir = V().set(-Math.sin(y) * Math.cos(el), Math.sin(el), -Math.cos(y) * Math.cos(el))
      if (!s.free) {
        const free = this.clear(l, dir, d + 0.4) - 0.4, want = Math.min(1, Math.max(1.3, free) / d)
        this.squeeze[0] = this.squeeze[0]! < 0 ? want : this.squeeze[0]! + (want - this.squeeze[0]!) * (want < this.squeeze[0]! ? 0.3 : 0.04)
      } else this.squeeze[0] = 1
      p.copy(l).addScaledVector(dir, d * this.squeeze[0]!)
      const g = this.floor(p.x, p.z)
      if (!s.free && p.y < g + 0.3 && p.y > g - 6) p.y = g + 0.3
      if (s.off) {
        const side = V().crossVectors(dir, V().set(0, 1, 0)).normalize()
        l.addScaledVector(side, -s.off[0]).y += s.off[1]
      }
    }
    if (this.tall && !s.tall?.fov) fov = Math.min(88, fov * 1.42)
    // the weight of the blows
    const q = Math.max(0, this.jol - 0.12) ** 1.6 * 0.09 * (s.shake ?? 1), z = this.t
    p.addScaledVector(this.recoil.x, 0.5 * (s.shake ?? 1))
    cam.position.copy(p)
    cam.up.set(0, 1, 0)
    cam.lookAt(l)
    cam.rotateZ(val(s.roll, 0) * RAD + q * 0.35 * Math.sin(z * 61))
    cam.rotateX(q * 0.55 * Math.sin(z * 73 + 1))
    cam.rotateY(q * 0.4 * Math.sin(z * 57 + 2))
    cam.fov = fov
    cam.near = 0.08
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.stood.copy(p)
    this.fresh = false
  }
}
type Pair = [number, number]

/** All takes that wait: they are kept over the reload, one page makes one file. */
type Job = { take: Take; size: [number, number]; stills?: number }
const KEY = 'bk3d.takes'
export function nextJob(): Job | null {
  try {
    return (JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Job[])[0] ?? null
  } catch {
    return null
  }
}
const say = (o: unknown): void => {
  ;(window as unknown as { __take: unknown }).__take = o
  document.title = JSON.stringify(o).slice(0, 80)
}

export async function shoot(job: Job, crew: Crew, frame: (dt: number) => boolean, picture: HTMLCanvasElement): Promise<void> {
  const { take, size } = job
  sound.settings = { ...sound.settings, music: 0, muted: false }
  void loadVoices(take.setup.fighters.map(f => f.hero))
  try {
    // run to the place, and draw what is needed for a warm start
    let guard = 0
    while (guard++ < 4000 && (window as unknown as { __brawlkai: { tick: number } }).__brawlkai.tick < take.from) {
      frame(1 / 60)
      if (guard % 10 === 0) await new Promise(r => setTimeout(r))
    }
    const began = performance.now()
    let n = 0
    const b = await saveFilm({
      frame: dt => {
        n++
        return frame(dt)
      },
      compose: (g, w, h) => g.drawImage(picture, 0, 0, w, h),
      seconds: crew.length, progress: k => say({ name: take.name, k: Math.round(k * 100) }), stopped: () => false, size, rate: size[0] * size[1] > 3e6 ? 28e6 : 45e6,
    })
    if (!b) throw new Error('stopped')
    const name = `${take.name}-${size[0]}x${size[1]}.mp4`
    const r = await fetch(`/__take?name=${encodeURIComponent(name)}`, { method: 'POST', body: b })
    if (!r.ok) throw new Error(`not saved: ${r.status}`)
    const log = JSON.parse(localStorage.getItem('bk3d.takelog') ?? '[]') as unknown[]
    log.push({ name, n, mb: +(b.size / 1048576).toFixed(1), s: +((performance.now() - began) / 1000).toFixed(1) })
    localStorage.setItem('bk3d.takelog', JSON.stringify(log))
  } catch (e) {
    const log = JSON.parse(localStorage.getItem('bk3d.takelog') ?? '[]') as unknown[]
    log.push({ name: take.name, error: String(e) })
    localStorage.setItem('bk3d.takelog', JSON.stringify(log))
    console.error(e)
  }
  const rest = (JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Job[]).slice(1)
  sessionStorage.setItem(KEY, JSON.stringify(rest))
  if (rest.length > 0) location.reload()
  else say({ done: true })
}
export { drive, record }
