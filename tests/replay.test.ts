// The replay: the tape gives the same fight again, the script covers it, the file writer makes a real MP4.
import { describe, expect, it } from 'vitest'
import golden from './golden.json'
import { writeMp4 } from '../src/render/cine/mp4'
import { Recorder } from '../src/render/cine/record'
import { findMoments, writeScript } from '../src/render/cine/script'
import { packIntents, playTape, SIM_VERSION, unpackIntents } from '../src/render/cine/tape'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, step, type WorldSetup } from '../src/sim/world'

const bots: WorldSetup = { killLimit: 1, seed: 9, map: 'sky-temple', fighters: [{ hero: 'gale', bot: 90, team: 0, spawn: 0 }, { hero: 'tide', bot: 90, team: 1, spawn: 4 }] }

describe('replay', () => {
  it('the version of the sim begins with the golden hash (a rule the golden script does not touch adds -r and a number): change both together, old replays then say that they are old', () => {
    expect(SIM_VERSION.startsWith(golden.hash)).toBe(true)
  })

  it('keys of a player survive packing', () => {
    const list: Intent[] = []
    for (let t = 0; t < 900; t++) list.push({ buttons: t % 90 < 20 ? BTN.LIGHT | BTN.JUMP : 0, mx: t % 200 < 100 ? -127 : 40, mz: t % 50 < 25 ? 127 : 0, yaw: (t * 37) % 65536, pitch: Math.round(900 * Math.sin(t / 30)) })
    const s = packIntents(list)
    expect(unpackIntents(s)).toEqual(list)
    expect(s.length).toBeLessThan(list.length * 14)
  })

  it('a fight that is recorded comes out the same on the tape, with the keys of a player too', async () => {
    const setup: WorldSetup = { killLimit: 1, seed: 4, map: 'sky-temple', fighters: [{ hero: 'ember', team: 0, spawn: 0 }, { hero: 'boulder', bot: 90, team: 1, spawn: 4 }] }
    const w = createWorld(setup), rec = new Recorder(setup)
    for (let t = 0; t < 14000 && !rec.recipe; t++) {
      const me: Intent = { ...NO_INPUT, yaw: (t * 11) % 65536, mz: t % 300 < 150 ? 127 : 0, buttons: t % 40 < 3 ? BTN.LIGHT : 0 }
      step(w, [me, NO_INPUT])
      rec.tick(w, me)
    }
    expect(rec.recipe).not.toBeNull()
    const tape = await playTape(rec.recipe!)
    expect(tape.same).toBe(true)
    expect(tape.win).toBe(rec.recipe!.win)
  }, 60000)

  it.each(['death', 'royale', 'hill'] as const)('a duel with the rules of %s gives the same fight on the tape, and a film', async kind => {
    const setup: WorldSetup = { killLimit: 0, rule: { kind }, seed: 9, map: 'sky-temple', fighters: [{ hero: 'volt', bot: 90, team: 0, spawn: 0 }, { hero: 'umbra', bot: 90, team: 1, spawn: 4 }] }
    const w = createWorld(setup), rec = new Recorder(setup)
    for (let t = 0; t < 21600 && !rec.recipe; t++) {
      step(w, [NO_INPUT, NO_INPUT])
      rec.tick(w, NO_INPUT)
    }
    expect(rec.recipe).not.toBeNull()
    const tape = await playTape(rec.recipe!)
    expect(tape.same).toBe(true)
    expect(tape.win).toBe(rec.recipe!.win)
    const film = writeScript(tape)
    expect(film.cuts[film.cuts.length - 1]!.kind).toBe('winner')
    if (process.env.SHOW) process.stderr.write(`@@ ${kind} ${w.tick / 60}s win ${w.winner} film ${film.to}\n`)
  }, 120000)

  it('the script shows the whole fight without holes, slows down before an impact and ends with the winner', async () => {
    const tape = await playTape({ setup: bots, ticks: 12000, hash: '' })
    for (const length of ['full', 'best'] as const) {
      const s = writeScript(tape, length)
      let t = 0
      for (const c of s.cuts) {
        expect(c.t0).toBe(t)
        expect(c.t1).toBeGreaterThan(c.t0)
        t = c.t1
      }
      expect(t).toBe(s.to)
      for (const [a, b] of s.skips) expect(b).toBeGreaterThan(a)
      expect(s.speed.every(v => v >= 0.05 && v <= 1)).toBe(true)
      expect(new Set(s.cuts.map(c => c.kind)).size).toBeGreaterThan(4)
      if (tape.win >= 0) expect(s.cuts[s.cuts.length - 1]!.kind).toBe('winner')
    }
    const full = writeScript(tape)
    const inEyes = full.cuts.filter(c => c.kind === 'eyes').reduce((a, c) => a + c.t1 - c.t0, 0)
    expect(inEyes / full.to).toBeLessThan(0.25)
    // the calm camera has most of the film
    expect(full.cuts.filter(c => c.kind === 'calm').reduce((a, c) => a + c.t1 - c.t0, 0) / full.to).toBeGreaterThan(0.28)
    const hit = findMoments(tape).find(m => m.kind === 'flight' && m.ti > 0 && full.cuts.some(c => (c.kind === 'wide' || c.kind === 'ko') && c.t0 <= m.t && c.t1 >= m.ti)) // not each throw gets its own picture
    expect(hit).toBeDefined()
    expect(full.speed[hit!.ti]!).toBeLessThan(0.5)
    expect(full.speed[hit!.ti - 2]!).toBeLessThan(0.6)
    // the same fight always gives the same film
    expect(writeScript(tape).cuts).toEqual(full.cuts)
  }, 60000)

  it('the file has the boxes of an MP4, and every frame lies where the table says', () => {
    const samples = Array.from({ length: 90 }, (_, i) => ({ data: new Uint8Array(20 + i).fill(i + 1), dur: 1, key: i % 30 === 0 }))
    const sound = Array.from({ length: 70 }, (_, i) => ({ data: new Uint8Array(12).fill(200 + (i % 50)), dur: 1024, key: true }))
    const parts = writeMp4({ kind: 'avc1', width: 640, height: 360, scale: 60, config: new Uint8Array([1, 100, 0, 30]), samples }, { kind: 'mp4a', rate: 48000, channels: 2, config: new Uint8Array([0x11, 0x90]), samples: sound, bitrate: 128000 })
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    let o = 0
    for (const p of parts) {
      all.set(p, o)
      o += p.length
    }
    const v = new DataView(all.buffer), name = (at: number): string => String.fromCharCode(...all.subarray(at + 4, at + 8))
    const top: string[] = []
    for (let at = 0; at < all.length;) {
      top.push(name(at))
      const s = v.getUint32(at)
      at += s === 1 ? Number(v.getBigUint64(at + 8)) : s
    }
    expect(top).toEqual(['ftyp', 'mdat', 'moov'])
    // first chunk of each track
    const text = String.fromCharCode(...all.subarray(all.length - 6000))
    const co = [...text.matchAll(/co64/g)].map(m => all.length - 6000 + m.index!)
    expect(co.length).toBe(2)
    expect(all[Number(v.getBigUint64(co[0]! + 12))]).toBe(1)
    expect(all[Number(v.getBigUint64(co[1]! + 12))]).toBe(200)
  })
})
