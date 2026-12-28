// The one sound engine: master volume, compressor, spatial sfx from sim events,
// ambient wind and birds, generative music. Starts only after a user gesture.
// Reads sim state only.
import { ME } from '../me'
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'
import { heroDef } from '../data/heroes'
import { ACT, type Fighter } from '../sim/fighter'
import { abilityOf } from '../sim/abilities/engine'
import { formLevel, maxForms } from '../sim/abilities/forms'
import { S_POWER, SHAPES } from '../sim/abilities/engine'
import { Synth, type Out } from './synth'
import { sfx, type ElementSound } from './sfx'
import { makeRoom } from './heavy'
import { Music } from './music'
import { Tracks, type SongKey, type TrackChoice } from './tracks'
import { binds } from '../input/binds'
import { bufferOf, storedVoice, take } from './voice'
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from './settings'

export type Listener = { position: { x: number; y: number; z: number }; matrixWorld: { elements: ArrayLike<number> } }

type Bus = { gain: GainNode; pan: StereoPannerNode }
type Flight = { gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode }
/** A loop that sounds as long as something lasts: a form, or a skill that grows while its key is held. */
type Loop = { gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode; low: OscillatorNode; high: OscillatorNode; highGain: GainNode; noiseGain: GainNode; beat: OscillatorNode; depth: GainNode }
const ROCK = SHAPES.indexOf('rock')
const ELEMENTS: ElementSound[] = ['spark', 'fire', 'water', 'earth', 'air', 'bolt', 'shadow']
const PANS = [-0.8, -0.45, -0.15, 0.15, 0.45, 0.8]
const DIST = [1, 0.55, 0.28, 0.13]

class Sound {
  settings: AudioSettings = loadAudioSettings()
  /** game sounds on (off behind the title menu) */
  game = true
  /** watch mode: nobody plays, fighter 0 is a bot like the others */
  watch = false
  private synth: Synth | null = null
  private master!: GainNode
  private fx!: GainNode
  private ui!: GainNode
  private musicBus!: GainNode
  private hush!: GainNode
  /** the music steps back for a big hit */
  private duck!: GainNode
  private voiceBus!: GainNode
  private talk: { src: AudioBufferSourceNode; g: GainNode; prio: number; end: number } | null = null
  private waiting: [string, number] | null = null
  private music: Music | null = null
  private tracks: Tracks | null = null
  private analyser: AnalyserNode | null = null
  /** fixed spatial buses (pan x distance), so no node is built per sound for placement */
  private buses: Bus[][] = []
  private steps: number[] = []
  /** three looping voices for live dragons, built once, silent until used */
  private flights: Flight[] = []
  private flightT = 0
  private growlAt = 0
  /** loud everywhere */
  private valley: GainNode | null = null
  private last: { x: number; z: number }[] = []
  /** form hums: the own fighter and the two nearest others. The last loop is the rumble of a growing skill. */
  private hums: Loop[] = []
  private humT = 0
  private near: Fighter[] = []
  private grown = 1
  private growAt = -9
  /** stones of BOULDER: the highest id already heard, and the last number of stones and shots */
  private rockId = 0
  private bird = 2
  private lx = 0
  private ly = 0
  private lz = 0
  private rx = 1
  private rz = 0

  constructor() {
    if (typeof window === 'undefined') return
    // the title page: its own song from the first moment, not one of a fight
    if (location.search === '') this.game = false
    const unlock = (): void => this.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', e => {
      unlock()
      const t = e.target as HTMLElement | null
      if (binds.actOf(e.code) === 'mute' && !e.repeat && t?.tagName !== 'INPUT') this.setMuted(!this.settings.muted)
    })
    document.addEventListener('visibilitychange', () => {
      const c = this.synth?.ctx
      if (!c || this.off) return
      if (document.hidden) void c.suspend()
      else void c.resume()
    })
    // Every mode is a page of its own. The browser lets a page sound at once if the click that opened it was on this site, but only
    // if the page asks for it: do not wait for one more click. (The page that makes a video builds its own, see record.)
    if (!new URLSearchParams(location.search).has('make')) try {
      const c = (this.early = new AudioContext({ latencyHint: 'interactive' }))
      c.onstatechange = () => {
        if (c.state === 'running') this.unlock()
      }
    } catch {
      /* no sound on this machine */
    }
  }

  /** The browser wants a click first. */
  get blocked(): boolean {
    return !this.off && !this.settings.muted && (!this.synth || this.synth.ctx.state === 'suspended') && !document.hidden
  }

  /** A film is made: the sound is computed as fast as the pictures, not played. */
  private off = false
  /** made with the page: it runs at once if the browser allows it */
  private early: AudioContext | null = null
  private pulses = 0
  /** Build everything in an offline context. Call it before the first click. */
  record(ctx: OfflineAudioContext, song: { key: SongKey; stems: [AudioBuffer, AudioBuffer] } | null = null): void {
    if (this.synth) return
    this.off = true
    this.build(ctx as unknown as AudioContext)
    this.tracks = new Tracks(ctx, this.musicBus, song)
    this.tracks.failed = song === null
    if (this.waiting) this.say(this.waiting[0], this.waiting[1])
  }
  /** One picture of a film that is made. */
  pulse(dt: number): void {
    this.pulses += dt
    while (this.pulses > 0.06) {
      this.pulses -= 0.06
      this.tick()
    }
  }

  unlock(): void {
    if (this.off) return
    if (this.synth) {
      if (this.synth.ctx.state === 'suspended' && !document.hidden) void this.synth.ctx.resume()
      return
    }
    let ctx: AudioContext
    try {
      ctx = this.early ?? new AudioContext({ latencyHint: 'interactive' })
    } catch {
      return
    }
    this.build(ctx)
    window.setInterval(() => this.tick(), 60)
    void ctx.resume()
  }

  private build(ctx: AudioContext): void {
    this.synth = new Synth(ctx)
    this.synth.prepare()
    const comp = ctx.createDynamicsCompressor()
    // slow enough that the first punch of a hit comes through
    comp.threshold.value = -13
    comp.knee.value = 12
    comp.ratio.value = 4
    comp.attack.value = 0.014
    comp.release.value = 0.22
    this.master = ctx.createGain()
    this.master.gain.value = 0
    // soft limit: big hits get dense, they never crackle
    const soft = ctx.createWaveShaper(), curve = new Float32Array(1025)
    for (let i = 0; i < 1025; i++) curve[i] = Math.tanh(((i - 512) / 512) * 3) / Math.tanh(3)
    soft.curve = curve as Float32Array<ArrayBuffer>
    soft.oversample = '2x'
    const into = ctx.createGain()
    into.gain.value = 0.4
    comp.connect(into).connect(soft).connect(this.master)
    this.analyser = ctx.createAnalyser()
    this.master.connect(this.analyser)
    this.master.connect(ctx.destination)
    this.fx = ctx.createGain()
    this.fx.gain.value = 0.75
    this.ui = ctx.createGain()
    this.musicBus = ctx.createGain()
    // a held breath closes these two for a moment, the interface stays open
    this.hush = ctx.createGain()
    this.hush.connect(comp)
    this.ui.connect(comp)
    this.duck = ctx.createGain()
    this.musicBus.connect(this.duck).connect(this.hush)
    // the game master stands above the fight: past the held breath, and the game steps back a little under him
    this.voiceBus = ctx.createGain()
    this.voiceBus.gain.value = 1.5
    this.voiceBus.connect(comp)
    this.fx.connect(this.hush)
    // the valley answers: a dark echo behind every game sound
    const room = ctx.createConvolver(), [rl, rr] = makeRoom(ctx.sampleRate)
    const rb = ctx.createBuffer(2, rl.length, ctx.sampleRate)
    rb.copyToChannel(rl as Float32Array<ArrayBuffer>, 0)
    rb.copyToChannel(rr as Float32Array<ArrayBuffer>, 1)
    room.buffer = rb
    const wet = ctx.createGain()
    wet.gain.value = 0.3
    this.fx.connect(room).connect(wet).connect(this.hush)
    this.valley = ctx.createGain()
    this.valley.gain.value = 0.8
    this.valley.connect(this.fx)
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
    this.tracks = new Tracks(ctx, this.musicBus)
    this.wind(ctx)
    this.buildFlights(ctx)
    for (let i = 0; i < 4; i++) this.hums.push(this.loop(ctx))
    this.apply()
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

  private loop(ctx: AudioContext): Loop {
    const osc = (type: OscillatorType, f: number): OscillatorNode => {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      o.start()
      return o
    }
    const amp = (v: number): GainNode => {
      const g = ctx.createGain()
      g.gain.value = v
      return g
    }
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 300
    filter.Q.value = 2
    const low = osc('sawtooth', 48), high = osc('triangle', 96), beat = osc('sine', 1)
    const highGain = amp(0.2), noiseGain = amp(0.4), depth = amp(60), gain = amp(0)
    const src = ctx.createBufferSource()
    src.buffer = this.synth!.noise
    src.loop = true
    src.playbackRate.value = 0.6
    src.start()
    low.connect(filter)
    high.connect(highGain).connect(filter)
    src.connect(noiseGain).connect(filter)
    beat.connect(depth).connect(filter.frequency)
    const pan = ctx.createStereoPanner()
    filter.connect(gain).connect(pan).connect(this.fx)
    return { gain, pan, filter, low, high, highGain, noiseGain, beat, depth }
  }

  /** Tune a loop. level 0 = silent. */
  private hum(l: Loop, at: { x: number; y: number; z: number } | null, level: number, e: ElementSound, base: number, cut: number, beat: number): void {
    const t = this.synth!.ctx.currentTime
    let k = level
    if (at && level > 0) {
      const dx = at.x - this.lx, dz = at.z - this.lz, d = Math.hypot(dx, at.y - this.ly, dz)
      k /= 1 + (d * d) / 160
      l.pan.pan.setTargetAtTime(d > 0.5 ? Math.max(-0.7, Math.min(0.7, (dx * this.rx + dz * this.rz) / d)) : 0, t, 0.1)
    }
    l.gain.gain.setTargetAtTime(k, t, level > 0 ? 0.18 : 0.12)
    if (level <= 0) return
    // the noise part carries the element: air hisses, earth grinds, fire breathes, water glitters
    l.low.frequency.setTargetAtTime(e === 'earth' ? base * 0.8 : base, t, 0.08)
    l.high.frequency.setTargetAtTime(base * (e === 'water' ? 6 : e === 'air' ? 4.02 : e === 'earth' ? 1.5 : 3.01), t, 0.08)
    l.highGain.gain.setTargetAtTime(e === 'water' ? 0.3 : e === 'spark' || e === 'blade' ? 0.35 : 0.14, t, 0.1)
    l.noiseGain.gain.setTargetAtTime(e === 'fire' || e === 'air' ? 0.95 : e === 'earth' ? 0.7 : 0.25, t, 0.1)
    l.filter.frequency.setTargetAtTime(cut * (e === 'air' ? 1.9 : e === 'water' ? 1.5 : e === 'earth' ? 0.75 : 1), t, 0.1)
    l.beat.frequency.setTargetAtTime(beat, t, 0.1)
    l.depth.gain.setTargetAtTime(cut * 0.35, t, 0.1)
  }

  /** Form hums, the rumble of a skill that grows, stones, and how wild the music is. */
  private forms(w: World | null): void {
    const c = this.synth?.ctx
    if (!c || c.currentTime - this.humT < 0.05) return
    const dt = Math.min(0.2, c.currentTime - this.humT)
    this.humT = c.currentTime
    let wild = 0
    const list = this.near
    list.length = 0
    if (w) for (const f of w.fighters) {
      if (f.act === ACT.DEAD || f.clone > 0) continue
      const lv = formLevel(f)
      if (lv >= 3) wild = Math.max(wild, lv >= 4 ? 1 : 0.75)
      if (lv > 0) list.push(f)
    }
    if (this.music) this.music.fury += (wild - this.music.fury) * (1 - Math.exp(-dt * (wild > this.music.fury ? 3 : 0.9)))
    const far = (f: Fighter): number => (f.id === ME.id ? -1 : (f.pos.x - this.lx) ** 2 + (f.pos.z - this.lz) ** 2)
    if (list.length > 3) list.sort((a, b) => far(a) - far(b))
    for (let i = 0; i < 3; i++) {
      const f = list[i]
      const lv = f ? formLevel(f) : 0
      this.hum(this.hums[i]!, f ? f.pos : null, f ? 0.028 + lv * 0.014 : 0, w && f ? this.element(w, f.id) : 'spark', 50 - lv * 3, 170 + lv * 55, 0.8 + lv * 0.35)
    }
    // hold E or F: a rumble that climbs with the size
    const me = w?.fighters[ME.id]
    const g = me && me.act === ACT.CAST ? me.growK : 1
    if (g > this.grown + 0.001) this.growAt = c.currentTime
    this.grown = g
    const on = me !== undefined && g > 1.01 && c.currentTime - this.growAt < 0.12
    const k = Math.min(1.6, g - 1)
    this.hum(this.hums[3]!, me ? me.pos : null, on ? 0.16 + k * 0.2 : 0, w && me ? this.element(w, ME.id) : 'spark', 44 + k * 38, 240 + k * 620, 7 + k * 9)
  }

  /** BOULDER: every stone that leaves the floor, and every stone that he sends. Once per tick. */
  private stones(s: Synth, w: World): void {
    let top = this.rockId, n = 0
    for (const r of w.rocks) if (r.id > this.rockId) {
      top = Math.max(top, r.id)
      const o = n < 3 ? this.at(r.x, r.y, r.z) : null
      if (o) sfx.lift(s, o, n++)
    }
    n = 0
    for (const h of w.shots) if (h.id > this.rockId) {
      top = Math.max(top, h.id)
      const o = h.shape === ROCK && n < 5 ? this.at(h.x, h.y, h.z) : null
      if (o) sfx.sling(s, o, n++)
    }
    this.rockId = top
  }

  /** The held breath: all but the interface goes quiet from `at` to `at + len` seconds. */
  private breath(at: number, len: number, depth: number): void {
    const c = this.synth!.ctx, t = c.currentTime
    const g = this.hush.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(1, t)
    g.setValueAtTime(1, t + at)
    g.linearRampToValueAtTime(depth, t + at + 0.03)
    g.setValueAtTime(depth, t + at + len)
    g.linearRampToValueAtTime(1, t + at + len + 0.02)
  }

  /** The own power bar is full. */
  powerReady(): void {
    const s = this.ready()
    if (s) sfx.full(s, this.ui)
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
      if (d && c.currentTime > this.growlAt) {
        this.growlAt = c.currentTime + 2.2 + Math.random() * 2.4
        const s = this.ready(), o = s && this.at(d.x, d.y, d.z)
        if (s && o && !this.clip('growl', o, 0.8, d.elem === 3 ? 0.8 : d.elem === 4 ? 1.15 : 1)) sfx.growl(s, o, ELEMENTS[d.elem] ?? 'spark')
      }
    }
  }

  dragonReady(): void {
    const s = this.ready()
    if (s) sfx.chime(s, this.ui, 523)
  }

  private tick(): void {
    const s = this.synth
    if (!s || (s.ctx.state !== 'running' && !this.off) || !this.music) return
    const m = this.music
    if (this.settings.music > 0 && !this.settings.muted && !this.tracks?.update(this.settings.track, !this.game, m.battle, m.intensity, m.fury)) m.pump()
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
    this.master.gain.setTargetAtTime(this.off ? 0.85 : s.muted ? 0 : s.volume * 0.9, t, 0.04)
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
  setTrack(k: TrackChoice): void {
    this.settings.track = k
    this.save()
  }
  /** the song that plays now */
  get song(): SongKey | null {
    return this.tracks?.now ?? null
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
    return s && (this.off || (s.ctx.state === 'running' && !this.settings.muted)) ? s : null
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
    if (!s) return
    if (this.music && this.settings.music > 0) {
      this.music.finale(win)
      this.tracks?.rest(3.2)
    }
    else sfx.fanfare(s, this.ui, win)
  }

  /** A big title comes on the screen (master.ts). */
  title(kind: 'down' | 'back' | 'form'): void {
    if (this.ready()) this.music?.sting(kind, this.tracks?.root ?? null)
  }

  /**
   * The game master says a recorded line (audio/voice.ts). A weaker line stays silent while he talks, a stronger one cuts him off.
   * crowd: 0..1, how loud the arena answers.
   */
  say(id: string, prio: number, crowd = 0): void {
    const t0 = take(id)
    if (!t0 || !storedVoice()) return
    if (!this.synth) {
      this.waiting = [id, prio]
      return
    }
    this.waiting = null
    const s = this.ready(), b = bufferOf(id)
    if (!s || !b) return
    const c = s.ctx, t = c.currentTime + 0.01, [, from, sec, all] = t0
    if (this.talk && this.talk.end > t) {
      if (prio <= this.talk.prio) return
      this.talk.g.gain.setTargetAtTime(0, t, 0.03)
      this.talk.src.stop(t + 0.2)
    }
    const g = c.createGain(), src = c.createBufferSource()
    src.buffer = b
    src.connect(g).connect(this.voiceBus)
    g.gain.value = 1
    src.start(t, from, all)
    src.onended = () => g.disconnect()
    this.talk = { src, g, prio, end: t + sec }
    this.room(sec, 0.34)
    this.fx.gain.cancelScheduledValues(t)
    this.fx.gain.setTargetAtTime(0.52, t, 0.05)
    this.fx.gain.setTargetAtTime(0.75, t + sec, 0.25)
    if (crowd > 0) this.crowd(crowd, Math.max(0, sec - 0.9))
  }
  /** A recorded sound of the world (the dragons). False: it is not loaded. */
  private clip(id: string, out: AudioNode, gain: number, rate = 1, at = 0): boolean {
    const s = this.ready(), b = bufferOf(id), t0 = take(id)
    if (!s || !b || !t0) return false
    const src = s.ctx.createBufferSource(), g = s.ctx.createGain()
    src.buffer = b
    src.playbackRate.value = rate * (0.96 + Math.random() * 0.08)
    g.gain.value = gain
    src.connect(g).connect(out)
    src.start(s.ctx.currentTime + at, t0[1], t0[3])
    src.onended = () => g.disconnect()
    return true
  }
  /** the fighter who shouts now, and his voice: it flies with him */
  private readonly cries = new Map<number, { src: AudioBufferSourceNode; g: GainNode; pan: StereoPannerNode; air: BiquadFilterNode }>()
  /**
   * A fighter who is thrown to another island shouts (render/char/panic.ts). null: it is over, the crash takes his breath away.
   * own: we look through his eyes, so it is our own voice.
   */
  cry(id: number, line: string | null, p: { x: number; y: number; z: number }, own: boolean): void {
    const s = this.ready(), was = this.cries.get(id)
    if (was && s) {
      was.g.gain.setTargetAtTime(0, s.ctx.currentTime, 0.025)
      was.src.stop(s.ctx.currentTime + 0.15)
      this.cries.delete(id)
    }
    const b = line ? bufferOf(line) : undefined, t0 = line ? take(line) : undefined
    if (!s || !this.game || !b || !t0) return
    const c = s.ctx, src = c.createBufferSource(), g = c.createGain(), pan = c.createStereoPanner(), air = c.createBiquadFilter()
    src.buffer = b
    src.playbackRate.value = 0.97 + Math.random() * 0.06
    g.gain.value = 0
    air.type = 'lowpass'
    src.connect(air).connect(g).connect(pan).connect(this.fx)
    const v = { src, g, pan, air }
    this.cries.set(id, v)
    this.cryAt(id, p, own, 0.012)
    src.start(c.currentTime + 0.005, t0[1], t0[3])
    src.onended = () => {
      pan.disconnect()
      if (this.cries.get(id) === v) this.cries.delete(id)
    }
  }
  /** Every frame: the voice is where he is now. */
  cryAt(id: number, p: { x: number; y: number; z: number }, own: boolean, soft = 0.05): void {
    const v = this.cries.get(id), c = this.synth?.ctx
    if (!v || !c) return
    const dx = p.x - this.lx, dz = p.z - this.lz, d = own ? 0 : Math.hypot(dx, p.y - this.ly, dz), t = c.currentTime
    v.g.gain.setTargetAtTime(own ? 0.62 : 0.7 / (1 + (d / 16) ** 1.4), t, soft)
    v.pan.pan.setTargetAtTime(d > 0.5 ? Math.max(-0.8, Math.min(0.8, (dx * this.rx + dz * this.rz) / d)) : 0, t, soft)
    // the far air takes the sharp part away
    v.air.frequency.setTargetAtTime(own ? 9000 : Math.max(900, 9000 / (1 + d / 28)), t, soft)
  }

  /** The arena shouts. */
  crowd(v: number, at = 0): void {
    const s = this.ready(), b = bufferOf('crowd'), c0 = take('crowd')
    if (!s || !b || !c0 || !storedVoice()) return
    const src = s.ctx.createBufferSource(), g = s.ctx.createGain()
    src.buffer = b
    src.playbackRate.value = 0.95 + Math.random() * 0.1
    g.gain.value = v * 0.5
    src.connect(g).connect(this.voiceBus)
    src.start(s.ctx.currentTime + at, c0[1], c0[3])
    src.onended = () => g.disconnect()
  }

  /** A sound of a super scene (render/finale/shots.ts). k: how strong. */
  scene(what: 'gather' | 'whoosh' | 'roar' | 'crack' | 'power' | 'hush' | 'gust' | 'thunder' | 'stone' | 'blade' | 'boom' | 'ice', k: number, w: World, who: number): void {
    const s = this.ready()
    if (!s || !this.game) return
    const o = this.valley ?? this.ui, e = this.element(w, who)
    if (what === 'gather') sfx.gather(s, o, e, 1.2)
    else if (what === 'whoosh') {
      s.hit(o, 'gust', 0.7 * k, 1.1)
      sfx.whoosh(s, o, k)
    } else if (what === 'roar') {
      if (e !== 'water' || !this.clip('roar-water', o, 1.1 * k, 0.85)) s.hit(o, 'roar', 0.8 * k, 0.6)
      s.hit(o, 'boom', 0.4 * k, 0.6, 0.2)
    } else if (what === 'crack') {
      sfx.shatter(s, o, k)
      sfx.crack(s, o, k)
      sfx.smash(s, o, k)
    } else if (what === 'power') sfx.awaken(s, o, e, 3)
    else if (what === 'hush') this.room(0.9, 0.06)
    else if (what === 'gust') s.hit(o, 'gust', k, 0.7)
    else if (what === 'thunder') {
      sfx.crack(s, o, k)
      s.hit(o, 'boom', 0.7 * k, 1.1, 0.03)
      s.hit(o, 'boom', 0.4 * k, 0.6, 0.35)
    } else if (what === 'stone') {
      s.hit(o, 'stone', 0.9 * k, 0.6)
      s.hit(o, 'slam', 0.5 * k, 0.6, 0.1)
    } else if (what === 'blade') {
      s.hiss(o, { f: 7000, to: 1800, dur: 0.22, gain: 0.3 * k, q: 3 })
      s.tone(o, { f: 2600, to: 1500, dur: 0.35, gain: 0.07 * k, type: 'triangle' })
      sfx.whoosh(s, o, 0.8 * k)
    } else if (what === 'boom') {
      s.hit(o, 'boom', k, 0.5)
      s.tone(o, { f: 90, to: 25, dur: 1.6, gain: 0.5 * k, type: 'sine', attack: 0.004 })
    } else {
      sfx.shatter(s, o, 0.6 * k)
      s.hiss(o, { f: 5200, to: 9000, dur: 0.8, gain: 0.12 * k, q: 2 })
    }
  }

  /** Music down for a moment, so the hit has the room for itself. */
  room(sec: number, to = 0.3): void {
    const c = this.synth?.ctx
    if (!c) return
    const t = c.currentTime, g = this.duck.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(to, t, 0.012)
    g.setTargetAtTime(1, t + sec, 0.35)
  }

  /** Tons of wood and stone reach the ground. */
  mass(x: number, y: number, z: number, k: number): void {
    const s = this.ready(), o = s && this.at(x, y, z)
    const now = this.off && s ? s.ctx.currentTime * 1000 : performance.now()
    if (!s || !o || now - this.lastMass < 110) return
    this.lastMass = now
    sfx.thud(s, o, 0.5 + k * 0.5)
    sfx.crumble(s, o, 0.4 + k * 0.6)
    if (k > 0.5) {
      s.hit(o, 'boom', k * 0.8, 0.75)
      this.room(0.5)
    }
  }
  private lastMass = 0

  /** The main mass of a house meets the floor: the deepest sound of the game. */
  collapse(x: number, y: number, z: number, k: number): void {
    const s = this.ready(), o = s && this.at(x, y, z)
    if (!s || !o) return
    s.hit(o, 'boom', 1, 0.62 - k * 0.12)
    s.hit(o, 'slam', 0.9, 0.6)
    s.hit(o, 'stone', 0.8, 0.62, 0.05)
    s.hit(o, 'wood', 0.6, 0.6, 0.1)
    s.hit(o, 'stone', 0.45, 0.8, 0.42)
    this.room(1, 0.15)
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
    if (f.hero === 'volt') return 'bolt'
    if (f.hero === 'umbra') return 'shadow'
    const style = heroDef(f.hero).moves?.light?.[0]?.style ?? ''
    return style.startsWith('slash') || style === 'thrust' ? 'blade' : 'spark'
  }

  onEvents(events: readonly SimEvent[], w: World, listener: Listener): void {
    const s = this.ready()
    if (!s || !this.game) return
    this.listen(listener)
    this.stones(s, w)
    if (events.length === 0) return
    let debris = 0
    let booms = 0
    let hits = 0
    for (const e of events) {
      const mine = !this.watch && (e.f === ME.id || e.src === ME.id)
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
        case 'crit':
          sfx.smash(s, o, 1)
          sfx.punch(s, o, 1)
          sfx.shatter(s, o, 0.7)
          s.tone(o, { f: 150, to: 34, dur: 0.7, gain: 0.5, type: 'sine', attack: 0.004 })
          this.room(0.5)
          break
        case 'sky':
          sfx.whoosh(s, o, 1)
          break
        case 'crash':
          if (e.a > 1) sfx.smash(s, o, 1)
          sfx.thud(s, o, 1)
          sfx.crumble(s, o, 0.6)
          this.room(0.25)
          break
        case 'smash':
        case 'throw':
          sfx.smash(s, o, e.kind === 'smash' ? 1 : Math.min(1, e.a / 30))
          this.room(0.35)
          break
        case 'through':
          sfx.smash(s, o, 0.6)
          sfx.crumble(s, o, 1)
          this.room(0.3)
          break
        case 'grab':
          sfx.whoosh(s, o, e.a === 1 ? 0.3 : 0.6)
          if (e.a === 1) {
            sfx.thud(s, o, 0.7)
            sfx.block(s, o)
          }
          break
        case 'heave':
          sfx.whoosh(s, o, 1)
          break
        case 'grabbreak':
          sfx.block(s, o)
          sfx.whoosh(s, o, 0.8)
          break
        case 'boost':
          sfx.whoosh(s, o, 1)
          break
        case 'lunge':
          sfx.whoosh(s, o, 0.75)
          break
        case 'breakout':
        case 'guardbreak':
          sfx.shatter(s, o, 1)
          break
        case 'formbreak':
          sfx.formBreak(s, o)
          break
        case 'mix':
          if (e.a >= 100) {
            // an outcome: the voice of both elements, and steam for fire or lightning on water
            const pa = Math.floor((e.a - 100) / 7), pb = (e.a - 100) % 7, k = 0.35 + 0.3 * (e.src ?? 0)
            sfx.cast(s, o, ELEMENTS[pa] ?? 'spark', k)
            if (pb !== pa) sfx.cast(s, o, ELEMENTS[pb] ?? 'spark', k * 0.8)
            if (pb === 2 || (pa === 2 && pb === 5)) sfx.steam(s, o)
          } else if (e.a === 19 || e.a === 21) sfx.crack(s, o, e.a === 21 ? 1 : 0.55)
          else if (e.a === 20) sfx.crumble(s, o, 0.8)
          else if (e.a <= 3) {
            sfx.burstOf(s, o, 'water')
            if (e.a !== 1) sfx.crumble(s, o, 1)
          } else if (e.a === 11 || e.a === 12 || e.a === 17) sfx.burstOf(s, o, 'fire')
          else if (e.a === 15) sfx.crumble(s, o, 0.6)
          else if (hits++ < 3) sfx.steam(s, o)
          break
        case 'clash':
          if (e.a === 0) {
            sfx.block(s, o)
            sfx.punch(s, o, 0.7)
          } else if (e.a < 3) {
            // two powers press against each other: a tone that climbs until it breaks
            const sec = e.a === 2 ? 1.45 : 0.75
            sfx.smash(s, o, 0.8)
            s.tone(o, { f: 55, to: 190, dur: sec, gain: 0.3, type: 'sawtooth', lp: 900, attack: 0.08 })
            s.tone(o, { f: 82, to: 300, dur: sec, gain: 0.16, type: 'square', lp: 1400, attack: 0.2 })
            sfx.charge(s, o, this.element(w, e.f), e.a === 2 ? 3 : 1)
            this.room(sec, 0.4)
          }
          break
        case 'boom':
          if (booms++ < 2) {
            sfx.explosion(s, o, Math.min(1, 0.3 + e.a / 9))
            if (e.a > 3) s.tone(o, { f: 92, to: 26, dur: 0.5 + e.a * 0.07, gain: Math.min(0.6, 0.2 + e.a * 0.05), type: 'sine', attack: 0.004 })
            if (e.a > 5) {
              sfx.crumble(s, o, 0.8)
              this.room(0.5, 0.35)
            }
          }
          break
        case 'charge':
          s.tone(o, { f: 42, to: 78, dur: 0.5, gain: 0.22, type: 'sawtooth', lp: 500, attack: 0.3 })
          break
        case 'shoot':
          sfx.cast(s, o, this.element(w, e.f), e.a)
          sfx.whoosh(s, o, 0.6)
          break
        case 'cast':
          if (e.a === S_POWER) {
            const f = w.fighters[e.f]
            sfx.charge(s, o, this.element(w, e.f), f ? Math.min(maxForms(f.hero), formLevel(f) + 1) : 1)
            if (e.f === ME.id) this.breath(0.8, 0.13, 0.06)
          } else if (e.a !== 2 && e.a !== 3 && (w.fighters[e.f] ? (abilityOf(w.fighters[e.f]!, e.a)?.windup ?? 0) : 0) > 0.24) sfx.cast(s, o, this.element(w, e.f), 0.3) // it gathers: the blow is heard when it leaves
          else if (e.a >= 4) sfx.skill(s, o, this.element(w, e.f), e.a)
          else sfx.cast(s, o, this.element(w, e.f), e.a === 2 ? 1 : 0.4)
          break
        case 'castgo':
          if (e.a >= 4 && e.a < 8) sfx.skill(s, o, this.element(w, e.f), e.a)
          else if (e.a < 2) sfx.cast(s, o, this.element(w, e.f), 0.8)
          break
        case 'dragon': {
          const el = ELEMENTS[w.dragons.find(d => d.owner === e.f)?.elem ?? 0]!
          const kind = el === 'spark' ? this.element(w, e.f) : el
          // a roar fills the valley: also far away it is loud, and the music makes room for it
          const near = e.a !== 1 ? this.valley ?? o : o
          const own = `roar-${kind === 'spark' || kind === 'blade' ? 'fire' : kind}`
          if (e.a === 0) {
            if (this.clip(own, near, 1.25)) {
              s.hit(near, 'boom', 0.4, 0.7, 0.35)
              sfx.cast(s, o, kind, 0.5)
            } else sfx.roar(s, near, kind)
          } else if (e.a === 3) {
            // the one, and the answer of the other
            const other = ELEMENTS[w.dragons.find(d => d.owner === e.src)?.elem ?? 0]!
            if (this.clip(own, near, 1.2, 1.04)) this.clip(`roar-${other === 'spark' || other === 'blade' ? 'earth' : other}`, near, 1.1, 0.94, 1.1)
            else sfx.challenge(s, near, kind)
          } else if (e.a === 1) {
            if (!this.clip(Math.random() < 0.5 ? 'bite' : 'bite-2', o, 0.9)) sfx.bite(s, o)
            else s.hit(o, 'slam', 0.5, 1.1, 0.02)
          } else if (e.a === 5) {
            if (this.clip('bite', near, 1.2, 0.8)) {
              this.clip('bite-2', near, 1.1, 0.92, 0.12)
              s.hit(near, 'slam', 0.9, 0.8)
              s.hit(near, 'boom', 0.45, 1)
              this.clip(own, near, 0.7, 1.35, 0.3)
            } else sfx.jaws(s, o, kind)
          }
          else {
            sfx.burstOf(s, o, kind)
            if (e.a === 2 && !this.clip('roar-end', near, 0.8)) sfx.fallen(s, o, kind)
            if (e.a === 4) this.clip('roar-end', near, 1, 0.8, 0.1)
          }
          if (e.a === 0 || e.a === 3) {
            this.room(e.a === 3 ? 3.6 : 2.6, 0.12)
            this.growlAt = s.ctx.currentTime + 4.5
          }
          break
        }
        case 'finale': {
          // a super that landed: its blows, and the end (render/finale has the other sounds)
          const kind = this.element(w, e.f), near = this.valley ?? o
          if (e.a === 0) {
            sfx.smash(s, near, 1)
            sfx.cast(s, near, kind, 1)
            s.tone(near, { f: 120, to: 30, dur: 0.9, gain: 0.5, type: 'sine', attack: 0.004 })
            this.music?.sting('form', this.tracks?.root ?? null)
            this.room(4.5, 0.42)
          } else if (e.a === 50) {
            sfx.explosion(s, near, 1)
            sfx.burstOf(s, near, kind)
            s.hit(near, 'boom', 1, 0.5)
            s.hit(near, 'slam', 0.9, 0.55, 0.05)
            s.hit(near, 'stone', 0.7, 0.6, 0.25)
            s.tone(near, { f: 70, to: 22, dur: 2.4, gain: 0.55, type: 'sine', attack: 0.005 })
            this.room(1.6, 0.2)
          } else {
            sfx.punch(s, near, 1)
            sfx.smash(s, near, 0.8)
            sfx.cast(s, near, kind, 0.6)
          }
          break
        }
        case 'defend':
          sfx.defend(s, o, e.a)
          break
        case 'warded':
          // your own defence is always heard clearly
          sfx.warded(s, e.f === ME.id ? this.ui : o, e.a)
          break
        case 'blast':
          if (debris++ < 3) sfx.explosion(s, o, Math.min(1, e.a / 9))
          break
        case 'beam':
          if (debris++ < 2) sfx.beam(s, o)
          break
        case 'transform':
          if (w.fighters[e.f]?.cast === S_POWER + 1) {
            // open the silence exactly now, also when a hit stop moved the moment
            if (e.f === ME.id) {
              const t = s.ctx.currentTime
              this.hush.gain.cancelScheduledValues(t)
              this.hush.gain.setValueAtTime(1, t)
            }
            sfx.awaken(s, e.f === ME.id ? this.fx : o, this.element(w, e.f), Math.max(1, e.a))
          } else sfx.power(s, o)
          break
        case 'summon':
          sfx.blink(s, o)
          sfx.thud(s, o, 0.3)
          break
        case 'blink':
        case 'blinkstep':
          sfx.blink(s, o)
          break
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
        case 'pad':
          sfx.cast(s, o, 'air', 0.8)
          sfx.dash(s, o)
          break
        case 'rail':
          sfx.chime(s, o, 660)
          sfx.whoosh(s, o, 0.8)
          break
        case 'lava':
          sfx.cast(s, o, 'fire', 0.7)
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
          sfx.smash(s, o, Math.min(1, 0.35 + (e.a - 3) * 0.22))
          sfx.crumble(s, o, Math.min(1, 0.3 + (e.a - 3) * 0.2))
          break
        case 'ko':
          sfx.ko(s, o)
          sfx.melt(s, o, this.element(w, e.f))
          this.room(1.4, 0.12)
          break
        case 'gather':
          sfx.gather(s, o, this.element(w, e.f), e.a / 60)
          break
        case 'respawn':
          sfx.cast(s, o, this.element(w, e.f), 1)
          sfx.whoosh(s, o, 1)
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
        case 'crack':
        case 'shatter':
        case 'break':
          if (debris++ < 3) sfx.crumble(s, o, 0.3)
          break
        case 'demolish':
          sfx.crumble(s, o, 1) // the feet break; the mass comes later (mass())
          break
        case 'solid':
        case 'collapse':
        case 'crater':
          if (debris++ < 3) sfx.crumble(s, o, 1)
          break
        case 'denied':
        case 'shift_denied':
          if (e.f === ME.id && !this.watch) sfx.denied(s, this.ui)
          break
        default:
          break
      }
      if ((mine || this.watch) && this.music && (e.kind === 'hit' || e.kind === 'cast' || e.kind === 'ko' || e.kind === 'blast')) this.music.intensity = Math.min(1, this.music.intensity + (e.kind === 'ko' ? 0.6 : e.kind === 'hit' ? 0.03 + Math.min(0.09, e.a * 0.003) : 0.05))
    }
  }

  /** Per frame: listener and footsteps (by distance run, louder when fast). */
  update(w: World, listener: Listener, frozen = false): void {
    const s = this.ready()
    if (s && this.game) this.listen(listener)
    if (this.music) this.music.battle = this.game && w.fighters.length > 1 && w.winner < 0
    this.fly(s && this.game && !frozen ? w : null)
    this.forms(s && this.game && !frozen ? w : null)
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
