// Building blocks: enveloped tones and noise bursts with a voice limit.
// Every voice starts at zero gain and ramps, so there are no clicks.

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
