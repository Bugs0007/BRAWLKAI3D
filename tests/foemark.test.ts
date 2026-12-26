import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AREA, edgeOf } from '../src/render/ui/foemark'

const tanY = Math.tan((60 * Math.PI) / 360), tanX = (tanY * 16) / 9
const at = (yaw: number, up = 0, was = 0, d = 30) => edgeOf({ x: Math.sin(yaw) * d, y: up * d, z: -Math.cos(yaw) * d }, tanX, tanY, was)

describe('where is the enemy', () => {
  it('in the picture: no arrow', () => {
    expect(at(0).seen).toBe(true)
    expect(at(0.6).seen).toBe(true)
    expect(at(0.6).x).toBeGreaterThan(0.6)
  })
  it('the arrow is on the side of the shorter turn and points out of the screen', () => {
    for (const yaw of [1.0, 1.6, 2.4, 3.0]) {
      const r = at(yaw), l = at(-yaw)
      expect(r.seen || l.seen).toBe(false)
      expect(r.x).toBeCloseTo(1 - AREA.x)
      expect(l.x).toBeCloseTo(AREA.x)
      expect(Math.cos(r.a)).toBeGreaterThan(0.6)
      expect(Math.cos(l.a)).toBeLessThan(-0.6)
      expect(r.back).toBe(yaw > 1.95)
    }
  })
  it('exactly behind him it does not jump from side to side', () => {
    expect(at(3.1, 0, -1).x).toBeCloseTo(AREA.x)
    expect(at(-3.1, 0, 1).x).toBeCloseTo(1 - AREA.x)
    expect(at(2.5, 0, -1).x).toBeCloseTo(1 - AREA.x)
  })
  it('above and below: the arrow is higher or lower, and it stays off the corners below', () => {
    expect(at(0.1, 1.2).y).toBe(AREA.top)
    expect(Math.sin(at(0.1, 1.2).a)).toBe(-1)
    expect(at(0.1, -1.2).y).toBe(AREA.low)
    expect(at(1.8, 0.5).y).toBeLessThan(at(1.8, 0).y)
    expect(at(1.8, -0.5).y).toBeGreaterThan(at(1.8, 0).y)
    for (let yaw = -3.1; yaw < 3.1; yaw += 0.1) for (const up of [-3, -0.5, 0, 0.5, 3]) {
      const e = at(yaw, up)
      if (e.seen) continue
      expect(e.y >= AREA.top && e.y <= AREA.low && e.x >= AREA.x && e.x <= 1 - AREA.x).toBe(true)
    }
  })
})

describe('health over fighters', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.resetModules()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
  })
  const settings = async () => await import('../src/input/device')
  it('is on for a new player and for one with old stored settings, whose other settings stay', async () => {
    expect((await settings()).inputSettings.headHealth).toBe(true)
    store.set('bk3d.input', JSON.stringify({ headHealth: false, shake: 0.1 }))
    vi.resetModules()
    const s = (await settings()).inputSettings
    expect(s.headHealth).toBe(true)
    expect(s.shake).toBe(0.1)
  })
  it('who turns it off now has it off the next time', async () => {
    ;(await settings()).saveInput({ headHealth: false })
    vi.resetModules()
    expect((await settings()).inputSettings.headHealth).toBe(false)
  })
})
