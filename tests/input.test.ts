import { beforeEach, describe, expect, it, afterEach } from 'vitest'
import { BTN, NO_INPUT } from '../src/sim/input'
import { binds } from '../src/input/binds'
import { PAD, PadInput, padButton, padStyleOf, stick, type PadLike } from '../src/input/gamepad'
import { TouchInput, STICK_R } from '../src/input/touch'
import { aimHelp, aimTarget, type AimFighter } from '../src/input/aim-help'
import { mergeInput } from '../src/input/hub'
import { nextFocus } from '../src/input/menu-nav'
import { rumbleOf } from '../src/input/rumble'
import { device } from '../src/input/device'
import { LAYOUT } from '../src/render/ui/touch-ui'

type Fake = PadLike & { axes: number[]; buttons: { pressed: boolean; value: number }[] }
const fake = (id = 'Xbox 360 Controller (STANDARD GAMEPAD)'): Fake => ({ id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) })
const set = (p: Fake, i: number, on: boolean): void => void (p.buttons[i] = { pressed: on, value: on ? 1 : 0 })
const DT = 1 / 60

describe('gamepad', () => {
  let p: Fake
  let list: (Fake | null)[]
  let pad: PadInput
  beforeEach(() => {
    p = fake()
    list = [null, p]
    pad = new PadInput(() => list)
  })
  const poll = (menu = false): number => {
    pad.poll(DT, menu)
    const b = pad.buttons
    pad.used()
    return b
  }

  it('maps every button of the base and the skill layer, and all 14 game buttons are reachable', () => {
    expect([PAD.A, PAD.B, PAD.X, PAD.Y, PAD.LB, PAD.RB, PAD.RT, PAD.UP, PAD.LEFT, PAD.RIGHT].map(b => padButton(b, false))).toEqual([BTN.JUMP, BTN.CROUCH, BTN.LIGHT, BTN.HEAVY, BTN.GUARD, BTN.SHIFT, BTN.ULT, BTN.POWER, BTN.WARD1, BTN.WARD2])
    expect([PAD.A, PAD.B, PAD.X, PAD.Y, PAD.RT, PAD.LEFT, PAD.RIGHT, PAD.RB].map(b => padButton(b, true))).toEqual([BTN.SKILL1, BTN.SKILL2, BTN.ART1, BTN.ART2, BTN.SPECIAL, BTN.WARD1, BTN.WARD2, BTN.SHIFT])
    let all = 0
    for (let i = 0; i < 16; i++) all |= padButton(i, false) | padButton(i, true)
    // the grab is X and Y together on the pad
    expect(all | BTN.GRAB).toBe(Object.values(BTN).reduce((a, b) => a | b, 0))
  })

  it('a held skill stays held after LT goes up, and does not turn into a jump', () => {
    set(p, PAD.LT, true)
    set(p, PAD.A, true)
    expect(poll()).toBe(BTN.SKILL1)
    set(p, PAD.LT, false)
    expect(poll()).toBe(BTN.SKILL1)
    set(p, PAD.A, false)
    expect(poll()).toBe(0)
  })

  it('RT then LT a moment later is the dragon, RT alone is the super (also as a quick tap)', () => {
    set(p, PAD.RT, true)
    expect(poll()).toBe(0)
    set(p, PAD.LT, true)
    expect(poll()).toBe(BTN.SPECIAL)
    set(p, PAD.RT, false)
    set(p, PAD.LT, false)
    poll()
    set(p, PAD.RT, true)
    let seen = 0
    for (let i = 0; i < 6; i++) seen |= poll()
    expect(seen).toBe(BTN.ULT)
    set(p, PAD.RT, false)
    poll()
    set(p, PAD.RT, true)
    expect(poll()).toBe(0)
    set(p, PAD.RT, false)
    expect(poll()).toBe(BTN.ULT)
  })

  it('L3 + R3 is one awaken press, one stick alone is nothing', () => {
    set(p, PAD.L3, true)
    expect(poll()).toBe(0)
    set(p, PAD.R3, true)
    expect(poll()).toBe(BTN.POWER)
    expect(poll()).toBe(0)
  })

  it('a button that was pressed in a menu does nothing in the fight until it is pressed again', () => {
    set(p, PAD.A, true)
    expect(poll(true)).toBe(0)
    expect(poll()).toBe(0)
    set(p, PAD.A, false)
    poll()
    set(p, PAD.A, true)
    expect(poll()).toBe(BTN.JUMP)
  })

  it('hot plug: no pad, pad comes, pad goes away while a button is down', () => {
    let lost = 0
    pad.onLost = () => lost++
    list = []
    expect(poll()).toBe(0)
    list = [p]
    set(p, PAD.X, true)
    p.axes[1] = -1
    expect(poll()).toBe(BTN.LIGHT)
    expect(pad.mz).toBe(1)
    list = [null]
    expect(poll()).toBe(0)
    expect(pad.mz).toBe(0)
    expect(lost).toBe(1)
  })

  it('stick: dead zone, full at the edge, diagonal keeps its direction, slow near the centre', () => {
    expect(stick(0.1, 0.05, 0.16, 0.92, 1)).toEqual({ x: 0, y: 0, m: 0 })
    const d = stick(0.7, 0.7, 0.16, 0.92, 1)
    expect(d.m).toBe(1)
    expect(d.x).toBeCloseTo(Math.SQRT1_2)
    expect(stick(0.5, 0, 0.12, 0.95, 1.9).m).toBeLessThan(0.35)
  })

  it('the right stick turns right (yaw goes down) and up (pitch goes up)', () => {
    p.axes[2] = 1
    p.axes[3] = 0
    expect(pad.poll(DT, false).yaw).toBeLessThan(-0.03)
    p.axes[2] = 0
    p.axes[3] = -1
    expect(pad.poll(DT, false).pitch).toBeGreaterThan(0.02)
  })

  it('knows PlayStation pads', () => {
    expect(padStyleOf('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('shapes')
    expect(padStyleOf(p.id)).toBe('letters')
  })
})

describe('touch', () => {
  it('three fingers: move, hold a button and turn the camera at the same time', () => {
    const t = new TouchInput()
    t.down(1, 100, 300, 0, true)
    t.move(1, 100, 300 - STICK_R)
    t.down(2, 700, 300, BTN.SKILL1, false)
    t.down(3, 600, 100, 0, false)
    t.move(3, 560, 100)
    expect(t.mz).toBeCloseTo(1)
    expect(t.buttons).toBe(BTN.SKILL1)
    expect(t.poll(DT).yaw).toBeGreaterThan(0.1) // finger left: look left
    t.used()
    t.up(3)
    t.up(1)
    expect(t.buttons).toBe(BTN.SKILL1)
    expect([t.mx, t.mz, t.stick]).toEqual([0, 0, null])
    t.up(2)
    expect(t.buttons).toBe(0)
  })

  it('a tap shorter than one tick still counts once', () => {
    const t = new TouchInput()
    t.down(1, 700, 300, BTN.LIGHT, false)
    t.up(1)
    expect(t.buttons).toBe(BTN.LIGHT)
    t.used()
    expect(t.buttons).toBe(0)
  })

  it('a slipping tap does not turn the camera, a drag from a button does', () => {
    const t = new TouchInput()
    t.down(1, 700, 300, BTN.LIGHT, false)
    t.move(1, 706, 303)
    expect(t.poll(DT).yaw).toBe(0)
    t.move(1, 740, 303)
    expect(t.poll(DT).yaw).toBeLessThan(0)
  })

  it('the stick base follows a thumb that goes far, so turning back works at once', () => {
    const t = new TouchInput()
    t.down(1, 100, 300, 0, true)
    t.move(1, 400, 300)
    expect(t.mx).toBe(1)
    t.move(1, 260, 300)
    expect(t.mx).toBeLessThan(0)
  })

  it('no two buttons overlap', () => {
    for (const a of LAYOUT) for (const b of LAYOUT) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} ${b.id}`).toBeGreaterThan((a.d + b.d) / 2 + 2)
  })
})

describe('merge, aim help, menus, rumble', () => {
  it('buttons of all sources together, the stick that is pushed most moves', () => {
    const r = mergeInput({ ...NO_INPUT, buttons: BTN.LIGHT, mz: 127 }, [{ buttons: BTN.JUMP, mx: 0.5, mz: 0 }, { buttons: 0, mx: 0, mz: 0 }])
    expect(r).toMatchObject({ buttons: BTN.LIGHT | BTN.JUMP, mx: 0, mz: 127 })
    expect(mergeInput(NO_INPUT, [{ buttons: 0, mx: 0.5, mz: 0 }])).toMatchObject({ mx: 64, mz: 0 })
  })

  const f = (id: number, team: number, x: number, z: number, y = 0, hp = 100): AimFighter => ({ id, team, hp, owner: -1, pos: { x, y, z } })
  it('takes the nearest enemy in front: no friend, no dead one, none behind', () => {
    const me = f(0, 0, 0, 0)
    const near = f(3, 1, -2, -8)
    expect(aimTarget(0, 0, me, [me, f(1, 0, 0, -3), f(2, 1, 0, -4, 0, 0), near, f(4, 1, 1, -16), f(5, 1, 0, 3)])!.dist).toBeCloseTo(Math.hypot(2, 8))
    expect(aimTarget(0, 0, me, [me, f(5, 1, 0, 3)])).toBeNull()
  })
  it('turns softly to the target, never past it, and lets the hand win', () => {
    const me = f(0, 0, 0, 0)
    const all = [me, f(1, 1, -3, -8)]
    const want = Math.atan2(3, 8)
    let yaw = 0
    const first = aimHelp(0, 0, 0, DT, me, all).yaw
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(0.03)
    for (let i = 0; i < 120; i++) {
      yaw += aimHelp(yaw, 0, 0, DT, me, all).yaw
      expect(yaw).toBeLessThanOrEqual(want)
    }
    expect(yaw).toBeGreaterThan(want - 0.05)
    expect(aimHelp(0, 0, 1, DT, me, all)).toEqual({ yaw: 0, pitch: 0 })
  })

  it('focus goes to the next button in the row or the column', () => {
    const b = (x: number, y: number, w = 100, h = 40): { x: number; y: number; w: number; h: number } => ({ x, y, w, h })
    const boxes = [b(110, 0), b(220, 0), b(0, 50), b(110, 50), b(0, -300, 330, 200)]
    expect(nextFocus(b(0, 0), boxes, 'right')).toBe(0)
    expect(nextFocus(b(0, 0), boxes, 'down')).toBe(2)
    expect(nextFocus(b(0, 0), boxes, 'up')).toBe(4)
    expect(nextFocus(b(0, 0), boxes, 'left')).toBe(-1)
  })

  it('rumble: my hits and near blasts, not the fights of others', () => {
    const at = { x: 0, y: 0, z: 0 }
    const e = { x: 0, y: 0, z: 0 }
    expect(rumbleOf([{ kind: 'hitfx', f: 2, src: 1, a: 10, ...e }], at)).toBeNull()
    expect(rumbleOf([{ kind: 'hitfx', f: 0, src: 1, a: 14, ...e }], at)!.strong).toBe(1)
    expect(rumbleOf([{ kind: 'blast', f: 1, a: 6, x: 60, y: 0, z: 0 }], at)).toBeNull()
    expect(rumbleOf([{ kind: 'transform', f: 0, a: 1, ...e }], at)!.ms).toBeGreaterThan(400)
  })

  it('the last used device is told once', () => {
    let n = 0
    device.onChange(() => n++)
    device.use('pad')
    device.use('pad')
    device.use('touch')
    expect([device.current, n]).toEqual(['touch', 2])
  })
})

describe('changed gamepad buttons', () => {
  const pad = (...down: number[]): PadLike => ({ id: 'x', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) })
  const press = (...down: number[]): number => {
    let now = pad()
    const p = new PadInput(() => [now])
    p.poll(1 / 60, false)
    now = pad(...down)
    let b = 0
    for (let i = 0; i < 6; i++) {
      p.poll(1 / 60, false)
      b |= p.buttons
    }
    return b
  }
  afterEach(() => binds.reset('pad'))
  it('the new button does it, and the old one does the other thing', () => {
    expect(press(PAD.A)).toBe(BTN.JUMP)
    binds.setPad('jump', String(PAD.B))
    expect(press(PAD.B)).toBe(BTN.JUMP)
    expect(press(PAD.A)).toBe(BTN.CROUCH)
  })
  it('super and dragon on RT, also when they change places or move away', () => {
    expect(press(PAD.RT)).toBe(BTN.ULT)
    expect(press(PAD.LT, PAD.RT)).toBe(BTN.SPECIAL)
    binds.setPad('ult', `LT+${PAD.RT}`)
    expect(press(PAD.RT)).toBe(BTN.SPECIAL)
    expect(press(PAD.LT, PAD.RT)).toBe(BTN.ULT)
    binds.setPad('grab', String(PAD.RT))
    expect(press(PAD.RT)).toBe(BTN.GRAB)
  })
})
