// A match with friends: the same fight on every device, also when packets get lost, come late or twice.
import { describe, expect, it } from 'vitest'
import { PLAYABLE } from '../src/data/heroes'
import { newParty, partyProblem, partySetup, type Member } from '../src/data/party'
import { cleanName } from '../src/me'
import { RULES } from '../src/sim/rules'
import { HostSync, GuestSync } from '../src/net/sync'
import { packFrames, packInputs, readFrames, readInputs, sameIntent, type Frame } from '../src/net/wire'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World, type WorldSetup } from '../src/sim/world'

const rnd = (seed: number) => (): number => ((seed = (seed * 48271) % 2147483647) / 2147483647)
const play = (w: World, f: Frame, slots: number[]): void => {
  const all: Intent[] = w.fighters.map(() => NO_INPUT)
  slots.forEach((id, h) => {
    all[id] = f.in[h]!
    w.fighters[id]!.bot = f.ai & (1 << h) ? 75 : 0
  })
  step(w, all)
}
const hand = (r: () => number): (() => Intent) => {
  let i: Intent = NO_INPUT
  return () => {
    if (r() < 0.08) i = { buttons: [0, BTN.LIGHT, BTN.HEAVY, BTN.JUMP, BTN.SHIFT, BTN.SKILL1, BTN.ART1, BTN.ART2, BTN.WARD1][Math.floor(r() * 9)]!, mx: Math.floor(r() * 255) - 127, mz: Math.floor(r() * 255) - 127, yaw: Math.floor(r() * 65536), pitch: Math.floor(r() * 9000) - 4500 }
    return i
  }
}

describe('match with friends', () => {
  it('packets keep every value, and bad packets do not hurt', () => {
    const r = rnd(5), h = [hand(r), hand(r), hand(r)]
    const log: Frame[] = Array.from({ length: 90 }, (_, t) => ({ in: h.map(f => f()), ai: t > 50 ? 2 : 0 }))
    const m = readFrames(packFrames(log, 20, 77, 3), 3)!
    expect(m.ack).toBe(77)
    expect(m.from).toBe(20)
    expect(m.frames.length).toBeGreaterThan(30)
    m.frames.forEach((f, k) => {
      expect(f.ai).toBe(log[20 + k]!.ai)
      f.in.forEach((i, q) => expect(sameIntent(i, log[20 + k]!.in[q]!)).toBe(true))
    })
    const list = Array.from({ length: 30 }, h[0]!)
    expect(readInputs(packInputs(list, 9, 4))).toEqual({ need: 4, from: 9, list })
    for (let k = 0; k < 200; k++) {
      const junk = Uint8Array.from({ length: Math.floor(r() * 40) }, () => Math.floor(r() * 256))
      junk[0] = 1 + (k % 2)
      readFrames(junk, 3)
      readInputs(junk)
    }
  })

  // delay in ticks, how much of it changes, share of packets that get lost
  it.each([['same Wi-Fi', 1, 1, 0.01], ['good internet', 4, 3, 0.03], ['bad internet', 9, 8, 0.12]] as const)('%s: three devices, one fight', (_n, delay, jitter, loss) => {
    const setup: WorldSetup = { seed: 11, killLimit: 0, crit: 0.2, map: 'sky-temple', fighters: [{ hero: 'ember', team: 0, spawn: 0 }, { hero: 'tide', team: 1, spawn: 4 }, { hero: 'gale', team: 2, spawn: 2 }, { hero: 'volt', team: 3, spawn: 6, bot: 75 }] }
    const slots = [0, 1, 2], r = rnd(99)
    const air: { at: number; to: number; from: number; b: Uint8Array }[] = []
    let now = 0
    const post = (from: number, to: number, b: Uint8Array): void => {
      if (r() >= loss) air.push({ at: now + delay + Math.floor(r() * (jitter + 1)), to, from, b: b.slice() })
      if (r() < 0.02) air.push({ at: now + delay + 5, to, from, b: b.slice() })
    }
    const host = new HostSync(3, (h, b) => post(0, h, b)), guests = [1, 2].map(h => new GuestSync(3, b => post(h, 0, b)))
    const worlds = [0, 1, 2].map(() => createWorld(setup)), hands = [0, 1, 2].map(k => hand(rnd(k * 7 + 3)))
    const hashes: string[] = [], got: string[][] = [[], []], acc = [0, 0]
    let still = 0
    for (now = 0; now < 1500; now++) {
      for (let k = air.length - 1; k >= 0; k--) if (air[k]!.at <= now) {
        const m = air.splice(k, 1)[0]!
        if (m.to === 0) host.recv(m.from, m.b)
        else guests[m.to - 1]!.recv(m.b)
      }
      if (now === 700) host.setAi(2, true) // the third player leaves, a bot takes his fighter ...
      if (now === 900) host.setAi(2, false) // ... and he comes back
      play(worlds[0]!, host.tick(hands[0]!()), slots)
      if (worlds[0]!.tick % 60 === 0) hashes.push(snapshotHash(worlds[0]!))
      guests.forEach((g, k) => {
        g.input(hands[k + 1]!())
        acc[k]! += g.pace()
        while (acc[k]! >= 1) {
          acc[k]! -= 1
          const f = g.next()
          if (!f) {
            if (now > 120) still++
            acc[k] = 0
            break
          }
          play(worlds[k + 1]!, f, slots)
          if (worlds[k + 1]!.tick % 60 === 0) got[k]!.push(snapshotHash(worlds[k + 1]!))
        }
      })
    }
    for (const g of got) {
      expect(g.length).toBeGreaterThan(20)
      g.forEach((h, k) => expect(h, `second ${k + 1}`).toBe(hashes[k]))
    }
    const lag = worlds.slice(1).map(w => worlds[0]!.tick - w.tick)
    if (process.env.SHOW) process.stderr.write(`@@ ${_n}: behind ${lag} ticks, stopped ${still} of 2760\n`)
    expect(Math.max(...lag)).toBeLessThan(delay + jitter + 14)
    expect(still).toBeLessThan(_n === 'bad internet' ? 90 : 30)
  }, 60000)
})

describe('a room makes a match', () => {
  const member = (i: number, team = 1): Member => ({ id: `m${i}`, name: `P${i}`, hero: PLAYABLE[i % PLAYABLE.length]!, team, ping: 0 })
  it('players first, bots fill up, two teams are fair', () => {
    const p = { ...newParty('ABCD'), size: 6, teams: true, members: [member(0, 1), member(1, 1), member(2, 2)] }
    const { setup, seats } = partySetup(p, PLAYABLE, 7, 0.2)
    expect(seats).toEqual([0, 1, 2])
    expect(setup.fighters.length).toBe(6)
    expect(setup.fighters.slice(0, 3).every(f => !f.bot)).toBe(true)
    expect(setup.fighters.slice(3).every(f => f.bot === p.skill)).toBe(true)
    const teams = setup.fighters.map(f => f.team)
    expect(teams.filter(t => t === teams[0]).length).toBe(3)
    expect(teams[0]).toBe(teams[1])
    expect(teams[0]).not.toBe(teams[2])
    for (const rule of RULES) {
      const w = createWorld(partySetup({ ...p, rule }, PLAYABLE, 7, 0.2).setup)
      for (let t = 0; t < 240; t++) step(w, [])
      expect(w.winner, rule).toBe(-1)
    }
  })
  it('says why it cannot start', () => {
    const one = { ...newParty('ABCD'), size: 1, members: [member(0)] }
    expect(partyProblem(one)).not.toBeNull()
    expect(partyProblem({ ...one, size: 4 })).toBeNull()
    expect(partyProblem({ ...one, rule: 'waves' })).toBeNull()
    expect(partyProblem({ ...one, teams: true, members: [member(0), member(1)] })).toBe('ALL ARE IN ONE TEAM')
  })
  it('names of other players cannot bring code into the page', () => {
    expect(cleanName('<img src=x onerror=1>')).toBe('img srcx one')
    expect(cleanName('  రవి ')).toMatch(/^\p{L}/u)
    expect(cleanName('')).toBe('PLAYER')
    expect(cleanName(undefined)).toBe('PLAYER')
  })
})
