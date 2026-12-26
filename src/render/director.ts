// The film director of the watch mode. It reads the fight and moves one camera like a film crew:
// most of the fight is one long calm picture that goes with the fighters (dolly.ts). Big moments get their own shot, always:
// a knock-out, a return, a transformation, super against super, two dragons. Other loud moments get one only now and then
// (BREATH), so the eye has time to take in what it saw.
// Render only: it never writes to the sim. It asks for slow motion with `time`.
import * as THREE from 'three/webgpu'
import { skyView } from './keycam'
import { FADE, LifePace } from './lifepace'
import { Recoil, type Hand } from './steady'
import { bodyScale } from '../sim/abilities/forms'
import type { SimEvent } from '../sim/events'
import { SKY } from '../sim/combat/crit'
import { ACT, type Fighter } from '../sim/fighter'
import { Dolly } from './dolly'
import { vantage } from './vantage'
import type { World } from '../sim/world'

export type ShotKind = 'calm' | 'intro' | 'side' | 'orbit' | 'shoulder' | 'low' | 'chase' | 'reveal' | 'crane' | 'ko' | 'winner' | 'duel' | 'rush' | 'sky' | 'track' | 'close' | 'catch' | 'fall' | 'return' | 'wide'
/** play: behind one fighter as if you play him. eyes: what he sees (both: pov.ts) */
export type CamMode = 'director' | 'orbit' | 'a' | 'b' | 'play' | 'eyes' | 'free'
type P3 = { x: number; y: number; z: number }
/** free length along a ray (dir is a unit vector), at most max */
type Clear = (o: THREE.Vector3, dir: THREE.Vector3, max: number) => number

type Shot = {
  kind: ShotKind
  /** the fighter that the shot is about, and the other one */
  a: number
  b: number
  t: number
  dur: number
  /** 0 = everyday shot, higher = big moment that weaker ones cannot cut */
  prio: number
  /** start direction from the focus to the camera (angle around y), turn per second, side of the fight line */
  az: number
  turn: number
  side: number
  elev: number
  fov: number
  /** chase: the way he flies, kept when he stops. catch: where the camera stands */
  hx?: number
  hy?: number
  hz?: number
  /** return: where he comes down */
  lx?: number
  ly?: number
  lz?: number
}

const V = (): THREE.Vector3 => new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const CHEST = 1.15
/** least time between two shots, seconds: the camera needs almost two to travel (glide.ts), and then the eye wants rest */
const MIN_CUT = 4.5
/** a big moment may come sooner */
const MIN_BIG = 3
/** seconds of calm after a loud shot, before the next one that is not a big moment */
const BREATH = 15
/** from here on a shot is a big moment: it always comes */
const BIG = 9
/** big moments of one fighter: the calm camera walks up to him */
const ONE: ReadonlySet<ShotKind> = new Set(['reveal', 'ko'])
/** metres between the two from which the picture stays with one of them: two dots far away are no picture */
const FAR = 18
const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const damp = (tau: number, dt: number): number => 1 - Math.exp(-dt / Math.max(1e-4, tau))

export class Director {
  mode: CamMode = 'director'
  /** play and eyes: which fighter */
  who = 0
  /** speed of the fight that the picture asks for: 1 normal, less = slow motion */
  time = 1
  shot: Shot = { kind: 'intro', a: 0, b: 1, t: 0, dur: 5, prio: 9, az: 0.6, turn: -0.28, side: 1, elev: 0.6, fov: 40 }
  /** cuts so far (tests and the lab) */
  cuts = 0
  /** centre of interest, for light, grass and culling */
  readonly focus = V()
  slowMo = true
  /** the long calm picture between the loud ones */
  private readonly dolly = new Dolly()
  /** clock at which the last loud shot, the last small slow motion and the last change of the pair were over */
  private loud = -6
  private lastSlow = -9
  private paired = -9
  /** big moments that wait for their turn: the shot, and until when it is still news */
  private readonly queue: { s: Partial<Shot> & { kind: ShotKind; a: number; prio: number; dur: number }; until: number }[] = []
  /** feet of the two fighters of the shot */
  readonly feet = [V(), V()]
  shakeK = 0.5

  private readonly pos = V()
  private readonly look = V()
  // the crew: camera and eye move like heavy things on springs, and they know how fast the goal moves
  private readonly posV = V()
  private readonly lookV = V()
  private readonly wantV = V()
  private readonly focusV = V()
  private readonly lastWant = V()
  private readonly lastFocus = V()
  /** steady points on the two fighters: no steps, no shivers of a hit stop */
  private readonly trk = [{ id: -1, p: V(), v: V() }, { id: -1, p: V(), v: V() }]
  private tremor = 0
  private dtNow = 0
  private groundAt: (x: number, z: number) => number = () => 0
  private fov = 40
  /** a heavy hit pulls the lens in for a moment, 0..1 */
  private kick = 0
  protected readonly recoil = new Recoil()
  /** knocked out, and back: when, and how slow (lifepace.ts) */
  protected readonly life = new LifePace()
  /** 0..1: they trade blows now. The calm camera leans in, slowly */
  protected snug = 0
  private lastTap = -9
  private roll = 0
  private pull = 1
  private blocked = 0
  private probeT = 0
  private slowT = 0
  private slowTo = 1
  private trauma = 0
  protected clock = 0
  private sinceCut = 0
  private started = false
  private lineSide = 1
  private last: ShotKind = 'intro'
  private last2: ShotKind = 'intro'
  /** when each fighter did or took something the last time */
  private readonly heat: number[] = []
  private pending: Partial<Shot> & { kind: ShotKind; a: number; prio: number; dur: number } | null = null
  // free camera
  private readonly keys = new Set<string>()
  private freeYaw = 0
  private freePitch = 0

  private readonly pa = V()
  private readonly pb = V()
  private readonly dir = V()
  private readonly right = V()
  private readonly up = V()
  private readonly want = V()
  private readonly tmp = V()
  private readonly ray = V()
  private readonly foot = V()

  constructor(private readonly rnd: () => number = Math.random) {}

  // ---------------------------------------------------------------- what happens in the fight

  onEvents(events: readonly SimEvent[], w: World): void {
    this.weigh(events, w)
    this.life.onEvents(events, w)
    for (const e of events) {
      const src = e.src ?? -1
      const k = Math.max(0, 1 - this.pos.distanceTo(this.tmp.set(e.x, e.y, e.z)) / 40)
      switch (e.kind) {
        case 'hitfx':
          this.warm(e.f, 1)
          this.warm(src, 1.2)
          this.shake((0.1 + Math.min(0.35, e.a / 40)) * (0.4 + k))
          this.kick = Math.min(1, Math.max(this.kick, e.a > 42 ? 0.5 + e.a / 170 : e.a > 14 ? 0.3 : 0))
          if (e.a > 60) this.slow(0.14, 0.6)
          else if (e.a > 34) this.beat()
          break
        case 'transform':
          this.shake(0.6)
          this.slow(0.28, 0.8, true)
          break
        case 'sky':
          // to another island: the whole flight through the eyes of the one who is thrown. He sees the enemy come after him
          if (src >= 0 && this.mode === 'director' && (w.fighters[e.f]?.clone ?? 1) === 0 && !((this.shot.kind === 'ko' || this.shot.kind === 'return') && this.life.of(w, w.fighters[this.shot.a]!))) this.flight = { who: e.f, at: this.clock + 0.3, gone: false, down: 0 }
          break
        case 'crash':
          if (e.a > 1) {
            this.shake(0.9)
            this.slow(0.3, 0.35)
          }
          break
        case 'crit':
          // the fist, and then he flies backwards; or the one who strikes
          if (events.some(q => q.kind === 'sky')) this.kick = 1
          else if (this.rnd() < 0.55) this.peek(this.rnd() < 0.6 ? e.f : src, 4, 1)
          else {
            this.call({ kind: this.rnd() < 0.7 ? 'wide' : this.rnd() < 0.5 ? 'catch' : 'chase', a: e.f, b: src, prio: 7, dur: 4 })
            this.kick = 1
          }
          this.slow(0.16, 0.65)
          this.shake(0.7)
          break
        case 'smash':
          if (!events.some(q => q.kind === 'sky')) this.call({ kind: this.rnd() < 0.7 ? 'wide' : this.rnd() < 0.5 ? 'catch' : 'chase', a: e.f, b: src, prio: 7, dur: 4 })
          this.slow(0.16, 0.65)
          this.kick = 1
          this.shake(0.7)
          break
        case 'throw':
          if (e.a > 20 || this.rnd() < 0.5) {
            this.call({ kind: this.rnd() < 0.7 ? 'wide' : this.rnd() < 0.5 ? 'catch' : 'chase', a: e.f, b: src, prio: 5, dur: 4 })
            this.slow(0.26, 0.4)
          }
          this.shake(0.5)
          break
        case 'ko':
          // until his body is gone: the slow part comes later, from lifepace.ts
          this.call({ kind: 'ko', a: e.f, b: src, prio: 10, dur: w.winner >= 0 ? 6.2 : 4.9 })
          this.slow(0.15, w.winner >= 0 ? 1.5 : 0.9, true)
          this.shake(0.8)
          break
        case 'gather': {
          // he comes back: over the shoulder of his enemy up to the sky, and down with him. One picture, no cut
          let foe = -1, near = 1e9
          const f = w.fighters[e.f]!
          for (const o of w.fighters) if (o.team !== f.team && o.clone === 0 && o.act !== ACT.DEAD) {
            const d = Math.hypot(o.pos.x - f.mkx, o.pos.z - f.mkz)
            if (d < near) {
              near = d
              foe = o.id
            }
          }
          if (foe >= 0 && w.winner < 0) this.call({ kind: 'return', a: e.f, b: foe, prio: 10, dur: e.a / 60 + 3.1 })
          break
        }
        case 'victory':
          // e.f won. First the knock-out shot, then a long turn around him
          this.queue.length = 0
          this.call({ kind: 'winner', a: e.f, b: e.f, prio: 9, dur: 1e9 }, true)
          break
        case 'dragon':
          if (e.a === 3) this.call({ kind: 'duel', a: e.f, b: src, prio: 9, dur: 6 })
          if (e.a === 5) {
            this.slow(0.3, 0.3)
            this.shake(0.7 * k)
            this.kick = 1
          }
          // the last blow throws both fighters away: the calm camera goes with them
          if (e.a === 4 && this.shot.kind === 'duel') this.shot.dur = Math.min(this.shot.dur, this.shot.t + 1.2)
          if (e.a === 4) {
            this.spot.set(e.x, e.y, e.z)
            this.slow(0.14, 1.1, true)
            this.shake(1)
          }
          if (e.a === 0) this.slow(0.4, 0.6)
          if (e.a === 2) this.slow(0.25, 0.4)
          if (e.a === 0) this.call({ kind: 'crane', a: e.f, prio: 6, dur: 4.5 })
          if (e.a === 1) this.warm(e.f, 1.5)
          this.shake((e.a === 1 ? 0.3 : 0.5) * k)
          break
        case 'clash':
          // two attacks stand against each other: both fighters and the ball between them
          if (e.a === 1 || e.a === 2) {
            this.call({ kind: 'side', a: e.f, b: src, prio: e.a === 2 ? 9 : 6, dur: e.a === 2 ? 4.5 : 3 })
            this.slow(0.35, 0.4, e.a === 2)
          } else if (e.a > 2) this.slow(e.a === 4 ? 0.15 : 0.26, e.a === 4 ? 1 : 0.5, e.a === 4)
          break
        case 'grab':
          if (e.a === 1) {
            this.warm(e.f, 1.4)
            this.slow(0.4, 0.25)
          }
          break
        case 'mix':
          if (e.a === 1) this.call({ kind: 'side', a: e.f, b: src, prio: 5, dur: 4 })
          if (e.a < 12) this.shake((e.a === 2 ? 0.8 : 0.35) * k)
          break
        case 'follow':
          this.call({ kind: 'side', a: src >= 0 ? src : e.f, b: e.f, prio: 3, dur: 4.5 })
          break
        case 'through':
          // through a house: from far enough away that you see the house, the hole and him
          if (this.shot.kind !== 'wide' && this.shot.prio < 9) this.call({ kind: 'wide', a: e.f, b: src >= 0 ? src : w.fighters[e.f]?.lastHitBy ?? e.f, prio: 8, dur: 4 })
          this.kick = 1
          this.slow(0.18, 0.4)
          this.shake(0.85 * k)
          break
        case 'slip':
          this.peek(e.f, 4, 0.35)
          this.slow(0.25, 0.4)
          this.call({ kind: 'side', a: e.f, b: w.fighters[e.f]?.lastHitBy ?? src, prio: 4, dur: 4 })
          break
        case 'warded':
          if (e.a === 4) this.slow(0.2, 0.5)
          break
        case 'castgo':
          this.peek(e.f, 4.2, e.a === 2 ? 0.6 : 0.25)
          break
        case 'pad':
          this.peek(e.f, 5, 0.55, 0.3)
          break
        case 'pound':
          if (e.a > 3.8) this.slow(0.2, 0.3)
          this.kick = 1
          this.shake(0.9 * k)
          break
        case 'splat':
        case 'groundbounce':
          this.kick = Math.min(1, this.kick + 0.5)
          this.shake(0.55 * k)
          break
        case 'solid':
          this.shake(0.5 * k)
          break
        case 'demolish':
          this.shake(0.7 * k)
          if (k > 0.25 && this.clock - this.lastFall > 7) {
            this.lastFall = this.clock
            this.house.set(e.x, e.y, e.z)
            this.slow(0.35, 0.6)
            this.call({ kind: 'fall', a: this.shot.a, b: this.shot.b, prio: 5, dur: 4 })
          }
          break
        case 'collapse':
        case 'blast':
        case 'breakout':
          if (e.kind === 'breakout') this.peek(e.f, 4, 0.35)
          this.shake(0.4 * k)
          break
      }
    }
  }

  /** Every blow has a direction, and the lens feels it. Light ones a tap, heavy ones a shove. */
  protected weigh(events: readonly SimEvent[], w: World): void {
    let far = 0
    const go = this.blow.set(0, 0, 0)
    for (const e of events) {
      const f = w.fighters[e.f], o = e.src !== undefined && e.src >= 0 ? w.fighters[e.src] : undefined
      let a = 0
      if (e.kind === 'hitfx') {
        this.snug = Math.min(1, this.snug + 0.16)
        // jabs do 20 to 36, heavy blows and enders 45 to 90
        a = e.a < 14 ? 0 : e.a < 42 ? 0.03 + (e.a - 14) * 0.0022 : Math.min(0.36, 0.18 + (e.a - 42) * 0.004)
        if (a < 0.12 && this.clock - this.lastTap < 0.3) a = 0
      } else if (e.kind === 'smash' || e.kind === 'crit') a = 0.4
      else if (e.kind === 'throw') a = 0.24
      else if (e.kind === 'through' || e.kind === 'splat' || e.kind === 'crash') a = 0.32
      else if (e.kind === 'pound') a = Math.min(0.42, 0.14 + e.a * 0.06)
      else if (e.kind === 'groundbounce') a = 0.2
      else if (e.kind === 'ko') a = 0.45
      if (a <= far || !f) continue
      const d = this.tmp2.set(f.vel.x, f.vel.y, f.vel.z)
      if (e.kind === 'pound' || e.kind === 'groundbounce') d.set(0, -1, 0)
      else if (o && (e.kind === 'hitfx' || d.lengthSq() < 4)) d.set(f.pos.x - o.pos.x, (f.pos.y - o.pos.y) * 0.8 + Math.max(-1, Math.min(1, f.vel.y * 0.08)), f.pos.z - o.pos.z)
      if (d.lengthSq() < 1e-4) d.set(0, -1, 0)
      far = a
      go.copy(d.normalize())
      this.lastTap = this.clock
    }
    // from far away the same push is smaller in the picture
    if (far > 0) this.recoil.add(go, far * Math.min(1.6, Math.max(0.7, this.pos.distanceTo(this.focus) / 9)))
  }
  private readonly blow = V()
  private readonly tmp2 = V()

  private warm(id: number, n: number): void {
    if (id >= 0) this.heat[id] = (this.heat[id] ?? 0) + n
  }

  /** a shake that comes from the picture, not from an event of the sim */
  bump(a: number, x: number, y: number, z: number): void {
    this.shake(a * Math.max(0, 1 - this.pos.distanceTo(this.tmp.set(x, y, z)) / 45))
  }

  /** A house reached the ground: slow and deep. */
  quake(size: number, x: number, y: number, z: number): void {
    const k = Math.max(0, 1 - this.pos.distanceTo(this.tmp.set(x, y, z)) / 60)
    this.tremor = Math.min(1, Math.max(this.tremor, (0.4 + 0.6 * size) * Math.min(1, k * 1.6)))
    this.shake(0.7 * size * k)
    this.kick = Math.max(this.kick, 0.6 * size * k)
  }
  private lastFall = -99
  private readonly house = V()

  private shake(a: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, a))
  }

  /** Slow motion: factor, real seconds. */
  private slow(to: number, sec: number, big = false): void {
    if (!this.slowMo) return
    // time that stops every second is no rhythm
    if (!big && this.slowT <= 0 && this.clock - this.lastSlow < 7) return
    this.lastSlow = this.clock
    this.slowTo = Math.min(to, this.slowT > 0 ? this.slowTo : 1)
    this.slowT = Math.max(this.slowT, sec)
  }

  /** A strong blow holds the time for a blink. It is a stress, not a slow motion. */
  private beat(): void {
    if (!this.slowMo || this.slowT > 0 || this.clock - this.lastBeat < 2) return
    this.lastBeat = this.clock
    this.slowTo = 0.3
    this.slowT = 0.085
  }
  private lastBeat = -9

  /** Ask for a shot of a big moment. later: wait until the running one is over. */
  private call(s: Partial<Shot> & { kind: ShotKind; a: number; prio: number; dur: number }, later = false): void {
    // only a big moment may break the calm at any time
    if (s.prio < BIG && (this.clock - this.loud < BREATH || this.shot.kind !== 'calm' || this.pending)) return
    if (!later && ((this.pending && this.pending.prio >= s.prio) || (this.shot.prio >= s.prio && this.shot.t < this.shot.dur && this.shot.kind !== s.kind) || (this.shot.kind === s.kind && this.shot.a !== s.a && this.shot.t < this.shot.dur))) {
      // two of them at the same time: one after the other
      if (s.prio >= BIG) this.queue.push({ s, until: this.clock + 3.5 })
      return
    }
    if (later) this.after = s
    else this.pending = s
  }

  private after: typeof this.pending = null
  /** a look through the eyes of a fighter between two shots: who, seconds so far, length */
  private look1: { who: number; t: number; dur: number } | null = null
  /** looks that are asked for: at this time (clock), of this fighter */
  private cues: { at: number; who: number; dur: number }[] = []
  private lastLook = -9
  /** first person comes `chance` of the time */
  private peek(who: number, dur: number, chance: number, wait = 0): void {
    if (this.mode === 'director' && this.clock - this.loud > BREATH && this.rnd() < chance * 0.6) this.cues.push({ at: this.clock + wait, who, dur })
  }
  /** what this shot shows if it is not a fighter: the place where two dragons fight */
  sight(w: World): THREE.Vector3 | null {
    return this.shot.kind === 'duel' && w.dragons.length > 1 ? this.spot : null
  }
  /** thrown to another island: his eyes, from the blow to the crash and a breath after it */
  private flight: { who: number; at: number; gone: boolean; down: number } | null = null
  /** The picture belongs to him now, whatever stands around him (keeper, other shots): the flight, and his way back out of the sky. */
  get held(): boolean {
    return (this.flight !== null && this.flight.gone && this.look1 !== null) || (this.shot.kind === 'return' && this.shot.t < 3 && !this.pov)
  }
  /** Is this frame seen through his eyes? Starts and ends the looks. */
  private looking(w: World, dt: number): boolean {
    const F = this.flight
    if (F) {
      const f = w.fighters[F.who]
      if (!f || f.act === ACT.DEAD || w.winner >= 0) this.flight = null
      else if (!F.gone) {
        if (this.clock < F.at) return false
        F.gone = true
        this.cues.length = 0
        this.pending = null
        // the picture before this one is over: what happens in the flight (a knock-out) comes next
        this.shot.t = this.shot.dur
        this.shot.prio = 0
        this.look1 = { who: F.who, t: 0, dur: 14 }
        this.who = F.who
        this.cuts++
      } else if (F.down === 0 && f.crit !== SKY) F.down = this.clock
      else if (F.down > 0 && this.clock > F.down + 0.9) this.flight = null
      if (this.flight) {
        this.pending = null
        if (this.look1) this.look1.t = 0
        return true
      }
      if (this.look1) this.look1.t = this.look1.dur
    }
    const can = (id: number): boolean => {
      const f = w.fighters[id]
      return !!f && f.act !== ACT.DEAD && f.clone === 0 && w.winner < 0
    }
    const l = this.look1
    if (l) {
      l.t += dt
      const big = this.pending !== null && this.pending.prio >= BIG && l.t > 1
      if (l.t < l.dur && can(l.who) && !big) return true
      this.look1 = null
      this.lastLook = this.loud = this.clock
      this.shot.t = this.shot.dur // the next picture is a new shot
      this.shot.prio = 0
      this.sinceCut = MIN_CUT + 1
      this.cues.length = 0
      return false
    }
    // a wish that is too old is forgotten
    this.cues = this.cues.filter(c => this.clock < c.at + 2.6)
    if (this.shot.prio >= 9 && this.shot.kind !== 'chase') return false
    const c = this.cues.find(q => this.clock >= q.at)
    if (!c || !can(c.who) || this.sinceCut < 2.6 || this.clock - this.lastLook < 4) return false
    this.cues.length = 0
    this.look1 = { who: c.who, t: 0, dur: c.dur }
    this.who = c.who
    this.pending = null
    this.cuts++
    return true
  }
  /** what stops the camera itself. Props that turn see-through do not. */
  protected hard: Clear = () => 1e9
  private through = false

  // ---------------------------------------------------------------- free camera

  key(code: string, down: boolean): void {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
  }

  drag(dx: number, dy: number): void {
    this.freeYaw -= dx * 0.0032
    this.freePitch = Math.max(-1.45, Math.min(1.45, this.freePitch - dy * 0.0032))
  }

  /** pov.ts makes the picture now: the viewer chose it, or the director looks through the eyes of a fighter */
  get pov(): boolean {
    return this.mode === 'play' || this.mode === 'eyes' || this.look1 !== null
  }
  get eyes(): boolean {
    return this.mode === 'eyes' || (this.mode === 'director' && this.look1 !== null)
  }

  /** The free camera and the next shot start where the picture is now. */
  adopt(cam: THREE.Camera): void {
    this.pos.copy(cam.position)
    cam.getWorldDirection(this.look).multiplyScalar(6).add(this.pos)
  }

  setMode(m: CamMode): void {
    if (m === 'play' || m === 'eyes') this.time = Math.max(this.time, 0.3)
    if (m === 'free' && this.mode !== 'free') {
      this.tmp.copy(this.look).sub(this.pos).normalize()
      this.freeYaw = Math.atan2(-this.tmp.x, -this.tmp.z)
      this.freePitch = Math.asin(Math.max(-1, Math.min(1, this.tmp.y)))
    }
    this.mode = m
    this.look1 = null
    this.cues.length = 0
    this.pending = null
    this.shot.t = this.shot.dur // take a new shot at once
    this.shot.prio = 0
  }

  // ---------------------------------------------------------------- every frame

  /** at: the drawn position of a fighter (feet). dt: real seconds. ground: height of the floor. */
  update(w: World, at: (i: number, out: THREE.Vector3) => THREE.Vector3, dt: number, cam: THREE.PerspectiveCamera, clear: Clear, ground: (x: number, z: number) => number, hard: Clear = clear): void {
    this.hard = hard
    this.through = hard !== clear
    this.clock += dt
    this.sinceCut += dt
    this.shot.t += dt
    for (let i = 0; i < this.heat.length; i++) this.heat[i] = (this.heat[i] ?? 0) * Math.exp(-dt / 3)
    this.slowT = Math.max(0, this.slowT - dt)
    // the moment of the fighter in the picture
    const own = this.slowMo && (this.shot.kind === 'ko' || this.shot.kind === 'return' || w.fighters.length < 3) ? Math.min(this.life.pace(w, w.fighters[this.shot.a]), this.shot.kind === 'calm' ? this.life.pace(w, w.fighters[this.shot.b]) : 1) : 1
    this.time += (Math.min(own, this.slowT > 0 ? this.slowTo : 1) - this.time) * damp(this.slowT > 0 ? 0.03 : own < 1 ? 0.06 : 0.16, dt)
    this.trauma = Math.max(0, this.trauma - dt * 2.4)
    this.recoil.update(dt)
    this.snug *= Math.exp(-dt / 2.6)
    this.kick *= Math.exp(-dt * 5.5)
    this.tremor = Math.max(0, this.tremor - dt * 0.8)
    this.dtNow = dt
    this.groundAt = ground
    if (this.mode === 'director') {
      this.wishes(w)
      this.looking(w, dt)
    }
    if (this.pov) {
      // pov.ts holds the camera. The time, the feet and the focus stay with the director
      const f = w.fighters[this.who] ?? w.fighters[0]!
      const o = w.fighters.find(q => q.team !== f.team && q.clone === 0) ?? f
      this.shot.a = f.id
      this.shot.b = o.id
      at(f.id, this.feet[0]!)
      at(o.id, this.feet[1]!)
      this.focus.copy(this.feet[0]!)
      this.focus.y += CHEST
      if (!this.look1) this.pending = this.after = null
      return
    }
    if (this.mode === 'free') this.fly(dt, ground)
    else this.direct(w, at, dt, cam.aspect, clear, ground)
    this.apply(cam)
  }

  /** An everyday shot ends, somebody dives or runs at his enemy: a good time for his eyes. */
  private wishes(w: World): void {
    if (this.look1 || this.cues.length > 0) return
    // a long calm time: one look through the eyes of one of them, when they are near each other
    if (this.shot.kind === 'calm' && this.clock - this.loud > 32) {
      const f = w.fighters[this.shot.a]!, o = w.fighters[this.shot.b]!, d = Math.hypot(f.pos.x - o.pos.x, f.pos.z - o.pos.z)
      if (d > 2.5 && d < 11 && f.grounded && o.grounded && f.state !== 'launched') this.cues.push({ at: this.clock, who: f.id, dur: 5 })
      return
    }
    for (const f of w.fighters) if (f.clone === 0 && f.state === 'pound' && f.st === 2 && f.hitstop <= 0) this.peek(f.id, 3.6, 0.35)
    const s = this.shot
    const over = s.t >= s.dur || ((this.blocked > (this.through ? 0.6 : 0.4) || this.lost) && this.sinceCut > 3.4)
    if (s.prio < 9 && over && !this.pending && !this.after) {
      const [a, b] = this.pair(w)
      const fa = w.fighters[a], fb = w.fighters[b]
      if (!fa || !fb) return
      const d = Math.hypot(fa.pos.x - fb.pos.x, fa.pos.z - fb.pos.z)
      if (d < 26) this.peek(this.rnd() < 0.5 ? a : b, 5 + 2 * this.rnd(), 0.3)
    }
  }

  private direct(w: World, at: (i: number, out: THREE.Vector3) => THREE.Vector3, dt: number, aspect: number, clear: Clear, ground: (x: number, z: number) => number): void {
    // who
    if (!w.fighters[this.shot.a] || !w.fighters[this.shot.b]) [this.shot.a, this.shot.b] = this.pair(w)
    if (this.mode === 'director') {
      for (const f of w.fighters) {
        if (f.clone > 0 || f.act !== ACT.CAST || f.castT > 3) continue
        if (f.cast === 9 && w.winner < 0 && !(this.shot.kind === 'reveal' && this.shot.a === f.id)) this.call({ kind: 'reveal', a: f.id, prio: 10, dur: 4.4 })
        else if (f.cast === 3) this.call({ kind: 'crane', a: f.id, prio: 6, dur: 5 })
      }
    }
    const s0 = this.shot
    const over = s0.t >= s0.dur
    let cut = !this.started
    if (this.mode === 'director') {
      while (this.queue.length > 0 && this.queue[0]!.until < this.clock && !(s0.prio >= BIG && !over)) this.queue.shift()
      if (!this.pending && this.queue.length > 0 && (over || s0.prio < BIG)) this.pending = this.queue.shift()!.s
      if (s0.kind !== 'calm') this.loud = this.clock
      if (this.pending && ONE.has(this.pending.kind)) {
        // a big moment of one fighter: the calm camera walks up to him. No cut
        const q = this.pending
        this.pending = null
        this.begin({ ...this.shot, kind: q.kind, a: q.a, b: q.b !== undefined && q.b >= 0 ? q.b : q.a, t: 0, dur: q.dur, prio: q.prio })
      } else if (this.pending && (this.pending.prio >= BIG || this.sinceCut > MIN_CUT || (this.pending.prio >= 7 && this.sinceCut > MIN_BIG) || this.pending.prio >= 10)) {
        this.take(w, at, aspect, clear, this.pending)
        this.pending = null
        cut = true
      } else if (over || (s0.kind !== 'calm' && (this.blocked > (this.through ? 0.6 : 0.4) || this.lost) && this.sinceCut > 2.4 && s0.prio < 9)) {
        if (this.after) {
          this.take(w, at, aspect, clear, this.after)
          this.after = null
        } else this.rest(w)
        cut = true
      }
    } else if (over || cut) {
      const [a, b] = this.pair(w)
      const id = this.mode === 'a' ? 0 : this.mode === 'b' ? (w.fighters.find(f => f.team !== w.fighters[0]!.team)?.id ?? 1) : a
      const kind: ShotKind = this.mode === 'orbit' ? 'orbit' : 'shoulder'
      this.take(w, at, aspect, clear, { kind, a: id, b: id === a ? b : a, prio: 0, dur: 1e9 })
      cut = true
    }
    if (this.shot.kind === 'calm' || (ONE.has(this.shot.kind) && this.mode === 'director')) {
      this.calm(w, at, dt, clear, ground, cut)
      return
    }
    const s = this.shot
    if (w.dragons.length > 1) {
      // the middle of the dragons that fight
      this.spot.set(0, 0, 0)
      for (const d of w.dragons) this.spot.add(this.tmp.set(d.x, d.y, d.z))
      this.spot.divideScalar(w.dragons.length)
    }
    const fa = w.fighters[s.a]!, fb = w.fighters[s.b] ?? fa
    at(fa.id, this.feet[0]!)
    at(fb.id, this.feet[1]!)
    if (!cut && (this.was[0]!.distanceTo(this.feet[0]!) > 5 || this.was[1]!.distanceTo(this.feet[1]!) > 5)) this.lost = true
    this.was[0]!.copy(this.feet[0]!)
    this.was[1]!.copy(this.feet[1]!)
    this.follow(this.trk[0]!, fa, this.feet[0]!, cut, dt)
    this.follow(this.trk[1]!, fb, this.feet[1]!, cut, dt)
    this.place(s, fa, fb, (i, out) => out.copy(i === fa.id ? this.trk[0]!.p : this.trk[1]!.p), aspect)

    // the wall between: pull the camera in, and count how long the view is bad
    const reach = this.want.distanceTo(this.focus)
    this.ray.copy(this.want).sub(this.focus).divideScalar(Math.max(reach, 1e-3))
    this.probeT -= dt
    if (cut || this.probeT <= 0) {
      this.probeT = 0.05
      const free = this.hard(this.focus, this.ray, reach + 0.4) - 0.4
      const goal = Math.max(Math.min(1, 1.6 / Math.max(reach, 1.6)), Math.min(1, free / Math.max(reach, 1e-3)))
      if (cut) this.pull = goal
      this.goal = goal
      this.smoke = this.fireBetween(w, this.want)
      const seen = this.sees(this.want, this.pa, clear) + (s.a === s.b ? 1 : this.sees(this.want, this.pb, clear))
      this.bad = goal < 0.5 || seen < (s.kind === 'chase' || s.kind === 'catch' || s.kind === 'reveal' || s.kind === 'ko' || s.kind === 'return' || s.kind === 'wide' ? 1 : s.kind === 'duel' || s.kind === 'fall' ? 0 : 2)
    }
    this.blocked = cut ? 0 : this.bad ? this.blocked + dt : Math.max(0, this.blocked - dt * 2)
    this.pull += (this.goal - this.pull) * damp(this.goal < this.pull ? 0.07 : 0.5, dt)
    this.want.copy(this.focus).addScaledVector(this.ray, reach * this.pull)
    const high = this.smoke && s.kind !== 'chase' ? 2.3 : 0
    this.lift = cut ? high : this.lift + (high - this.lift) * damp(high > this.lift ? 0.35 : 1.6, dt)
    this.want.y += this.lift
    const floor = ground(this.want.x, this.want.z) + (s.kind === 'low' || s.kind === 'reveal' ? 0.3 : 0.6)
    if (this.want.y < floor) this.want.y = floor

    if (cut) {
      this.pos.copy(this.want)
      this.look.copy(this.focus)
      this.posV.set(0, 0, 0)
      this.lookV.set(0, 0, 0)
      this.wantV.set(0, 0, 0)
      this.focusV.set(0, 0, 0)
      this.fov = s.fov
      this.sinceCut = 0
      this.started = true
      this.lost = false
      this.aside = 0
    } else {
      const quick = (f: Fighter): boolean => f.state === 'launched' && Math.hypot(f.vel.x, f.vel.z) > 11
      const fast = s.kind === 'return' || s.kind === 'chase' || s.kind === 'catch' || s.kind === 'ko' || quick(fa) || quick(fb)
      const far = this.pos.distanceTo(this.want)
      // how fast the goal moves: the camera goes with it instead of running behind it
      if (dt > 1e-5) {
        this.goalV(this.wantV, this.want, this.lastWant, dt, 46)
        this.goalV(this.focusV, this.focus, this.lastFocus, dt, 40)
      }
      const w = s.kind === 'catch' ? 9 : fast ? 12.5 : s.kind === 'track' ? 9.5 : s.kind === 'rush' ? 10.5 : 7
      this.spring(this.pos, this.posV, this.want, this.wantV, w, 0.9, dt)
      this.spring(this.look, this.lookV, this.focus, this.focusV, fast ? 17 : 11.5, 1, dt)
      if (s.kind !== 'duel' && s.kind !== 'intro') this.keepIn(this.trk[0]!.p, aspect, s.kind === 'fall' ? 0.8 : s.kind === 'chase' || s.kind === 'catch' || s.kind === 'ko' ? 0.55 : s.kind === 'return' ? 0.86 : s.kind === 'wide' ? 0.6 : 0.74, dt)
      // over the shoulder both must stay in front of the camera: if he falls behind, take a new shot
      if (s.kind === 'shoulder' && this.mode === 'director') {
        const bx = this.pa.x - this.pos.x, bz = this.pa.z - this.pos.z
        const lx = this.look.x - this.pos.x, lz = this.look.z - this.pos.z
        if (bx * lx + bz * lz < 0.78 * Math.hypot(bx, bz) * Math.hypot(lx, lz)) this.aside += dt
        else this.aside = 0
        if (this.aside > 0.35) this.lost = true
      }
      if (far > 16 && s.kind !== 'wide' && s.kind !== 'intro' && s.kind !== 'fall') this.lost = true
      this.fov += (this.lens(s) - this.fov) * damp(0.2, dt)
      const g = ground(this.pos.x, this.pos.z) + 0.25
      if (g - this.pos.y > 1) {
        // he came under the edge of an island: a cut, not a jump
        this.cuts++
        this.sinceCut = 0
        this.pos.copy(this.want)
        this.look.copy(this.focus)
        this.posV.set(0, 0, 0)
        this.lookV.set(0, 0, 0)
      } else if (this.pos.y < g) {
        this.pos.y = g
        this.posV.y = Math.max(0, this.posV.y)
      }
    }
    this.lastWant.copy(this.want)
    this.lastFocus.copy(this.focus)
    const lean = s.kind === 'chase' ? 0.13 * s.side : s.kind === 'low' ? 0.07 * s.side : s.kind === 'crane' ? -0.05 * s.side : s.kind === 'track' ? 0.09 * s.side : s.kind === 'sky' ? 0.16 * s.side * Math.sin(s.t * 0.8) : s.kind === 'close' ? -0.06 * s.side : 0
    this.roll = cut ? lean * 0.4 : this.roll + (lean * 0.4 - this.roll) * damp(0.3, dt)
  }

  /** Back to the long calm picture. It begins where the lens is now, so nothing jumps. */
  private rest(w: World): void {
    const [a, b] = this.pair(w)
    this.paired = this.clock
    this.begin({ kind: 'calm', a, b, t: 0, dur: 1e9, prio: 0, az: 0, turn: 0, side: 1, elev: 0.16, fov: 40 })
  }

  /** The next picture may begin anywhere. */
  protected anew(): void {
    this.started = false
    this.shot.kind = 'intro'
  }
  /** the lens is here now (another crew holds it) */
  protected stands(p: THREE.Vector3): void {
    this.pos.copy(p)
    this.started = true
  }

  /** The next picture is made by the calm camera. After another shot it starts from where the lens is. */
  protected begin(s: Shot): void {
    if (this.shot.kind !== 'calm' && !ONE.has(this.shot.kind)) {
      this.dolly.adopt(this.started ? this.pos : null)
      this.cuts++
    }
    this.last2 = this.last
    this.last = s.kind
    this.shot = s
  }

  /** this frame is a cut of the calm camera: do not travel to it */
  snap = false
  private gone = 0
  private rush = 0
  /** who is thrown now: the picture goes with him. It stays with him for a moment after he stops */
  private lead: 0 | 1 | 2 = 0
  private leadT = 0

  /** The knock-out: first the way he flies, then near to him while his body goes. */
  /** who had his near picture in this knock-out */
  private closeUp = -1
  private koFar(w: World, f: Fighter): number {
    const l = this.life.of(w, f)
    return !l || l.kind !== 'fade' ? 6.4 : mix(8.2, 4.7, ease((l.t - 26) / (l.last ? 80 : 34)))
  }

  protected calm(w: World, at: (i: number, out: THREE.Vector3) => THREE.Vector3, dt: number, clear: Clear, ground: (x: number, z: number) => number, cut: boolean): void {
    const s = this.shot
    const there = (f: Fighter | undefined): boolean => !!f && f.act !== ACT.DEAD
    const one = s.kind !== 'calm'
    // the pair: in a fight of teams the camera does not jump from one to the other
    if (one) this.paired = this.clock
    else if (!there(w.fighters[s.a]) || !there(w.fighters[s.b]) || this.clock - this.paired > 9) {
      const [a, b] = this.pair(w)
      this.paired = this.clock
      const same = (a === s.a && b === s.b) || (a === s.b && b === s.a)
      if (!same) {
        s.a = a
        s.b = b
      }
    }
    let fa = w.fighters[s.a]!, fb = w.fighters[s.b] ?? fa
    if (!one) {
      if (!there(fa) && there(fb)) fa = fb
      if (!there(fb)) fb = fa
    }
    at(fa.id, this.feet[0]!)
    at(fb.id, this.feet[1]!)
    const quick = (f: Fighter): boolean => f.state === 'launched' && Math.hypot(f.vel.x, f.vel.z) > 8
    const now = quick(fa) ? 1 : quick(fb) ? 2 : 0
    this.leadT -= dt
    if (now !== 0) {
      this.lead = now
      this.leadT = 1.4
    } else if (this.leadT <= 0) this.lead = 0
    const a = this.pa.copy(this.feet[0]!), b = this.pb.copy(this.feet[1]!)
    a.y += CHEST * bodyScale(fa)
    b.y += CHEST * bodyScale(fb)
    // he flies: the camera knows where to
    if (now !== 0) {
      const f = now === 1 ? fa : fb, k = f.hitstop > 0 ? 0 : 0.22 * this.time
      ;(now === 1 ? a : b).add(this.tmp.set(f.vel.x * k, 0, f.vel.z * k))
    }
    // he fell off the world: there is no body to look at, so the picture goes back to the other one soon
    if (s.kind === 'ko' && fa.act === ACT.DEAD && fa.corpse === 0) s.dur = Math.min(s.dur, s.t + (fa.born === 0 ? 0.5 : 0.02))
    // he lies in the grass: from higher up
    this.dolly.over = s.kind === 'ko' ? 0.36 : 0.14
    if (one) this.dolly.update(a, a, 0, dt, clear, this.hard, ground, (s.kind === 'ko' ? this.koFar(w, fa) : mix(5.6, 7, ease(s.t / s.dur))) * bodyScale(fa) * (1 + 0.9 * this.rush))
    // one of them holds the other: nearer, so that one sees the hands
    else if (fa.hold > 0 || fb.hold > 0) this.dolly.update(a, b, 0, dt, clear, this.hard, ground, 7)
    else this.dolly.update(a, b, this.lead, dt, clear, this.hard, ground, 0, this.lead === 0 ? this.snug : 0)
    // he flies away in his own picture: a step back
    this.rush += (Math.min(1, now === 1 ? Math.hypot(fa.vel.x, fa.vel.z) / 26 : 0) - this.rush) * damp(now === 1 ? 0.25 : 1.2, dt)
    // nobody to see for most of a second: one clean cut to a free place, and from there it goes on
    this.snap = false
    const shows = (p: THREE.Vector3): boolean => {
      const D = this.dolly, x = this.tmp.copy(p).sub(D.pos), l = x.length()
      if (l > 34 || x.dot(this.dir.copy(D.look).sub(D.pos).normalize()) < l * 0.8) return false
      return clear(p, x.divideScalar(-l), l) >= l - 0.6
    }
    this.gone = shows(this.pa) || (!one && shows(this.pb)) ? 0 : this.gone + dt
    if (one && s.t < 0.1 && this.dolly.look.distanceTo(this.pa) > 8) this.gone = 9 // he is somewhere else: go there at once
    // his body begins to go, and the lens is still behind him on his way: one cut to a place near him. The slow part belongs to him
    const f8 = s.kind === 'ko' && this.closeUp !== fa.id ? this.life.of(w, fa) : null
    const close = f8 !== null && f8.kind === 'fade' && f8.t > (f8.last ? 84 : FADE.from - 8)
    if (close) {
      this.closeUp = fa.id
      if (this.dolly.pos.distanceTo(this.feet[0]!) > 7.4 * bodyScale(fa)) this.gone = 9
    }
    if (s.kind !== 'ko') this.closeUp = -1
    const near = close ? 4.9 * bodyScale(fa) : 7
    if (this.gone > (one ? 0.3 : 0.6)) {
      // the next try only after a while, so that two cuts never follow each other fast
      this.gone = one ? -0.2 : -0.3
      const pts = [a.clone()]
      if (!one && a.distanceTo(b) < 20) pts.push(b.clone())
      // the first distance from which one of them is really to see
      for (const q of [1, 0.6, 1.5, 0.35]) {
        this.dolly.adopt(vantage(q < 1 ? pts.slice(0, 1) : pts, (one ? near : 11) * q, this.pos, null, clear, ground).at, true)
        this.dolly.update(a, one ? a : b, this.lead, dt, clear, this.hard, ground, one ? near : 0)
        if (shows(this.pa) || (!one && shows(this.pb))) break
      }
      this.cuts++
      this.snap = true
    }
    this.pos.copy(this.dolly.pos)
    this.look.copy(this.dolly.look)
    this.focus.copy(this.look)
    this.fov = this.dolly.fov
    this.roll *= Math.exp(-dt * 3)
    this.posV.set(0, 0, 0)
    this.lookV.set(0, 0, 0)
    this.was[0]!.copy(this.feet[0]!)
    this.was[1]!.copy(this.feet[1]!)
    this.lastWant.copy(this.pos)
    this.lastFocus.copy(this.look)
    this.blocked = 0
    this.lost = false
    if (cut) {
      this.sinceCut = 0
      this.started = true
    }
  }

  /** nobody has to hurry: the calm camera finds its own way around a wall */
  get patient(): boolean {
    return this.mode === 'director' && !this.pov && (this.shot.kind === 'calm' || ONE.has(this.shot.kind))
  }

  /** the one that must stay in the frame: the one who is thrown, or nobody special (the middle) */
  middle(out: THREE.Vector3): THREE.Vector3 | null {
    if (this.mode !== 'director' || this.pov || (this.shot.kind !== 'calm' && this.shot.kind !== 'return')) return null
    if (this.shot.kind === 'return') return out.copy(this.focus)
    if (ONE.has(this.shot.kind) || this.lead === 1) return out.copy(this.pa)
    if (this.lead === 2) return out.copy(this.pb)
    // both: the one that is nearer to the middle must stay, then the other one has room to run
    return out.copy(this.pa.distanceToSquared(this.look) <= this.pb.distanceToSquared(this.look) ? this.pa : this.pb)
  }

  /** A steady point on a fighter. It has his speed, so it does not hang behind a flight of 30 m/s. */
  private follow(t: { id: number; p: THREE.Vector3; v: THREE.Vector3 }, f: Fighter, at: THREE.Vector3, cut: boolean, dt: number): void {
    const stop = f.hitstop > 0 ? 0 : 1
    if (t.id !== f.id || cut || t.p.distanceToSquared(at) > 16) {
      t.id = f.id
      t.p.copy(at)
      t.v.set(f.vel.x * stop, f.vel.y * stop, f.vel.z * stop)
      return
    }
    this.tmp.set(f.vel.x * stop, f.grounded ? 0 : f.vel.y * stop * 0.7, f.vel.z * stop).multiplyScalar(this.time)
    this.spring(t.p, t.v, at, this.tmp, 15, 1, dt)
  }

  /** Critically damped spring to a moving goal. */
  private spring(p: THREE.Vector3, v: THREE.Vector3, goal: THREE.Vector3, gv: THREE.Vector3, w: number, feed: number, dt: number): void {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      v.x += (w * w * (goal.x - p.x) + 2 * w * (gv.x * feed - v.x)) * h
      v.y += (w * w * (goal.y - p.y) + 2 * w * (gv.y * feed - v.y)) * h
      v.z += (w * w * (goal.z - p.z) + 2 * w * (gv.z * feed - v.z)) * h
      // no crew is faster than this: a faster picture is only a smear
      const l = v.length()
      if (l > 48) v.multiplyScalar(48 / l)
      p.addScaledVector(v, h)
    }
  }

  private goalV(v: THREE.Vector3, now: THREE.Vector3, last: THREE.Vector3, dt: number, max: number): void {
    this.tmp.copy(now).sub(last).divideScalar(dt)
    const l = this.tmp.length()
    if (l > max) this.tmp.multiplyScalar(max / l)
    v.lerp(this.tmp, damp(0.07, dt))
  }

  /** The one the shot is about never leaves the inner part of the picture: the eye turns after him just enough. */
  private keepIn(p: THREE.Vector3, aspect: number, lim: number, dt: number): void {
    const f = this.dir.copy(this.look).sub(this.pos)
    const reach = f.length()
    if (reach < 0.3) return
    f.divideScalar(reach)
    this.right.crossVectors(f, UP).normalize()
    this.up.crossVectors(this.right, f)
    const d = this.ray.copy(p).sub(this.pos)
    d.y += CHEST
    const z = d.dot(f)
    if (z < 0.4) {
      this.lost = true
      return
    }
    const tv = Math.tan((this.fov * Math.PI) / 360), th = tv * aspect
    const x = d.dot(this.right) / z / th, y = d.dot(this.up) / z / tv
    const ex = x - Math.max(-lim, Math.min(lim, x)), ey = y - Math.max(-lim, Math.min(lim, y))
    if (ex === 0 && ey === 0) return
    const k = damp(0.05, dt) * reach
    this.look.addScaledVector(this.right, ex * th * k).addScaledVector(this.up, ey * tv * k)
  }

  private goal = 1
  /** where two dragons fight */
  private readonly spot = V()
  private bad = false
  /** a fighter jumped to another place (respawn, blink), or the camera cannot keep up: cut */
  private lost = false
  /** fire on the ground between the camera and the fight: go up and look over it, metres */
  private lift = 0
  private smoke = false
  private aside = 0
  private readonly was = [V(), V()]

  /** The two fighters that matter now: the hottest one, and his enemy nearest to him. */
  private pair(w: World): [number, number] {
    let a = -1, best = -1
    for (const f of w.fighters) {
      if (f.clone > 0 || f.act === ACT.DEAD) continue
      const h = (this.heat[f.id] ?? 0) + 0.01 / (1 + f.id)
      if (h > best) {
        best = h
        a = f.id
      }
    }
    if (a < 0) a = 0
    const fa = w.fighters[a]!
    let b = -1, near = Infinity
    for (const f of w.fighters) {
      if (f.team === fa.team || f.clone > 0) continue
      const d = Math.hypot(f.pos.x - fa.pos.x, f.pos.y - fa.pos.y, f.pos.z - fa.pos.z) + (f.act === ACT.DEAD ? 60 : 0)
      if (d < near) {
        near = d
        b = f.id
      }
    }
    return [a, b < 0 ? a : b]
  }

  private sees(from: THREE.Vector3, p: THREE.Vector3, clear: Clear): number {
    this.tmp.copy(from).sub(p)
    const l = this.tmp.length()
    if (l < 0.5) return 1
    this.tmp.divideScalar(l)
    return clear(p, this.tmp, l) >= l - 0.35 ? 1 : 0
  }

  /** Are flames in front of the lens? They stand about 2 m high. */
  private fireBetween(w: World, from: THREE.Vector3): boolean {
    const f = this.focus
    const dx = f.x - from.x, dz = f.z - from.z
    const l2 = dx * dx + dz * dz
    if (l2 < 0.5) return false
    let n = 0
    for (const q of w.living.fires) {
      const k = ((q.x - from.x) * dx + (q.z - from.z) * dz) / l2
      // flames right at the feet of the fighters belong to the picture
      if (k < -0.08 || k > 0.8) continue
      const c = Math.max(0, k)
      const ex = from.x + dx * c - q.x, ez = from.z + dz * c - q.z
      if (ex * ex + ez * ez > 2 || from.y + (f.y - from.y) * c > q.y + 2.4) continue
      if (++n > (k < 0.45 ? 0 : 1)) return true
    }
    return false
  }

  private lens(s: Shot): number {
    // a slow push in, or a pull out: the picture is never dead
    const k = ease(s.t / Math.max(1.5, Math.min(s.dur, 6)))
    switch (s.kind) {
      case 'reveal': return mix(s.fov + 10, s.fov - 6, k)
      case 'chase': return mix(s.fov - 8, s.fov + 8, k)
      // a long lens that opens while he comes nearer
      case 'catch': return Math.max(24, Math.min(62, (2 * Math.atan(2.5 / Math.max(1.5, this.pos.distanceTo(this.pa))) * 180) / Math.PI))
      case 'ko': return mix(s.fov + 6, s.fov - 4, k)
      case 'low': return mix(s.fov, s.fov - 5, k)
      case 'rush': return mix(s.fov + 14, s.fov - 6, k)
      case 'close': return mix(s.fov + 4, s.fov - 4, k)
      default: return mix(s.fov + 2, s.fov - 2, k)
    }
  }

  /** Start a shot. what = null: an everyday shot, the best of many tries. */
  private take(w: World, at: (i: number, out: THREE.Vector3) => THREE.Vector3, aspect: number, clear: Clear, what: typeof this.pending): void {
    this.cuts++
    const [ha, hb] = this.pair(w)
    const a = what?.a ?? ha
    let b = what?.b ?? (ha === a ? hb : ha)
    if (b < 0 || !w.fighters[b]) b = a
    const pa = at(a, V()), pb = at(b, V())
    const sep = pa.distanceTo(pb)
    const line = Math.atan2(pb.x - pa.x, pb.z - pa.z) // from a to b
    const base = (kind: ShotKind, az: number, side: number): Shot => {
      const r = this.rnd()
      const swing = (r < 0.5 ? -1 : 1) * (0.15 + 0.17 * this.rnd())
      const s: Shot = { kind, a, b, t: 0, dur: 7.5 + 3.5 * this.rnd(), prio: 0, az, turn: swing, side, elev: 0.16, fov: 42 }
      switch (kind) {
        case 'side': s.elev = 0.06 + 0.12 * this.rnd(); s.fov = 36 + 8 * this.rnd(); break
        case 'orbit': s.elev = 0.25 + 0.35 * this.rnd(); s.turn = (r < 0.5 ? -1 : 1) * (0.4 + 0.25 * this.rnd()); s.fov = 46; break
        case 'rush': s.elev = 0.1 + 0.2 * this.rnd(); s.fov = 44; s.dur = 5 + 1 * this.rnd(); s.turn *= 1.3; break
        case 'sky': s.elev = 1.12; s.fov = 48; s.dur = 5.2 + 0.8 * this.rnd(); s.turn = side * (0.3 + 0.2 * this.rnd()); break
        case 'track': s.fov = 54; s.dur = 6 + 1.5 * this.rnd(); break
        case 'close': s.elev = 0.02 + 0.08 * this.rnd(); s.fov = 40; s.dur = 5 + 1 * this.rnd(); s.turn = side * 0.3; break
        case 'shoulder': s.fov = 46; break
        case 'low': s.elev = -0.02; s.fov = 52; s.dur = 5.5 + 1.5 * this.rnd(); s.turn = side * 0.16; break
        case 'chase': s.fov = 58; break
        case 'catch': s.fov = 36; break
        case 'fall': s.elev = 0.05; s.fov = 56; s.turn = side * 0.12; break
        case 'reveal': s.elev = 0.02; s.fov = 44; s.turn = side * 0.2; break
        case 'crane': s.elev = 0.05; s.fov = 52; s.turn = side * 0.16; break
        case 'ko': s.elev = 0.16; s.fov = 42; s.turn = side * 0.16; break
        case 'duel': s.elev = 0.02; s.fov = 54; s.turn = side * 0.16; break
        case 'winner': s.elev = 0.02; s.fov = 40; s.turn = 0.22; break
        case 'wide': s.fov = 50; s.turn = 0; break
        case 'return': s.fov = 42; s.turn = 0; break
        case 'intro': break
      }
      return s
    }
    const tries: Shot[] = []
    const both = [this.lineSide, -this.lineSide]
    const kinds: ShotKind[] = what ? [what.kind] : ['side', 'orbit', 'low', 'rush', 'sky', 'track', ...(sep > 3.2 ? (['shoulder'] as ShotKind[]) : (['close'] as ShotKind[]))]
    for (const k of kinds)
      for (const side of both) {
        const q = line + side * (Math.PI / 2)
        const f = w.fighters[a]!
        switch (k) {
          case 'side': case 'rush': case 'close': for (const o of [0, 0.35, -0.35]) tries.push(base(k, q + o, side)); break
          case 'orbit': case 'crane': case 'intro': case 'sky': for (const o of [0, 0.7, -0.7, 1.2]) tries.push(base(k, q + o, side)); break
          case 'track': for (const o of [0.55, 0.9]) tries.push(base(k, line + side * o, side)); break
          case 'low': for (const o of [0.75, 1.05]) tries.push(base(k, line + side * o, side)); break
          case 'reveal': case 'ko': {
            // straight in from where the lens is now: a push in, no race around him
            const now = this.started ? Math.atan2(this.pos.x - pa.x, this.pos.z - pa.z) : f.facing + Math.PI + side * 0.5
            for (const o of [0, 0.35, 0.8, 1.3]) tries.push(base(k, now + side * o, side))
            break
          }
          case 'winner': for (const o of [0.5, 1, 0.15]) tries.push(base(k, f.facing + Math.PI + side * o, side)); break
          case 'wide': {
            // the start of his flight, the middle and the end as far as one can know it, and the one who hit him
            if (side !== both[0]) break
            const v = Math.hypot(f.vel.x, f.vel.z), far = Math.min(34, v * 1.1), dx = v > 1 ? f.vel.x / v : 0, dz = v > 1 ? f.vel.z / v : 0
            const way = V().set(dx, 0, dz), pts = [0, 0.45, 1].map(q => V().set(pa.x + dx * far * q, pa.y + 1.1 + 1.5 * Math.sin(q * 3), pa.z + dz * far * q))
            for (const q of pts) q.y = Math.max(q.y, this.groundAt(q.x, q.z) > pa.y - 9 ? this.groundAt(q.x, q.z) + 1 : q.y)
            if (sep < 14) pts.push(V().set(pb.x, pb.y + 1.1, pb.z))
            const p = vantage(pts, 10, this.pos, v > 1 ? way : null, clear, this.groundAt)
            tries.push({ ...base(k, 0, side), hx: p.at.x, hy: p.at.y, hz: p.at.z })
            break
          }
          case 'return': tries.push({ ...base(k, 0, side), hx: f.pos.x, hy: f.pos.y, hz: f.pos.z, lx: f.mkx, ly: f.mky, lz: f.mkz }); break
          case 'catch': {
            // stand where he will go, beside the line of his flight
            const v = Math.hypot(f.vel.x, f.vel.z)
            const dx = v > 5 ? f.vel.x / v : (pa.x - pb.x) / Math.max(0.1, sep), dz = v > 5 ? f.vel.z / v : (pa.z - pb.z) / Math.max(0.1, sep)
            const run = Math.min(15, 1.5 + clear(this.tmp.copy(pa).setY(pa.y + 1), this.ray.set(dx, 0, dz), 15))
            for (const o of [2.2, 3.6]) {
              const s = base(k, 0, side)
              s.hx = pa.x + dx * run - dz * o * side
              s.hz = pa.z + dz * run + dx * o * side
              s.hy = Math.max(this.groundAt(s.hx, s.hz) + 0.55, Math.min(pa.y + 0.2, this.groundAt(s.hx, s.hz) + 2.2)) + 0.6 * this.rnd()
              if (this.groundAt(s.hx, s.hz) < pa.y - 9) s.hy = pa.y + 1
              tries.push(s)
            }
            break
          }
          default: for (const o of [0, 0.5, 1, 1.5]) tries.push(base(k, q + o, side)); break
        }
      }
    let best = tries[0]!, top = -1e9
    const fa = w.fighters[a]!, fb = w.fighters[b]!
    for (const s of tries) {
      this.place(s, fa, fb, at, aspect)
      const reach = this.want.distanceTo(this.focus)
      this.ray.copy(this.want).sub(this.focus).divideScalar(Math.max(reach, 1e-3))
      const free = Math.min(1, this.hard(this.focus, this.ray, reach) / Math.max(reach, 1e-3))
      const q = this.through ? 0.85 : 1 // props in the way turn see-through only after a while: a clean view is much better
      let v = q * (3 * this.sees(this.want, this.pa, clear) + 2.5 * this.sees(this.want, this.pb, clear)) + 3 * free + this.rnd() * 1.6
      if (s.kind === 'duel' || s.kind === 'fall') v = 8 * free + this.rnd() // the dragons matter, not the fighters
      if (s.kind === this.last) v -= 2.2 // variety
      else if (s.kind === this.last2) v -= 1.1
      if (this.fireBetween(w, this.want)) v -= 1.8
      // a short way for the lens: a calm move, not a race around them
      if (this.started && s.kind !== 'intro') {
        const now = Math.atan2(this.pos.x - this.focus.x, this.pos.z - this.focus.z), then = Math.atan2(this.want.x - this.focus.x, this.want.z - this.focus.z)
        v -= 1.5 * Math.abs(Math.atan2(Math.sin(then - now), Math.cos(then - now)))
      }
      if (s.side === this.lineSide) v += 0.7 // do not jump over the fight line
      if (!what) {
        if (s.kind === 'low') v += sep < 4 ? 0.5 : -1.2
        if (s.kind === 'shoulder') v += sep > 7 ? 0.9 : -0.4
        if (s.kind === 'orbit') v += sep > 14 ? 0.6 : 0.1
        if (s.kind === 'rush') v += sep < 9 ? 0.5 : -0.6
        if (s.kind === 'sky') v += sep < 12 ? -0.5 : 0.3
        if (s.kind === 'close') v += sep < 2.8 ? 0.7 : -3
        if (s.kind === 'track') v += Math.hypot(fa.vel.x, fa.vel.z) > 6 && sep > 5 ? 1.3 : -2.5
      }
      if (v > top) {
        top = v
        best = s
      }
    }
    if (what) {
      best.dur = what.dur
      best.prio = what.prio
    }
    this.last2 = this.last
    this.last = best.kind
    this.lineSide = best.side
    this.shot = best
  }

  /** Where this shot wants the camera (want) and what it looks at (focus). */
  private place(s: Shot, fa: Fighter, fb: Fighter, at: (i: number, out: THREE.Vector3) => THREE.Vector3, aspect: number): void {
    const a = at(fa.id, this.pa), b = at(fb.id, this.pb)
    const ka = bodyScale(fa), kb = bodyScale(fb)
    a.y += CHEST * ka
    b.y += CHEST * kb
    const lx = b.x - a.x, lz = b.z - a.z
    const flat = Math.hypot(lx, lz) || 1
    const ux = lx / flat, uz = lz / flat // a to b
    const sep = a.distanceTo(b)
    const az = s.az + s.turn * s.t
    const F = this.focus, W = this.want
    // two fighters very far from each other: stay with the one that the shot is about
    const share = sep > FAR ? 0.5 * Math.max(0, 1 - (sep - FAR) / 8) : 0.5
    switch (s.kind) {
      case 'shoulder': {
        const back = 3.5 * ka + Math.min(1.6, sep * 0.05)
        // very near: swing out to the side, so that the two do not cover each other
        const near = 1 - ease((sep - 1.5) / 4)
        const sx = uz * s.side, sz = -ux * s.side
        W.set(a.x - ux * back + sx * (1 + near * 2.4), a.y + 0.55 * ka + near * 0.3, a.z - uz * back + sz * (1 + near * 2.4))
        F.copy(a).lerp(b, sep > FAR ? 0.3 : mix(0.4, 0.58, ease((sep - 3) / 8)))
        F.y += 0.05
        return
      }
      case 'chase': {
        const v = Math.hypot(fa.vel.x, fa.vel.z)
        // the heading turns slowly and stays when he hits a wall: the picture does not whip round
        if (s.hx === undefined || s.hz === undefined) {
          s.hx = v > 2 ? fa.vel.x / v : -Math.sin(s.az)
          s.hz = v > 2 ? fa.vel.z / v : -Math.cos(s.az)
        } else if (v > 6) {
          const k = 1 - Math.exp(-this.dtNow * 5)
          s.hx += (fa.vel.x / v - s.hx) * k
          s.hz += (fa.vel.z / v - s.hz) * k
          const l = Math.hypot(s.hx, s.hz) || 1
          s.hx /= l
          s.hz /= l
        }
        const vx = s.hx, vz = s.hz
        F.set(a.x + vx * 1.6, a.y, a.z + vz * 1.6)
        W.set(a.x - vx * 5.2 + vz * 1.9 * s.side, a.y + 1.1, a.z - vz * 5.2 - vx * 1.9 * s.side)
        return
      }
      case 'catch': {
        F.copy(a)
        W.set(s.hx ?? a.x + 4, s.hy ?? a.y + 1, s.hz ?? a.z + 4)
        // he is already past: go with him
        if (W.distanceTo(a) > 17) W.sub(a).setLength(17).add(a)
        return
      }
      case 'fall': {
        // the house and the fighters under it in one picture
        F.copy(a).lerp(this.house, 0.45)
        F.y += 1.2
        // from his side, so he stands in front of it
        const hx = a.x - this.house.x, hz = a.z - this.house.z, l = Math.hypot(hx, hz) || 1
        const c = Math.cos(0.45 * s.side), q = Math.sin(0.45 * s.side)
        W.set(a.x + ((hx * c - hz * q) / l) * 8.5, a.y + 0.6 + 1.1 * ease(s.t / s.dur), a.z + ((hx * q + hz * c) / l) * 8.5)
        return
      }
      case 'wide': {
        W.set(s.hx ?? a.x, s.hy ?? a.y + 8, s.hz ?? a.z + 14)
        F.copy(a)
        if (sep < 16) F.lerp(b, 0.25)
        // he flies out of reach: go after him, but keep the size of the picture
        const far = this.dir.copy(W).sub(a).length()
        if (far > 34) {
          W.sub(a).multiplyScalar(34 / far).add(a)
          s.hx = W.x
          s.hy = W.y
          s.hz = W.z
        }
        return
      }
      case 'return': {
        // in the air before him: he comes together against the sky. Then the lens turns after him, down to his enemy (keycam.ts)
        s.fov = skyView(this.dir.set(s.hx ?? a.x, s.hy ?? a.y, s.hz ?? a.z), this.tmp.set(s.lx ?? b.x, s.ly ?? b.y, s.lz ?? b.z), this.foot.copy(a).setY(a.y - CHEST * ka), s.side, ka, W, F)
        return
      }
      case 'reveal': case 'winner': case 'ko': {
        const k = ease(s.t / s.dur)
        const d = (s.kind === 'reveal' ? mix(5, 6.6, k) : s.kind === 'ko' ? mix(8.4, 6, k) : 4.6) * ka
        const el = s.elev + (s.kind === 'reveal' ? 0.3 * k : s.kind === 'ko' ? 0.35 * k : 0.12)
        F.copy(a)
        W.set(a.x + Math.sin(az) * Math.cos(el) * d, a.y + Math.sin(el) * d, a.z + Math.cos(az) * Math.cos(el) * d)
        return
      }
      case 'duel': {
        // the dragons fight around the two: all four in one picture
        F.copy(this.spot).lerp(a, 0.25).lerp(b, 0.2)
        W.set(F.x + Math.sin(az) * 15, F.y + 2.6, F.z + Math.cos(az) * 15)
        return
      }
      case 'track': {
        // a car that drives beside the runner: the world rushes by
        F.copy(a).lerp(b, sep > FAR ? 0.08 : 0.28)
        this.fit(F, az, 0.04, s.fov, aspect, Math.min(sep, 41), 4.2 * ka)
        W.y = a.y - 0.35 + 0.25 * Math.sin(s.t * 1.4)
        return
      }
      case 'rush': {
        // from far away right into the exchange
        const k = 1 - (1 - Math.min(1, s.t / s.dur)) ** 3
        F.copy(a).lerp(b, share)
        this.fit(F, az, mix(s.elev + 0.25, s.elev, k), s.fov, aspect, sep, 3.4)
        W.sub(F).multiplyScalar(mix(2, 0.9, k)).add(F)
        return
      }
      case 'sky': {
        const k = ease(s.t / s.dur)
        F.copy(a).lerp(b, share)
        this.fit(F, az, mix(s.elev, 0.62, k), s.fov, aspect, sep, mix(11, 7, k))
        return
      }
      case 'close': {
        F.copy(a).lerp(b, 0.5)
        F.y += 0.2
        this.fit(F, az, s.elev, s.fov, aspect, sep, 2.6)
        W.sub(F).multiplyScalar(0.82).add(F)
        return
      }
      case 'low': {
        F.copy(a).lerp(b, 0.42)
        this.fit(F, az, -0.05, s.fov, aspect, sep, 2.9 * ka)
        W.y = Math.min(W.y, Math.min(a.y, b.y) - 0.55)
        F.y += 0.12
        return
      }
      case 'crane': {
        const k = ease(s.t / s.dur)
        F.copy(a).lerp(b, share)
        this.fit(F, az, s.elev + 0.7 * k, s.fov, aspect, sep, 6.5 + 3 * k)
        return
      }
      case 'intro': {
        // from high over the island down to the two fighters
        const k = ease(s.t / s.dur)
        F.copy(a).lerp(b, 0.5)
        this.fit(F, az, mix(0.62, 0.1, k), s.fov, aspect, sep, mix(46, 7, k))
        F.y += mix(5, 0, k)
        return
      }
      default: {
        F.copy(a).lerp(b, share)
        // never still: it breathes in and out, up and down, and gives room in front of a runner
        F.x += Math.max(-1.4, Math.min(1.4, fa.vel.x * 0.09))
        F.z += Math.max(-1.4, Math.min(1.4, fa.vel.z * 0.09))
        this.fit(F, az, s.elev + 0.09 * Math.sin(s.t * 0.9 + s.az), s.fov, aspect, sep, 3.6)
        W.sub(F).multiplyScalar(mix(1.1, 0.93, ease(s.t / s.dur))).add(F)
      }
    }
  }

  /** Distance along (az, elev) so that both fighters, head to feet, stand inside the picture. Writes want. */
  private fit(f: THREE.Vector3, az: number, el: number, fov: number, aspect: number, sep: number, least: number): void {
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect
    const d = this.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    this.right.crossVectors(UP, d).normalize()
    this.up.crossVectors(d, this.right)
    let need = least
    for (const p of [this.pa, this.pb]) {
      if (p === this.pb && sep > FAR + 6) continue
      const x = p.x - f.x, y = p.y - f.y, z = p.z - f.z
      const along = x * d.x + y * d.y + z * d.z
      const h = Math.abs(x * this.right.x + z * this.right.z) + 0.9
      const v = Math.abs(x * this.up.x + y * this.up.y + z * this.up.z) + 1.25
      need = Math.max(need, along + h / (th * 0.8), along + v / (tv * 0.74))
    }
    this.want.copy(f).addScaledVector(d, Math.min(need, Math.max(38, least)))
  }

  private fly(dt: number, ground: (x: number, z: number) => number): void {
    const k = this.keys
    const cp = Math.cos(this.freePitch)
    this.tmp.set(-Math.sin(this.freeYaw) * cp, Math.sin(this.freePitch), -Math.cos(this.freeYaw) * cp)
    this.right.crossVectors(this.tmp, UP).normalize()
    const on = (c: string): number => (k.has(c) ? 1 : 0)
    const v = (k.has('ShiftLeft') ? 34 : 13) * dt
    this.want.copy(this.want.set(0, 0, 0))
      .addScaledVector(this.tmp, on('KeyW') - on('KeyS'))
      .addScaledVector(this.right, on('KeyD') - on('KeyA'))
      .addScaledVector(UP, on('KeyE') - on('KeyQ'))
    if (this.want.lengthSq() > 0) this.pos.addScaledVector(this.want.normalize(), v)
    this.pos.y = Math.max(this.pos.y, ground(this.pos.x, this.pos.z) + 0.3)
    this.look.copy(this.pos).add(this.tmp)
    this.focus.copy(this.pos).addScaledVector(this.tmp, 8)
    this.fov += (50 - this.fov) * damp(0.2, dt)
    this.roll *= Math.exp(-dt * 6)
  }

  protected apply(cam: THREE.PerspectiveCamera): void {
    cam.position.copy(this.pos)
    cam.up.copy(UP)
    cam.lookAt(this.look)
    cam.rotateZ(this.roll)
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
  }

  /** What the fight does to the hand that holds the camera. The stabilizer adds it at the very end (steady.ts), so it stays sharp. */
  protected readonly push = V()
  feels(): Hand {
    // a film, not a fist in the face: small blows are not felt at all, big ones softly
    // the push of the blow carries the weight (Recoil), the shake is only its sharp edge
    const t = Math.max(0, this.trauma - 0.4) / 0.6
    return { hit: t * t * this.shakeK * 0.6, rumble: this.tremor * this.tremor * this.shakeK * 0.9, kick: Math.max(0, this.kick - 0.22) * 0.8, push: this.push.copy(this.recoil.x).multiplyScalar(this.shakeK * 4.4) }
  }
}
