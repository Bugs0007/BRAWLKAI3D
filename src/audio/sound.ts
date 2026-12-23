// The one sound engine: master volume, compressor, spatial sfx from sim events,
// ambient wind and birds, generative music. Starts only after a user gesture.
// Reads sim state only.
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'
import { heroDef } from '../data/heroes'
import { Synth, type Out } from './synth'
import { sfx, type ElementSound } from './sfx'
import { Music } from './music'
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from './settings'

export type Listener = { position: { x: number; y: number; z: number }; matrixWorld: { elements: ArrayLike<number> } }

type Bus = { gain: GainNode; pan: StereoPannerNode }
type Flight = { gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode }
const ELEMENTS: ElementSound[] = ['spark', 'fire', 'water', 'earth', 'air']
const PANS = [-0.8, -0.45, -0.15, 0.15, 0.45, 0.8]
const DIST = [1, 0.55, 0.28, 0.13]

class Sound {
  settings: AudioSettings = loadAudioSettings()
  /** game sounds on (off behind the title menu) */
  game = true
  private synth: Synth | null = null
  private master!: GainNode
  private fx!: GainNode
  private ui!: GainNode
  private musicBus!: GainNode
  private music: Music | null = null
  private analyser: AnalyserNode | null = null
  /** fixed spatial buses (pan x distance), so no node is built per sound for placement */
  private buses: Bus[][] = []
  private steps: number[] = []
  /** three looping voices for live dragons, built once, silent until used */
  private flights: Flight[] = []
  private flightT = 0
  private last: { x: number; z: number }[] = []
  private bird = 2
  private lx = 0
  private ly = 0
  private lz = 0
  private rx = 1
  private rz = 0

  constructor() {
    if (typeof window === 'undefined') return
    const unlock = (): void => this.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', e => {
      unlock()
      const t = e.target as HTMLElement | null
      if (e.code === 'KeyM' && !e.repeat && t?.tagName !== 'INPUT') this.setMuted(!this.settings.muted)
    })
    document.addEventListener('visibilitychange', () => {
      const c = this.synth?.ctx
      if (!c) return
      if (document.hidden) void c.suspend()
      else void c.resume()
    })
  }

  unlock(): void {
    if (this.synth) {
      if (this.synth.ctx.state === 'suspended' && !document.hidden) void this.synth.ctx.resume()
      return
    }
    let ctx: AudioContext
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' })
    } catch {
      return
    }
    this.synth = new Synth(ctx)
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.knee.value = 14
    comp.ratio.value = 6
    comp.attack.value = 0.003
    comp.release.value = 0.22
    this.master = ctx.createGain()
    this.master.gain.value = 0
    comp.connect(this.master)
    this.analyser = ctx.createAnalyser()
    this.master.connect(this.analyser)
    this.master.connect(ctx.destination)
    this.fx = ctx.createGain()
    this.fx.gain.value = 0.75
    this.ui = ctx.createGain()
    this.musicBus = ctx.createGain()
    for (const g of [this.fx, this.ui, this.musicBus]) g.connect(comp)
    this.buses = PANS.map(p =>
      DIST.map((d, i) => {
        const gain = ctx.createGain()
        gain.gain.value = d
        const pan = ctx.createStereoPanner()
        pan.pan.value = p
        if (i >= 2) {
          const lp = ctx.createBiquadFilter()
          lp.type = 'lowpass'
          lp.frequency.value = i === 2 ? 3600 : 1700
          gain.connect(lp).connect(pan)
        } else gain.connect(pan)
        pan.connect(this.fx)
        return { gain, pan }
      }),
    )
    this.music = new Music(this.synth, this.musicBus)
    this.wind(ctx)
    this.buildFlights(ctx)
    this.apply()
    window.setInterval(() => this.tick(), 60)
    void ctx.resume()
  }

  private wind(ctx: AudioContext): void {
    const src = ctx.createBufferSource()
    src.buffer = this.synth!.noise
    src.loop = true
    src.playbackRate.value = 0.7
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420
    const g = ctx.createGain()
    g.gain.value = 0.045
    const lfo = ctx.createOscillator()
    const lg = ctx.createGain()
    lfo.frequency.value = 0.11
    lg.gain.value = 190
    lfo.connect(lg).connect(lp.frequency)
    lfo.start()
    src.connect(lp).connect(g).connect(this.fx)
    src.start()
  }

  private buildFlights(ctx: AudioContext): void {
    for (let i = 0; i < 3; i++) {
      const src = ctx.createBufferSource()
      src.buffer = this.synth!.noise
      src.loop = true
      src.playbackRate.value = 0.5 + i * 0.07
      const growl = ctx.createOscillator()
      growl.type = 'sawtooth'
      growl.frequency.value = 58 + i * 7
      const growlGain = ctx.createGain()
      growlGain.gain.value = 0.3
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 500
      filter.Q.value = 3
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 1.7 + i * 0.3 // wing beat
      const lg = ctx.createGain()
      lg.gain.value = 220
      lfo.connect(lg).connect(filter.frequency)
      const gain = ctx.createGain()
      gain.gain.value = 0
      const pan = ctx.createStereoPanner()
      src.connect(filter)
      growl.connect(growlGain).connect(filter)
      filter.connect(gain).connect(pan).connect(this.fx)
      for (const n of [src, growl, lfo]) n.start()
      this.flights.push({ gain, pan, filter })
    }
  }

  /** Move the dragon loops to where the dragons are; silent ones fade out. */
  private fly(w: World | null): void {
    const c = this.synth?.ctx
    if (!c || c.currentTime - this.flightT < 0.05) return
    this.flightT = c.currentTime
    for (let i = 0; i < this.flights.length; i++) {
      const v = this.flights[i]!
      const d = w?.dragons[i]
      let level = 0
      if (d) {
        const dx = d.x - this.lx
        const dz = d.z - this.lz
        const dist = Math.hypot(dx, d.y - this.ly, dz)
        level = 0.4 / (1 + (dist * dist) / 220)
        v.pan.pan.setTargetAtTime(dist > 0.5 ? Math.max(-0.85, Math.min(0.85, (dx * this.rx + dz * this.rz) / dist)) : 0, c.currentTime, 0.08)
        // air whistles high, earth rumbles low
        v.filter.frequency.setTargetAtTime(d.elem === 4 ? 1100 : d.elem === 3 ? 280 : d.elem === 2 ? 750 : 520, c.currentTime, 0.1)
      }
      v.gain.gain.setTargetAtTime(level, c.currentTime, d ? 0.12 : 0.2)
    }
  }

  dragonReady(): void {
    const s = this.ready()
    if (s) sfx.chime(s, this.ui, 523)
  }

  private tick(): void {
    const s = this.synth
    if (!s || s.ctx.state !== 'running' || !this.music) return
    if (this.settings.music > 0 && !this.settings.muted) this.music.pump()
    this.music.intensity *= 0.988
    this.bird -= 0.06
    if (this.bird <= 0) {
      this.bird = 3 + Math.random() * 7
      const o = this.buses[Math.floor(Math.random() * 6)]![1]!.gain
      const f = 2600 + Math.random() * 1400
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) s.tone(o, { f: f * (1 + (i % 2) * 0.12), to: f * 1.35, dur: 0.07, gain: 0.035, at: i * 0.11 })
    }
  }

  private apply(): void {
    if (!this.synth) return
    const t = this.synth.ctx.currentTime
    const s = this.settings
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.volume * 0.9, t, 0.04)
    this.musicBus.gain.setTargetAtTime(s.music * 0.55, t, 0.08)
  }

  setVolume(v: number): void {
    this.settings.volume = v
    this.save()
  }
  setMusic(v: number): void {
    this.settings.music = v
    this.save()
  }
  setMuted(m: boolean): void {
    this.settings.muted = m
    this.save()
    window.dispatchEvent(new CustomEvent('bk:mute', { detail: m }))
  }
  private save(): void {
    saveAudioSettings(this.settings)
    this.apply()
  }

  private ready(): Synth | null {
    const s = this.synth
    return s && s.ctx.state === 'running' && !this.settings.muted ? s : null
  }

  uiClick(): void {
    const s = this.ready()
    if (s) sfx.click(s, this.ui)
  }
  uiHover(): void {
    const s = this.ready()
    if (s) sfx.hover(s, this.ui)
  }
  drum(v = 1): void {
    const s = this.ready()
    if (s) sfx.drum(s, this.ui, v)
  }
  fanfare(win: boolean): void {
    const s = this.ready()
    if (s) sfx.fanfare(s, this.ui, win)
  }

  /** Output node for a sound at a world point, or null when too far. */
  private at(x: number, y: number, z: number): Out | null {
    const dx = x - this.lx
    const dy = y - this.ly
    const dz = z - this.lz
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (d > 70) return null
    const side = d > 0.5 ? (dx * this.rx + dz * this.rz) / d : 0
    const p = Math.min(5, Math.max(0, Math.round(((side + 1) / 2) * 5)))
    const k = d < 11 ? 0 : d < 22 ? 1 : d < 40 ? 2 : 3
    return this.buses[p]![k]!.gain
  }

  private listen(l: Listener): void {
    this.lx = l.position.x
    this.ly = l.position.y
    this.lz = l.position.z
    const e = l.matrixWorld.elements
    this.rx = e[0]!
    this.rz = e[2]!
  }

  private element(w: World, id: number): ElementSound {
    const f = w.fighters[id]
    if (!f) return 'spark'
    if (f.element !== 'none') return f.element
    const style = heroDef(f.hero).moves?.light?.[0]?.style ?? ''
    return style.startsWith('slash') || style === 'thrust' ? 'blade' : 'spark'
  }

  onEvents(events: readonly SimEvent[], w: World, listener: Listener): void {
    const s = this.ready()
    if (!s || !this.game || events.length === 0) return
    this.listen(listener)
    let debris = 0
    let hits = 0
    for (const e of events) {
      const mine = e.f === 0 || e.src === 0
      const o = this.at(e.x, e.y, e.z)
      if (!o) continue
      switch (e.kind) {
        case 'swing':
          sfx.whoosh(s, o, e.a >= 3 ? 0.9 : e.a * 0.3)
          break
        case 'hit':
          if (hits++ < 4) sfx.punch(s, o, Math.min(1, e.a / 20))
          break
        case 'bodyhit':
        case 'debris_hit':
          if (debris++ < 3) sfx.thud(s, o, Math.min(1, e.a / 20))
          break
        case 'rush_hit':
          sfx.punch(s, o, 0.8)
          break
        case 'block':
          sfx.block(s, o)
          break
        case 'guardbreak':
          sfx.shatter(s, o, 1)
          break
        case 'formbreak':
          sfx.shatter(s, o, 0.5)
          break
        case 'clash':
          sfx.block(s, o)
          sfx.punch(s, o, 0.7)
          break
        case 'charge':
          s.tone(o, { f: 180, to: 520, dur: 0.45, gain: 0.08, type: 'triangle', attack: 0.3 })
          break
        case 'shoot':
          sfx.cast(s, o, this.element(w, e.f), e.a)
          sfx.whoosh(s, o, 0.6)
          break
        case 'cast':
          if (e.a >= 4) sfx.skill(s, o, this.element(w, e.f), e.a)
          else sfx.cast(s, o, this.element(w, e.f), e.a === 2 ? 1 : 0.4)
          break
        case 'dragon': {
          const el = ELEMENTS[w.dragons.find(d => d.owner === e.f)?.elem ?? 0]!
          const kind = el === 'spark' ? this.element(w, e.f) : el
          if (e.a === 0) sfx.roar(s, o, kind)
          else if (e.a === 1) sfx.bite(s, o)
          else sfx.burstOf(s, o, kind)
          break
        }
        case 'defend':
          sfx.defend(s, o, e.a)
          break
        case 'warded':
          // your own defence is always heard clearly
          sfx.warded(s, e.f === 0 ? this.ui : o, e.a)
          break
        case 'blast':
          if (debris++ < 3) sfx.explosion(s, o, Math.min(1, e.a / 9))
          break
        case 'beam':
          if (debris++ < 2) sfx.beam(s, o)
          break
        case 'transform':
          sfx.power(s, o)
          break
        case 'summon':
          sfx.blink(s, o)
          sfx.thud(s, o, 0.3)
          break
        case 'blink':
        case 'blinkstep':
          sfx.blink(s, o)
          break
        case 'airdash':
        case 'follow':
        case 'rush':
        case 'skyflight':
        case 'vault':
        case 'sideflip':
        case 'wallkick':
          sfx.dash(s, o)
          break
        case 'firedash':
          sfx.cast(s, o, 'fire', 0.2)
          break
        case 'icesurf':
          sfx.cast(s, o, 'water', 0.2)
          break
        case 'earthride':
          sfx.cast(s, o, 'earth', 0.2)
          break
        case 'airball':
          sfx.cast(s, o, 'air', 0.2)
          break
        case 'slide':
        case 'roll':
          sfx.whoosh(s, o, 0.5)
          break
        case 'jump':
        case 'leap':
        case 'slidejump':
          sfx.jump(s, o, false)
          break
        case 'jump2':
          sfx.jump(s, o, true)
          break
        case 'land':
          sfx.thud(s, o, Math.min(0.55, e.a / 16))
          break
        case 'pound':
          sfx.whoosh(s, o, 1)
          break
        case 'ko':
          sfx.ko(s, o)
          break
        case 'respawn':
          sfx.chime(s, o, 392)
          break
        case 'orb':
          sfx.chime(s, o, 784)
          break
        case 'impact':
          if (debris++ < 3 && e.a > 2500) sfx.thud(s, o, Math.min(1, e.a / 30000))
          break
        case 'splat':
        case 'bonk':
        case 'groundbounce':
          sfx.thud(s, o, 0.8)
          break
        case 'shatter':
        case 'break':
          if (debris++ < 3) sfx.crumble(s, o, 0.3)
          break
        case 'collapse':
        case 'crater':
          if (debris++ < 3) sfx.crumble(s, o, 1)
          break
        case 'denied':
        case 'shift_denied':
          if (e.f === 0) sfx.denied(s, this.ui)
          break
        default:
          break
      }
      if (mine && this.music && (e.kind === 'hit' || e.kind === 'cast' || e.kind === 'ko' || e.kind === 'blast')) this.music.intensity = Math.min(1, this.music.intensity + (e.kind === 'ko' ? 0.5 : 0.18))
    }
  }

  /** Per frame: listener and footsteps (by distance run, louder when fast). */
  update(w: World, listener: Listener, frozen = false): void {
    const s = this.ready()
    if (s && this.game) this.listen(listener)
    this.fly(s && this.game && !frozen ? w : null)
    if (!s || !this.game) return
    for (let i = 0; i < w.fighters.length; i++) {
      const f = w.fighters[i]!
      const p = this.last[i] ?? (this.last[i] = { x: f.pos.x, z: f.pos.z })
      const d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z)
      p.x = f.pos.x
      p.z = f.pos.z
      if (!f.grounded || f.state !== 'ground' || d > 2) continue
      this.steps[i] = (this.steps[i] ?? 0) + d
      if (this.steps[i]! > 2.1) {
        this.steps[i] = 0
        const o = this.at(f.pos.x, f.pos.y, f.pos.z)
        if (o) sfx.step(s, o, Math.min(1, Math.hypot(f.vel.x, f.vel.z) / 12))
      }
    }
  }

  /** dev and tests: current output peak (0..1) and live voices */
  meter(): { state: string; peak: number; voices: number } {
    let peak = 0
    if (this.analyser) {
      const d = new Float32Array(this.analyser.fftSize)
      this.analyser.getFloatTimeDomainData(d)
      for (const v of d) peak = Math.max(peak, Math.abs(v))
    }
    return { state: this.synth?.ctx.state ?? 'off', peak, voices: this.synth?.voices ?? 0 }
  }
}

export const sound = new Sound()
if (typeof window !== 'undefined') (window as unknown as { __bkSound?: Sound }).__bkSound = sound
