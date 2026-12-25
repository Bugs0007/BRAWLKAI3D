// Sound effects, all procedural. `w` is a loudness-weight 0..1. The weight of the fight comes from heavy.ts (s.hit):
// low, short and dark. No rising beeps, no bells in the fight.
import type { Synth, Out } from './synth'

export type ElementSound = 'fire' | 'water' | 'earth' | 'air' | 'spark' | 'blade' | 'bolt' | 'shadow'

export const sfx = {
  whoosh(s: Synth, o: Out, w: number): void {
    // a limb that moves air: dark and short, not a whistle
    s.hit(o, 'gust', 0.2 + w * 0.32, 2.5 - w * 1.2, 0, 900 + w * 900)
  },
  punch(s: Synth, o: Out, w: number): void {
    s.hit(o, 'thump', 0.65 + w * 0.35, 1.2 - w * 0.3)
    if (w > 0.4) s.hit(o, 'slam', 0.35 + w * 0.5, 1.25 - w * 0.3)
    if (w > 0.75) s.hit(o, 'boom', 0.35, 1.3)
  },
  /** The big blow: he flies. A hit, a hole of air, and the sub bass that follows him. */
  smash(s: Synth, o: Out, w: number): void {
    s.hit(o, 'slam', 0.9, 0.9)
    s.hit(o, 'thump', 0.7, 0.95)
    s.hit(o, 'boom', 0.35 + w * 0.3, 1.05, 0.03)
    s.hit(o, 'gust', 0.6, 0.8, 0.08)
  },
  block(s: Synth, o: Out): void {
    s.hit(o, 'thump', 0.6, 1.35)
    s.hit(o, 'wood', 0.3, 0.8, 0, 1600)
    // dull metal, far below a bell
    for (const [f, g] of [[212, 0.12], [347, 0.08], [561, 0.05]] as const) s.tone(o, { f, to: f * 0.97, dur: 0.22, gain: g, type: 'triangle', lp: 1400 })
  },
  shatter(s: Synth, o: Out, w: number): void {
    s.hit(o, 'slam', 0.6 + w * 0.3, 1.1)
    s.hit(o, 'stone', 0.5, 1.5)
    s.hiss(o, { f: 4200, to: 1400, dur: 0.16 + w * 0.14, gain: 0.14, type: 'highpass' })
  },
  crumble(s: Synth, o: Out, w: number): void {
    s.hit(o, 'stone', 0.35 + w * 0.5, 1.25 - w * 0.45)
    if (w > 0.5) {
      s.hit(o, 'wood', 0.45, 0.85, 0.04)
      s.hit(o, 'slam', 0.45 * w, 0.8)
    }
  },
  thud(s: Synth, o: Out, w: number): void {
    s.hit(o, 'thump', 0.35 + w * 0.6, 1.1 - w * 0.4, 0, 1200 + w * 2500)
    if (w > 0.6) s.hit(o, 'slam', w * 0.7, 0.85)
  },
  explosion(s: Synth, o: Out, w: number): void {
    s.hit(o, 'boom', 0.55 + w * 0.45, 1.25 - w * 0.4)
    if (w > 0.45) s.hit(o, 'slam', 0.5 * w, 0.8)
    s.hit(o, 'stone', 0.25, 0.9, 0.18, 2200)
  },
  cast(s: Synth, o: Out, e: ElementSound, w: number): void {
    const g = 0.45 + w * 0.4, r = 1.25 - w * 0.4
    if (e === 'fire') s.hit(o, 'flame', g, r)
    else if (e === 'water') {
      s.hit(o, 'splash', g * 0.9, r)
      s.hit(o, 'gust', g * 0.5, r)
    } else if (e === 'earth') {
      s.hit(o, 'stone', g, r * 0.8)
      s.hit(o, 'slam', g * 0.6, 0.75, 0.03)
    } else if (e === 'air') {
      s.hit(o, 'gust', g, r * 0.7)
      s.hit(o, 'gust', g * 0.6, r * 1.1, 0.12)
    } else if (e === 'bolt') sfx.crack(s, o, 0.35 + w * 0.65)
    else if (e === 'shadow') {
      // the air is pulled in, then a dull weight
      s.hiss(o, { f: 900, to: 180, dur: 0.34, gain: 0.3 * g + 0.1, type: 'lowpass', attack: 0.24 })
      s.tone(o, { f: 92, to: 41, dur: 0.6, gain: 0.3, type: 'sawtooth', lp: 380, attack: 0.05, vib: 6 })
      s.hit(o, 'thump', g * 0.8, 0.6, 0.18)
      s.hit(o, 'roar', g * 0.22, 0.55, 0.1, 600)
    } else if (e === 'blade') {
      s.hit(o, 'gust', g * 0.8, 1.7)
      s.hiss(o, { f: 2600, to: 4600, dur: 0.13, gain: 0.12, q: 3, attack: 0.02 })
      s.tone(o, { f: 1240, to: 1210, dur: 0.24, gain: 0.025, type: 'triangle' })
    } else {
      s.tone(o, { f: 48, to: 96, dur: 0.4, gain: 0.3, type: 'sawtooth', lp: 620, attack: 0.08 })
      s.hit(o, 'gust', g * 0.8, r * 0.8)
      s.hit(o, 'thump', g * 0.6, 0.8, 0.05)
    }
  },
  /** Lightning: a dry crack of a few milliseconds, then thunder that rolls away. */
  crack(s: Synth, o: Out, w: number): void {
    s.hiss(o, { f: 5200, to: 900, dur: 0.05, gain: 0.3 + w * 0.3, type: 'highpass', attack: 0.001 })
    for (let k = 0; k < 3; k++) s.hiss(o, { f: 2600 - k * 500, dur: 0.028, gain: 0.26 * w + 0.1, q: 1.2, at: 0.035 + k * 0.045, attack: 0.001 })
    s.hit(o, 'slam', 0.35 + w * 0.5, 1.15 - w * 0.2)
    s.hit(o, 'boom', 0.25 + w * 0.6, 1.05 - w * 0.35, 0.05)
  },
  beam(s: Synth, o: Out): void {
    s.hit(o, 'boom', 0.55, 1.1)
    s.hit(o, 'flame', 0.6, 0.8)
    s.tone(o, { f: 58, to: 49, dur: 0.9, gain: 0.34, type: 'sawtooth', lp: 900, attack: 0.03, vib: 3 })
    s.tone(o, { f: 87, to: 73, dur: 0.85, gain: 0.16, type: 'sawtooth', lp: 1300, attack: 0.05, vib: 5 })
  },
  dash(s: Synth, o: Out): void {
    s.hit(o, 'gust', 0.55, 1.35)
    s.hit(o, 'thump', 0.28, 0.9, 0, 500)
  },
  blink(s: Synth, o: Out): void {
    s.hit(o, 'gust', 0.5, 1.9)
    s.hit(o, 'thump', 0.4, 0.7, 0.06, 420)
  },
  jump(s: Synth, o: Out, second: boolean): void {
    s.hit(o, 'gust', second ? 0.34 : 0.22, second ? 1.7 : 2.1, 0, 1300)
    if (!second) s.hit(o, 'thump', 0.16, 1.2, 0, 380)
  },
  step(s: Synth, o: Out, w: number): void {
    s.hiss(o, { f: 1100 + w * 500, to: 260, dur: 0.055, gain: 0.07 + w * 0.09, type: 'lowpass', attack: 0.002 })
  },
  ko(s: Synth, o: Out): void {
    s.hit(o, 'slam', 0.9, 0.85)
    s.hit(o, 'boom', 0.75, 0.75)
    s.hit(o, 'thump', 0.7, 0.55, 0.42)
    // a low chord far away, like a horn over the valley
    for (const [i, f] of [49, 73.4, 98].entries()) s.tone(o, { f, to: f * 0.97, dur: 2.2 - i * 0.2, gain: 0.2 - i * 0.04, type: 'sawtooth', lp: 480, at: 0.08, attack: 0.25 })
  },
  chime(s: Synth, o: Out, base: number): void {
    for (const [i, m] of [0.5, 0.75, 1].entries()) s.tone(o, { f: base * m * 0.5, dur: 0.9, gain: 0.07, at: i * 0.03, attack: 0.08, type: 'triangle', lp: 1200 })
    s.hit(o, 'gust', 0.25, 1.3)
  },
  power(s: Synth, o: Out): void {
    s.hit(o, 'boom', 0.7, 0.9)
    s.hit(o, 'slam', 0.7, 0.8)
    s.tone(o, { f: 41, to: 82, dur: 1.2, gain: 0.34, type: 'sawtooth', lp: 900, attack: 0.3, vib: 2 })
    s.hit(o, 'gust', 0.6, 0.6)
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
      for (let k = 0; k < 5; k++) s.hit(o, 'splash', 0.12 + k * 0.05, 1.3, 0.1 + k * 0.12, 900)
    } else if (e === 'earth') {
      s.hiss(o, { f: 130, to: 480, dur: d, gain: 0.7, type: 'lowpass', rate: 0.45, attack: d * 0.7 })
      for (let k = 0; k < 6; k++) s.hiss(o, { f: 420 + k * 130, dur: 0.05, gain: 0.3, q: 6, at: 0.08 + k * 0.11, attack: 0.001 })
    } else if (e === 'air') s.hiss(o, { f: 420, to: 3000, dur: d, gain: 0.4, q: 4.5, attack: d * 0.75 })
    else if (e === 'bolt') for (let k = 0; k < 9; k++) s.hiss(o, { f: 3000 + (k % 3) * 900, dur: 0.03, gain: 0.12 + k * 0.03, q: 1.5, type: 'highpass', at: 0.05 + k * 0.08 - k * k * 0.002, attack: 0.001 })
    else if (e === 'shadow') s.hiss(o, { f: 1600, to: 160, dur: d, gain: 0.5, type: 'lowpass', attack: d * 0.8 })
    else if (e === 'blade') s.hiss(o, { f: 2200, to: 7000, dur: d, gain: 0.2, q: 5, attack: d * 0.8 })
    else s.hiss(o, { f: 500, to: 4600, dur: d, gain: 0.28, q: 1.4, attack: d * 0.8 })
  },
  /** The new form is there: one hit that you feel, the element's own voice in it, and a long chord. */
  awaken(s: Synth, o: Out, e: ElementSound, lv: number): void {
    const w = lv / 4
    s.hit(o, 'slam', 1, 0.72)
    s.hit(o, 'boom', 0.8 + w * 0.2, 0.85 - w * 0.2)
    s.hit(o, 'roar', 0.25 + w * 0.3, 0.7, 0.05)
    if (e === 'fire') {
      s.hiss(o, { f: 700, to: 2600, dur: 0.9 + w * 0.5, gain: 0.4, q: 0.7, attack: 0.12 })
      for (let k = 0; k < 5; k++) s.hiss(o, { f: 2200 + k * 600, dur: 0.03, gain: 0.2, q: 7, at: 0.25 + k * 0.09 })
    } else if (e === 'water') {
      s.hiss(o, { f: 5200, to: 700, dur: 1.1, gain: 0.45, q: 0.6, at: 0.03 })
      for (let k = 0; k < 5; k++) s.hit(o, 'splash', 0.2, 0.8 + k * 0.1, 0.05 + k * 0.05)
    } else if (e === 'earth') {
      s.hiss(o, { f: 520, to: 70, dur: 1.4 + w * 0.6, gain: 0.9, type: 'lowpass', rate: 0.45, attack: 0.01 })
      for (let k = 0; k < 6; k++) s.hiss(o, { f: 380 + (k % 3) * 260, dur: 0.07, gain: 0.45, q: 5, at: 0.07 + k * 0.085, attack: 0.001 })
    } else if (e === 'air') {
      s.hiss(o, { f: 600, to: 3600, dur: 1, gain: 0.45, q: 3, attack: 0.2 })
      if (lv >= 2) for (let k = 0; k < 3; k++) s.hiss(o, { f: 5200, to: 700, dur: 0.12, gain: 0.5, type: 'highpass', at: k * 0.07, attack: 0.001 })
    } else if (e === 'bolt') {
      sfx.crack(s, o, 1)
      for (let k = 0; k < 2 + lv; k++) s.hiss(o, { f: 4800, to: 900, dur: 0.07, gain: 0.4, type: 'highpass', at: 0.16 + k * 0.11, attack: 0.001 })
      s.hit(o, 'boom', 0.6, 0.55, 0.3)
    } else {
      s.tone(o, { f: 220, to: 55, dur: 0.6, gain: 0.2, type: 'sawtooth', lp: 1600 })
      s.hiss(o, { f: 2600, to: 600, dur: 0.7, gain: 0.35, q: 1 })
    }
    // the chord: a fifth at level 1, a full bright chord at level 4
    const notes = [73.4, 110, 146.8, 220, 293.7].slice(0, 2 + Math.min(3, lv))
    for (const [k, f] of notes.entries()) s.tone(o, { f, dur: 1.3 + lv * 0.25, gain: 0.13 - k * 0.012, type: 'sawtooth', lp: 900 + lv * 260, at: 0.05, attack: 0.05, vib: 3 })
  },
  /** The form is lost: the power runs out downward. */
  formBreak(s: Synth, o: Out): void {
    sfx.shatter(s, o, 0.7)
    s.tone(o, { f: 165, to: 38, dur: 0.85, gain: 0.3, type: 'sawtooth', lp: 900, attack: 0.01 })
    s.hit(o, 'boom', 0.5, 0.9, 0.03)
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
    s.hit(o, 'stone', 0.5, 0.85 + k * 0.05)
    s.tone(o, { f: 38, to: 62 + k * 4, dur: 0.34, gain: 0.3, type: 'triangle', attack: 0.08 })
  },
  /** One stone is sent at the enemy. */
  sling(s: Synth, o: Out, k: number): void {
    const at = k * 0.035
    s.hit(o, 'thump', 0.7, 0.8, at)
    s.hit(o, 'gust', 0.5, 1.1, at)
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
  /** The size of the animal: stone is the biggest, wind the lightest. */
  throat: (e: ElementSound): number => (e === 'earth' ? 0.76 : e === 'water' ? 0.9 : e === 'air' ? 1.12 : e === 'shadow' ? 0.82 : 0.98),
  /** two of them see each other */
  challenge(s: Synth, o: Out, e: ElementSound): void {
    s.hit(o, 'dragon', 1.1, sfx.throat(e))
    s.hit(o, 'dragon', 0.9, sfx.throat(e) * 1.24, 0.75)
    s.hit(o, 'dragon', 0.6, 0.5, 0.2, 380)
    s.hit(o, 'boom', 0.45, 0.7, 0.36)
  },
  /** two of them bite into each other */
  jaws(s: Synth, o: Out, e: ElementSound): void {
    s.hit(o, 'slam', 0.9, 0.8)
    s.hit(o, 'wood', 0.6, 0.8, 0.03)
    s.hit(o, 'boom', 0.4, 1)
    s.hit(o, 'dragon', 0.8, sfx.throat(e) * 1.3, 0.08)
  },
  /** it turns in the air: a short growl */
  growl(s: Synth, o: Out, e: ElementSound): void {
    s.hit(o, 'roar', 0.5, sfx.throat(e) * 0.8, 0, 900)
  },
  /** the last breath */
  fallen(s: Synth, o: Out, e: ElementSound): void {
    s.hit(o, 'dragon', 0.7, sfx.throat(e) * 0.72, 0.04, 1300)
  },
  /** A dragon is called: a deep roar that rises, coloured by its element. */
  roar(s: Synth, o: Out, e: ElementSound): void {
    const big = sfx.throat(e)
    s.hit(o, 'dragon', 1.15, big)
    // the body of it: the same throat again, much deeper and a little later
    s.hit(o, 'dragon', 0.7, big * 0.56, 0.06, 420)
    s.hit(o, 'boom', 0.45, 0.7, 0.36)
    sfx.cast(s, o, e, 0.5)
  },
  /** A body turns into its element. */
  melt(s: Synth, o: Out, e: ElementSound): void {
    s.hiss(o, { f: 500, to: e === 'earth' ? 220 : 2600, dur: 1.1, gain: 0.1, type: 'bandpass', at: 0.8 })
    if (e === 'fire') s.hit(o, 'flame', 0.5, 0.8, 0.9)
    else if (e === 'water') s.hit(o, 'splash', 0.4, 0.75, 1.3)
    else if (e === 'earth') s.hit(o, 'stone', 0.55, 0.9, 0.9)
    else if (e === 'bolt') sfx.crack(s, o, 0.6)
    else s.hit(o, 'gust', 0.6, 0.6, 0.9)
  },
  /** The element runs together in the sky: a rumble that climbs, sec seconds long. */
  gather(s: Synth, o: Out, e: ElementSound, sec: number): void {
    s.tone(o, { f: 38, to: 118, dur: sec, gain: 0.34, type: 'sawtooth', lp: 420, attack: sec * 0.7 })
    s.hiss(o, { f: 240, to: e === 'earth' ? 700 : 2400, dur: sec, gain: 0.2, type: 'bandpass' })
    for (let k = 0; k < 3; k++) sfx.cast(s, o, e, 0.15 + k * 0.15)
  },
  bite(s: Synth, o: Out): void {
    s.hit(o, 'dragon', 0.55, 1.75)
    s.hit(o, 'slam', 0.6, 1.1, 0.02)
    s.hit(o, 'wood', 0.4, 1.3, 0.03)
  },
  burstOf(s: Synth, o: Out, e: ElementSound): void {
    sfx.explosion(s, o, 1)
    if (e === 'water') s.hit(o, 'splash', 0.9, 0.7, 0.03)
    else if (e === 'earth') s.hit(o, 'stone', 0.8, 0.75, 0.05)
    else if (e === 'air') s.hit(o, 'gust', 0.9, 0.5, 0.04)
    else if (e === 'bolt') sfx.crack(s, o, 1)
    else if (e === 'shadow') s.hit(o, 'boom', 0.8, 0.5, 0.05)
    else s.hit(o, 'flame', 0.8, 0.7, 0.04)
  },
  /** Water dies on fire: a long hiss with weight under it. */
  steam(s: Synth, o: Out): void {
    s.hiss(o, { f: 5200, to: 1200, dur: 0.9, gain: 0.2, type: 'bandpass', q: 0.5, attack: 0.02 })
    s.hit(o, 'splash', 0.45, 1.1)
    s.hit(o, 'thump', 0.35, 0.8)
  },
  /** A defence goes up: 1 cloak, 2 shell, 3 stone, 4 mirror. */
  defend(s: Synth, o: Out, kind: number): void {
    s.hit(o, 'gust', 0.6, 0.8)
    if (kind === 1) s.hit(o, 'flame', 0.55, 0.9)
    else if (kind === 2) s.hit(o, 'splash', 0.45, 1.1)
    else if (kind === 3) s.hit(o, 'stone', 0.7, 0.8)
    s.tone(o, { f: 55, to: 82, dur: 0.6, gain: 0.26, type: 'sawtooth', lp: 520, attack: 0.15 })
  },
  /** A defence did its work: 1 absorbed, 2 reflected, 3 thorns, 4 counter. */
  warded(s: Synth, o: Out, kind: number): void {
    s.hit(o, kind === 4 ? 'slam' : 'thump', 0.75, kind === 1 ? 0.7 : 1)
    if (kind === 2) for (const [f, g] of [[294, 0.1], [441, 0.07], [663, 0.04]] as const) s.tone(o, { f, dur: 0.5, gain: g, type: 'triangle' })
    else if (kind === 3) s.hit(o, 'flame', 0.4, 1.4)
    else if (kind === 4) for (const [f, g] of [[392, 0.12], [588, 0.08], [1176, 0.03]] as const) s.tone(o, { f, to: f * 0.99, dur: 0.8, gain: g, type: 'triangle', attack: 0.001 })
  },
  /** Skills on keys 1-4 (slots 4-7): a launch for attacks, a low swell for defence. */
  skill(s: Synth, o: Out, e: ElementSound, slot: number): void {
    if (slot === 4) sfx.cast(s, o, e, 0.45)
    else if (slot === 5) {
      sfx.cast(s, o, e, 0.9)
      s.hit(o, 'slam', 0.45, 0.85, 0.02)
    } else sfx.defend(s, o, 0)
  },
  drum(s: Synth, o: Out, v: number): void {
    s.hit(o, 'thump', 0.6 * v, 0.62, 0, 900)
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
