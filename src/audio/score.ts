// The instruments of the battle music. Every one is made once from maths (no downloaded sounds) and then played like a
// sample at other pitches. All pitched ones are D (146.83 Hz) at rate 1, so a note is rate = 2^(semitones / 12).
export type Inst = 'taiko' | 'tom' | 'rim' | 'spicc' | 'brass' | 'braam' | 'choir' | 'koto' | 'flute' | 'cymbal' | 'riser'

export const ROOT = 146.83
const TAU = Math.PI * 2
const LEN: Record<Inst, number> = { taiko: 1.5, tom: 0.6, rim: 0.14, spicc: 0.42, brass: 1.7, braam: 3.2, choir: 3.4, koto: 1.6, flute: 1.5, cymbal: 2.6, riser: 1.75 }

export function makeInst(kind: Inst, sr: number): Float32Array {
  const n = Math.floor(LEN[kind] * sr), d = new Float32Array(n)
  let s = 4711 + kind.length * 97 + kind.charCodeAt(1)
  const noise = (): number => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
  // two-pole low pass with a moving edge
  const lp = (): ((x: number, f: number) => number) => {
    let a = 0, b = 0
    return (x, f) => {
      const k = 1 - Math.exp((-TAU * Math.min(f, sr * 0.45)) / sr)
      a += (x - a) * k
      b += (a - b) * k
      return b
    }
  }
  const band = (q: number): ((x: number, f: number) => number) => {
    let l = 0, b = 0
    return (x, f) => {
      const k = 2 * Math.sin((Math.PI * Math.min(f, sr / 7)) / sr)
      l += k * b
      b += k * (x - l - q * b)
      return b
    }
  }
  const saw = (ph: number): number => (ph - Math.floor(ph)) * 2 - 1
  const A = lp(), B = lp(), C = lp(), f1 = band(0.12), f2 = band(0.1), f3 = band(0.12)
  const ph = new Float64Array(9)
  if (kind === 'koto') {
    // a plucked string: noise that runs round in a loop and gets softer
    const p = sr / ROOT, m = Math.floor(p), fr = p - m
    const buf = new Float32Array(m + 2)
    for (let i = 0; i < buf.length; i++) buf[i] = A(noise(), 5200) * 2
    let at = 0, last = 0
    for (let i = 0; i < n; i++) {
      const j = (at + 1) % (m + 1), x = buf[at]! * (1 - fr) + buf[j]! * fr
      last = (x * 0.62 + last * 0.38)
      buf[at] = last * 0.9965
      at = j
      d[i] = x * (1 - Math.exp(-i / 30)) + noise() * Math.exp(-i / 160) * 0.2
    }
  }
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = noise()
    let y = 0
    if (kind === 'taiko') {
      // the skin speaks first, the body of the drum after it; not too much below 60 Hz, or the drum hides the band
      ph[0]! += (64 + 58 * Math.exp(-t / 0.028)) / sr
      ph[1]! += (121 + 44 * Math.exp(-t / 0.02)) / sr
      y = Math.sin(TAU * ph[0]!) * Math.exp(-t / 0.21) * 0.95 + Math.sin(TAU * ph[1]!) * Math.exp(-t / 0.13) * 0.75 + A(x, 1100) * Math.exp(-t / 0.045) * 4.2 + B(x, 4600) * Math.exp(-t / 0.012) * 2.8 + C(x, 260) * Math.exp(-t / 0.22) * 1.3
      y = Math.tanh(y * 1.35)
    } else if (kind === 'tom') {
      ph[0]! += (138 + 80 * Math.exp(-t / 0.018)) / sr
      y = Math.tanh((Math.sin(TAU * ph[0]!) * Math.exp(-t / 0.1) * 0.95 + A(x, 2100) * Math.exp(-t / 0.026) * 4.4 + B(x, 5200) * Math.exp(-t / 0.008) * 2) * 1.3)
    } else if (kind === 'rim') y = Math.tanh((f1(x, 1650) * 0.5 + A(x, 5000) * 1.6) * Math.exp(-t / 0.018) * 2)
    else if (kind === 'spicc' || kind === 'brass' || kind === 'braam') {
      // a section: some players, each a little out of tune
      const many = kind === 'spicc' ? 5 : kind === 'brass' ? 5 : 8
      let q = 0
      for (let k = 0; k < many; k++) {
        const cents = (k - (many - 1) / 2) * (kind === 'spicc' ? 5 : 4) + (kind === 'braam' && k % 3 === 0 ? 0 : 0)
        const vib = kind === 'brass' ? 1 + 0.004 * Math.sin(TAU * 5.1 * t + k) * Math.min(1, t / 0.5) : 1
        const oct = kind === 'braam' ? (k < 3 ? 0.25 : k < 6 ? 0.5 : 0.75) : 1
        ph[k]! += (ROOT * oct * vib * 2 ** (cents / 1200)) / sr
        q += saw(ph[k]! + k * 0.37)
      }
      q /= many ** 0.6
      if (kind === 'spicc') {
        // the bow bites and lets go
        const e = Math.min(1, t / 0.007) * Math.exp(-t / 0.095)
        y = (A(q + x * 0.35 * Math.exp(-t / 0.02), 700 + 3600 * Math.exp(-t / 0.05)) + f1(q, 480) * 0.1) * e * 1.5
      } else if (kind === 'brass') {
        const e = Math.min(1, t / 0.055) * (t > 1.15 ? Math.max(0, 1 - (t - 1.15) / 0.55) : 1) * (0.78 + 0.22 * Math.exp(-t / 0.16))
        y = Math.tanh((A(q, 420 + 2300 * e * (0.55 + 0.45 * Math.exp(-t / 0.25))) + f1(q, 620) * 0.06) * e * 1.5)
      } else {
        const e = Math.min(1, t / 0.03) * Math.exp(-t / 1.25)
        y = Math.tanh((A(q, 160 + 2700 * Math.exp(-t / 0.42)) * 2.1 + Math.sin(TAU * 36.7 * t) * 0.8) * e * 1.9)
      }
    } else if (kind === 'choir') {
      let q = 0
      for (let k = 0; k < 6; k++) {
        ph[k]! += (ROOT * 2 ** (((k - 2.5) * 7) / 1200) * (1 + 0.005 * Math.sin(TAU * (4.6 + k * 0.23) * t + k * 1.7))) / sr
        q += saw(ph[k]!)
      }
      q = q / 3 + x * 0.05
      const e = Math.min(1, t / 0.4) * Math.min(1, (LEN.choir - t) / 0.9)
      // "ah"
      y = (f1(q, 690) * 0.34 + f2(q, 1130) * 0.2 + f3(q, 2700) * 0.06 + A(q, 300) * 0.55) * e
    } else if (kind === 'flute') {
      // bamboo: a soft tone that bends up into the note, with breath
      const f = ROOT * 2 * (1 - 0.05 * Math.exp(-t / 0.05)) * (1 + 0.009 * Math.sin(TAU * 5.3 * t) * Math.min(1, Math.max(0, t - 0.25) / 0.4))
      ph[0]! += f / sr
      const e = Math.min(1, t / 0.07) * Math.min(1, (LEN.flute - t) / 0.35)
      y = (Math.sin(TAU * ph[0]!) * 0.8 + Math.sin(TAU * 2 * ph[0]!) * 0.16 + Math.sin(TAU * 3 * ph[0]!) * 0.07 + f1(x, f) * 0.05 + (A(x, 5200) - B(x, 1400)) * (0.1 + 0.5 * Math.exp(-t / 0.04))) * e
    } else if (kind === 'cymbal') y = (x - A(x, 4200)) * (Math.exp(-t / 0.75) * 0.8 + Math.exp(-t / 0.05) * 0.8)
    else if (kind === 'riser') {
      const u = t / LEN.riser
      y = f1(x, 300 + 3200 * u * u) * 0.35 * u ** 1.6 + (x - A(x, 6000)) * 0.5 * u ** 3
    } else y = d[i]!
    d[i] = y
  }
  let top = 1e-6
  for (const q of d) top = Math.max(top, Math.abs(q))
  const fade = Math.floor(sr * (kind === 'riser' ? 0.01 : 0.03))
  for (let i = 0; i < n; i++) d[i] = (d[i]! / top) * 0.95 * Math.min(1, (n - i) / fade)
  return d
}
