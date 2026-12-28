// The battle music: an own score for war drums, short strings, horns, choir, koto and bamboo flute in D minor.
// 144 beats a minute, a grid of sixteenths with a short look-ahead. The music follows the fight:
//   calm     drone, koto and flute over a slow drum (menu, long pauses)
//   battle   running strings and drums, the horns come in with the theme
//   peak     full drums, horn stabs, choir (many hits, a fighter in a high form)
// A round of 32 bars: A strings and drums, B the theme, C the drop (half time, choir), D the theme with everything.
import type { Synth, Out } from './synth'
import { makeInst, type Inst } from './score'

const BPM = 144
const STEP = 60 / BPM / 4

/** Chords: root in semitones from D, and the third (3 minor, 4 major). One per bar. */
type Chord = [number, 3 | 4]
const A: Chord[] = [[0, 3], [0, 3], [-4, 4], [-2, 4], [0, 3], [3, 4], [5, 3], [7, 4]]
const B: Chord[] = [[0, 3], [-4, 4], [3, 4], [-2, 4], [5, 3], [0, 3], [1, 4], [7, 4]]
const C: Chord[] = [[-4, 4], [-2, 4], [0, 3], [0, 3], [-4, 4], [-2, 4], [7, 4], [7, 4]]
const FORM = [A, B, C, B]

/** The theme: [step, semitones from D, length in steps] for each bar of B. */
const THEME: [number, number, number][][] = [
  [[0, 0, 6], [6, 7, 4], [10, 5, 2], [12, 3, 4]],
  [[0, 3, 6], [6, 0, 6], [12, -2, 2], [14, 0, 2]],
  [[0, 10, 6], [6, 7, 4], [10, 8, 2], [12, 7, 4]],
  [[0, 5, 8], [8, 2, 4], [12, 5, 4]],
  [[0, 8, 6], [6, 7, 2], [8, 5, 4], [12, 12, 4]],
  [[0, 7, 8], [8, 3, 4], [12, 7, 4]],
  [[0, 8, 6], [6, 5, 6], [12, 1, 4]],
  [[0, 2, 6], [6, 7, 6], [12, 11, 4]],
]
/** The koto of the calm part, D minor pentatonic with one dark note. */
const KOTO: [number, number][][] = [
  [[0, 12], [6, 7], [10, 5]],
  [[4, 3], [8, 0]],
  [[0, 8], [3, 7], [10, 3]],
  [[6, 5], [12, 1], [14, 0]],
]
const FLUTE: [number, number][][] = [[[0, 12]], [], [[0, 15], [10, 12]], [[8, 8]]]
/** Running strings: chord step per sixteenth (0 root, 1 third, 2 fifth, 3 octave). Accents 3-3-3-3-2-2. */
const RUN = [0, 0, 2, 0, 0, 3, 0, 0, 1, 0, 0, 2, 3, 0, 1, 0]
const ACC = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0]

export class Music {
  intensity = 0
  /** 0..1: somebody is in a form of level 3 or more. */
  fury = 0
  /** a match runs: the music never falls back to the calm part for long */
  battle = false
  private step = 0
  private next = 0
  private bank = new Map<Inst, AudioBuffer>()
  private heat = 0
  private turn = 0

  constructor(private readonly synth: Synth, private readonly out: Out) {
    // one instrument after the other, so the first click does not hitch
    const all: Inst[] = ['taiko', 'spicc', 'rim', 'tom', 'koto', 'brass', 'cymbal', 'choir', 'braam', 'flute', 'riser']
    const ctx = synth.ctx, sr = Math.min(ctx.sampleRate, 32000)
    const one = (): void => {
      const k = all.shift()
      if (!k) return
      const d = makeInst(k, sr), b = ctx.createBuffer(1, d.length, sr)
      b.copyToChannel(d as Float32Array<ArrayBuffer>, 0)
      this.bank.set(k, b)
      if (typeof window !== 'undefined' && !(ctx as unknown as { length?: number }).length) window.setTimeout(one, 40)
      else one()
    }
    one()
  }

  /** Schedule everything up to 0.5 s ahead, so a slow frame makes no hole. Call often (about every 60 ms). */
  pump(until = 0.5): void {
    const now = this.synth.ctx.currentTime
    if (this.next === 0) this.next = now + 0.05
    else if (this.next < now) {
      // a long stall: leave out what is missed and stay on the beat
      const n = Math.ceil((now + 0.02 - this.next) / STEP)
      this.step = (this.step + n) % (32 * 16)
      this.next += n * STEP
    }
    while (this.next < now + until) {
      this.play(this.step, this.next)
      this.step = (this.step + 1) % (32 * 16)
      this.next += STEP
    }
  }

  /** One note. semi: semitones from D3. len: seconds, then it is cut softly (0 = rings out). */
  private note(k: Inst, at: number, gain: number, semi = 0, len = 0, pan = 0, lp = 0): void {
    const b = this.bank.get(k)
    if (!b || gain < 0.004) return
    const c = this.synth.ctx, src = c.createBufferSource(), g = c.createGain()
    src.buffer = b
    const rate = 2 ** (semi / 12) * (k === 'taiko' || k === 'tom' || k === 'rim' ? 0.985 + 0.03 * ((this.turn = (this.turn * 7 + 3) % 11) / 11) : 1)
    src.playbackRate.value = rate
    g.gain.setValueAtTime(gain, at)
    const end = len > 0 ? Math.min(len, b.duration / rate) : b.duration / rate
    if (len > 0 && len < b.duration / rate) g.gain.setTargetAtTime(0, at + len, 0.045)
    let tail: AudioNode = g
    if (lp > 0) {
      const f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = lp
      tail = g.connect(f)
    }
    if (pan !== 0) {
      const p = c.createStereoPanner()
      p.pan.value = pan
      tail = tail.connect(p)
    }
    tail.connect(this.out)
    src.connect(g)
    src.start(at)
    src.stop(at + end + (len > 0 ? 0.25 : 0.02))
    src.onended = () => {
      src.disconnect()
      g.disconnect()
      if (tail !== g) tail.disconnect()
    }
  }

  private play(n: number, at: number): void {
    const i = n % 16, bar = Math.floor(n / 16), part = Math.floor(bar / 8), b8 = bar % 8
    // how hot the fight is: up at once, down over some bars
    const want = Math.max(this.battle ? 0.42 : 0, this.intensity, this.fury * 0.95)
    this.heat += (want - this.heat) * (want > this.heat ? 0.16 : 0.012)
    const h = this.heat
    const [root, third] = FORM[part]![b8]!
    const tones = [root, root + third, root + 7, root + 12]
    const drop = part === 2 // half time
    const last = b8 === 7
    const calm = Math.max(0, 1 - h / 0.3)
    const fight = Math.min(1, Math.max(0, (h - 0.15) / 0.3))
    const peak = Math.min(1, Math.max(0, (h - 0.55) / 0.3))

    // --- calm: a drone, koto, flute, one drum
    if (calm > 0) {
      if (i === 0 && bar % 2 === 0) this.note('choir', at, 0.24 * calm, root - 12, 0, 0, 700)
      if (i === 0 && bar % 2 === 0) this.note('taiko', at, 0.3 * calm, -3, 0, 0, 500)
      for (const [s, q] of KOTO[bar % 4]!) if (s === i) this.note('koto', at, 0.34 * calm, q, 0, -0.25)
      if (bar % 8 >= 4) for (const [s, q] of FLUTE[bar % 4]!) if (s === i) this.note('flute', at, 0.12 * calm, q, 1.3, 0.3)
    }
    if (fight <= 0) return

    // --- drums
    const D = 0.5 * fight
    if (drop) {
      if (i === 0) this.note('taiko', at, D * 1.15, -5)
      if (i === 8) this.note('tom', at, D * 0.7, -2)
      if (i === 11 || i === 14) this.note('taiko', at, D * 0.45, 0)
      if (h > 0.5 && i % 4 === 2) this.note('rim', at, 0.12 * fight, 0, 0, 0.3)
    } else {
      if (i === 0 || i === 6 || i === 10) this.note('taiko', at, D * (i === 0 ? 1.1 : 0.72), i === 0 ? -2 : 1)
      if (i === 4 || i === 12) this.note('tom', at, D * 0.62, 3, 0, 0.12)
      if (h > 0.45 && (i === 3 || i === 9 || i === 14)) this.note('tom', at, D * 0.34, 7, 0, -0.3)
      if (h > 0.4 && ACC[i]) this.note('rim', at, 0.24 * fight, i % 6 === 0 ? 0 : 3, 0, 0.35)
      if (peak > 0 && i % 2 === 1) this.note('tom', at, D * 0.24 * peak, 10, 0, i % 4 === 1 ? 0.4 : -0.4)
      if (peak > 0.4 && i % 8 === 0) this.note('taiko', at, D * 0.6 * peak, -7)
    }
    // the last bar of eight: the drums run into the next part
    if (last && i >= 8) this.note(i % 2 ? 'tom' : 'taiko', at, D * (0.3 + (i - 8) * 0.07), i % 2 ? 2 + (i - 8) * 0.5 : 0, 0, (i - 11.5) * 0.08)
    if (last && i === 0) this.note('riser', at, 0.2 * fight)
    if (b8 === 0 && i === 0) this.note('cymbal', at, 0.2 + 0.12 * peak, 0, 0, -0.2)

    // --- running strings
    if (!drop || h > 0.6) {
      const g = (0.4 + 0.16 * peak) * fight * (drop ? 0.55 : 1) * (ACC[i] ? 1.25 : 0.72)
      const q = tones[RUN[i]!]!
      this.note('spicc', at, g, q - 12, STEP * 1.5, -0.3)
      if (part !== 0 || b8 >= 4) this.note('spicc', at, g * 0.62, q, 0, 0.35)
      if (peak > 0.2 && ACC[i]) this.note('spicc', at, g * 0.55 * peak, q + 12, 0, 0.1)
    }
    // --- low horns hold the ground
    if (i === 0 && (drop || b8 % 2 === 0 || h > 0.5)) this.note('brass', at, (drop ? 0.36 : 0.28) * fight, root - 12, STEP * 13, -0.15, 1300)
    if (drop && i === 0 && b8 % 4 === 0) this.note('braam', at, (0.34 + 0.2 * peak) * fight, root)
    if (drop && i === 0) for (const [k, q] of [tones[0]!, tones[1]!, tones[2]!].entries()) this.note('choir', at, 0.27 * fight, q, 0, (k - 1) * 0.4)
    if (drop && h > 0.35) for (const [s, q] of KOTO[bar % 4]!) if (s === i) this.note('koto', at, 0.36, q, 0, -0.3)

    // --- the theme
    if (part === 1 || part === 3) {
      const loud = part === 3 ? 1 : 0.8
      for (const [s, q, len] of THEME[b8]!) {
        if (s !== i) continue
        this.note('brass', at, 0.5 * fight * loud, q, len * STEP * 0.92, 0.12, 2600)
        if (part === 3) this.note('brass', at, 0.27 * fight, q - 12, len * STEP * 0.92, -0.25, 1500)
        if (part === 3 || peak > 0.3) this.note('choir', at, 0.19 * fight, q + 12, len * STEP + 0.1, 0.3)
        if (part === 1 && h < 0.6) this.note('flute', at, 0.13, q, len * STEP, -0.35)
      }
    } else if (part === 0 && peak > 0) {
      // horn stabs answer the strings
      if (i === 6 || i === 12) for (const q of [tones[0]!, tones[2]!]) this.note('brass', at, 0.34 * peak, q, STEP * 1.6, 0.2, 3200)
    }
    if (part === 3 && b8 % 4 === 0 && i === 0) this.note('braam', at, 0.24 * fight * (0.5 + 0.5 * peak), root)
  }

  /** A title comes on the screen: down (a drum and a dark horn), back (it climbs), form (the choir opens). No voice. */
  sting(kind: 'down' | 'back' | 'form', root: number | null = null): void {
    const t = this.synth.ctx.currentTime + 0.03
    if (root !== null) {
      // over a song: its key, and only root and fifth, they fit to every chord
      const r = root > 5 ? root - 12 : root
      this.note('taiko', t, 0.85, kind === 'down' ? -7 : -3)
      if (kind === 'down') this.note('taiko', t + 0.34, 0.6, -9)
      else this.note('cymbal', t, 0.2)
      for (const [k, q] of (kind === 'down' ? [-12, -5, 0] : [0, 7, 12]).entries()) this.note(kind === 'form' ? 'choir' : 'brass', t + (kind === 'back' ? k * 0.13 : 0), 0.2, r + q, 1.4, (k - 1) * 0.3, kind === 'down' ? 1500 : 2600)
      return
    }
    this.note('taiko', t, 0.85, kind === 'down' ? -7 : -3)
    if (kind === 'down') {
      this.note('taiko', t + 0.34, 0.6, -9)
      for (const [k, q] of [-12, 0, 3].entries()) this.note('brass', t, 0.26, q, 1.7, (k - 1) * 0.3, 1500)
    } else if (kind === 'back') {
      for (const [k, q] of [0, 7, 12].entries()) this.note('brass', t + k * 0.13, 0.2, q, 1.2 - k * 0.13, (k - 1) * 0.3, 2600)
      this.note('taiko', t + 0.26, 0.6, 0)
    } else {
      this.note('cymbal', t, 0.2)
      for (const [k, q] of [0, 3, 7, 12].entries()) {
        this.note('choir', t, 0.17, q, 2.1, (k - 1.5) * 0.3)
        if (k < 3) this.note('brass', t, 0.2, q - 12, 1.6, (1 - k) * 0.25, 2200)
      }
    }
  }

  /** The end of a round: full chord, won or lost. */
  finale(win: boolean): void {
    const t = this.synth.ctx.currentTime + 0.05
    const hit = (at: number, chord: readonly number[], g: number, len: number): void => {
      this.note('taiko', at, 0.8 * g, -5)
      this.note('cymbal', at, 0.24 * g)
      for (const [k, q] of chord.entries()) {
        this.note('brass', at, 0.24 * g, q, len, (k - 1) * 0.25, 2600)
        this.note('choir', at, 0.14 * g, q, len, (1 - k) * 0.35)
      }
    }
    if (win) {
      hit(t, [-4, 0, 3], 0.7, 0.36)
      hit(t + 0.42, [-2, 2, 5], 0.8, 0.36)
      hit(t + 0.84, [0, 4, 7, 12], 1, 1.5)
      this.note('braam', t + 0.84, 0.35, 0)
    } else {
      hit(t, [0, 3, 7], 0.7, 0.5)
      hit(t + 0.7, [-4, 0, 3], 0.7, 0.6)
      this.note('braam', t + 0.7, 0.4, -4)
    }
    // the music itself starts again from the beginning after a breath
    this.step = 0
    this.next = t + 3
    this.heat = 0
  }
}
