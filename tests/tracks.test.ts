import { existsSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHOICES, FIGHT, nameOfTrack, nextSong, secondsOf, SONGS, Tracks, type SongKey } from '../src/audio/tracks'

/** enough of an audio context to follow the volume */
function fake(): { ctx: BaseAudioContext & { currentTime: number }; started: { stop: number }[] } {
  const started: { stop: number }[] = []
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(this: { value: number }, v: number) { this.value = v } })
  const ctx = { currentTime: 0, createGain: () => ({ gain: param(), connect() {}, disconnect() {} }), createBufferSource: () => {
    const s = { stop: -1 }
    started.push(s)
    return { connect() {}, start() {}, stop: (t: number) => (s.stop = t) }
  } }
  return { ctx: ctx as never, started }
}
const stems = [{}, {}] as unknown as [AudioBuffer, AudioBuffer]

describe('songs', () => {
  it('every song has its two files, and the length fits to the file', () => {
    for (const k of Object.keys(SONGS) as SongKey[]) for (const s of ['a', 'b']) {
      const f = `public/music/${k}-${s}.mp3`
      expect(existsSync(f)).toBe(true)
      // 128 kbit: 16000 bytes a second, and half a second of the loop more
      expect(Math.abs(statSync(f).size / 16000 - secondsOf(k) - 0.5)).toBeLessThan(0.3)
    }
  })
  it('the mix never plays a song twice in a row, and every song comes', () => {
    let last: SongKey | null = null
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const n = nextSong(last)
      expect(n).not.toBe(last)
      seen.add(n)
      last = n
    }
    expect(seen.size).toBe(FIGHT.length)
  })
  it('every choice has a name', () => {
    expect(new Set(CHOICES.map(nameOfTrack)).size).toBe(CHOICES.length)
  })
  it('a hot fight opens the second half, the menu does not', () => {
    const { ctx } = fake(), t = new Tracks(ctx, {} as never, { key: 'festival', stems })
    const hot = () => (t as unknown as { deck: { hot: { gain: { value: number } } } }).deck.hot.gain.value
    expect(t.update('mix', true, false, 0, 0)).toBe(true)
    for (let i = 0; i < 50; i++) t.update('mix', true, false, 0, 0)
    expect(hot()).toBe(0)
    for (let i = 0; i < 50; i++) t.update('mix', false, true, 1, 1)
    expect(hot()).toBeGreaterThan(0.95)
  })
  it('the old score plays when the player wants it, and the end of a round makes room', () => {
    const { ctx, started } = fake(), t = new Tracks(ctx, {} as never, { key: 'monkey', stems })
    t.update('mix', false, true, 0, 0)
    expect(t.root).toBe(3)
    t.rest(3)
    expect(started.every(s => s.stop > 0)).toBe(true)
    t.update('mix', false, true, 0, 0)
    expect(t.root).toBe(null)
    ctx.currentTime = 3.1
    t.update('mix', false, true, 0, 0)
    expect(started.length).toBe(4)
    expect(t.update('war', false, true, 0, 0)).toBe(false)
    expect(t.root).toBe(null)
  })
})
