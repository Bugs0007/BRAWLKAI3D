// The face of a finished hero. tools/make-heroes.py gives every model one shape per muscle (lids left and right, brows left and
// right, gaze, jaw and mouth); this file plays them. Three rules keep it natural:
//  - every part has its own speed: lids snap, brows follow, the mouth comes last. All of them are springs, so nothing jumps
//  - the two halves are never the same, and two blows never give the same face
//  - the eyes live: they jump from point to point, lead the head, and blink when they jump far
import type { HeroId } from './actor-poses'
import type { Around, Life } from './life'
import type { AnimIn, AnimState } from './machine'

export const SHAPES = ['blinkL', 'blinkR', 'happy', 'wide', 'tightL', 'tightR', 'fierce', 'sad', 'lookX', 'lookY', 'small',
  'open', 'teeth', 'snarl', 'smile', 'laugh', 'frown', 'round', 'blow', 'roar', 'smirk',
  'browUpL', 'browUpR', 'browInL', 'browInR', 'browSad'] as const
export type Shape = (typeof SHAPES)[number]
export type Look = Partial<Record<Shape, number>>
const N = SHAPES.length
const IX = Object.fromEntries(SHAPES.map((s, i) => [s, i])) as Record<Shape, number>
/** how quickly each part follows: 1 / seconds */
const SPEED = Float64Array.from(SHAPES, s => (s.startsWith('blink') ? 48 : s.startsWith('look') ? 60 : s.startsWith('brow') ? 17 : s === 'happy' || s === 'wide' || s === 'small' || s.startsWith('tight') || s === 'fierce' || s === 'sad' ? 24 : 26))
const MOUTH: readonly Shape[] = ['open', 'teeth', 'snarl', 'smile', 'laugh', 'frown', 'round', 'blow', 'roar', 'smirk']

/** Who he is: the face at rest, near an enemy, when things go well, and at the end of a fight. */
const SELF: Record<HeroId, { rest: Look; fight: Look; proud: Look; win: Look; cry: Shape }> = {
  ember: {
    rest: { browInL: 0.15, browInR: 0.05, smirk: 0.10 }, fight: { fierce: 0.45, browInL: 0.55, browInR: 0.45, teeth: 0.12 },
    proud: { laugh: 0.35, smirk: 0.6, browUpR: 0.5, browInL: 0.35, tightL: 0.25 }, win: { laugh: 0.95, browUpL: 0.35, browUpR: 0.5, tightL: 0.35, tightR: 0.35 }, cry: 'roar',
  },
  tide: {
    rest: { smile: 0.12 }, fight: { tightL: 0.22, tightR: 0.22, browInL: 0.28, browInR: 0.28 },
    proud: { smile: 0.55, browUpL: 0.25, browUpR: 0.15, tightL: 0.2, tightR: 0.2 }, win: { smile: 0.95, happy: 0.95, browUpL: 0.25, browUpR: 0.25 }, cry: 'open',
  },
  boulder: {
    rest: { frown: 0.18, browInL: 0.10, browInR: 0.10 }, fight: { frown: 0.30, browInL: 0.45, browInR: 0.50, tightL: 0.25, tightR: 0.25 },
    proud: { smirk: 0.55, browInL: 0.25, browUpR: 0.30 }, win: { smile: 0.9, browUpL: 0.35, browUpR: 0.35, tightL: 0.5, tightR: 0.5 }, cry: 'roar',
  },
  gale: {
    rest: { smirk: 0.32, browUpR: 0.20 }, fight: { smirk: 0.35, browInL: 0.30, browUpR: 0.15, tightL: 0.15 },
    proud: { smirk: 0.9, browUpR: 0.7, tightL: 0.35, browInL: 0.2 }, win: { laugh: 0.7, blinkL: 0.96, browUpR: 0.7, tightR: 0.2 }, cry: 'open',
  },
  volt: {
    rest: { smirk: 0.15, browUpL: 0.15 }, fight: { snarl: 0.18, fierce: 0.35, browInL: 0.40, browInR: 0.25 },
    proud: { laugh: 0.6, browUpL: 0.6, browInR: 0.2, wide: 0.2 }, win: { laugh: 1, happy: 0.9, browUpL: 0.6, browUpR: 0.6 }, cry: 'roar',
  },
  umbra: {
    rest: { smirk: 0.25, blinkL: 0.12, blinkR: 0.12 }, fight: { fierce: 0.45, browInL: 0.35, browInR: 0.20, smirk: 0.25 },
    proud: { smirk: 1, blinkL: 0.22, blinkR: 0.22, browUpL: 0.6 }, win: { smirk: 1, tightL: 0.45, tightR: 0.45, browUpL: 0.5 }, cry: 'open',
  },
}

export type FaceIn = {
  state: AnimState
  /** seconds in the state */
  t: number
  i: AnimIn
  life: Life
  around: Around
  /** where the enemy is, seen from the head as it stands now: radians, + = his left, + = up */
  yaw: number
  pitch: number
  /** a big cast (super, dragon, transformation), and how far its wind-up is */
  big: boolean
  part: number
  /** he shouts on after the burst of the transformation */
  awake: boolean
}
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x)
const smooth = (x: number): number => {
  const k = clamp(x, 0, 1)
  return k * k * (3 - 2 * k)
}
/** Up in `a` seconds, down again until `b`. */
const pulse = (t: number, a: number, b: number): number => (t < 0 ? 0 : t < a ? smooth(t / a) : 1 - smooth((t - a) / Math.max(1e-3, b - a)))

export class Face {
  /** influence of each shape now */
  readonly now = new Float64Array(N)
  private readonly vel = new Float64Array(N)
  private readonly to = new Float64Array(N)
  private readonly meshes: { influence: number[]; at: number[] }[] = []
  private blinkIn = 1 + Math.random() * 3
  private blinkT = 9
  private again = false
  private jumpIn = 0
  private jx = 0
  private jy = 0
  private gx = 0
  private gy = 0
  private clock = Math.random() * 50
  /** which face he makes for this blow: another one each time */
  private kind = 0
  private last: AnimState = 'idle'
  private lastU = 0
  private lastReact = 999
  private side: 1 | -1 = 1

  constructor(readonly hero: HeroId, private readonly rnd: () => number = Math.random) {}

  /** A mesh with shapes. Shapes that it does not have are left out. */
  add(influence: number[], names: Record<string, number> | undefined): void {
    this.meshes.push({ influence, at: SHAPES.map(s => names?.[s] ?? -1) })
  }
  get any(): boolean {
    return this.meshes.length > 0
  }

  private mix(l: Look, k: number): void {
    for (const s in l) this.to[IX[s as Shape]]! += l[s as Shape]! * k
  }
  /** Everything that was asked for so far counts only this much. */
  private hush(k: number): void {
    for (let n = 0; n < N; n++) this.to[n]! *= k
  }

  update(q: FaceIn, dt: number): void {
    const { state, t, i, life } = q, me = SELF[this.hero], to = this.to
    this.clock += dt
    to.fill(0)
    const c = this.clock
    // --- 1. mood: rest, fight, pride, fear, weakness
    const calm = state === 'idle' || state === 'walk' || state === 'run' || state === 'sprint' || state === 'flowsprint' || state === 'crouch_idle'
    this.mix(me.rest, 1 - life.alert * 0.8)
    this.mix(me.fight, life.alert * (1 - life.pride * 0.8))
    if (life.pride > 0.02) this.mix(me.proud, Math.min(1, life.pride * 1.5) * (1 - life.weak * 0.5))
    if (life.weak > 0.02) this.mix({ browSad: 0.55, tightL: 0.35, blinkR: 0.14, frown: 0.2 }, life.weak)
    if (life.fear > 0.02) {
      this.hush(1 - 0.5 * life.fear)
      this.mix({ wide: 0.6, small: 0.3, browUpL: 0.45, browUpR: 0.35, teeth: 0.25 }, life.fear)
    }
    // he has just been hit: he glares at the other one
    if (calm && life.since > 0.3 && life.since < 2.4) this.mix({ fierce: 0.5, browInL: 0.5, browInR: 0.35, snarl: 0.35, tightR: 0.3 }, 1 - life.since / 2.4)
    // the breath goes through the mouth when he needs air
    const pant = clamp((life.depth - 0.42) / 0.5, 0, 1)
    if (pant > 0 && calm) this.mix({ open: (0.24 + 0.16 * life.breath) * 1.1, blow: life.breath < -0.2 ? 0.25 : 0 }, pant)
    // small things that a face does by itself
    this.mix({ browUpL: 0.05 * Math.max(0, Math.sin(c * 0.71 + 1)), browUpR: 0.06 * Math.max(0, Math.sin(c * 0.53)), smile: 0.05 * Math.max(0, Math.sin(c * 0.37)), frown: 0.05 * Math.max(0, -Math.sin(c * 0.37)) }, 1)

    // --- 2. what he does
    const attack = state === 'attack' || state === 'attack_b' || state === 'light1' || state === 'light2' || state === 'light3'
    const cast = state === 'cast_wind' || state === 'cast' || state === 'cast_recover'
    if (state !== this.last || (attack && this.lastU > 0.6 && this.u(i) < 0.3)) this.kind = (this.kind + 1 + Math.floor(this.rnd() * 2)) % 3
    let look = 0 // 1: the eyes stay on the enemy
    let blinks = true
    if (attack) {
      const u = this.u(i), hu = i.atkHu ?? 0.38, heavy = (i.atkKind ?? 0) > 0
      look = 1
      blinks = false
      this.hush(0.35)
      // teeth and a frown while he winds up; the breath bursts out with the blow; then the mouth closes
      const wind = 1 - smooth((u - hu * 0.85) / 0.08), burst = pulse(u - hu * 0.88, 0.07, heavy ? 0.52 : 0.34)
      this.mix({ browInL: 0.75, browInR: 0.55, fierce: 0.6, tightL: 0.15, tightR: 0.3 }, 1)
      this.mix(heavy ? { teeth: 0.7, frown: 0.2 } : { teeth: 0.25, frown: 0.25 }, wind)
      if (heavy) this.mix({ [me.cry]: 1, wide: 0.25, browUpL: 0.2 }, burst)
      else this.mix(this.kind === 0 ? { open: 0.55, snarl: 0.2 } : this.kind === 1 ? { teeth: 0.8 } : { blow: 0.5, round: 0.35 }, burst)
    } else if (cast) {
      look = 1
      blinks = false
      this.hush(0.25)
      const shake = 0.07 * Math.sin(c * 43)
      this.mix({ browInL: 0.8, browInR: 0.7, fierce: 0.8 }, 1)
      if (state === 'cast_wind') {
        if (q.big) {
          // the power grows: teeth, one eye nearly shut, then the mouth opens
          const o = smooth((q.part - 0.6) / 0.35)
          this.mix({ teeth: (0.75 + shake) * (1 - o), roar: 0.7 * o, tightL: 0.6 * (1 - o), tightR: 0.35 * (1 - o), browInL: 0.25 }, 1)
        } else this.mix(this.kind === 0 ? { teeth: 0.5 } : this.kind === 1 ? { frown: 0.5, tightR: 0.35 } : { snarl: 0.45 }, 1)
      } else {
        const since = i.castT - i.castWind, held = state === 'cast' && !q.big && since > 0.3
        if (q.big || q.awake) this.mix({ roar: 1 + shake, wide: 0.35, browUpL: 0.15 }, state === 'cast_recover' ? 1 - smooth(t / 0.5) : 1)
        else if (held) this.mix({ teeth: 0.7 + shake, tightL: 0.35, tightR: 0.2 }, 1)
        else this.mix({ [me.cry]: 0.85 }, 1 - smooth((since - 0.12) / 0.32))
      }
    } else if (state === 'charge') {
      look = 1
      this.mix({ teeth: 0.4 + 0.5 * i.charge + 0.05 * Math.sin(c * 47) * i.charge, browInL: 0.4, browInR: 0.4, tightL: 0.3 + 0.2 * i.charge, tightR: 0.15 }, 1)
    } else if (state === 'release' || state === 'pound_fall' || state === 'pound_impact') {
      look = 1
      this.hush(0.4)
      this.mix({ [me.cry]: state === 'pound_impact' ? 1 - smooth(t / 0.3) : 1, fierce: 0.7, browInL: 0.7, browInR: 0.7 }, 1)
    } else if (state === 'guard' || state === 'guard_in') {
      look = 1
      this.mix({ teeth: 0.45, tightL: 0.45, tightR: 0.35, browInL: 0.35, browInR: 0.45 }, 1)
    } else if (state === 'grab') {
      look = 1
      this.mix({ teeth: 0.6, browInL: 0.5, browInR: 0.4, fierce: 0.5 }, 1)
    } else if (state === 'jump2' || state === 'wall_kick' || state === 'airdash' || state === 'firedash' || state === 'blinkstep') {
      this.mix({ blow: 0.35, browInL: 0.25, browInR: 0.25 }, 1 - smooth(t / 0.4))
    } else if (state === 'land_hard' || state === 'land_roll') {
      this.mix({ teeth: 0.7, tightL: 0.5, tightR: 0.5, browInL: 0.4, browInR: 0.4 }, 1 - smooth(t / 0.45))
    }

    // --- 3. what is done to him
    const react = i.reactT ?? 999
    if (react < this.lastReact) {
      this.kind = (this.kind + 1 + Math.floor(this.rnd() * 2)) % 3
      this.side = (i.reactDir ?? 0) === 1 ? -1 : (i.reactDir ?? 0) === 3 ? 1 : this.rnd() < 0.5 ? 1 : -1
      this.kick()
    }
    this.lastReact = react
    if (q.around.thrown || state === 'knock_fly') {
      // he flies and cannot stop it: he cries out, looks around, bites, cries out again
      blinks = false
      this.hush(0.05)
      const cry = life.cry >= 0 ? life.cry : 0.5 + 0.5 * Math.sin(c * 2.9 + this.kind * 2), far = q.around.thrown
      this.mix({ wide: 0.85, small: 0.45, browSad: 0.55, browUpL: 0.45, browUpR: 0.30 }, 1)
      this.mix({ open: 0.85 * cry, teeth: 0.65 * (1 - cry), round: 0.2 * cry }, far ? 1 : 0.8)
      // the wind is in his eyes
      this.mix(this.side > 0 ? { tightL: 0.45 } : { tightR: 0.45 }, 0.5 + 0.5 * Math.sin(c * 1.7))
    } else if (state === 'stagger' || state === 'guard_break' || state === 'held') {
      blinks = false
      const hit = state === 'held' ? 0.5 : Math.exp(-react / 60 / 0.16), s = this.side
      this.hush(0.1)
      if (state !== 'held' && (i.reactH ?? 1) === 0) {
        // a blow to the belly: the air goes out, the eyes stand open
        this.mix({ wide: 0.8 * hit, small: 0.5 * hit, round: 0.4 + 0.6 * hit, browSad: 0.8, tightL: 0.4 * (1 - hit), tightR: 0.55 * (1 - hit) }, 1)
      } else if (this.kind === 0) {
        this.mix({ blinkL: 0.95 * hit, blinkR: 0.95 * hit, browInL: 0.9, browInR: 0.8, teeth: 0.9 }, 1)
        this.mix(s > 0 ? { blinkL: 0.7, tightR: 0.5 } : { blinkR: 0.7, tightL: 0.5 }, 1 - hit)
      } else if (this.kind === 1) this.mix(s > 0 ? { blinkL: 1, tightR: 0.65, browInL: 1, browInR: 0.4, browUpR: 0.2, teeth: 0.85, frown: 0.3 } : { blinkR: 1, tightL: 0.65, browInR: 1, browInL: 0.4, browUpL: 0.2, teeth: 0.85, frown: 0.3 }, 1)
      else this.mix({ open: 0.75 * hit, snarl: 0.5 * (1 - hit), wide: 0.4 * hit, browSad: 0.7, tightL: 0.5 * (1 - hit), tightR: 0.6 * (1 - hit) }, 1)
    } else if (state === 'knocked_down') {
      blinks = false
      this.hush(0.1)
      const wake = smooth((t - 0.35) / 0.4)
      this.mix({ blinkL: 1 - 0.55 * wake, blinkR: 1 - 0.8 * wake, browInL: 0.8, browInR: 0.6, browSad: 0.3, teeth: 0.8 }, 1)
    } else if (state === 'getup') {
      this.mix({ teeth: 0.6, tightL: 0.5, tightR: 0.25, browInL: 0.6, browInR: 0.5, fierce: 0.4 }, 1 - 0.4 * smooth(t / 0.6))
    } else if (state === 'ko') {
      // the shock, and then it leaves him: the lids fall, not at the same time, the jaw goes loose
      blinks = false
      this.hush(0)
      const out = smooth((t - 0.35) / 0.8)
      this.mix({ wide: 0.8, small: 0.5, browSad: 0.8, open: 0.7 }, 1 - out)
      this.mix({ blinkL: smooth((t - 0.45) / 0.7), blinkR: smooth((t - 0.6) / 0.8), browSad: 0.4, open: 0.26 }, out)
    } else if (state === 'victory') {
      this.hush(0.15)
      const k = smooth((t - 0.3) / 0.4)
      this.mix(me.win, k)
      this.mix({ open: 0.3 }, (1 - k) * 0.6)
    } else if (state === 'respawn' || state === 'pound_start') this.mix({ fierce: 0.6, browInL: 0.6, browInR: 0.6, frown: 0.3 }, 1)

    // --- 4. the eyes
    this.eyes(q, dt, look, blinks)

    // --- 5. parts that pull at the same skin share it
    const g = (s: Shape): number => to[IX[s]]!
    const bl = clamp(g('blinkL'), 0, 1), br = clamp(g('blinkR'), 0, 1), happy = clamp(g('happy'), 0, 1)
    to[IX.happy] = happy
    to[IX.blinkL] = bl * (1 - happy)
    to[IX.blinkR] = br * (1 - happy)
    to[IX.tightL]! *= (1 - bl) * (1 - happy)
    to[IX.tightR]! *= (1 - br) * (1 - happy)
    const shut = Math.max(bl, br, happy)
    for (const s of ['wide', 'fierce', 'sad'] as const) to[IX[s]]! *= 1 - shut
    let sum = 0
    for (const s of MOUTH) sum += Math.max(0, g(s))
    if (sum > 1.1) for (const s of MOUTH) to[IX[s]]! *= 1.1 / sum
    // --- 6. springs, and out to the meshes
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      for (let n = 0; n < N; n++) {
        const w = SPEED[n]!
        this.vel[n]! += (w * w * (clamp(to[n]!, -1, 1.15) - this.now[n]!) - 2 * 0.82 * w * this.vel[n]!) * h
        this.now[n]! += this.vel[n]! * h
      }
    }
    for (const m of this.meshes) for (let n = 0; n < N; n++) {
      const a = m.at[n]!
      if (a >= 0) {
        const x = this.now[n]!
        // a shape that does nothing costs nothing
        m.influence[a] = n === IX.lookX || n === IX.lookY ? x : x < 0.004 ? 0 : x
      }
    }
    this.last = state
    this.lastU = attack ? this.u(i) : 0
  }

  private u(i: AnimIn): number {
    return i.actDur > 0 ? clamp(i.actT / i.actDur, 0, 1) : 0
  }

  /** A blow: the lids are down in the same moment. */
  private kick(): void {
    this.now[IX.blinkL] = Math.max(this.now[IX.blinkL]!, 0.5)
    this.now[IX.blinkR] = Math.max(this.now[IX.blinkR]!, 0.5)
    this.blinkT = 9
    this.blinkIn = 0.7 + this.rnd()
  }

  private eyes(q: FaceIn, dt: number, look: number, blinks: boolean): void {
    const to = this.to
    // the eyes jump from point to point: between the face and the hands of the enemy, or over the place when nobody is near
    this.jumpIn -= dt
    let far = 0
    if (this.jumpIn <= 0) {
      const wild = q.around.thrown || q.state === 'knock_fly', a = wild ? 0.5 : q.life.alert > 0.4 ? 0.07 : 0.42
      this.jumpIn = wild ? 0.14 + this.rnd() * 0.3 : (0.35 + this.rnd() * 1.5) * (q.life.alert > 0.4 ? 0.8 : 1.5)
      const x = (this.rnd() * 2 - 1) * a, y = (this.rnd() * 2 - 1.2) * a * 0.5
      far = Math.hypot(x - this.jx, y - this.jy)
      this.jx = x
      this.jy = y
    }
    const on = q.life.alert > 0.1 || look > 0 ? 1 : 0
    const gx = clamp(q.yaw * on + this.jx * (1 - 0.7 * look), -0.62, 0.62), gy = clamp(q.pitch * on + this.jy * (1 - 0.7 * look), -0.45, 0.4)
    far = Math.max(far, Math.hypot(gx - this.gx, gy - this.gy))
    this.gx = gx
    this.gy = gy
    to[IX.lookX] = gx / 0.62
    to[IX.lookY] = gy / 0.45
    // the upper lid goes with the eye: down when he looks down
    if (gy < 0) {
      to[IX.blinkL]! += -gy * 0.35
      to[IX.blinkR]! += -gy * 0.35
    }
    // --- blinks: fast down, slower up, often with a jump of the eyes, sometimes two
    this.blinkIn -= dt
    this.blinkT += dt
    if (blinks && this.blinkT > 0.4 && (this.blinkIn < 0 || (far > 0.42 && this.rnd() < 0.5))) {
      this.blinkT = 0
      this.again = !this.again && this.rnd() < 0.18
      this.blinkIn = this.again ? 0.32 : 1.6 + this.rnd() * this.rnd() * 6
    }
    const b = this.blinkT < 0.07 ? smooth(this.blinkT / 0.05) : 1 - smooth((this.blinkT - 0.07) / 0.15)
    if (b > 0) {
      to[IX.blinkL] = Math.max(to[IX.blinkL]!, b)
      to[IX.blinkR] = Math.max(to[IX.blinkR]!, b * 0.98)
      to[IX.browInL]! += 0.06 * b
    }
  }
}
