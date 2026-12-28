// The film camera of WATCH and of the replays. It works like a crew: it knows some kinds of pictures (below), it looks for a place
// where both fighters are really to see, it stays there, and then it cuts to a place that is clearly another one.
// A place is chosen by trying many and giving points: is anything between the lens and the two, is something big right before the
// lens, are they large enough, is it another view than the last one. While a picture runs the lens goes with the fighters, slowly
// comes nearer or walks around them; it never climbs over a house to find them: then it cuts. Render only.
import * as THREE from 'three/webgpu'
import { LEAVES } from './sight'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
type Floor = (x: number, z: number) => number
/**
 * mid: both from the side. low: from the floor up. wide: small figures, the islands and the sky. epic: wide and from below.
 * over: behind one, the other before him. near: they trade blows. one: a picture of one alone
 */
export type Look = 'mid' | 'low' | 'wide' | 'epic' | 'over' | 'near' | 'one'
type Kind = {
  fov: number
  /** height of a fighter in the picture, 0..1 */
  tall: number
  /** how far the lens stands above the line of their chests, radians */
  el: readonly number[]
  /** seconds */
  dur: readonly [number, number]
  /** walk around them, radians a second, and how much nearer it comes until the end */
  turn: number
  push: number
}
const KINDS: Record<Look, Kind> = {
  mid: { fov: 36, tall: 0.44, el: [0.03, 0.1], dur: [5.4, 8], turn: 0.05, push: 0.1 },
  low: { fov: 48, tall: 0.46, el: [-0.07, -0.02], dur: [4.4, 6], turn: 0.07, push: 0.12 },
  wide: { fov: 48, tall: 0.17, el: [0.05, 0.12, 0.2], dur: [3.8, 5.2], turn: 0.045, push: 0.14 },
  epic: { fov: 60, tall: 0.17, el: [-0.03, 0.03], dur: [3.8, 5.4], turn: 0.06, push: 0.16 },
  over: { fov: 42, tall: 0.5, el: [0.06, 0.13], dur: [4.4, 6.2], turn: 0.03, push: 0.08 },
  near: { fov: 34, tall: 0.6, el: [0.02, 0.1], dur: [2.8, 4], turn: 0.12, push: 0.1 },
  one: { fov: 36, tall: 0.42, el: [0.02, 0.12, 0.24], dur: [99, 99], turn: 0.16, push: 0.12 },
}
/** least time between two cuts, seconds: also when he is hidden */
const LEAST = 1.2
/** a wide picture comes at least this often */
const WIDE_EVERY = 13
const BODY = 1.8
/** metres between the two from which the picture shows only one of them: the other one is on another island */
const ALONE = 30
const V = (): THREE.Vector3 => new THREE.Vector3()
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x)
const mix = (a: number, b: number, k: number): number => a + (b - a) * k

/** A point on a spring that knows the speed of its goal. */
class Follow {
  readonly p = V()
  readonly v = V()
  set(p: THREE.Vector3): void {
    this.p.copy(p)
    this.v.set(0, 0, 0)
  }
  /** gv: how fast the goal moves. The point goes with it and does not run behind it. */
  to(goal: THREE.Vector3, gv: THREE.Vector3, w: number, dt: number): void {
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      for (const k of ['x', 'y', 'z'] as const) {
        this.v[k] += (w * w * (goal[k] - gv[k] * (left - h) - this.p[k]) + 2 * w * (gv[k] - this.v[k])) * h
        this.p[k] += this.v[k] * h
      }
    }
  }
}

export class Framer {
  readonly pos = V()
  readonly look = V()
  fov = 40
  /** this frame is a cut */
  cut = false
  kind: Look = 'mid'
  /** seconds in this picture */
  t = 0
  /** seconds in which the one who counts could not be seen, now */
  hidden = 0
  /** 0..1: how slow time runs. The lens walks around them then */
  slow = 0
  /** the width of the picture against its height */
  aspect = 16 / 9
  private on = false
  private dur = 5
  private az = 0
  private el = 0.1
  private far = 6
  private far0 = 6
  private side = 1
  private spin = 1
  private last: Look = 'mid'
  private sinceWide = 6
  private asked: { kind: Look; until: number } | null = null
  private clock = 0
  private out = 0
  private probe = 0
  private vis = true
  private lead = 0
  private wasFlat = 0
  private sill = -99
  private yes = 0
  private readonly anchor = new Follow()
  private readonly eye = new Follow()
  private readonly m = V()
  private readonly la = V()
  private readonly lb = V()
  private readonly va = V()
  private readonly vb = V()
  private known = false

  constructor(private readonly rnd: () => number = Math.random) {
    this.ask('epic') // the first picture: the place
  }

  /** The next cut makes this kind of picture, if there is a good place for it. soon: do not wait for the end of the picture. */
  ask(kind: Look, soon = false): void {
    this.asked = { kind, until: this.clock + 2.5 }
    if (soon && this.t > 2.2) this.dur = Math.min(this.dur, this.t)
  }
  /** The next picture may begin anywhere. */
  anew(): void {
    this.on = false
  }

  /** The point that the picture belongs to. */
  private middle(kind: Look, a: THREE.Vector3, b: THREE.Vector3, lead: number, out: THREE.Vector3): THREE.Vector3 {
    const sep = a.distanceTo(b)
    if (kind === 'one') return out.copy(a)
    if (sep > ALONE) return out.copy(lead === 2 ? b : a)
    if (kind === 'over') return out.copy(a).lerp(b, Math.min(0.4, 3 / Math.max(5, sep)))
    // far apart: the picture belongs to the one who flies, else to the first
    const apart = clamp((sep - 12) / 10, 0, 1), s = lead === 2 ? 0.5 + 0.42 * apart : lead === 1 ? 0.5 - 0.42 * apart : 0.5 - 0.3 * apart
    return out.copy(a).lerp(b, s)
  }
  /** How far the lens has to be. az: the angle from which it looks. */
  private need(kind: Look, a: THREE.Vector3, b: THREE.Vector3, az: number, near: number): number {
    const K = KINDS[kind], tan = Math.tan((K.fov * Math.PI) / 360)
    if (near > 0) return near
    const size = BODY / (2 * K.tall * tan)
    if (kind === 'over') return 3 + Math.min(4, a.distanceTo(b) * 0.4)
    if (a.distanceTo(b) > ALONE) return kind === 'wide' || kind === 'epic' ? size : size * 1.15
    // both must fit side by side, with air around them
    const dx = b.x - a.x, dz = b.z - a.z, wide = Math.abs(dx * Math.cos(az) - dz * Math.sin(az)) + 1.9, high = Math.abs(b.y - a.y) + 2.3
    const fit = Math.max(wide / (2 * tan * this.aspect * 0.8), high / (2 * tan * 0.7))
    return clamp(Math.max(size, fit), size, kind === 'wide' || kind === 'epic' ? 28 : 17)
  }
  private place(M: THREE.Vector3, az: number, el: number, far: number, out: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(el)
    return out.set(M.x + Math.sin(az) * c * far, M.y + Math.sin(el) * far, M.z + Math.cos(az) * c * far)
  }
  /** 0..1: how much of him the lens at p sees. */
  private sees(p: THREE.Vector3, who: THREE.Vector3, clear: Clear): number {
    let n = 0
    LEAVES.at = who
    for (const h of [0, 0.55, -0.55]) {
      const d = _a.copy(who).setY(who.y + h).sub(p), l = d.length()
      if (l < 0.5 || clear(p, d.divideScalar(l), l) >= l - 0.5) n++
    }
    LEAVES.at = null
    return n / 3
  }

  private choose(a: THREE.Vector3, b: THREE.Vector3, lead: number, clear: Clear, hard: Clear, floor: Floor, near: number): void {
    const sep = a.distanceTo(b), line = Math.atan2(b.x - a.x, b.z - a.z), first = !this.on
    const want = this.asked && this.asked.until >= this.clock ? this.asked.kind : null
    this.asked = null
    const kinds: [Look, number][] = near > 0 ? [['one', 0]] : [
      ['mid', sep < 9 ? 0.9 : 0.9 - (sep - 9) * 0.12],
      ['low', sep < 9 ? 0.75 : 0.1],
      ['near', sep < 3.6 && lead === 0 ? 0.7 : -9],
      ['over', sep > 4 && Math.abs(b.y - a.y) < sep * 0.6 ? 0.55 + clamp((sep - 6) / 6, 0, 1) * 1.5 : -9],
      ['wide', -0.4 + clamp((this.sinceWide - 7) / (WIDE_EVERY - 7), 0, 1) * 2 + (lead !== 0 ? 0.5 : 0)],
      ['epic', -0.4 + clamp((this.sinceWide - 7) / (WIDE_EVERY - 7), 0, 1) * 1.9 + (Math.max(a.y, b.y) - floor(a.x, a.z) > 6 ? 0.7 : 0)],
    ]
    // where they will be soon
    const fa = _fa.copy(a).addScaledVector(this.va, 0.7), fb = _fb.copy(b).addScaledVector(this.vb, 0.7)
    let best = -1e9
    const list: { k: Look; t: number; far: number; s: number; p: THREE.Vector3; m: THREE.Vector3; az: number }[] = []
    const M = V(), p = V(), q = V(), was = V().copy(this.pos).sub(this.m)
    const wasL = Math.max(0.1, was.length())
    // in a wood or between broken walls nothing is free at the height of the eyes: then from above
    for (const high of [false, true]) {
    if (high && best > 3.1) break
    list.length = 0
    for (const [k, like] of kinds) {
      if (like < -5 || (high && k !== 'mid' && k !== 'wide' && k !== 'one')) continue
      const K = KINDS[k], base = like + (k === want ? 2.2 : 0) - (k === this.last && k !== 'one' ? 0.8 : 0) + this.rnd() * 0.45
      this.middle(k, a, b, lead, M)
      const turns = k === 'over' ? [Math.PI - 0.32, Math.PI + 0.32, Math.PI - 0.55, Math.PI + 0.55]
        : k === 'one' ? [0, 0.7, 1.4, 2.1, 2.8, 3.5, 4.2, 4.9, 5.6]
          : [Math.PI / 2, -Math.PI / 2, Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45, Math.PI / 2 + 0.45, -Math.PI / 2 - 0.45, Math.PI / 2 - 0.95, -Math.PI / 2 + 0.95, Math.PI / 2 + 0.95, -Math.PI / 2 - 0.95]
      // over the shoulder: the lens, he and the other one are on one line, also when one of them is high up
      const tilt = k === 'over' ? clamp(-Math.asin(clamp((b.y - a.y) / Math.max(0.1, sep), -1, 1)), -0.35, 0.9) : 0
      for (const t of turns) for (const e of high ? HIGH : K.el) {
        const az = line + t, el = e + tilt
        let far = this.need(k, a, b, az, near)
        this.place(M, az, el, far, p)
        LEAVES.at = M
        const dir = _d.copy(p).sub(M).divideScalar(far), free = Math.min(hard(M, dir, far + 0.6), clear(M, dir, far + 0.6)) - 0.6
        let s = base - (high ? (k === 'wide' ? -0.9 : 0.4) : 0)
        if (free < far) {
          // a wall behind the lens: a little nearer is fine, much nearer is another picture
          if (free < far * 0.72) {
            LEAVES.at = null
            continue
          }
          s -= (1 - free / far) * 2.5
          far = free
          this.place(M, az, el, far, p)
        }
        LEAVES.at = null
        const g = floor(p.x, p.z)
        // over the grass, but for the pictures that want the floor
        const over = k === 'low' || k === 'epic' ? 0.45 : 0.85
        if (p.y < g + over) {
          if (g - p.y > 2.2) continue
          p.y = g + over
          s -= 0.1
        }
        // a quick look first: is the one who counts to see at all?
        const who = lead === 2 ? b : a, to = q.copy(who).sub(p), l = to.length()
        LEAVES.at = who
        if (clear(p, to.divideScalar(l), l) < l - 0.5) s -= 3
        LEAVES.at = null
        if (!first) {
          // clearly another view, on the same side of the line
          const c = clamp(q.copy(p).sub(M).normalize().dot(was) / wasL, -1, 1), turn = Math.acos(c), zoom = Math.abs(Math.log(far / wasL))
          if (turn < 0.5 && zoom < 0.45) s -= 1.4
          if (k !== 'over' && this.last !== 'over' && Math.sign(Math.sin(t)) !== this.side) s -= 0.45
        }
        list.push({ k, t, far, s, p: p.clone(), m: M.clone(), az })
      }
    }
    // the best ones get a real look
    list.sort((x, y) => y.s - x.s)
    const some: typeof list = []
    for (const c of list) if (some.length < 12 && some.filter(q => q.k === c.k).length < 4) some.push(c)
    {
      for (const { k, t, far, s: s0, p, m: M, az } of some) {
        const K = KINDS[k]
        let s = s0
        const va = this.sees(p, a, clear), vb = near > 0 ? va : this.sees(p, b, clear)
        const main = lead === 2 ? vb : va, other = lead === 2 ? va : vb
        if (main < 0.5) s -= 6
        s += main * 1.6 + other * (sep > 26 ? 0.4 : 1.3)
        s += 0.6 * this.sees(p, fa, clear) + (near > 0 ? 0 : 0.5 * this.sees(p, fb, clear))
        // big things right before the lens
        const f = _f.copy(M).sub(p).normalize(), r = _r.crossVectors(f, UP).normalize(), u = _u.crossVectors(r, f), tv = Math.tan((K.fov * Math.PI) / 360), th = tv * this.aspect
        for (const [x, y] of RAYS) {
          const o = clear(p, q.copy(f).addScaledVector(r, x * th).addScaledVector(u, y * tv).normalize(), far)
          if (o < far * 0.6) s -= o < 1.6 ? 1.3 : 0.55
        }
        if (s <= best) continue
        best = s
        this.kind = k
        this.az = az
        this.el = Math.asin(clamp((p.y - M.y) / Math.max(0.1, far), -0.9, 0.95))
        this.far = far
        this.side = k === 'over' ? this.side : Math.sign(Math.sin(t)) || 1
      }
    }
    }
    if (best < -1e8) {
      // nothing fits: straight above the shoulder of the first
      this.kind = near > 0 ? 'one' : 'mid'
      this.az = line + Math.PI / 2
      this.el = 0.6
      this.far = 7
    }
    const K = KINDS[this.kind]
    this.far0 = this.far
    this.last = this.kind
    this.dur = mix(K.dur[0], K.dur[1], this.rnd())
    this.spin = this.rnd() < 0.5 ? -1 : 1
    this.t = 0
    this.hidden = this.out = 0
    this.vis = true
    this.probe = 0
    this.fov = K.fov
    this.cut = true
    this.on = true
    if (this.kind === 'wide' || this.kind === 'epic') this.sinceWide = 0
    this.middle(this.kind, a, b, lead, M)
    this.anchor.set(M)
    this.eye.set(M)
    this.wasFlat = line
  }

  /**
   * a, b: chests of the two. lead: 0 = both, 1 = a is thrown, 2 = b is thrown. near: > 0: a picture of a alone from this distance.
   * dt: real seconds.
   */
  update(a: THREE.Vector3, b: THREE.Vector3, lead: 0 | 1 | 2, dt: number, clear: Clear, hard: Clear, floor: Floor, near = 0): void {
    this.cut = false
    this.clock += dt
    this.t += dt
    this.sinceWide += dt
    // how fast they are, without the steps of the fight
    if (this.known && dt > 1e-5) for (const [p, l, v] of [[a, this.la, this.va], [b, this.lb, this.vb]] as const) {
      const d = _a.copy(p).sub(l)
      if (d.length() > 4) v.set(0, 0, 0) // somewhere else at once
      else v.addScaledVector(d.divideScalar(dt).clampLength(0, 32).sub(v), 1 - Math.exp(-dt / 0.12))
    }
    this.known = true
    this.la.copy(a)
    this.lb.copy(b)
    const alone = near > 0
    if (!this.on || alone !== (this.kind === 'one')) this.choose(a, b, lead, clear, hard, floor, near)
    const K = KINDS[this.kind]
    this.lead += ((lead !== 0 ? 1 : 0) - this.lead) * (1 - Math.exp(-dt / 0.25))
    // --- the lens goes with them: its place slowly, its eye quickly
    const M = this.middle(this.kind, a, b, lead, this.m), solo = alone || this.kind === 'over' || a.distanceTo(b) > ALONE, sv = solo ? _s.copy(lead === 2 && !alone && this.kind !== 'over' ? this.vb : this.va) : _s.copy(this.va).add(this.vb).multiplyScalar(0.5)
    // the picture belongs to somebody far away now: a cut, not a journey
    if (!this.cut && M.distanceTo(this.anchor.p) > 13 + this.far * 0.5) this.choose(a, b, lead, clear, hard, floor, near)
    if (!this.cut) {
      const off = M.distanceTo(this.anchor.p) / Math.max(3, this.far)
      this.anchor.to(M, _b.copy(sv).multiplyScalar(0.94), 1.6 + 4 * clamp(off - 0.12, 0, 1) + 1.2 * this.lead + (solo ? 1 : 0), dt)
      this.eye.to(M, sv, 5 + 4 * this.lead, dt)
      const go = this.slow * this.slow
      this.az += this.spin * (K.turn + 0.42 * go) * dt
      const fit = this.need(this.kind, a, b, this.az, near), nearer = 1 - K.push * Math.min(1, this.t / this.dur) - 0.16 * go
      const goal = clamp(alone ? fit : Math.max(this.far0 * (this.kind === 'over' ? 0.9 : 1), fit), this.far0 * 0.7, this.far0 * 1.7) * nearer
      this.far += (goal - this.far) * (1 - Math.exp(-dt * (goal > this.far ? 2.2 : 1.1)))
      this.fov += (K.fov * (1 - 0.1 * go) - this.fov) * (1 - Math.exp(-dt * 3))
    }
    this.place(this.anchor.p, this.az, this.el, this.far, this.pos)
    const g = floor(this.pos.x, this.pos.z) + (this.kind === 'low' || this.kind === 'epic' ? 0.4 : 0.75)
    // over the edge of an island it sinks, it does not drop
    this.sill = this.cut ? g : Math.max(g, this.sill - 45 * dt)
    if (this.pos.y < this.sill) this.pos.y = this.cut ? this.sill : Math.max(this.pos.y, Math.min(this.sill, this.yes + 90 * dt))
    this.yes = this.pos.y
    this.look.copy(this.eye.p)
    // the horizon: with small figures the sky or the land gets most of the picture
    if (this.kind === 'wide') this.look.y += this.far * 0.03
    if (this.kind === 'epic') this.look.y += this.far * 0.2
    // --- is it still a good picture?
    this.probe -= dt
    if (this.probe <= 0) {
      this.probe = 0.07
      const main = lead === 2 && !alone ? b : a, o = lead === 2 && !alone ? a : b
      this.vis = this.sees(this.pos, main, clear) > 0.3 || (!alone && lead === 0 && this.sees(this.pos, o, clear) > 0.6)
    }
    this.hidden = this.vis ? Math.max(0, this.hidden - dt * 2) : this.hidden + dt
    const main = lead === 2 && !alone ? b : a
    const f = _f.copy(this.look).sub(this.pos).normalize(), to = _d.copy(main).sub(this.pos), l = to.length(), tall = BODY / (2 * Math.max(0.5, l) * Math.tan((this.fov * Math.PI) / 360))
    const inside = to.dot(f) / Math.max(0.1, l) > Math.cos(Math.atan(Math.tan((this.fov * Math.PI) / 360) * 1.25))
    const small = tall < (this.kind === 'wide' || this.kind === 'epic' ? 0.06 : 0.13)
    // they have turned around each other so far that one stands behind the other
    const line = Math.atan2(b.x - a.x, b.z - a.z), sep = Math.hypot(b.x - a.x, b.z - a.z)
    const covered = !alone && this.kind !== 'over' && sep > 2.5 && Math.abs(Math.sin(this.az - line)) < 0.28
    const lostOver = this.kind === 'over' && (Math.cos(this.az - line) > -0.62 || sep < 2.6)
    this.out = !inside || small || covered || lostOver ? this.out + dt : Math.max(0, this.out - dt * 2)
    if (this.cut) return
    const bad = this.hidden > 0.25 || this.out > (covered || lostOver ? 0.9 : 0.35)
    // in deep slow motion nobody cuts
    if ((bad && this.t > LEAST) || (!alone && this.t > this.dur && this.slow < 0.35 && lead === 0) || ((this.hidden > 0.5 || this.out > 0.5) && this.t > 0.7)) this.choose(a, b, lead, clear, hard, floor, near)
    if (this.cut) this.update2()
  }
  /** the first frame of the new picture */
  private update2(): void {
    this.place(this.anchor.p, this.az, this.el, this.far, this.pos)
    this.look.copy(this.eye.p)
    if (this.kind === 'wide') this.look.y += this.far * 0.03
    if (this.kind === 'epic') this.look.y += this.far * 0.2
  }
}
const UP = new THREE.Vector3(0, 1, 0)
/** where in the picture something large would stand in the way */
const HIGH = [0.62, 0.95, 1.2]
const RAYS: readonly [number, number][] = [[-0.6, 0], [0.6, 0], [0, -0.55], [-0.6, -0.6], [0.6, -0.6], [0, 0.5], [-0.65, 0.5], [0.65, 0.5]]
const _a = V(), _b = V(), _d = V(), _f = V(), _r = V(), _u = V(), _s = V(), _fa = V(), _fb = V()
void wrap
