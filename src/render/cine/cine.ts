// The film crew of a replay. script.ts has decided what is seen and when; here the camera is really placed, frame by frame. The
// crew knows the tape: a camera that follows a flying body aims at where he will be, and one that waits behind a wall is there
// before he comes. Two pictures (behind the fighter, his eyes) are made by pov.ts, all others here. Render only.
import { skyView } from '../keycam'
import * as THREE from 'three/webgpu'
import type { SimEvent } from '../../sim/events'
import { vantage } from '../vantage'
import type { Hand } from '../steady'
import type { World } from '../../sim/world'
import { Director } from '../director'
import type { Look } from '../framer'
import type { Cut, Script } from './script'
import type { Tape } from './tape'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
const V = (): THREE.Vector3 => new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const ease = (x: number): number => { const t = sat(x); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const CHEST = 1.15
/** pictures that the crew of framer.ts makes: it finds a free place, a fixed recipe does not */
const CREW: Partial<Record<Cut['kind'], Look>> = { side: 'mid', low: 'low', orbit: 'mid', shoulder: 'over', over: 'over', crane: 'epic', hero: 'low' }

/** ticks of a jump that one picture may cost */
const PORTION = 50

export class Cine extends Director {
  /** 0 = picture, 1 = black */
  fade = 1
  /** ticks to run through without a picture, this frame */
  skip = 0
  /** real seconds since the film began, and since its last tick */
  film = 0
  tail = 0
  done = false
  private i = -1
  private readonly p = V()
  private readonly l = V()
  private readonly q = V()
  private readonly r = V()
  private readonly s = V()
  private readonly u = V()
  private stand: { x: number; y: number; z: number } | null = null
  private room = 1
  /** seconds in which he could not be seen */
  private unseen = 0
  private hand: 1 | -1 = 1
  private jolt = 0
  /** film time at which this picture began */
  private since = 0
  private punch = 0

  /** the trailer (src/dev/trailer): no bars, no health, and its camera has the last word */
  readonly bare: boolean = false
  finish?(cam: THREE.PerspectiveCamera): void

  constructor(readonly tape: Tape, readonly script: Script) {
    super(() => 0.5)
    this.slowMo = true
  }

  /** the eyes of one who flies to another island: no other picture may come between */
  override get held(): boolean {
    return this.mode === 'eyes' && this.cut?.flight === true
  }

  get cut(): Cut | undefined {
    return this.script.cuts[this.i]
  }

  override onEvents(events: readonly SimEvent[], w: World): void {
    if (this.skip > 0) return
    this.weigh(events, w)
    this.life.onEvents(events, w)
    for (const e of events) {
      const near = Math.max(0, 1 - this.p.distanceTo(this.q.set(e.x, e.y, e.z)) / 34)
      switch (e.kind) {
        case 'hitfx': this.jolt = Math.min(1, this.jolt + (0.10 + Math.min(0.4, e.a / 110)) * near); if (e.a > 40) this.punch = 1; break
        case 'smash': case 'throw': case 'crit': this.jolt = Math.min(1, this.jolt + 0.6 * near); this.punch = 1; break
        case 'through': case 'splat': case 'crash': this.jolt = Math.min(1.1, this.jolt + 0.9 * near); break
        case 'clash': if (e.a > 1) this.punch = 1; break
        case 'solid': this.jolt = Math.min(1, this.jolt + 0.2 * near); break
        case 'demolish': case 'transform': this.jolt = Math.min(1.1, this.jolt + 0.8 * near); break
        case 'pound': case 'dragon': case 'blast': this.jolt = Math.min(1, this.jolt + Math.min(0.6, 0.15 + e.a * 0.05) * near); break
      }
    }
  }

  override bump(k: number, x: number, y: number, z: number): void {
    this.jolt = Math.min(1, this.jolt + k * 0.5 * Math.max(0, 1 - this.p.distanceTo(this.q.set(x, y, z)) / 40))
  }
  override quake(k: number, x: number, y: number, z: number): void {
    this.jolt = Math.min(1.2, this.jolt + k * Math.max(0, 1 - this.p.distanceTo(this.q.set(x, y, z)) / 60))
  }

  /** Before the ticks of a frame: how fast time runs now, and whether ticks are left out. dt: real seconds. */
  /** the entrance of the fighters before the first picture: hero, seconds, length, side. null: the film runs (entrance.ts) */
  card: { hero: string; t: number; len: number; right: boolean } | null = null
  /** film time at which the fight began */
  opened = 0

  pace(tick: number, dt: number): void {
    const S = this.script
    this.film += dt
    if (this.card) {
      this.skip = 0
      this.time = 0
      this.opened = this.film
      // dark for a blink at the end
      this.fade = Math.max(0, 1 - this.card.t / 0.3)
      return
    }
    this.skip = 0
    if (tick >= S.to) {
      this.time = 0.25
      this.tail += dt
      this.fade = sat((this.tail - 1.1) / 0.9)
      if (this.tail > 2.3) this.done = true
      return
    }
    this.time = S.speed[Math.min(S.speed.length - 1, tick)] ?? 1
    const next = S.skips.find(([a, b]) => tick < b && a - tick < 15)
    if (next) {
      // dark for a blink, then the next place. The ticks between are run in portions: no picture waits long for them
      this.fade = Math.min(1, this.fade + dt / 0.2)
      if (tick >= next[0]) {
        this.skip = Math.min(PORTION, next[1] - tick)
        this.fade = 1
      }
    } else this.fade = Math.max(0, this.fade - dt / (this.film - this.opened < 1 ? 0.9 : 0.24))
  }

  /** Place of a fighter at any tick, smoothed over the ticks around it: the camera does not copy every step. */
  private at(i: number, t: number, w: number, out: THREE.Vector3): THREE.Vector3 {
    const P = this.tape.pos[i]!, n = this.tape.n
    out.set(0, 0, 0)
    let sum = 0
    for (let k = -4; k <= 4; k++) {
      const x = Math.min(n - 1.001, Math.max(0, t + (k / 4) * w)), a = Math.floor(x), f = x - a, g = 1 - Math.abs(k) / 5
      // a new round puts him somewhere else at once: do not mix the two places
      if (Math.hypot(P[a * 3]! - P[Math.floor(t < n ? t : n - 1) * 3]!, P[a * 3 + 2]! - P[Math.floor(t < n ? t : n - 1) * 3 + 2]!) > 30) continue
      out.x += (P[a * 3]! + (P[a * 3 + 3]! - P[a * 3]!) * f) * g
      out.y += (P[a * 3 + 1]! + (P[a * 3 + 4]! - P[a * 3 + 1]!) * f) * g
      out.z += (P[a * 3 + 2]! + (P[a * 3 + 5]! - P[a * 3 + 2]!) * f) * g
      sum += g
    }
    return out.multiplyScalar(1 / Math.max(0.01, sum))
  }

  /** The way he flies around a tick, flat, unit length. */
  private way(i: number, t0: number, t1: number, out: THREE.Vector3): THREE.Vector3 {
    this.at(i, t1, 0, out).sub(this.at(i, t0, 0, this.u))
    out.y = 0
    const l = out.length()
    return l > 0.4 ? out.divideScalar(l) : out.set(-Math.sin(this.tape.face[i]![Math.floor(t0)] ?? 0), 0, -Math.cos(this.tape.face[i]![Math.floor(t0)] ?? 0))
  }

  private wideOf: Cut | null = null
  private readonly wideAt = new THREE.Vector3()
  /** Where the lens stands and looks. k: 0..1 of the cut, now: the tick with its part. */
  private pose(c: Cut, s: 1 | -1, k: number, now: number, clear: Clear, floor: (x: number, z: number) => number): { fov: number; roll: number; inside: boolean } {
    const p = this.p, l = this.l
    let fov = 42, roll = 0, inside = false
    const A = this.at(c.who, now, c.kind === 'winner' ? 3 : 9, this.q).clone(), B = this.at(c.foe, now, 14, this.r).clone()
    const ax = this.s.copy(B).sub(A)
    ax.y = 0
    const sep = ax.length()
    if (sep > 0.3) ax.divideScalar(sep)
    else ax.set(1, 0, 0)
    const per = new THREE.Vector3(-ax.z, 0, ax.x).multiplyScalar(s)
    const mid = A.clone().lerp(B, 0.5)
    switch (c.kind) {
      case 'open': { // down from the sky on both
        const a = 0.7 + k * 0.9, d = mix(30, 9 + sep * 0.45, ease(k))
        p.copy(mid).addScaledVector(per, d * Math.sin(a)).addScaledVector(ax, d * Math.cos(a) * 0.6)
        p.y += mix(17, 2.2, ease(k))
        l.copy(mid).setY(mid.y + CHEST)
        fov = 44
        break
      }
      case 'side': {
        // a clash of two attacks needs room for both and the ball between them
        const d = (c.hit !== undefined ? Math.min(20, 5.5 + sep * 0.95) : Math.min(14, 3.9 + sep * 0.72)) * (1 - 0.14 * k)
        p.copy(mid).addScaledVector(per, d).addScaledVector(ax, mix(-0.9, 0.9, k))
        p.y += 1.25
        l.copy(mid).setY(mid.y + 1.05)
        fov = 40
        break
      }
      case 'low': {
        const d = Math.min(10, 2.9 + sep * 0.45)
        p.copy(A).addScaledVector(per, d * 0.8).addScaledVector(ax, -d * 0.62 + 0.8 * k)
        p.y += 0.42
        l.copy(mid).setY(mix(A.y, mid.y, 0.6) + 1.2)
        fov = 50 - 5 * k
        roll = 0.05 * s
        break
      }
      case 'orbit': {
        const a = (0.25 + k * 1.15) * 1.3, d = Math.min(13, 4.2 + sep * 0.68)
        p.copy(mid).addScaledVector(per, d * Math.cos(a - 0.8)).addScaledVector(ax, d * Math.sin(a - 0.8))
        p.y += 1.0 + 1.1 * Math.sin(k * 3.14)
        l.copy(mid).setY(mid.y + CHEST)
        break
      }
      case 'shoulder': {
        p.copy(A).addScaledVector(ax, -2.7 - 0.3 * k).addScaledVector(per, 0.95)
        p.y += 1.85
        l.copy(A).lerp(B, 0.72)
        l.y += 1.1
        fov = 46
        break
      }
      case 'crane': {
        const d = Math.min(26, 8 + sep * 0.75), a = 0.5 + 0.35 * k
        p.copy(mid).addScaledVector(per, d * Math.cos(a)).addScaledVector(ax, -d * Math.sin(a) * 0.6)
        p.y += mix(7.5, 3.2, ease(k))
        l.copy(mid).setY(mid.y + 0.9)
        fov = 44
        break
      }
      case 'launch': { // near the ground at the one who hits: the other one leaves the picture fast
        const h = this.at(c.who, c.t1 - 9, 0, V()), e = this.way(c.who, c.t1 - 9, c.t1 + 14, V())
        const q = new THREE.Vector3(-e.z, 0, e.x).multiplyScalar(s)
        p.copy(h).addScaledVector(q, 3.3).addScaledVector(e, -1.5 + 0.7 * k)
        p.y += 0.85
        l.copy(this.at(c.who, now, 3, V())).lerp(h, 0.35)
        l.y += 1.15
        fov = 47 - 6 * k
        roll = -0.05 * s
        break
      }
      case 'chase': { // behind him in the air
        const e = this.way(c.who, now - 10, now + 12, V()), f = this.at(c.who, now, 7, V())
        p.copy(f).addScaledVector(e, -5).add(new THREE.Vector3(-e.z * 1.3 * s, 1.7, e.x * 1.3 * s))
        l.copy(f).addScaledVector(e, 3)
        l.y += 0.8
        fov = 60
        roll = 0.07 * s * Math.sin(k * 3.14)
        break
      }
      case 'catch': { // it waits where he will hit. Behind the wall when there is room: the wall breaks into the lens
        const hit = c.hit ?? c.t1, h = this.at(c.who, hit, 0, V()), e = this.way(c.who, hit - 14, hit, V())
        const q = new THREE.Vector3(-e.z, 0, e.x)
        if (!this.stand) {
          const from = this.at(c.who, Math.max(c.t0, hit - 20), 0, V()).setY(h.y + CHEST)
          const best: [number, number, number, number][] = [[5.4, 1.5 * s, 1.1, 1], [5.0, -1.5 * s, 1.1, 1], [2.2, 5.2 * s, 1.5, 0], [2.2, -5.2 * s, 1.5, 0], [-1.5, 6.2 * s, 1.9, 0], [-1.5, -6.2 * s, 1.9, 0], [-6, 3.6 * s, 2.6, 0], [-6, -3.6 * s, 2.6, 0], [-7.5, 0.8, 4.2, 0]]
          for (const [f, g, y, back] of best) {
            const x = V().copy(h).addScaledVector(e, f).addScaledVector(q, g)
            x.y = Math.max(h.y + y, floor(x.x, x.z) + 0.45)
            const to = V().copy(h).setY(h.y + CHEST).sub(x), L = to.length()
            to.divideScalar(L)
            const free = clear(x, to, L)
            if (back) {
              // room round the lens, and only the wall itself between it and him
              if (free < L * 0.55 || clear(x, UP, 0.7) < 0.7) continue
            } else {
              const to2 = V().copy(from).sub(x), L2 = to2.length()
              if (free < L - 1.1 || clear(x, to2.divideScalar(L2), L2) < L2 * 0.7) continue
            }
            this.stand = { x: x.x, y: x.y, z: x.z }
            break
          }
          this.stand ??= { x: h.x - e.x * 7 + q.x * 2 * s, y: h.y + 3.4, z: h.z - e.z * 7 + q.z * 2 * s }
        }
        p.set(this.stand.x, this.stand.y, this.stand.z).addScaledVector(e, 0.7 * k)
        const f = this.at(c.who, now, 2, V())
        l.copy(f).lerp(h, now < hit ? 0.55 : 0.25)
        l.y += 0.95
        fov = mix(54, 44, ease(k))
        roll = 0.06 * s
        inside = true
        break
      }
      case 'inside': case 'land': case 'ko': { // beside him while he slides to a stop
        const f = this.at(c.who, now, 8, V()), e = this.way(c.who, c.t0 - 6, c.t0 + 16, V())
        const rest = this.at(c.who, c.t1, 4, V())
        const d = c.kind === 'ko' ? mix(4.6, 3.1, ease(k)) : 4.4
        const a = c.kind === 'ko' ? 0.5 + 0.8 * k : 0.35 + 0.3 * k
        const g = f.clone().lerp(rest, 0.4)
        p.copy(g).addScaledVector(new THREE.Vector3(-e.z, 0, e.x), d * Math.cos(a) * s).addScaledVector(e, d * Math.sin(a))
        p.y += c.kind === 'ko' ? 0.9 : 1.3
        l.copy(f)
        l.y += 0.7
        fov = c.kind === 'ko' ? 40 : 46
        break
      }
      case 'power': { // round him, up and back, while he changes
        const y0 = this.tape.face[c.who]![Math.floor(c.t0)] ?? 0
        const a = y0 + Math.PI + s * (0.45 + 1.9 * ease(k)), big = 1 + 0.25 * k
        const d = (mix(2.5, 3.6, ease(k / 0.45)) + 2.6 * ease((k - 0.45) / 0.35)) * big
        p.set(A.x + Math.sin(a) * d, A.y + mix(0.5, 2.0, ease(k)), A.z + Math.cos(a) * d)
        l.copy(A).setY(A.y + 1.25 * big)
        fov = 42
        break
      }
      case 'hero': { // from below, in front of him: the build-up
        const e = ax
        p.copy(A).addScaledVector(e, 3.5 - 0.7 * k).addScaledVector(per, 1.5)
        p.y += 0.5
        l.copy(A).setY(A.y + 1.5)
        fov = 46 - 4 * k
        roll = -0.04 * s
        break
      }
      case 'over': {
        p.copy(A).addScaledVector(ax, -4.4 - 0.8 * k).addScaledVector(per, 1.5)
        p.y += 2.3
        l.copy(A).lerp(B, 0.6)
        l.y += 1
        fov = 50
        break
      }
      case 'ruin': {
        const [x, y, z] = c.at!, e = V().set(mid.x - x, 0, mid.z - z)
        if (e.length() < 1) e.set(1, 0, 0.3)
        e.normalize()
        p.set(x, y, z).addScaledVector(e, 17 + 3 * k).addScaledVector(new THREE.Vector3(-e.z, 0, e.x), 5 * s)
        p.y = Math.max(floor(p.x, p.z), mid.y - 2) + 1.6
        l.set(x, mix(y + 5, y + 1.5, k), z)
        fov = 54
        break
      }
      case 'wide': { // the whole flight: where he starts, the house, where he lands
        if (this.wideOf !== c) {
          this.wideOf = c
          const e = c.hit ?? c.t1, pts = [mix(c.t0, e, 0.3), e, mix(c.t0, e, 0.65), Math.min(c.t1, e + 30)].map(t => {
            const q = this.at(c.who, t, 0, V())
            q.y += CHEST
            return q
          })
          const v = vantage(pts, 10, null, this.way(c.who, c.t0, e, V()), clear, floor)
          this.wideAt.copy(v.at)
        }
        p.copy(this.wideAt)
        l.copy(A).setY(A.y + 1)
        l.lerp(this.at(c.who, c.hit ?? c.t1, 0, V()), 0.3)
        fov = 50 - 4 * k
        break
      }
      case 'back': // in the air before him, and then after him down to the enemy: keycam.ts, the same as in WATCH
        fov = skyView(this.at(c.who, c.t0 + 6, 0, V()), V().set(c.at![0], c.at![1], c.at![2]), this.feet[0]!, s, 1, p, l)
        break
      case 'dive': {
        const h = this.at(c.who, c.hit ?? c.t1, 0, V()), e = this.way(c.who, (c.hit ?? c.t1) - 30, c.hit ?? c.t1, V())
        p.copy(h).addScaledVector(new THREE.Vector3(-e.z, 0, e.x), 4.8 * s).addScaledVector(e, 3.4)
        p.y += 0.7
        l.copy(this.at(c.who, now, 4, V())).lerp(h, 0.3)
        l.y += 1
        fov = 58 - 8 * k
        break
      }
      case 'ride': {
        const f = this.at(c.who, now, 10, V()), e = this.way(c.who, now - 14, now + 22, V())
        p.copy(f).addScaledVector(e, -6.5).add(new THREE.Vector3(-e.z * 2.4 * s, 2.4, e.x * 2.4 * s))
        l.copy(f).addScaledVector(e, 7)
        l.y += 0.4
        fov = 66
        break
      }
      case 'winner': {
        const y0 = this.tape.face[c.who]![Math.floor(c.t1)] ?? 0, a = y0 + Math.PI + s * (0.55 - 0.5 * k), d = mix(4.4, 2.6, ease(k))
        p.set(A.x + Math.sin(a) * d, A.y + mix(0.4, 1.2, k), A.z + Math.cos(a) * d)
        l.copy(A).setY(A.y + 1.35)
        fov = 38
        break
      }
    }
    return { fov, roll, inside }
  }

  override update(w: World, seen: (i: number, out: THREE.Vector3) => THREE.Vector3, dt: number, cam: THREE.PerspectiveCamera, clear: Clear, floor: (x: number, z: number) => number, hard: Clear): void {
    const T = w.tick
    let i = Math.max(0, this.i)
    const cuts = this.script.cuts
    while (i + 1 < cuts.length && T >= cuts[i + 1]!.t0) i++
    const fresh = i !== this.i
    this.i = i
    const c = cuts[i]!
    // ticks and parts of a tick: the place that is drawn now
    seen(c.who, this.feet[0]!)
    seen(c.foe, this.feet[1]!)
    const P = this.tape.pos[c.who]!, tk = Math.min(this.tape.n - 1, Math.max(1, T))
    const span = Math.hypot(P[tk * 3 - 3]! - P[Math.max(0, tk - 2) * 3]!, P[tk * 3 - 2]! - P[Math.max(0, tk - 2) * 3 + 1]!, P[tk * 3 - 1]! - P[Math.max(0, tk - 2) * 3 + 2]!)
    const got = this.r.set(P[Math.max(0, tk - 2) * 3]!, P[Math.max(0, tk - 2) * 3 + 1]!, P[Math.max(0, tk - 2) * 3 + 2]!).distanceTo(this.feet[0]!)
    const now = T - 1 + (span > 1e-3 ? sat(got / span) : 1)
    const k = sat((now - c.t0) / Math.max(1, c.t1 - c.t0))
    this.jolt *= Math.exp(-dt * 5.2)
    this.punch *= Math.exp(-dt * 6)
    this.clock += dt
    this.recoil.update(dt)
    this.snug *= Math.exp(-dt / 2.6)
    this.shot = { ...this.shot, a: c.who, b: c.foe }
    if (fresh) {
      if (this.film > 0) this.since = this.film
      if (c.kind !== 'calm' && c.kind !== 'power' && c.kind !== 'ko') this.cuts++
      this.stand = null
      this.room = 1
    }
    if (fresh) this.unseen = 0
    if (c.kind === 'play' || c.kind === 'eyes' || this.unseen > 0.35) {
      // something stands between: the camera behind the fighter always finds him
      this.mode = c.kind === 'eyes' ? 'eyes' : 'play'
      this.who = c.who
      return
    }
    this.mode = 'director'
    const crew = c.hit === undefined ? CREW[c.kind] : undefined
    if (c.kind === 'calm' || c.kind === 'power' || c.kind === 'ko' || crew) {
      // the crew (director.ts, framer.ts). A jump of the film is a new beginning
      this.hard = hard
      const kind = c.kind === 'power' ? 'reveal' : c.kind === 'ko' ? 'ko' : 'calm', t = this.film - this.since
      if (this.fade > 0.9) this.anew()
      if (fresh || this.shot.kind !== kind) this.begin({ kind, a: c.who, b: c.foe, t: 0, dur: 4.4, prio: 0, az: 0, turn: 0, side: 1, elev: 0.16, fov: 40 })
      this.shot.t = t
      if (fresh && crew) this.frame.ask(crew, true)
      this.frame.aspect = cam.aspect
      this.calm(w, seen, dt, clear, floor, true)
      this.apply(cam)
      this.p.copy(cam.position)
      this.unseen = 0
      return
    }
    this.shot.kind = 'side' // any other picture of this crew
    if (fresh) {
      // both sides of the line are possible: the one with the free view wins
      const see = (s: 1 | -1): number => {
        let sum = 0
        for (const q of [0.1, 0.8]) {
          this.pose(c, s, q, mix(c.t0, c.t1, q), clear, floor)
          for (const id of [c.who, c.foe]) {
            const to = this.at(id, mix(c.t0, c.t1, q), 4, V()).setY(this.at(id, mix(c.t0, c.t1, q), 4, V()).y + CHEST).sub(this.p), L = to.length()
            sum += Math.min(1, clear(this.p, to.divideScalar(Math.max(0.01, L)), L) / Math.max(0.5, L - 0.6)) * (id === c.who ? 2 : 1)
          }
        }
        return sum
      }
      this.hand = c.kind === 'catch' || see(c.side) >= see(-c.side as 1 | -1) - 0.25 ? c.side : (-c.side as 1 | -1)
      this.stand = null
    }
    const { fov, roll, inside } = this.pose(c, this.hand, k, now, clear, floor)
    const p = this.p, l = this.l
    // --- nothing between the lens and what it shows, no lens in the floor
    const v = this.u.copy(p).sub(l), L = v.length()
    if (L > 0.2 && !inside) {
      v.divideScalar(L)
      const free = clear(l, v, L + 0.4) - 0.4, solid = hard(l, v, L + 0.4) - 0.4
      const want = Math.min(1, Math.max(Math.min(L, 1.9), free) / L, Math.max(1.2, solid) / L)
      this.room = fresh ? want : this.room + (want - this.room) * (1 - Math.exp(-dt / (want < this.room ? 0.07 : 0.6)))
      p.copy(l).addScaledVector(v, L * this.room)
    }
    const g = floor(p.x, p.z)
    if (p.y < g + 0.35 && p.y > g - 6) p.y = g + 0.35
    if (c.kind !== 'ruin' && c.kind !== 'open' && c.kind !== 'winner') {
      const to = this.u.copy(this.feet[0]!).setY(this.feet[0]!.y + CHEST).sub(p), far = to.length()
      const hidden = far > 1.5 && clear(p, to.divideScalar(far), far) < far - 1
      this.unseen = hidden && !(inside && now < (c.hit ?? 0) + 6) ? this.unseen + dt : Math.max(0, this.unseen - dt * 2)
    }
    cam.near = 0.08
    cam.position.copy(p)
    cam.up.copy(UP)
    cam.lookAt(l)
    cam.rotateZ(roll)
    cam.fov = fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.focus.copy(l)
    this.stands(p)
    if (fresh) this.punch = 0
  }

  override feels(): Hand {
    const t = Math.max(0, this.jolt - 0.42) / 0.58
    return { hit: Math.min(1, t * t) * 0.6 * this.shakeK, rumble: 0, kick: Math.max(0, this.punch - 0.25) * 0.75, push: this.push.copy(this.recoil.x).multiplyScalar(this.shakeK * 4.4) }
  }

  override adopt(cam: THREE.PerspectiveCamera): void {
    super.adopt(cam)
    this.p.copy(cam.position)
  }
}
