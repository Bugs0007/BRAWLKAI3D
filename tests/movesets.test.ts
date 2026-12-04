// Data checks for every hero's basic moves (M4). Run by the move authors too.
import { describe, expect, it } from 'vitest'
import { HERO_IDS, heroDef } from '../src/data/heroes'
import { ATK_STYLES, frameData, listMoves, MOVE_KINDS, baseOf } from '../src/data/heroes/moves'

describe('movesets: every hero', () => {
  for (const id of HERO_IDS) {
    const d = heroDef(id)
    describe(id, () => {
      it('has all seven move kinds', () => {
        expect(d.moves, `${id} has no moves`).toBeDefined()
        const ms = d.moves!
        expect(ms.light.length).toBeGreaterThanOrEqual(2)
        expect(ms.light.length).toBeLessThanOrEqual(5)
        for (const k of MOVE_KINDS) expect(k === 'light' ? ms.light : ms[k]).toBeTruthy()
      })
      it('every move has a valid timeline, hit volume path and animation style', () => {
        for (const { slot, move } of listMoves(d.moves!)) {
          const tag = `${id}.${slot}`
          expect(ATK_STYLES, tag).toContain(move.style)
          expect(move.dur, tag).toBeGreaterThanOrEqual(0.25)
          expect(move.dur, tag).toBeLessThanOrEqual(1.5)
          expect(move.hits.length, tag).toBeGreaterThan(0)
          for (const h of move.hits) {
            expect(h.t0, tag).toBeGreaterThanOrEqual(0.04)
            expect(h.t1, tag).toBeGreaterThan(h.t0)
            expect(h.t1, tag).toBeLessThan(move.dur)
            expect(h.damage, tag).toBeGreaterThan(0)
            expect(h.r, tag).toBeGreaterThanOrEqual(0.2)
            expect(h.r, tag).toBeLessThanOrEqual(1.5)
            const b = baseOf(h)
            const reach = Math.max(Math.hypot(h.from[0] - b[0], h.from[1] - b[1], h.from[2] - b[2]), Math.hypot(h.to[0] - b[0], h.to[1] - b[1], h.to[2] - b[2]))
            expect(reach, `${tag} reach`).toBeGreaterThanOrEqual(1.1)
            expect(reach, `${tag} reach`).toBeLessThanOrEqual(5)
            expect(Math.max(h.to[2], h.from[2]), `${tag} must reach forward`).toBeGreaterThan(0.6)
          }
          for (const c of move.cancels ?? []) {
            expect(c.to, tag).toBeGreaterThan(c.from)
            expect(c.to, tag).toBeLessThanOrEqual(move.dur)
          }
        }
      })
      it('role rules: launcher lifts, slam spikes, counter has armour, heavy hits hard', () => {
        const ms = d.moves!
        expect(Math.max(...ms.launcher.hits.map(h => h.up ?? 0)), 'launcher up').toBeGreaterThanOrEqual(10)
        expect(ms.slam.hits.some(h => h.down), 'slam down').toBe(true)
        expect(ms.counter.armor ?? 0, 'counter armor').toBeGreaterThan(0)
        expect(frameData(ms.heavy).damage, 'heavy damage').toBeGreaterThanOrEqual(14)
        expect(ms.airLight.grav ?? 1, 'air light grav').toBeLessThanOrEqual(1)
      })
      it('the light string is at least as strong per second as the old string (no nerf)', () => {
        const ms = d.moves!
        const dmg = ms.light.reduce((s, m) => s + m.hits.reduce((a, h) => a + h.damage, 0), 0)
        const dur = ms.light.reduce((s, m) => s + m.dur, 0)
        expect(dmg / dur, 'string damage per second').toBeGreaterThanOrEqual(17)
        expect(dmg, 'string damage').toBeGreaterThanOrEqual(24)
      })
    })
  }
  it('no two heroes share a timeline', () => {
    const seen = new Map<string, string>()
    for (const id of HERO_IDS) {
      const sig = JSON.stringify(heroDef(id).moves!.light.map(m => [m.dur, m.hits.map(h => [h.t0, h.t1])]))
      expect(seen.has(sig), `${id} has the same light string timing as ${seen.get(sig)}`).toBe(false)
      seen.set(sig, id)
      const full = JSON.stringify(heroDef(id).moves)
      expect(seen.has(full), `${id} equals ${seen.get(full)}`).toBe(false)
      seen.set(full, id)
    }
  })
})
