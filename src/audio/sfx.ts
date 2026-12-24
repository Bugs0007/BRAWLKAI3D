// Sound effects, all procedural. `w` is a loudness-weight 0..1.
import type { Synth, Out } from './synth'

export type ElementSound = 'fire' | 'water' | 'earth' | 'air' | 'spark' | 'blade'

export const sfx = {
  whoosh(s: Synth, o: Out, w: number): void {
    s.hiss(o, { f: 500 + (1 - w) * 500, to: 2600 - w * 1200, dur: 0.11 + w * 0.14, gain: 0.16 + w * 0.14, q: 1.6, attack: 0.04 })
  },
  punch(s: Synth, o: Out, w: number): void {
    s.tone(o, { f: 190 - w * 60, to: 45, dur: 0.09 + w * 0.2, gain: 0.5 + w * 0.3 })
    s.hiss(o, { f: 2600 - w * 1200, to: 400, dur: 0.05 + w * 0.08, gain: 0.3 + w * 0.25, type: 'lowpass', attack: 0.001 })
    if (w > 0.55) {
      s.hiss(o, { f: 3800, dur: 0.05, gain: 0.3, q: 2, attack: 0.001 })
      s.tone(o, { f: 70, to: 32, dur: 0.34, gain: 0.45 })
    }
  },
  block(s: Synth, o: Out): void {
    s.tone(o, { f: 1240, to: 1180, dur: 0.14, gain: 0.13, type: 'triangle' })
    s.tone(o, { f: 1870, dur: 0.09, gain: 0.09 })
    s.hiss(o, { f: 900, dur: 0.06, gain: 0.3, attack: 0.001 })
  },
  shatter(s: Synth, o: Out, w: number): void {
    for (let i = 0; i < 4; i++) s.tone(o, { f: 1800 + i * 640, to: 900 + i * 300, dur: 0.16 + i * 0.03, gain: 0.07, type: 'triangle', at: i * 0.022 })
    s.hiss(o, { f: 5200, to: 1800, dur: 0.22 + w * 0.2, gain: 0.22, type: 'highpass' })
  },
  crumble(s: Synth, o: Out, w: number): void {
    s.hiss(o, { f: 700 + w * 200, to: 150, dur: 0.2 + w * 0.4, gain: 0.3 + w * 0.3, type: 'lowpass', rate: 0.6 })
    for (let i = 0; i < 3; i++) s.hiss(o, { f: 900 + i * 500, dur: 0.045, gain: 0.2, q: 5, at: 0.03 + i * 0.06, attack: 0.001 })
  },
  thud(s: Synth, o: Out, w: number): void {
    s.tone(o, { f: 110, to: 38, dur: 0.14 + w * 0.22, gain: 0.35 + w * 0.4 })
    s.hiss(o, { f: 600, to: 120, dur: 0.14 + w * 0.2, gain: 0.25 + w * 0.3, type: 'lowpass' })
  },
  explosion(s: Synth, o: Out, w: number): void {
    s.hiss(o, { f: 3000, to: 90, dur: 0.5 + w * 0.9, gain: 0.55 + w * 0.3, type: 'lowpass', attack: 0.008 })
    s.tone(o, { f: 92, to: 27, dur: 0.45 + w * 0.6, gain: 0.7 })
    s.hiss(o, { f: 1500, to: 400, dur: 0.25, gain: 0.25, q: 0.6, at: 0.04 })
    for (let i = 0; i < 4; i++) s.hiss(o, { f: 1800 + i * 700, dur: 0.04, gain: 0.12, q: 6, at: 0.14 + i * 0.09 })
  },
  cast(s: Synth, o: Out, e: ElementSound, w: number): void {
    if (e === 'fire') {
      s.hiss(o, { f: 350, to: 1900, dur: 0.42 + w * 0.3, gain: 0.38, type: 'lowpass', attack: 0.07 })
      s.tone(o, { f: 80, to: 150, dur: 0.35, gain: 0.18, type: 'sawtooth', lp: 500, attack: 0.05 })
      for (let i = 0; i < 5; i++) s.hiss(o, { f: 2500 + i * 500, dur: 0.02, gain: 0.16, q: 8, at: 0.05 + i * 0.06 })
    } else if (e === 'water') {
      s.hiss(o, { f: 900, to: 4200, dur: 0.3, gain: 0.16, q: 2.5, attack: 0.05 })
      for (const [i, f] of [1175, 1568, 2349, 3136].entries()) s.tone(o, { f, dur: 0.4, gain: 0.07, at: i * 0.045, vib: 9 })
    } else if (e === 'earth') {
      s.tone(o, { f: 62, to: 44, dur: 0.5, gain: 0.5, type: 'triangle', attack: 0.03 })
      s.hiss(o, { f: 320, to: 110, dur: 0.55, gain: 0.45, type: 'lowpass', rate: 0.5, attack: 0.04 })
      for (let i = 0; i < 4; i++) s.hiss(o, { f: 500 + i * 190, dur: 0.05, gain: 0.3, q: 6, at: 0.06 + i * 0.07 })
    } else if (e === 'air') {
      s.hiss(o, { f: 400, to: 1800, dur: 0.3, gain: 0.3, q: 3, attack: 0.12 })
      s.hiss(o, { f: 1900, to: 700, dur: 0.4, gain: 0.22, q: 4, at: 0.14, attack: 0.08 })
    } else if (e === 'blade') {
      s.hiss(o, { f: 3200, to: 6500, dur: 0.14, gain: 0.2, q: 3, attack: 0.02 })
      s.tone(o, { f: 2100, to: 2050, dur: 0.3, gain: 0.05, type: 'triangle' })
    } else {
      s.tone(o, { f: 220, to: 880, dur: 0.28, gain: 0.14, type: 'sawtooth', lp: 3200, attack: 0.05 })
      s.tone(o, { f: 331, to: 1324, dur: 0.28, gain: 0.08, type: 'square', lp: 2400, attack: 0.05 })
      s.hiss(o, { f: 1200, to: 4000, dur: 0.24, gain: 0.14, q: 2, attack: 0.08 })
    }
  },
  beam(s: Synth, o: Out): void {
    s.tone(o, { f: 130, to: 110, dur: 0.8, gain: 0.2, type: 'sawtooth', lp: 2600, attack: 0.04, vib: 7 })
    s.tone(o, { f: 392, to: 370, dur: 0.75, gain: 0.08, type: 'square', lp: 3000, attack: 0.05, vib: 14 })
    s.hiss(o, { f: 1600, to: 500, dur: 0.85, gain: 0.3, q: 0.7, attack: 0.04 })
  },
  dash(s: Synth, o: Out): void {
    s.hiss(o, { f: 1900, to: 380, dur: 0.26, gain: 0.3, q: 1.3, attack: 0.02 })
    s.tone(o, { f: 240, to: 90, dur: 0.18, gain: 0.14, type: 'triangle' })
  },
  blink(s: Synth, o: Out): void {
    s.tone(o, { f: 1700, to: 420, dur: 0.13, gain: 0.13 })
    s.hiss(o, { f: 5000, to: 1200, dur: 0.12, gain: 0.15, type: 'highpass' })
  },
  jump(s: Synth, o: Out, second: boolean): void {
    s.hiss(o, { f: second ? 800 : 420, to: second ? 2400 : 1300, dur: 0.13, gain: 0.12, q: 1.2, attack: 0.02 })
    s.tone(o, { f: second ? 260 : 170, to: second ? 480 : 300, dur: 0.11, gain: 0.07, type: 'triangle' })
  },
  step(s: Synth, o: Out, w: number): void {
    s.hiss(o, { f: 1100 + w * 500, to: 260, dur: 0.055, gain: 0.07 + w * 0.09, type: 'lowpass', attack: 0.002 })
  },
  ko(s: Synth, o: Out): void {
    s.tone(o, { f: 120, to: 30, dur: 0.9, gain: 0.85 })
    s.hiss(o, { f: 2400, to: 100, dur: 0.8, gain: 0.45, type: 'lowpass' })
    for (const [i, f] of [196, 277, 415, 523].entries()) s.tone(o, { f, to: f * 0.985, dur: 1.5 - i * 0.2, gain: 0.09 - i * 0.012, type: 'triangle', at: 0.02 })
  },
  chime(s: Synth, o: Out, base: number): void {
    for (const [i, m] of [1, 1.2, 1.5, 2, 2.4].entries()) s.tone(o, { f: base * m, dur: 0.45, gain: 0.09, at: i * 0.055 })
  },
  power(s: Synth, o: Out): void {
    s.tone(o, { f: 90, to: 360, dur: 0.9, gain: 0.22, type: 'sawtooth', lp: 2200, attack: 0.3 })
    s.hiss(o, { f: 300, to: 3500, dur: 0.9, gain: 0.26, q: 1.2, attack: 0.5 })
    for (const [i, f] of [587, 880, 1175].entries()) s.tone(o, { f, dur: 0.8, gain: 0.07, at: 0.6 + i * 0.05 })
  },
  /**
   * The power comes in before a new form: 0.8 s that rise and get tighter, then nothing (the held breath).
   * lv 1..4 makes it deeper and wider. The sound engine opens and closes the silence.
   */
  charge(s: Synth, o: Out, e: ElementSound, lv: number): void {
    const d = 0.8, root = 55 / (1 + lv * 0.08)
    s.tone(o, { f: root, to: root * 4, dur: d, gain: 0.26 + lv * 0.03, type: 'sawtooth', lp: 1500, attack: d * 0.8, vib: 4 })
    s.tone(o, { f: root * 1.5, to: root * 6.05, dur: d, gain: 0.12 + lv * 0.02, type: 'square', lp: 1300, attack: d * 0.85 })
    if (lv >= 3) s.tone(o, { f: root * 2.02, to: root * 8, dur: d, gain: 0.1, type: 'sawtooth', lp: 2600, attack: d * 0.9, vib: 12 })
    // a pulse that gets faster, like a heart
    let t = 0.02
    for (let k = 0; k < 7; k++) {
      s.tone(o, { f: 82 + k * 9, to: 40, dur: 0.11, gain: 0.2 + k * 0.045, at: t })
      t += 0.2 - k * 0.021
    }
    if (e === 'fire') s.hiss(o, { f: 240, to: 2600, dur: d, gain: 0.42, type: 'lowpass', attack: d * 0.8 })
    else if (e === 'water') {
      s.hiss(o, { f: 380, to: 3400, dur: d, gain: 0.3, q: 2.4, attack: d * 0.75 })
      for (let k = 0; k < 5; k++) s.tone(o, { f: 740 * (1 + k * 0.25), to: 1100 * (1 + k * 0.25), dur: 0.2, gain: 0.05, at: 0.15 + k * 0.12, vib: 10 })
    } else if (e === 'earth') {
      s.hiss(o, { f: 130, to: 480, dur: d, gain: 0.7, type: 'lowpass', rate: 0.45, attack: d * 0.7 })
      for (let k = 0; k < 6; k++) s.hiss(o, { f: 420 + k * 130, dur: 0.05, gain: 0.3, q: 6, at: 0.08 + k * 0.11, attack: 0.001 })
    } else if (e === 'air') s.hiss(o, { f: 420, to: 3000, dur: d, gain: 0.4, q: 4.5, attack: d * 0.75 })
    else if (e === 'blade') s.hiss(o, { f: 2200, to: 7000, dur: d, gain: 0.2, q: 5, attack: d * 0.8 })
    else s.hiss(o, { f: 500, to: 4600, dur: d, gain: 0.28, q: 1.4, attack: d * 0.8 })
  },
  /** The new form is there: one hit that you feel, the element's own voice in it, and a long chord. */
  awaken(s: Synth, o: Out, e: ElementSound, lv: number): void {
    const w = lv / 4
    s.hiss(o, { f: 7000, to: 900, dur: 0.07, gain: 0.8, type: 'highpass', attack: 0.001 })
    s.tone(o, { f: 150, to: 26, dur: 0.75 + w * 0.7, gain: 1, attack: 0.002 })
    s.tone(o, { f: 74, to: 31, dur: 1.1 + w * 0.8, gain: 0.55, type: 'triangle', attack: 0.002 })
    s.hiss(o, { f: 3600, to: 80, dur: 0.9 + w, gain: 0.75, type: 'lowpass', attack: 0.003 })
    if (e === 'fire') {
      s.hiss(o, { f: 700, to: 2600, dur: 0.9 + w * 0.5, gain: 0.4, q: 0.7, attack: 0.12 })
      for (let k = 0; k < 5; k++) s.hiss(o, { f: 2200 + k * 600, dur: 0.03, gain: 0.2, q: 7, at: 0.25 + k * 0.09 })
    } else if (e === 'water') {
      s.hiss(o, { f: 5200, to: 700, dur: 1.1, gain: 0.45, q: 0.6, at: 0.03 })
      for (let k = 0; k < 5; k++) s.tone(o, { f: 1568 + k * 520, to: 1480 + k * 480, dur: 0.5 + k * 0.1, gain: 0.07, type: 'triangle', at: 0.05 + k * 0.04 })
    } else if (e === 'earth') {
      s.hiss(o, { f: 520, to: 70, dur: 1.4 + w * 0.6, gain: 0.9, type: 'lowpass', rate: 0.45, attack: 0.01 })
      for (let k = 0; k < 6; k++) s.hiss(o, { f: 380 + (k % 3) * 260, dur: 0.07, gain: 0.45, q: 5, at: 0.07 + k * 0.085, attack: 0.001 })
    } else if (e === 'air') {
      s.hiss(o, { f: 600, to: 3600, dur: 1, gain: 0.45, q: 3, attack: 0.2 })
      if (lv >= 2) for (let k = 0; k < 3; k++) s.hiss(o, { f: 5200, to: 700, dur: 0.12, gain: 0.5, type: 'highpass', at: k * 0.07, attack: 0.001 })
    } else {
      s.tone(o, { f: 880, to: 220, dur: 0.6, gain: 0.16, type: 'sawtooth', lp: 4200 })
      s.hiss(o, { f: 2600, to: 600, dur: 0.7, gain: 0.35, q: 1 })
    }
    // the chord: a fifth at level 1, a full bright chord at level 4
    const notes = [146.8, 220, 293.7, 440, 587.3].slice(0, 2 + Math.min(3, lv))
    for (const [k, f] of notes.entries()) s.tone(o, { f, dur: 1.3 + lv * 0.25, gain: 0.13 - k * 0.012, type: 'sawtooth', lp: 1900 + lv * 500, at: 0.05, attack: 0.05, vib: 3 })
  },
  /** The form is lost: the power runs out downward. */
  formBreak(s: Synth, o: Out): void {
    sfx.shatter(s, o, 0.7)
    s.tone(o, { f: 440, to: 62, dur: 0.75, gain: 0.26, type: 'sawtooth', lp: 1800, attack: 0.01 })
    s.tone(o, { f: 311, to: 44, dur: 0.85, gain: 0.16, type: 'square', lp: 900, at: 0.03 })
    s.hiss(o, { f: 3000, to: 200, dur: 0.6, gain: 0.25, type: 'lowpass', attack: 0.02 })
  },
  /** The power bar is full. */
  full(s: Synth, o: Out): void {
    for (const [k, f] of [587.3, 880, 1174.7].entries()) {
      s.tone(o, { f, dur: 0.7 - k * 0.08, gain: 0.13, type: 'triangle', at: k * 0.075 })
      s.tone(o, { f: f * 2.01, dur: 0.35, gain: 0.04, at: k * 0.075 })
    }
    s.hiss(o, { f: 5000, to: 9000, dur: 0.35, gain: 0.05, type: 'highpass', attack: 0.12 })
  },
  /** One stone pulls out of the floor. */
  lift(s: Synth, o: Out, k: number): void {
    s.hiss(o, { f: 260 + k * 60, to: 700, dur: 0.24, gain: 0.4, type: 'lowpass', rate: 0.5, attack: 0.09 })
    for (let i = 0; i < 3; i++) s.hiss(o, { f: 620 + i * 240 + k * 50, dur: 0.035, gain: 0.3, q: 7, at: i * 0.05, attack: 0.001 })
    s.tone(o, { f: 70, to: 122 + k * 10, dur: 0.28, gain: 0.3, type: 'triangle', attack: 0.08 })
  },
  /** One stone is sent at the enemy. */
  sling(s: Synth, o: Out, k: number): void {
    const at = k * 0.035
    s.hiss(o, { f: 900, dur: 0.045, gain: 0.5, q: 4, attack: 0.001, at })
    s.tone(o, { f: 175, to: 58, dur: 0.17, gain: 0.45, at })
    s.hiss(o, { f: 700, to: 2300, dur: 0.24, gain: 0.32, q: 1.6, attack: 0.05, at })
  },
  denied(s: Synth, o: Out): void {
    s.tone(o, { f: 220, to: 170, dur: 0.09, gain: 0.1, type: 'square', lp: 900 })
    s.tone(o, { f: 180, to: 140, dur: 0.09, gain: 0.1, type: 'square', lp: 900, at: 0.08 })
  },
  click(s: Synth, o: Out): void {
    s.tone(o, { f: 660, to: 990, dur: 0.07, gain: 0.14, type: 'triangle' })
    s.hiss(o, { f: 3000, dur: 0.025, gain: 0.1, q: 2 })
  },
  hover(s: Synth, o: Out): void {
    s.tone(o, { f: 1320, dur: 0.04, gain: 0.04, type: 'triangle' })
  },
  /** A dragon is called: a deep roar that rises, coloured by its element. */
  roar(s: Synth, o: Out, e: ElementSound): void {
    s.tone(o, { f: 52, to: 150, dur: 1.5, gain: 0.45, type: 'sawtooth', lp: 900, attack: 0.35, vib: 6 })
    s.tone(o, { f: 79, to: 214, dur: 1.4, gain: 0.22, type: 'sawtooth', lp: 1500, attack: 0.45, vib: 11 })
    s.hiss(o, { f: 160, to: 900, dur: 1.5, gain: 0.5, q: 0.8, type: 'lowpass', attack: 0.5 })
    sfx.cast(s, o, e, 1)
  },
  bite(s: Synth, o: Out): void {
    s.hiss(o, { f: 4200, to: 900, dur: 0.07, gain: 0.45, type: 'highpass', attack: 0.001 })
    s.tone(o, { f: 300, to: 60, dur: 0.16, gain: 0.45, type: 'square', lp: 1200 })
    s.hiss(o, { f: 1400, dur: 0.05, gain: 0.35, q: 3, at: 0.06, attack: 0.001 })
  },
  burstOf(s: Synth, o: Out, e: ElementSound): void {
    sfx.explosion(s, o, 1)
    if (e === 'water') s.hiss(o, { f: 4200, to: 500, dur: 1.1, gain: 0.4, q: 0.6, at: 0.05 })
    else if (e === 'earth') sfx.crumble(s, o, 1)
    else if (e === 'air') s.hiss(o, { f: 500, to: 2600, dur: 1, gain: 0.4, q: 2.5, attack: 0.25 })
    else s.hiss(o, { f: 900, to: 200, dur: 1.2, gain: 0.35, type: 'lowpass', attack: 0.1 })
  },
  /** A defence goes up: 1 cloak, 2 shell, 3 stone, 4 mirror. */
  defend(s: Synth, o: Out, kind: number): void {
    if (kind === 1) {
      s.hiss(o, { f: 200, to: 1500, dur: 0.55, gain: 0.4, type: 'lowpass', attack: 0.2 })
      s.tone(o, { f: 110, to: 220, dur: 0.5, gain: 0.14, type: 'sawtooth', lp: 700, attack: 0.2 })
    } else if (kind === 2) {
      for (const [i, f] of [330, 440, 554, 660].entries()) s.tone(o, { f, to: f * 1.7, dur: 0.14, gain: 0.11, at: i * 0.06 })
      s.hiss(o, { f: 700, to: 1800, dur: 0.45, gain: 0.18, q: 2, attack: 0.15 })
    } else if (kind === 3) {
      for (let i = 0; i < 4; i++) s.hiss(o, { f: 420 + i * 230, dur: 0.06, gain: 0.45, q: 6, at: i * 0.055, attack: 0.001 })
      s.tone(o, { f: 90, to: 55, dur: 0.4, gain: 0.45, type: 'triangle', at: 0.16 })
    } else {
      s.hiss(o, { f: 900, to: 3200, dur: 0.4, gain: 0.28, q: 5, attack: 0.15 })
      for (const [i, f] of [1568, 2093, 2637].entries()) s.tone(o, { f, dur: 0.5, gain: 0.06, at: 0.08 + i * 0.04, vib: 14 })
    }
  },
  /** A defence did its work: 1 absorbed, 2 reflected, 3 thorns, 4 counter. */
  warded(s: Synth, o: Out, kind: number): void {
    if (kind === 1) {
      s.tone(o, { f: 520, to: 130, dur: 0.16, gain: 0.35 })
      s.hiss(o, { f: 900, to: 300, dur: 0.14, gain: 0.2, type: 'lowpass' })
    } else if (kind === 2) {
      for (const [f, g] of [[988, 0.14], [1480, 0.1], [2217, 0.06]] as const) s.tone(o, { f, to: f * 1.06, dur: 0.55, gain: g, type: 'triangle' })
      s.hiss(o, { f: 2500, to: 6000, dur: 0.18, gain: 0.18, type: 'highpass' })
    } else if (kind === 3) {
      s.hiss(o, { f: 5200, to: 2600, dur: 0.3, gain: 0.24, type: 'highpass' })
      for (let i = 0; i < 4; i++) s.hiss(o, { f: 3000 + i * 600, dur: 0.02, gain: 0.18, q: 8, at: i * 0.045 })
    } else {
      for (const [f, g] of [[1760, 0.2], [2489, 0.13], [3520, 0.08]] as const) s.tone(o, { f, to: f * 0.99, dur: 0.7, gain: g, type: 'triangle', attack: 0.001 })
      s.hiss(o, { f: 6000, dur: 0.06, gain: 0.45, type: 'highpass', attack: 0.001 })
      s.tone(o, { f: 98, to: 45, dur: 0.3, gain: 0.7 })
    }
  },
  /** Skills on keys 1-4 (slots 4-7): a launch for attacks, a low swell for defence. */
  skill(s: Synth, o: Out, e: ElementSound, slot: number): void {
    if (slot === 4) {
      sfx.cast(s, o, e, 0.3)
      for (let i = 0; i < 3; i++) s.hiss(o, { f: 900, to: 3000, dur: 0.12, gain: 0.2, q: 2, at: i * 0.07, attack: 0.03 })
    } else if (slot === 5) {
      sfx.cast(s, o, e, 0.9)
      sfx.whoosh(s, o, 1)
      s.tone(o, { f: 130, to: 55, dur: 0.35, gain: 0.35 })
    } else {
      s.tone(o, { f: 196, to: 392, dur: 0.3, gain: 0.14, type: 'triangle', attack: 0.08 })
      s.tone(o, { f: 294, to: 588, dur: 0.3, gain: 0.09, type: 'triangle', attack: 0.1 })
    }
  },
  drum(s: Synth, o: Out, v: number): void {
    s.tone(o, { f: 105, to: 48, dur: 0.3, gain: 0.55 * v })
    s.hiss(o, { f: 380, to: 90, dur: 0.12, gain: 0.3 * v, type: 'lowpass', attack: 0.001 })
  },
  fanfare(s: Synth, o: Out, win: boolean): void {
    const notes = win ? [294, 392, 440, 587, 587] : [392, 349, 294, 220, 220]
    for (const [i, f] of notes.entries()) {
      const at = i * 0.17 + (i === 4 ? 0.12 : 0)
      const dur = i === 4 ? 1.4 : 0.3
      s.tone(o, { f, dur, gain: 0.16, type: 'sawtooth', lp: 2400, at, attack: 0.02, vib: 4 })
      s.tone(o, { f: f * 1.5, dur, gain: 0.06, type: 'triangle', at })
      sfx.drum(s, o, 0.6)
    }
  },
}
