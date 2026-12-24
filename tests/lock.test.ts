// Camera lock on an enemy, auto lock on attack, and the filter for false mouse moves.
import { describe, expect, it } from 'vitest'
import { wrap } from '../src/input/aim-help'
import { isSpike } from '../src/input/keyboard-mouse'
import { LockOn, type LockFighter } from '../src/input/lock'

const F = (id: number, team: number, x: number, z: number, hp = 100, y = 0): LockFighter => ({ id, team, hp, owner: -1, pos: { x, y, z } })
const DT = 1 / 60
class Cam {
  yaw = 0
  pitch = -0.1
  lock = new LockOn()
  run(n: number, all: LockFighter[], o: { attack?: boolean; auto?: boolean; mouse?: number } = {}): number {
    let max = 0
    for (let i = 0; i < n; i++) {
      const m = o.mouse ?? 0
      this.yaw += m
      const a = this.lock.update(DT, this.yaw, this.pitch, m, o.attack ?? false, o.auto ?? false, all[0]!, all)
      this.yaw += a.yaw
      this.pitch += a.pitch
      max = Math.max(max, Math.abs(a.yaw))
    }
    return max
  }
}
const to = (a: LockFighter, b: LockFighter): number => Math.atan2(-(b.pos.x - a.pos.x), -(b.pos.z - a.pos.z))

describe('lock on', () => {
  it('Q turns the camera to the enemy, smoothly, also when he is behind; Q again lets go', () => {
    const all = [F(0, 0, 0, 0), F(1, 1, 3, 9)]
    const c = new Cam()
    c.lock.toggle(c.yaw, all[0]!, all)
    expect(c.run(90, all)).toBeLessThan(0.13) // never a jump
    expect(Math.abs(wrap(c.yaw - to(all[0]!, all[1]!)))).toBeLessThan(0.03)
    c.lock.toggle(c.yaw, all[0]!, all)
    expect(c.lock.id).toBe(-1)
  })
  it('stays still when the enemy is right above, and never looks straight up', () => {
    const all = [F(0, 0, 0, 0), F(1, 1, 0.2, 0.1, 100, 6)]
    const c = new Cam()
    c.lock.toggle(0, all[0]!, all)
    expect(c.run(30, all)).toBe(0)
    all[1]!.pos.x = 1.5
    c.run(200, all)
    expect(c.pitch).toBeLessThanOrEqual(0.71)
  })
  it('a quick flick to a side takes the next enemy there; a knock-out goes to the next one', () => {
    const all = [F(0, 0, 0, 0), F(1, 1, 0, -10), F(2, 1, 8, -8), F(3, 1, -8, -8)]
    const c = new Cam()
    c.lock.toggle(0, all[0]!, all)
    expect(c.lock.id).toBe(1)
    c.run(8, all, { mouse: -0.12 }) // to the right
    expect(c.lock.id).toBe(2)
    all[2]!.hp = 0
    c.run(2, all)
    expect([1, 3]).toContain(c.lock.id)
  })
  it('auto lock: only when it is on, only in front, ends after the fight or by hand', () => {
    const all = [F(0, 0, 0, 0), F(1, 1, 2, -6)]
    const off = new Cam()
    off.run(30, all, { attack: true })
    expect(off.lock.id).toBe(-1)
    const c = new Cam()
    c.run(60, all, { attack: true, auto: true })
    expect(c.lock.id).toBe(1)
    c.run(1, all, { auto: true, mouse: 0.05 })
    expect(c.lock.id).toBe(-1)
    c.run(60, all, { attack: true, auto: true })
    c.run(140, all, { auto: true })
    expect(c.lock.id).toBe(-1)
    const behind = [F(0, 0, 0, 0), F(1, 1, 0, 6)]
    const d = new Cam()
    d.run(30, behind, { attack: true, auto: true })
    expect(d.lock.id).toBe(-1)
  })
  it('one huge mouse event is false, a growing flick is real', () => {
    expect(isSpike(900, 15)).toBe(true)
    expect(isSpike(120, 12)).toBe(false)
    expect(isSpike(300, 60)).toBe(false)
  })
})
