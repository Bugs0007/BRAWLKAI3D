// The heavy sounds: made once from maths when the sound starts, then played like samples.
// One hit = a crack (the first 10 ms), a body that drops in pitch (the thump in the chest), grit and a dark tail.
// The soft clip adds overtones, so the bass is also heard on small speakers. No downloaded sounds.

export type Heavy = 'thump' | 'slam' | 'boom' | 'stone' | 'wood' | 'roar' | 'gust' | 'splash' | 'flame' | 'dragon'

type Rnd = () => number
const rng = (seed: number): Rnd => {
  let s = (seed * 7919 + 13) % 2147483647
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
}
const TAU = Math.PI * 2

/** Two one-pole low passes in a row: a soft, dark filter whose edge can move. */
class Low {
  private a = 0
  private b = 0
  constructor(private readonly sr: number) {}
  run(x: number, f: number): number {
    const k = 1 - Math.exp((-TAU * f) / this.sr)
    this.a += (x - this.a) * k
    this.b += (this.a - this.b) * k
    return this.b
  }
}
/** A ringing band pass. */
class Band {
  private l = 0
  private b = 0
  constructor(private readonly sr: number, private readonly damp: number) {}
  run(x: number, f: number): number {
    const k = Math.min(0.9, 2 * Math.sin((Math.PI * f) / this.sr))
    this.l += k * this.b
    this.b += k * (x - this.l - this.damp * this.b)
    return this.b
  }
}

/** Stones or splinters: many short knocks, dense at first. */
function knocks(d: Float32Array, sr: number, n: number, len: number, f0: number, f1: number, damp: number, gain: number, r: Rnd): void {
  for (let k = 0; k < n; k++) {
    const u = Math.abs(r())
    const at = Math.floor(u * u * len * sr), f = f0 + Math.abs(r()) * (f1 - f0)
    const g = gain * (0.3 + 0.7 * Math.abs(r())) * (1 - (u * u * len) / (len * 1.15))
    const b = new Band(sr, damp), m = Math.floor(sr * (0.05 + 14 / f))
    for (let i = 0; i < m && at + i < d.length; i++) d[at + i] = d[at + i]! + b.run(i < 60 ? r() : 0, f) * g * Math.exp((-i / m) * 4)
  }
}

/** A curve through points [x, y, x, y ...], soft between them. */
function curve(p: readonly number[], x: number): number {
  if (x <= p[0]!) return p[1]!
  for (let i = 2; i < p.length; i += 2) if (x < p[i]!) {
    const k = (x - p[i - 2]!) / (p[i]! - p[i - 2]!)
    return p[i - 1]! + (p[i + 1]! - p[i - 1]!) * k * k * (3 - 2 * k)
  }
  return p[p.length - 1]!
}

/**
 * The roar of a dragon, 4.4 seconds. Four throats at once: a growl whose pulses stumble (two of three are weak: that is the rattle),
 * the same an octave below for the chest, a trumpet that breaks over it at the top, and the breath. The mouth opens and closes
 * (three moving formants), the throat is driven hard, and the mountains answer three times.
 */
function makeDragon(sr: number, seed: number): Float32Array {
  const r = rng(seed * 57 + 5), n = Math.floor(4.4 * sr), d = new Float32Array(n), v = 1 + r() * 0.05
  const f1 = new Band(sr, 0.34), f2 = new Band(sr, 0.3), f3 = new Band(sr, 0.42), t1 = new Band(sr, 0.24), t2 = new Band(sr, 0.3)
  const jit = new Low(sr), wob = new Low(sr), air = new Low(sr), chest = new Low(sr), soft = new Low(sr)
  // the shape of it: a short breath in the throat, then it breaks out, holds, and falls down into the chest
  const pitch = [0, 58, 0.16, 74, 0.42, 128, 0.95, 142, 1.6, 112, 2.4, 70, 3.1, 44], loud = [0, 0, 0.05, 0.34, 0.2, 0.42, 0.36, 1, 1.3, 1, 1.9, 0.72, 2.6, 0.4, 3.15, 0]
  const open = [0, 0.1, 0.2, 0.2, 0.5, 1, 1.4, 0.9, 2.2, 0.35, 3, 0.05], top = [0, 0, 0.34, 0, 0.5, 1, 1.15, 0.8, 1.7, 0.15, 2.1, 0]
  let ph = r(), low = 0, scream = 0, beat = 0, weak = 1
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = r(), e = curve(loud, t)
    let y = 0
    if (e > 0) {
      const f = curve(pitch, t) * v * (1 + jit.run(x, 34) * 2.6 + wob.run(x, 5) * 3)
      ph += f / sr
      if (ph >= 1) {
        ph -= 1
        beat++
        weak = beat % 3 === 0 ? 1 : 0.42 + Math.abs(r()) * 0.4
      }
      low += (TAU * f * 0.5) / sr
      scream += (TAU * f * (4.02 + 0.5 * Math.sin(TAU * 7.3 * t)) * (1 + 0.05 * Math.sin(ph * TAU))) / sr
      // a pulse of the throat: opens slowly, closes at once
      const glot = (ph < 0.62 ? ph / 0.62 : (1 - ph) / 0.38 - 0.35 * (1 - ph)) * 2 - 1
      const breath = x * (0.35 + 0.65 * Math.max(0, glot))
      const src = glot * weak * 1.2 + breath * 0.8
      const o = curve(open, t), hi = curve(top, t)
      y = f1.run(src, 210 + 470 * o) * 0.95 + f2.run(src, 620 + 640 * o) * 0.6 + f3.run(src, 2100 + 700 * o) * 0.28 * (0.3 + o)
      y += Math.sin(low) * 1.25 + chest.run(src, 130) * 2.2
      const cry = Math.sin(scream) * 0.7 + Math.sin(scream * 1.503 + 1) * 0.45 + breath * 0.9
      y += (t1.run(cry, 560 + 260 * o) * 0.5 + t2.run(cry, 1500 + 500 * o) * 0.3) * hi
      y += air.run(breath, 1500 + 3200 * o) * 0.8 * (0.3 + 0.7 * o)
      y = Math.tanh(y * 1.9) * e
    }
    d[i] = y
  }
  // the answer of the mountains, darker every time
  const dry = d.slice()
  for (const [s, g] of [[0.31, 0.3], [0.62, 0.2], [1.05, 0.12]] as const) {
    const at = Math.floor(s * sr)
    for (let i = at; i < n; i++) d[i] = d[i]! + soft.run(dry[i - at]!, 900 - s * 420) * g
  }
  return d
}

export function makeHeavy(kind: Heavy, sr: number, seed: number): Float32Array {
  if (kind === 'dragon') return even(makeDragon(sr, seed), sr)
  const r = rng(seed + kind.length * 31 + kind.charCodeAt(0))
  const len = { thump: 0.42, slam: 1.3, boom: 3, stone: 1.5, wood: 0.9, roar: 2.1, gust: 0.7, splash: 1.3, flame: 1.4, dragon: 0 }[kind]
  const n = Math.floor(len * sr), d = new Float32Array(n)
  const l1 = new Low(sr), l2 = new Low(sr), l3 = new Low(sr), b1 = new Band(sr, 0.5), b2 = new Band(sr, 0.4), b3 = new Band(sr, 0.35)
  let ph = 0, ph2 = 0, px = 0
  const v = 1 + r() * 0.06
  if (kind === 'stone') knocks(d, sr, 46, 0.95, 180, 3200, 0.3, 1.9, r)
  if (kind === 'wood') knocks(d, sr, 20, 0.45, 300, 3400, 0.14, 2, r)
  if (kind === 'boom') knocks(d, sr, 26, 1.5, 140, 2200, 0.35, 1.1, r)
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = r(), old = d[i]!
    let y = 0
    const snap = (x - px) * 0.5 // only the top of the noise: the slap of the hit
    px = x
    if (kind === 'thump') {
      ph += (TAU * v * (54 + 120 * Math.exp(-t / 0.022))) / sr
      y = Math.sin(ph) * Math.exp(-t / 0.085) * 1.5 + l1.run(x, 700) * Math.exp(-t / 0.045) * 2.6 + l2.run(x, 4200) * Math.exp(-t / 0.018) * 3.2 + snap * Math.exp(-t / 0.011) * 1.5 + b1.run(x, 260) * Math.exp(-t / 0.06) * 0.25
      y = Math.tanh(y * 1.7)
    } else if (kind === 'slam') {
      ph += (TAU * v * (36 + 150 * Math.exp(-t / 0.035))) / sr
      ph2 += (TAU * v * (72 + 60 * Math.exp(-t / 0.05))) / sr
      y = Math.sin(ph) * Math.exp(-t / 0.34) * 1.6 + Math.sin(ph2) * Math.exp(-t / 0.12) * 0.7
        + l1.run(x, 300 + 1500 * Math.exp(-t / 0.05)) * Math.exp(-t / 0.13) * 2.4 + l2.run(x, 4800) * Math.exp(-t / 0.035) * 3.4 + snap * Math.exp(-t / 0.018) * 1.7 + l3.run(x, 150) * Math.exp(-t / 0.4) * 3
      y = Math.tanh(y * 1.9)
    } else if (kind === 'boom') {
      ph += (TAU * v * (27 + 88 * Math.exp(-t / 0.07))) / sr
      const swell = 1 - 0.35 * Math.exp(-(((t - 0.09) / 0.03) ** 2))
      y = Math.sin(ph) * Math.exp(-t / 0.75) * 1.5 + l1.run(x, 110 + 2600 * Math.exp(-t / 0.11)) * (Math.exp(-t / 0.3) * 2.8 + Math.exp(-t / 1) * 1.1) * swell
        + l2.run(x, 5200) * (Math.exp(-t / 0.05) * 3 + Math.exp(-t / 0.5) * 0.35) + snap * Math.exp(-t / 0.03) * 1.6 + l3.run(x, 90) * Math.exp(-t / 1.1) * 4 * (0.75 + 0.25 * Math.sin(t * 23))
      y = Math.tanh((y + old * 0.5) * 1.6)
    } else if (kind === 'stone') y = Math.tanh((old + l1.run(x, 240) * Math.exp(-t / 0.4) * 3 + l2.run(x, 3800) * (Math.exp(-t / 0.06) * 2 + Math.exp(-t / 0.35) * 0.3) + snap * Math.exp(-t / 0.02)) * 1.4)
    else if (kind === 'wood') y = Math.tanh((old + l1.run(x, 900) * Math.exp(-t / 0.05) * 2 + l3.run(x, 200) * Math.exp(-t / 0.2) * 2) * 1.4)
    else if (kind === 'roar') {
      const e = Math.min(1, t / 0.16) * Math.min(1, (len - t) / 0.9), bend = Math.sin(Math.min(1, t / 1.3) * 2.6)
      ph += (TAU * v * (44 + 34 * bend + l1.run(x, 14) * 160)) / sr
      ph2 += (TAU * (23 + 9 * bend)) / sr
      const throat = ((ph / TAU) % 1) * 2 - 1, rough = 0.55 + 0.45 * Math.sin(ph2)
      const src = (throat * 0.8 + x * 0.55) * rough
      y = b1.run(src, 210 + 190 * bend) * 0.75 + b2.run(src, 520 + 420 * bend) * 0.5 + b3.run(src, 1500 + 700 * bend) * 0.16 + l2.run(src, 160) * 1.6
      y = Math.tanh(y * 2.2) * e
    } else if (kind === 'gust') {
      const e = Math.sin(Math.min(1, t / len) ** 0.7 * Math.PI) ** 1.6
      y = Math.tanh((b1.run(x, 160 + 620 * e) * 0.6 + l1.run(x, 240 + 500 * e) * 1.4) * e * 1.6)
    } else if (kind === 'splash') {
      const e = Math.min(1, t / 0.012)
      y = Math.tanh((l1.run(x, 380 + 4200 * Math.exp(-t / 0.16)) * Math.exp(-t / 0.34) * 2 + l3.run(x, 150) * Math.exp(-t / 0.22) * 3 + b1.run(x, 700 + 260 * Math.sin(t * 31 + l2.run(x, 9) * 90)) * Math.exp(-t / 0.45) * 0.3) * e * 1.3)
    } else {
      // flame: air that is pulled in, then a low roar with a flutter
      const e = Math.min(1, t / 0.07) * Math.exp(-t / 0.5)
      y = Math.tanh((l1.run(x, 260 + 1500 * Math.exp(-t / 0.2)) * 2.2 + l3.run(x, 110) * 3.4) * e * (0.72 + 0.28 * Math.sin(t * 74 + 5 * l2.run(x, 6) * 30)) * 1.5)
    }
    d[i] = y
  }
  return even(d, sr)
}

/** Same loudness for all, no click at the end. */
function even(d: Float32Array, sr: number): Float32Array {
  const n = d.length
  let top = 1e-6
  for (const q of d) top = Math.max(top, Math.abs(q))
  const fade = Math.floor(sr * 0.05)
  for (let i = 0; i < n; i++) d[i] = (d[i]! / top) * 0.95 * Math.min(1, (n - i) / fade)
  return d
}

/** The room: a dark stereo echo that dies in about two seconds. */
export function makeRoom(sr: number): [Float32Array, Float32Array] {
  const out = [1, 2].map(c => {
    const r = rng(c * 77), n = Math.floor(sr * 2), d = new Float32Array(n), l = new Low(sr)
    for (let i = 0; i < n; i++) {
      const t = i / sr
      d[i] = l.run(r(), 500 + 3600 * Math.exp(-t / 0.35)) * Math.exp(-t / 0.42) * Math.min(1, t / 0.006)
    }
    return d
  })
  return [out[0]!, out[1]!]
}
