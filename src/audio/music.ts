// Generative background loop: festival drums, a plucked string and a flute on a
// D minor pentatonic scale. 16th-note scheduler with a short look-ahead.
// `intensity` 0..1 adds drums and movement in combat.
import type { Synth, Out } from './synth'

const BPM = 112
const STEP = 60 / BPM / 4
const SCALE = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46]
// scale degrees per 16th, -1 = rest. Two call-and-answer phrases of 4 bars each.
const PLUCK: number[][] = [
  [5, -1, -1, 7, -1, -1, 8, -1, 7, -1, 5, -1, -1, -1, 3, -1],
  [4, -1, -1, 5, -1, -1, 3, -1, -1, -1, 2, -1, 3, -1, -1, -1],
  [5, -1, -1, 7, -1, -1, 8, -1, 9, -1, 8, -1, 7, -1, 5, -1],
  [7, -1, 5, -1, 3, -1, -1, -1, 5, -1, -1, -1, -1, -1, -1, -1],
]
// flute: [step, degree, length in steps] per bar of the second phrase
const FLUTE: [number, number, number][][] = [
  [[0, 8, 6], [8, 9, 3], [12, 8, 4]],
  [[0, 7, 8], [10, 5, 6]],
  [[0, 8, 4], [4, 9, 4], [8, 10, 6]],
  [[0, 8, 12]],
]
const BASS = [0, 0, 4, 3] // one root per bar

export class Music {
  intensity = 0
  /** 0..1: somebody is in a form of level 3 or more. Adds war drums and a driving bass. */
  fury = 0
  private step = 0
  private next = 0

  constructor(private readonly synth: Synth, private readonly out: Out) {}

  /** Schedule everything up to 0.25 s ahead. Call often (about every 60 ms). */
  pump(): void {
    const now = this.synth.ctx.currentTime
    if (this.next < now) this.next = now + 0.05
    while (this.next < now + 0.25) {
      this.play(this.step, this.next - now)
      this.step = (this.step + 1) % (16 * 16)
      this.next += STEP
    }
  }

  private play(n: number, at: number): void {
    const s = this.synth
    const o = this.out
    const i = n % 16
    const bar = Math.floor(n / 16)
    const section = Math.floor(bar / 4) // 0 intro, 1 pluck, 2 pluck + flute, 3 answer
    const u = this.fury
    const k = Math.max(this.intensity, u * 0.85)
    // big drum
    if (i === 0 || i === 10 || (k > 0.45 && (i === 6 || i === 8)) || (k > 0.7 && bar % 4 === 3 && i > 11)) {
      s.tone(o, { f: 96, to: 46, dur: 0.34, gain: i === 0 ? 0.42 : 0.28, at })
      s.hiss(o, { f: 300, to: 80, dur: 0.1, gain: 0.2, type: 'lowpass', at })
    }
    if (u > 0.3) {
      // low toms in a running pattern, and a bass that pushes on every eighth
      if ([2, 3, 6, 9, 11, 14, 15].includes(i)) s.tone(o, { f: i % 3 ? 128 : 104, to: 62, dur: 0.16, gain: 0.2 * u, at })
      if (i % 2 === 0) s.tone(o, { f: SCALE[BASS[bar % 4]!]! / 2, dur: 0.13, gain: 0.15 * u, type: 'sawtooth', lp: 700, at })
      if (i === 0 && bar % 2 === 0) s.hiss(o, { f: 5200, to: 2600, dur: 0.9, gain: 0.07 * u, type: 'highpass', at })
    }
    // rim and shaker
    if (i === 4 || i === 12) s.hiss(o, { f: 1900, dur: 0.06, gain: 0.09 + k * 0.08, q: 3, at })
    if (i % 2 === 0 || k > 0.55) s.hiss(o, { f: 7000, dur: 0.035, gain: (i % 4 === 2 ? 0.05 : 0.025) + k * 0.02, type: 'highpass', at })
    // bass drone
    if (i === 0) s.tone(o, { f: SCALE[BASS[bar % 4]!]! / 2, dur: STEP * 15, gain: 0.12, type: 'triangle', attack: 0.08, at })
    // plucked string
    if (section >= 1 || bar >= 2) {
      const d = PLUCK[bar % 4]![i]!
      if (d >= 0) {
        const f = SCALE[d]! * (section === 3 ? 0.5 : 1)
        s.tone(o, { f, dur: 0.5, gain: 0.12, type: 'sawtooth', lp: f * 7, at })
        s.tone(o, { f: f * 2.003, dur: 0.22, gain: 0.04, type: 'triangle', at })
      }
    }
    if (section === 2 || (section === 3 && k > 0.4)) {
      for (const [st, d, len] of FLUTE[bar % 4]!) {
        if (st !== i) continue
        s.tone(o, { f: SCALE[d]!, dur: len * STEP * 1.15, gain: 0.085, at, attack: 0.07, vib: 5 })
        s.hiss(o, { f: SCALE[d]! * 2, dur: len * STEP * 0.7, gain: 0.018, q: 9, at, attack: 0.05 })
      }
    }
    if (k > 0.3 && i % 4 === 2) s.tone(o, { f: SCALE[BASS[bar % 4]!]!, dur: 0.16, gain: 0.07 * k, type: 'square', lp: 900, at })
  }
}
