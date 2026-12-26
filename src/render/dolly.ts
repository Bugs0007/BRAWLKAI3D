// The calm camera. It carries most of a film (watch mode, replays): one long picture without a cut that goes with the two fighters.
// It stands beside the line between them, far enough for both, and it is slow: small steps move the fighters in the picture, not the
// picture. When one of them is thrown away, it goes with him, because he shows what the blow did. When something stands between, it
// walks to a free place. The loud pictures of director.ts and cine.ts are for the few big moments. Render only.
import * as THREE from 'three/webgpu'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
const V = (): THREE.Vector3 => new THREE.Vector3()
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x)
/** the two may turn this far around each other before the camera walks after them, radians */
const FREE_TURN = 0.6
/** metres between the two from which the picture belongs to one of them */
const APART = 17
const FOV = 40
/** it looks a little down on them: over steps, walls and bushes */
const HIGH = 0.26

/** A value on a critically damped spring. */
class Soft {
  x = 0
  v = 0
  set(x: number): void {
    this.x = x
    this.v = 0
  }
  to(goal: number, w: number, top: number, dt: number): void {
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      this.v = clamp(this.v + (w * w * (goal - this.x) - 2 * w * this.v) * h, -top, top)
      this.x += this.v * h
    }
  }
}

export class Dolly {
  readonly pos = V()
  readonly look = V()
  fov = FOV
  /** how much it looks down on one fighter alone, radians */
  over = 0.14
  /** seconds in which the one who counts could not be seen, now */
  hidden = 0
  private on = false
  /** where it looks, and the point that its place belongs to: that one is heavy */
  private readonly f = [new Soft(), new Soft(), new Soft()]
  private readonly base = [new Soft(), new Soft(), new Soft()]
  /** share of the picture that belongs to a (0) or b (1) */
  private readonly share = new Soft()
  private readonly far = new Soft()
  private readonly az = new Soft()
  private readonly el = new Soft()
  private readonly pull = new Soft()
  private readonly lift = new Soft()
  private wasX = 0
  private wasZ = 0
  private moved = false
  private probe = 0
  private goalPull = 1
  /** the way around something that stands between: added to the angle, to the height; and until when */
  private dodge = 0
  private rise = 0
  private hold = 0
  private picked = false
  private short = 1
  private readonly d = V()
  private readonly m = V()

  /** The next picture starts where the lens is now (null: anywhere). */
  adopt(cam: THREE.Vector3 | null, picked = false): void {
    this.picked = picked
    this.on = false
    this.from = cam ? this.start.copy(cam) : null
  }
  private from: THREE.Vector3 | null = null
  private readonly start = V()

  /** a, b: chests of the two. lead: 0 = both, 1 = a is thrown, 2 = b is thrown. dt: real seconds. */
  update(a: THREE.Vector3, b: THREE.Vector3, lead: 0 | 1 | 2, dt: number, clear: Clear, hard: Clear, floor: (x: number, z: number) => number, near = 0, snug = 0): void {
    const flat = Math.hypot(b.x - a.x, b.z - a.z), sep = a.distanceTo(b)
    // whose picture is it? near together: both. Far apart: the one who flies, else the first
    const apart = clamp((sep - APART + 5) / 9, 0, 1)
    const s = lead === 2 ? 0.62 + 0.3 * apart : lead === 1 ? 0.38 - 0.3 * apart : 0.5 - 0.42 * apart
    // both in the picture: distance for the two. One of them: a middle distance
    const both = (5.7 + 0.7 * Math.min(sep, 22) + 0.2 * Math.abs(a.y - b.y)) * (1 - 0.17 * snug)
    // near: a picture of one of them, from this distance
    const far = near > 0 ? near : clamp(both * (1 - apart) + 11.5 * apart, lead !== 0 ? 12 : 5.8, 18)
    const line = Math.atan2(b.x - a.x, b.z - a.z)
    if (!this.on) {
      this.on = true
      this.share.set(s)
      const m = this.m.copy(a).lerp(b, s)
      this.f[0]!.set(m.x)
      this.f[1]!.set(m.y)
      this.f[2]!.set(m.z)
      this.base[0]!.set(m.x)
      this.base[1]!.set(m.y)
      this.base[2]!.set(m.z)
      this.goalPull = 1
      this.pull.set(1)
      this.lift.set(0)
      this.moved = false
      this.dodge = this.rise = this.hold = this.hidden = 0
      this.short = 1
      if (this.from && this.from.distanceTo(m) < 40) {
        const d = this.d.copy(this.from).sub(m), l = Math.max(1, d.length())
        this.az.set(Math.atan2(d.x, d.z))
        this.el.set(clamp(Math.asin(clamp(d.y / l, -1, 1)), 0.02, 1.1))
        this.far.set(clamp(l, 5, 24))
        if (this.picked) {
          // a place that was chosen because it is free: stay there for a while
          this.short = clamp(l / far, 0.45, 1)
          this.rise = Math.max(0, this.el.x - HIGH)
          this.hold = 3
        }
      } else {
        this.az.set(line + Math.PI / 2)
        this.el.set(HIGH)
        this.far.set(far)
      }
      this.probe = 0
    }
    // --- the point that it looks at. The fighters move in the picture first; the picture goes with them only when they leave its middle
    this.share.to(s, 1.8, 1, dt)
    const m = this.m.copy(a).lerp(b, this.share.x)
    this.after(this.f, m, (near > 0 ? 0.04 : 0.1) * this.far.x, 2.4, 7.5, 4.5, dt)
    // its place hardly moves in an exchange of blows, and walks after them when the fight goes elsewhere
    this.after(this.base, m, (near > 0 ? 0.12 : 0.3) * this.far.x, 0.9, 4.2, 11, dt)
    const L = this.look.set(this.f[0]!.x, this.f[1]!.x, this.f[2]!.x), B = _b.set(this.base[0]!.x, this.base[1]!.x, this.base[2]!.x)
    // --- its place: beside the line between them, on the side where it is
    if (flat > 2.2 && apart < 0.8) {
      const target = line + Math.PI / 2
      let e = wrap(target - this.az.x)
      if (e > Math.PI / 2) e -= Math.PI
      if (e < -Math.PI / 2) e += Math.PI
      e = Math.abs(e) < FREE_TURN ? 0 : e - Math.sign(e) * FREE_TURN
      this.want = this.az.x + e
    }
    this.hold -= dt
    if (this.hold <= 0) {
      // slowly back to the good height, not to the old side
      this.rise *= Math.exp(-dt / 2.5)
      this.short += (1 - this.short) * (1 - Math.exp(-dt / 2))
      this.dodge = 0
    }
    const busy = this.dodge !== 0
    this.az.to(busy ? this.dodgeAt : this.want ?? this.az.x, busy ? 2 : 0.8, busy ? 1.1 : 0.25, dt)
    this.el.to(clamp((near > 0 ? this.over : HIGH) + this.rise, 0.06, 1.15), 1.6, 0.6, dt)
    this.far.to(far * this.short, near > 0 || this.short < 0.95 ? 1.8 : 1, 7, dt)
    const ce = Math.cos(this.el.x), d = this.d.set(Math.sin(this.az.x) * ce, Math.sin(this.el.x), Math.cos(this.az.x) * ce)
    // from here on: the real way from the point that it looks at to the lens
    d.multiplyScalar(this.far.x).add(B).sub(L)
    const reach = Math.max(4, d.length())
    d.normalize()
    // --- walls
    this.probe -= dt
    if (this.probe <= 0) {
      this.probe = 0.08
      const R = reach, free = Math.max(1.8, hard(L, d, R + 0.5) - 0.5)
      this.goalPull = Math.min(1, free / R)
      const who = lead === 2 ? b : a, o = lead === 2 ? a : b
      const seen = this.sees(who, L, d, R * this.goalPull, clear) + (apart > 0.5 ? 0.5 : 0.5 * this.sees(o, L, d, R * this.goalPull, clear))
      const bad = seen < 1 || this.goalPull < 0.5
      this.hidden = bad ? this.hidden + 0.08 : Math.max(0, this.hidden - 0.2)
      if ((this.hidden > 0.3 || seen <= 0.5) && this.hidden > 0.14 && this.hold < 1.4) this.search(who, o, apart > 0.5, R, clear, hard, floor)
    }
    // a wall pulls the lens in quickly, but it starts and stops softly
    this.pull.to(this.goalPull, this.goalPull < this.pull.x ? 9 : 1.6, 6, dt)
    this.pos.copy(L).addScaledVector(d, reach * this.pull.x)
    // the ground under it, and a little nearer to them: the edge of an island comes with a warning
    const g = floor(this.pos.x, this.pos.z), in1 = floor(this.pos.x - d.x * 2.5, this.pos.z - d.z * 2.5), in2 = floor(this.pos.x - d.x * 5, this.pos.z - d.z * 5)
    const go = Math.min(30, 0.35 / Math.max(1e-3, dt)), ahead = this.moved ? floor(this.pos.x + (this.pos.x - this.wasX) * go, this.pos.z + (this.pos.z - this.wasZ) * go) : g
    const near2 = Math.max(g, ahead < this.pos.y + 7 ? ahead - 0.2 : -99, in1 < L.y ? in1 - 0.4 : -99, in2 < L.y ? in2 - 0.9 : -99), low = near2 + 0.9 - this.pos.y
    this.wasX = this.pos.x
    this.wasZ = this.pos.z
    this.moved = true
    this.lift.to(low > 0 && low < 10 ? low : 0, low > this.lift.x ? 8 : 2.5, 24, dt)
    this.pos.y += Math.max(0, this.lift.x)
    if (this.pos.y < g + 0.3 && this.pos.y > g - 9) this.pos.y = g + 0.3
    this.fov = FOV + 6 * (1 - this.pull.x)
  }
  /** Go after a point, but only with what is outside of a free radius. w: how eager, when it is near and when it is far away. */
  private after(p: Soft[], m: THREE.Vector3, free: number, w0: number, w1: number, wide: number, dt: number): void {
    const x = m.x - p[0]!.x, y = m.y - p[1]!.x, z = m.z - p[2]!.x, l = Math.hypot(x, y, z)
    const k = l > free ? 1 - free / l : 0, w = w0 + (w1 - w0) * clamp((l - free) / wide, 0, 1)
    p[0]!.to(p[0]!.x + x * k, w, 34, dt)
    p[1]!.to(p[1]!.x + y * k, w, 26, dt)
    p[2]!.to(p[2]!.x + z * k, w, 34, dt)
  }
  private want: number | null = null
  private dodgeAt = 0

  private sees(p: THREE.Vector3, L: THREE.Vector3, d: THREE.Vector3, R: number, clear: Clear): number {
    const x = _a.copy(L).addScaledVector(d, R).sub(p), l = x.length()
    return l < 0.6 || clear(p, x.divideScalar(l), l) >= l - 0.35 ? 1 : 0
  }

  /** Something stands between: the nearest free place, a little to the side or higher. */
  private search(who: THREE.Vector3, o: THREE.Vector3, one: boolean, R0: number, clear: Clear, hard: Clear, floor: (x: number, z: number) => number): void {
    let best = -1e9, az = this.az.x, up = this.rise, cut = 1
    for (const t of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, Math.PI])
      for (const [e, q] of WAYS) {
        const R = R0 * q
        const A = this.az.x + t, E = HIGH + e, ce = Math.cos(E)
        const d = _d.set(Math.sin(A) * ce, Math.sin(E), Math.cos(A) * ce)
        const free = Math.min(1, Math.max(0, hard(this.look, d, R + 0.5) - 0.5) / R)
        const low = floor(this.look.x + d.x * R, this.look.z + d.z * R) + 0.4 > this.look.y + d.y * R ? 1 : 0
        const v = 4 * this.sees(who, this.look, d, R * free, clear) + (one ? 0 : 2 * this.sees(o, this.look, d, R * free, clear)) + 3 * free - low - 0.75 * Math.abs(t) - 1.1 * e - 1.6 * (1 - q)
        if (v > best) {
          best = v
          az = A
          up = e
          cut = q
        }
      }
    this.dodgeAt = az
    this.dodge = 1
    this.rise = up
    this.short = clamp((cut * R0) / this.far.x, 0.45, 1)
    this.want = az
    this.hold = 2.2
    this.hidden = 0
  }
}
/** higher, nearer */
const WAYS: readonly [number, number][] = [[0, 1], [0.22, 1], [0.48, 1], [0.8, 1], [0, 0.6], [0.3, 0.6], [0.65, 0.6]]
const _a = V(), _b = V(), _d = V()
