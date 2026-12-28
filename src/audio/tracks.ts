// The songs. They are composed and mixed by tools/music (own melodies, played with free CC0 recordings of real instruments).
// Every song has two files that run together: A is the song, B is what a hot fight adds (more drums, brass, high strings).
// So the music grows with the fight and never starts again. Only the song that plays is in memory.
import type { Out } from './synth'

export type SongKey = 'festival' | 'monkey'
/** what the player can choose. mix: a new song every few minutes. war: the old score of music.ts */
export type TrackChoice = 'mix' | SongKey | 'war'
/** beats: exact length. root: semitones from D. */
export const SONGS: Record<SongKey, { name: string; bpm: number; bars: number; root: number }> = {
  festival: { name: 'Sky Festival', bpm: 132, bars: 40, root: 0 },
  monkey: { name: 'Monkey Business', bpm: 122, bars: 32, root: 3 },
}
export const CHOICES: readonly TrackChoice[] = ['mix', 'festival', 'monkey', 'war']
export const nameOfTrack = (c: TrackChoice): string => (c === 'mix' ? 'Mix (both songs)' : c === 'war' ? 'War Drums' : SONGS[c].name)
export const secondsOf = (k: SongKey): number => Math.round((SONGS[k].bars * 4 * 60 * 44100) / SONGS[k].bpm) / 44100
/** The songs of a fight. */
export const FIGHT: readonly SongKey[] = ['festival', 'monkey']
/** Behind the title: this one, without its second half. */
const MENU: SongKey = 'monkey'

/** the files start this long before the first beat, with the end of the song: the loop has no gap (tools/music/make.py) */
const PAD = 0.25
/** as loud as the old score */
const LEVEL = 1.3
/** in the mix a song plays this often, then the next one comes */
const TURNS = 2

/** The next song of the mix. It starts at a random place and never plays one song twice in a row. */
export function nextSong(last: SongKey | null, r: () => number = Math.random): SongKey {
  if (!last || !FIGHT.includes(last)) return FIGHT[Math.floor(r() * FIGHT.length)]!
  return FIGHT[(FIGHT.indexOf(last) + 1 + Math.floor(r() * (FIGHT.length - 1))) % FIGHT.length]!
}

type Stems = [AudioBuffer, AudioBuffer]
export async function loadSong(ctx: BaseAudioContext, k: SongKey): Promise<Stems> {
  const one = async (s: string): Promise<AudioBuffer> => {
    const r = await fetch(`${import.meta.env.BASE_URL}music/${k}-${s}.mp3`)
    if (!r.ok) throw new Error(`no song ${k}`)
    return ctx.decodeAudioData(await r.arrayBuffer())
  }
  return Promise.all([one('a'), one('b')])
}

type Deck = { key: SongKey; src: AudioBufferSourceNode[]; all: GainNode; hot: GainNode; from: number }

export class Tracks {
  /** the song that plays or is on its way */
  now: SongKey | null = null
  /** the files did not come: the old score plays */
  failed = false
  private deck: Deck | null = null
  private heat = 0
  private last: SongKey | null = null
  private quiet = 0
  private ask = 0

  constructor(private readonly ctx: BaseAudioContext, private readonly out: Out, private ready: { key: SongKey; stems: Stems } | null = null) {}

  /** want: the choice of the player. menu: behind the title. Call it often. True: a song has the floor. */
  update(want: TrackChoice, menu: boolean, battle: boolean, intensity: number, fury: number): boolean {
    if (want === 'war' || this.failed) {
      this.stop(0.5)
      return false
    }
    const t = this.ctx.currentTime, d = this.deck
    let key: SongKey
    if (this.ready) key = this.ready.key
    else if (want !== 'mix') key = want
    else if (menu) key = MENU
    else if (this.now && FIGHT.includes(this.now) && !(d && d.key === this.now && t > d.from + secondsOf(d.key) * TURNS)) key = this.now
    else key = nextSong(this.last)
    if (t < this.quiet) return true
    if (key !== this.now) this.play(key)
    if (this.deck) {
      // up at once, down slowly
      const to = Math.max(battle ? 0.42 : 0, intensity, fury * 0.95), up = to > this.heat
      this.heat += (to - this.heat) * (up ? 0.12 : 0.012)
      // the menu and a calm walk: the song alone. A fight: the second half comes in
      const g = Math.min(1, Math.max(0, (this.heat - 0.12) / 0.5))
      this.deck.hot.gain.setTargetAtTime(g, t, 0.25)
    }
    return true
  }

  private play(k: SongKey): void {
    this.now = this.last = k
    this.fade(1.2)
    const ask = ++this.ask, go = (s: Stems): void => {
      if (ask === this.ask) this.start(k, s)
    }
    if (this.ready) return go(this.ready.stems)
    loadSong(this.ctx, k).then(go, () => {
      if (ask === this.ask) this.failed = true
    })
  }

  private start(key: SongKey, stems: Stems): void {
    const c = this.ctx, at = c.currentTime + 0.05, len = secondsOf(key)
    const all = c.createGain(), hot = c.createGain()
    all.gain.setValueAtTime(0, at)
    all.gain.linearRampToValueAtTime(LEVEL, at + 0.35)
    hot.gain.value = Math.min(1, Math.max(0, (this.heat - 0.12) / 0.5))
    all.connect(this.out)
    hot.connect(all)
    const src = stems.map((b, i) => {
      const s = c.createBufferSource()
      s.buffer = b
      s.loop = true
      s.loopStart = PAD
      s.loopEnd = PAD + len
      s.connect(i === 0 ? all : hot)
      s.start(at, PAD)
      return s
    })
    this.deck = { key, src, all, hot, from: at }
  }

  private fade(sec: number): void {
    const d = this.deck
    if (!d) return
    this.deck = null
    const t = this.ctx.currentTime
    d.all.gain.cancelScheduledValues(t)
    d.all.gain.setTargetAtTime(0, t, sec / 4)
    for (const s of d.src) s.stop(t + sec * 1.5)
    d.src[0]!.onended = () => {
      d.all.disconnect()
      d.hot.disconnect()
    }
  }
  private stop(sec: number): void {
    if (!this.now) return
    this.now = null
    this.ask++
    this.fade(sec)
  }
  /** The end of a round: the song makes room for the last chord, then a new one comes. */
  rest(sec: number): void {
    this.stop(0.35)
    this.heat = 0
    this.quiet = this.ctx.currentTime + sec
  }
  /** the key of the song that plays, for the chords of the titles. null: the old score */
  get root(): number | null {
    return this.deck ? SONGS[this.deck.key].root : null
  }
}
