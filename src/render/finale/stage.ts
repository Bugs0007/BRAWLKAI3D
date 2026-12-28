// The director of a super scene (sim/combat/finale.ts, data/heroes/finales.ts): he takes the camera from everybody else, slows the match,
// draws over the picture (film bars, the name of the move, speed lines) and says which drawn black and white picture to show.
// The one who plays sees it when he is in the scene; a film camera always. Reads the sim, never writes to it.
import * as THREE from 'three/webgpu'
import { FINALES } from '../../data/heroes/finales'
import { heroDef } from '../../data/heroes'
import { SCENE } from '../../sim/combat/finale'
import { ACT, type Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { FILMS, type Cue, type Film, type P3, type Shot } from './shots'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
type At = (i: number, out: THREE.Vector3) => THREE.Vector3
const V = (): THREE.Vector3 => new THREE.Vector3()
const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number): number => sat(x) ** 2 * (3 - 2 * sat(x))
const FONT = '"Barlow Condensed","Oswald","Arial Narrow",Impact,system-ui,sans-serif'
/** the enemy gets his own camera back so many ticks after he hit the ground */
const BACK = 44

/** what must be free: height over the place, and metres to the side */
const FALL = [[2, 0], [9, 0], [22, 0], [40, 0]] as const, PLACE = [[1.5, 0], [4, 0], [9, 0], [2, 7], [2, -7]] as const

/** The clock of a scene between two ticks. */
export class SceneClock {
  T = 0
  private one = 0
  private step = 1
  private tick = -1
  read(w: World, f: Fighter, alpha: number): number {
    if (w.tick !== this.tick) {
      const n = this.tick < 0 ? 1 : Math.max(1, w.tick - this.tick)
      this.step = f.holdT > this.one ? Math.min(3, (f.holdT - this.one) / n) : 1
      this.one = f.holdT
      this.tick = w.tick
    }
    return (this.T = Math.max(0, this.one - this.step * (1 - alpha)))
  }
}

export class Stage {
  on = false
  T = 0
  who = -1
  foe = -1
  hero = 'ember'
  name = ''
  film: Film = FILMS.ember!
  /** speed of the match now */
  pace = 1
  /** a drawn picture: 0 none, 1 dark figures on white, 2 light figures on dark */
  ink = 0
  /** middle of the fight on the screen, 0..1, and its distance from the lens */
  readonly mid = new THREE.Vector2(0.5, 0.5)
  far = 10
  /** white over everything, fades */
  flash = 0
  /** sounds that are due (app.ts plays them) */
  readonly due: Cue[] = []
  private clock = new SceneClock()
  private key = ''
  private shot = -1
  /** the shots from the ground walk round the place until nothing stands in the way: which shot, and how far (radians) */
  private turned = -1
  private turn = 0
  private side = 1
  private bars = 0
  private real = 0
  private hit = 0
  private lines = 0
  private last = 0
  private readonly o = V()
  private readonly f = V()
  private readonly s = V()
  private readonly a = V()
  private readonly t = V()
  private readonly p = V()
  private readonly l = V()
  private readonly q = V()
  private readonly d = V()

  /** Which scene does this viewer see? me: the fighter of the player, -1 = a film camera. */
  private pick(w: World, me: number): Fighter | null {
    let best: Fighter | null = null
    for (const f of w.fighters) {
      if (f.act !== ACT.GRAB || f.holdM !== SCENE || !FILMS[f.hero]) continue
      const foe = f.hold > 0 ? f.hold - 1 : f.id === this.who ? this.foe : -1
      if (me >= 0 && f.id !== me && !(foe === me && f.holdT < FINALES[f.hero]!.fall + BACK)) continue
      // it was the last blow: now the picture belongs to the one who is out
      if (foe >= 0 && f.holdT > FINALES[f.hero]!.fall + 34 && w.fighters[foe]!.act === ACT.DEAD) continue
      if (!best || f.id === this.who) best = f
    }
    return best
  }

  /** Before the ticks of this frame: how fast may they run? */
  speed(): number {
    return this.on ? this.pace : 1
  }

  /** dt: real seconds. True: this one holds the lens now. */
  update(w: World, me: number, at: At, alpha: number, dt: number, cam: THREE.PerspectiveCamera, clear: Clear, all: Clear, shake: number): boolean {
    const f = this.pick(w, me)
    this.due.length = 0
    this.bars += ((f ? 1 : 0) - this.bars) * (1 - Math.exp(-dt * (f ? 16 : 7)))
    this.flash *= Math.exp(-dt * 9)
    this.hit *= Math.exp(-dt * 5)
    this.ink = 0
    if (!f) {
      this.on = false
      this.who = this.foe = -1
      this.key = ''
      this.pace = 1
      this.lines = 0
      return false
    }
    if (f.hold > 0) this.foe = f.hold - 1
    const id = `${f.id} ${f.mkx} ${f.mkz}`
    if (this.key !== id) {
      this.key = id
      this.clock = new SceneClock()
      this.shot = this.turned = -1
      this.real = 0
      this.last = -1
      this.who = f.id
      this.hero = f.hero
      this.film = FILMS[f.hero]!
      const u = heroDef(f.hero).kit?.ult
      this.name = u?.[0]?.name ?? ''
      this.o.set(f.mkx, f.mky, f.mkz)
      this.f.set(-Math.sin(f.holdA), 0, -Math.cos(f.holdA))
      this.s.set(-this.f.z, 0, this.f.x)
      this.side = this.better(clear)
    }
    this.on = true
    const F = this.film, S = FINALES[f.hero]!
    const T = (this.T = this.clock.read(w, f, alpha))
    this.real += dt
    for (const q of F.cues) if (q[0] > this.last && q[0] <= T) this.due.push(q)
    for (const [t, k] of S.hits) if (t > this.last && t <= T) this.hit = Math.max(this.hit, 0.45 + k * 4)
    if (S.fall > this.last && S.fall <= T) {
      this.hit = 1.5
      this.flash = 0.75
    }
    this.pace = 1
    for (const [a, b, v] of F.slow) if (T >= a && T < b) this.pace = v
    for (const [a, n] of F.ink) if (T >= a && T < a + n) this.ink = Math.floor((this.real * 60) / 5) % 2 ? 2 : 1
    // --- the lens
    let i = 0
    while (i + 1 < F.shots.length && F.shots[i + 1]!.t <= T) i++
    const c = F.shots[i]!, end = F.shots[i + 1]?.t ?? S.len
    this.shot = i
    at(f.id, this.a)
    if (this.foe >= 0 && T < S.fall + 2) at(this.foe, this.t)
    else this.t.copy(this.o)
    if (this.turned !== i) {
      this.turned = i
      this.turn = c.on === 'g' && (T > 270 || T < 60) ? this.free(c, all) : 0
    }
    const u = sat((T - c.t) / (end - c.t)), k = c.way === 's' ? smooth(u) : c.way === 'o' ? 1 - (1 - u) ** 3 : c.way === 'i' ? u * u * u : u
    this.place(c, 'on', c.from, c.to, k, this.p)
    this.place(c, 'look', c.lo, c.lo1, k, this.l)
    if (this.turn !== 0) {
      const x = this.p.x - this.o.x, z = this.p.z - this.o.z, co = Math.cos(this.turn), si = Math.sin(this.turn)
      this.p.x = this.o.x + x * co - z * si
      this.p.z = this.o.z + x * si + z * co
    }
    // near the ground: not into a wall, not under the grass
    if (c.on === 'g' || T > 300 || T < 40) {
      this.d.copy(this.p).sub(this.l)
      const n = this.d.length()
      if (n > 0.5 && n < 90) {
        this.d.divideScalar(n)
        const free = clear(this.q.copy(this.l), this.d, n)
        if (free < n && free > 1.4) this.p.copy(this.l).addScaledVector(this.d, free - 0.35)
      }
    }
    const h = (0.012 + 0.05 * this.hit) * shake * this.p.distanceTo(this.l), r = this.real * (this.hit > 0.2 ? 31 : 9)
    const g = c.shake + this.hit
    this.p.x += Math.sin(r * 1.13) * h * g
    this.p.y += Math.sin(r * 1.71 + 1) * h * g
    this.p.z += Math.sin(r * 0.93 + 2) * h * g
    cam.position.copy(this.p)
    cam.up.set(0, 1, 0)
    cam.lookAt(this.l)
    cam.rotateZ((c.roll[0] + (c.roll[1] - c.roll[0]) * k) * this.side + Math.sin(r * 0.8) * 0.02 * this.hit * shake)
    cam.fov = (c.fov[0] + (c.fov[1] - c.fov[0]) * k) * (1 - 0.1 * Math.min(1, this.hit) * shake)
    cam.near = 0.1
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.lines += (c.lines - this.lines) * (1 - Math.exp(-dt * 20))
    this.q.copy(this.t).add(this.d.set(0, 1, 0))
    this.far = this.q.distanceTo(cam.position)
    this.q.project(cam)
    this.mid.set(sat(this.q.x * 0.5 + 0.5), sat(this.q.y * 0.5 + 0.5))
    this.last = T
    return true
  }

  private place(c: Shot, what: 'on' | 'look', from: P3, to: P3, k: number, out: THREE.Vector3): void {
    const on = c[what]
    if (on === 'g') out.copy(this.o)
    else if (on === 'a') out.copy(this.a)
    else if (on === 't') out.copy(this.t)
    else out.copy(this.a).add(this.t).multiplyScalar(0.5)
    const v = (j: 0 | 1 | 2): number => from[j] + (to[j] - from[j]) * k
    out.addScaledVector(this.f, v(0)).addScaledVector(this.s, v(2) * this.side)
    out.y += v(1)
  }

  /** How far does this shot walk round the place, so that the place and the sky over it are free? */
  private free(c: Shot, clear: Clear): number {
    let best = 0, most = -1e9
    for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 2.9]) {
      let sum = -Math.abs(a) * 0.35
      for (const m of [c.from, c.to]) {
        const x = this.f.x * m[0] + this.s.x * m[2] * this.side, z = this.f.z * m[0] + this.s.z * m[2] * this.side, co = Math.cos(a), si = Math.sin(a)
        this.p.set(this.o.x + x * co - z * si, this.o.y + m[1], this.o.z + x * si + z * co)
        for (const [y, w] of c.t > 270 && m[1] < 11 ? FALL : PLACE) {
          const l = Math.hypot(x, z) || 1
          this.d.set(this.o.x + ((-z * co - x * si) / l) * w, this.o.y + y, this.o.z + ((x * co - z * si) / l) * w).sub(this.p)
          const n = this.d.length(), got = clear(this.q.copy(this.p), this.d.divideScalar(n), n - 1.5)
          // something right before the lens is worse than something at the place
          sum += got >= n - 1.6 ? 1 : got < 9 ? -1.2 : 0.4 * (got / n)
        }
      }
      if (sum > most) {
        most = sum
        best = a
      }
    }
    return best
  }

  /** The side with the freer view of the ground, for the whole scene: the camera never jumps over the line. */
  private better(clear: Clear): number {
    let best = 1, most = -1
    for (const s of [1, -1]) {
      let sum = 0
      for (const [x, y, z] of [[0, 1, 1], [-0.7, 0.35, 1], [-0.7, 0.12, 0.8]] as const) {
        this.d.set(0, y, 0).addScaledVector(this.f, x).addScaledVector(this.s, z * s).normalize()
        sum += Math.min(40, clear(this.q.copy(this.o).setY(this.o.y + 2.2), this.d, 40))
      }
      if (sum > most + 2) {
        most = sum
        best = s
      }
    }
    return best
  }

  /** Is there something to draw over the picture? */
  get paints(): boolean {
    return this.bars > 0.01 || this.flash > 0.01
  }

  /** Film bars, speed lines, the name of the move. The same painter for the screen and for a saved film. */
  paint(g: CanvasRenderingContext2D, w: number, h: number): void {
    const F = this.film, u = h / 1080, T = this.T
    if (this.on && this.lines > 0.02) {
      // drawn new 12 times a second, like a cartoon
      let r = (Math.floor(this.real * 14) * 7919 + 13) % 2147483647
      const rnd = (): number => (r = (r * 48271) % 2147483647) / 2147483647
      const cx = this.mid.x * w, cy = (1 - this.mid.y) * h, R = Math.hypot(w, h) * 0.75
      for (const [color, n] of [['rgba(255,255,255,', 46], ['rgba(8,4,14,', 22]] as const) {
        g.fillStyle = `${color}${(0.62 * this.lines).toFixed(3)})`
        g.beginPath()
        for (let k = 0; k < n; k++) {
          const a = rnd() * 6.2832, b = 0.004 + rnd() * 0.013, i = R * (0.52 + rnd() * 0.36)
          g.moveTo(cx + Math.cos(a) * i, cy + Math.sin(a) * i)
          g.lineTo(cx + Math.cos(a - b) * R * 1.4, cy + Math.sin(a - b) * R * 1.4)
          g.lineTo(cx + Math.cos(a + b) * R * 1.4, cy + Math.sin(a + b) * R * 1.4)
        }
        g.fill()
      }
    }
    if (this.flash > 0.01) {
      g.fillStyle = `rgba(255,252,244,${Math.min(1, this.flash).toFixed(3)})`
      g.fillRect(0, 0, w, h)
    }
    const bar = Math.round(h * 0.105 * this.bars)
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, bar)
    g.fillRect(0, h - bar, w, bar)
    if (!this.on) return
    // the name: it cuts in from the side, stands, and is gone in a stroke
    const s = this.real, from = 0.4, to = 2.3
    if (s > from && s < to) {
      const i = 1 - (1 - sat((s - from) / 0.22)) ** 3, e = sat((s - to + 0.2) / 0.2) ** 2
      const size = Math.min(170, (1500 / Math.max(6, this.name.length)) * 1.7) * u
      const x = w * 0.055 + (1 - i) * w * 0.5 - e * w * 0.7 + (s - from) * 14 * u, y = h * 0.735
      g.save()
      g.globalAlpha = Math.min(1, i * 1.6) * (1 - e)
      g.transform(1, 0, -0.16, 1, 0, 0)
      const X = x + 0.16 * y
      g.font = `italic 900 ${Math.round(size)}px ${FONT}`
      ;(g as unknown as { letterSpacing: string }).letterSpacing = `${Math.round(size * 0.03)}px`
      g.textBaseline = 'middle'
      g.textAlign = 'left'
      const W = g.measureText(this.name).width
      // a stroke of paint behind it
      g.fillStyle = 'rgba(10,6,16,.86)'
      g.beginPath()
      g.moveTo(X - 60 * u, y - size * 0.44)
      g.lineTo(X + (W + 90 * u) * i, y - size * 0.54)
      g.lineTo(X + (W + 40 * u) * i, y + size * 0.42)
      g.lineTo(X - 90 * u, y + size * 0.5)
      g.fill()
      g.fillStyle = F.main
      g.beginPath()
      g.moveTo(X - 90 * u, y + size * 0.5)
      g.lineTo(X + (W + 40 * u) * i, y + size * 0.42)
      g.lineTo(X + (W + 34 * u) * i, y + size * 0.53)
      g.lineTo(X - 94 * u, y + size * 0.6)
      g.fill()
      g.lineJoin = 'round'
      g.lineWidth = size * 0.1
      g.strokeStyle = F.main
      g.strokeText(this.name, X, y)
      g.fillStyle = '#fff'
      g.fillText(this.name, X, y)
      g.font = `italic 800 ${Math.round(38 * u)}px ${FONT}`
      ;(g as unknown as { letterSpacing: string }).letterSpacing = `${Math.round(9 * u)}px`
      g.fillStyle = F.light
      g.fillText(heroDef(this.hero).name.toUpperCase(), X + 6 * u, y - size * 0.7)
      g.restore()
    }
    void T
  }
}

/** The page: a canvas over the game for what the stage draws. A replay paints it into its own picture (cine/overlay.ts). */
export class StageSheet {
  private readonly c = document.createElement('canvas')
  private readonly g: CanvasRenderingContext2D
  private clean = true
  constructor(root: HTMLElement) {
    this.c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:30'
    this.c.hidden = true
    this.g = this.c.getContext('2d')!
    root.append(this.c)
  }
  draw(s: Stage, hint: string): void {
    document.body.classList.toggle('bk-scene', s.on)
    if (!s.paints) {
      if (!this.clean) this.c.hidden = this.clean = true
      return
    }
    this.clean = this.c.hidden = false
    const w = Math.min(1920, window.innerWidth), h = Math.round((w * window.innerHeight) / Math.max(1, window.innerWidth))
    if (this.c.width !== w || this.c.height !== h) {
      this.c.width = w
      this.c.height = h
    } else this.g.clearRect(0, 0, w, h)
    s.paint(this.g, w, h)
    if (hint && s.on && s.T > 62) {
      const g = this.g
      g.font = `700 ${Math.round((h / 1080) * 24)}px ${FONT}`
      g.textAlign = 'right'
      g.textBaseline = 'middle'
      g.fillStyle = 'rgba(255,255,255,.6)'
      g.fillText(hint, w - (h / 1080) * 40, h * 0.948)
    }
  }
}
