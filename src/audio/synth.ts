// Building blocks: enveloped tones and noise bursts with a voice limit.
// Every voice starts at zero gain and ramps, so there are no clicks.

import { makeHeavy, type Heavy } from './heavy'

export type Out = AudioNode

export class Synth {
  voices = 0
  readonly noise: AudioBuffer
  private readonly max = 56

  constructor(readonly ctx: AudioContext) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    let s = 12345
    for (let i = 0; i < d.length; i++) {
      s = (s * 16807) % 2147483647
      d[i] = (s / 2147483647) * 2 - 1
    }
  }

  private readonly heavy = new Map<Heavy, AudioBuffer[]>()
  private turn = 0

  /** Make the heavy sounds: three of the hits, so two blows never sound the same. */
  prepare(): void {
    const sr = this.ctx.sampleRate
    for (const k of ['thump', 'slam', 'boom', 'stone', 'wood', 'roar', 'gust', 'splash', 'flame', 'dragon'] as const) {
      const many = k === 'thump' ? 3 : k === 'slam' || k === 'stone' || k === 'dragon' ? 2 : 1
      this.heavy.set(k, Array.from({ length: many }, (_, i) => {
        const d = makeHeavy(k, sr, i + 1), b = this.ctx.createBuffer(1, d.length, sr)
        b.copyToChannel(d as Float32Array<ArrayBuffer>, 0)
        return b
      }))
    }
  }

  /** Play a heavy sound. rate: lower = bigger. lp: darker. */
  hit(out: Out, k: Heavy, gain: number, rate = 1, at = 0, lp = 0): void {
    const list = this.heavy.get(k)
    if (!list || this.voices >= this.max + 8) return
    const t = this.ctx.currentTime + at
    const src = this.ctx.createBufferSource()
    src.buffer = list[this.turn++ % list.length]!
    const r = rate * (0.94 + Math.random() * 0.12)
    src.playbackRate.value = r
    const g = this.ctx.createGain()
    g.gain.value = gain
    g.connect(out)
    const nodes: AudioNode[] = [g]
    if (lp > 0) {
      const f = this.ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = lp
      src.connect(f).connect(g)
      nodes.push(f)
    } else src.connect(g)
    this.run(src, nodes, t, src.buffer.duration / r)
  }

  private env(out: Out, t: number, peak: number, attack: number, dur: number): GainNode {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01))
    g.connect(out)
    return g
  }

  private run(src: AudioScheduledSourceNode, nodes: AudioNode[], t: number, dur: number): void {
    this.voices++
    src.onended = () => {
      this.voices--
      src.disconnect()
      for (const n of nodes) n.disconnect()
    }
    src.start(t)
    src.stop(t + dur + 0.03)
  }

  /** Oscillator with a pitch glide from f0 to f1. */
  tone(out: Out, o: { f: number; to?: number; dur: number; gain: number; type?: OscillatorType; at?: number; attack?: number; vib?: number; lp?: number }): void {
    if (this.voices >= this.max) return
    const t = this.ctx.currentTime + (o.at ?? 0)
    const osc = this.ctx.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(o.f, t)
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur)
    const g = this.env(out, t, o.gain, o.attack ?? 0.004, o.dur)
    const nodes: AudioNode[] = [g]
    if (o.vib) {
      const l = this.ctx.createOscillator()
      const lg = this.ctx.createGain()
      l.frequency.value = 5.5
      lg.gain.value = o.vib
      l.connect(lg).connect(osc.frequency)
      l.start(t)
      l.stop(t + o.dur + 0.03)
      nodes.push(lg)
    }
    if (o.lp) {
      const f = this.ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.setValueAtTime(o.lp, t)
      f.frequency.exponentialRampToValueAtTime(Math.max(120, o.lp * 0.2), t + o.dur)
      osc.connect(f).connect(g)
      nodes.push(f)
    } else osc.connect(g)
    this.run(osc, nodes, t, o.dur)
  }

  /** Filtered noise with a filter sweep. */
  hiss(out: Out, o: { f: number; to?: number; dur: number; gain: number; type?: BiquadFilterType; q?: number; at?: number; attack?: number; rate?: number }): void {
    if (this.voices >= this.max) return
    const t = this.ctx.currentTime + (o.at ?? 0)
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    src.playbackRate.value = o.rate ?? 1
    const f = this.ctx.createBiquadFilter()
    f.type = o.type ?? 'bandpass'
    f.Q.value = o.q ?? 0.9
    f.frequency.setValueAtTime(o.f, t)
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur)
    const g = this.env(out, t, o.gain, o.attack ?? 0.004, o.dur)
    src.connect(f).connect(g)
    this.run(src, [f, g], t, o.dur)
  }
}
