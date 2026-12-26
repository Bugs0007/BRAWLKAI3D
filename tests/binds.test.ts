import { describe, expect, it } from 'vitest'
import { Binds, BIT, KEYS, PADS, refused, type Act } from '../src/input/binds'
import { BTN } from '../src/sim/input'

const shelf = () => {
  const m = new Map<string, string>()
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const once = (b: Binds): boolean => {
  const all = Object.values(b.keys).flat(), pad = Object.values(b.pad).filter(Boolean)
  return new Set(all).size === all.length && new Set(pad).size === pad.length
}

describe('keys that the player can change', () => {
  it('the first layout is the old one, and no key is used twice', () => {
    const b = new Binds(null)
    expect(once(b)).toBe(true)
    expect(b.actOf('KeyE')).toBe('skill1')
    expect(b.actOf('Mouse0')).toBe('light')
    expect(BIT[b.actOf('Mouse1')!]).toBe(BTN.GRAB)
    expect(b.has('guard', new Set(['KeyX']))).toBe(true)
    // every button of the sim has a key
    for (const a of Object.keys(BIT) as Act[]) if (BIT[a]) expect(KEYS[a]!.length, a).toBeGreaterThan(0)
  })
  it('a key in use: the two actions change places', () => {
    const b = new Binds(null)
    expect(b.setKey('jump', 0, 'KeyE')).toBe('skill1')
    expect(b.actOf('KeyE')).toBe('jump')
    expect(b.actOf('Space')).toBe('skill1')
    expect(once(b)).toBe(true)
    expect(b.empty).toEqual([])
  })
  it('a second key, the same key in the other place, and taking one away', () => {
    const b = new Binds(null)
    expect(b.setKey('jump', 1, 'Mouse4')).toBe(null)
    expect(b.keys.jump).toEqual(['Space', 'Mouse4'])
    b.setKey('jump', 0, 'Mouse4')
    expect(b.keys.jump).toEqual(['Mouse4', 'Space'])
    expect(b.dropKey('jump', 0)).toBe(true)
    expect(b.dropKey('jump', 0)).toBe(false) // the last one stays
    // a key that goes into an empty place is taken from the other action, and the screen says who has none now
    expect(b.setKey('jump', 1, 'KeyF')).toBe('skill2')
    expect(b.empty).toEqual(['skill2'])
  })
  it('keys of the browser are refused', () => {
    for (const c of ['Escape', 'Tab', 'ControlLeft', 'AltRight', 'MetaLeft', 'F5', '']) expect(refused(c), c).not.toBe('')
    for (const c of ['KeyP', 'Space', 'ShiftLeft', 'Mouse3', 'Numpad4', 'ArrowUp', 'Slash']) expect(refused(c), c).toBe('')
  })
  it('it is stored, only the changes, and reset removes it', () => {
    const s = shelf(), b = new Binds(s)
    let heard = 0
    b.onChange(() => heard++)
    b.setKey('ult', 0, 'KeyP')
    b.setPad('jump', '1')
    expect(heard).toBe(2)
    expect(JSON.parse(s.m.get('bk3d.binds')!)).toEqual({ keys: { ult: ['KeyP'] }, pad: { jump: '1', crouch: '0' } })
    const c = new Binds(s)
    expect(c.keys).toEqual(b.keys)
    expect(c.pad).toEqual(b.pad)
    c.reset('keys')
    c.reset('pad')
    expect(s.m.size).toBe(0)
    expect(c.keys).toEqual(new Binds(null).keys)
  })
  it('broken stored text does no harm', () => {
    for (const t of ['{', 'null', '[]', '{"keys":{"jump":5,"ult":["F5","KeyE"]},"pad":{"jump":"x"}}']) {
      const s = shelf()
      s.m.set('bk3d.binds', t)
      const b = new Binds(s)
      expect(once(b), t).toBe(true)
      expect(b.keys.fwd).toEqual(['KeyW'])
      expect(b.pad.jump).toBe('0')
    }
  })
  it('the pad: with LT and without it, and they change places too', () => {
    const b = new Binds(null)
    expect(b.padAct(0, false)).toBe('jump')
    expect(b.padAct(0, true)).toBe('skill1')
    expect(b.padAct(4, true)).toBe('guard') // no own action with LT: the same as without
    expect(b.setPad('skill1', '2')).toBe('light')
    expect(b.padAct(2, false)).toBe('skill1')
    expect(b.padAct(0, true)).toBe('light')
    expect(b.setPad('grab', '10')).toBe(null)
    expect(once(b)).toBe(true)
    expect(Object.keys(b.pad).sort()).toEqual(Object.keys(PADS).sort())
  })
})
