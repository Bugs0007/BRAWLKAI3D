// Gamepad to Intent (standard mapping, hot plug).
// Left stick move, right stick camera. A jump, B crouch / slide / pound, X light, Y heavy,
// LB block, RB Shift move, RT super. LT held is the skill layer: A B X Y = E F 1 2, RT = dragon (V).
// D-pad left / right = 3 / 4 (with or without LT). D-pad up or L3 + R3 = awaken. D-pad down = camera distance.
// That is the first layout: the player can change it (binds.ts). LT, Start, Back, the sticks and L3 + R3 stay.
// Start = pause. Back = training panel.
import { BTN } from '../sim/input'
import { BIT, binds } from './binds'
import { device, inputSettings, speedFactor, type PadStyle } from './device'

export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const

/** The Intent button of a pad button that goes down now. skill: LT is held. */
export function padButton(index: number, skill: boolean): number {
  const a = binds.padAct(index, skill)
  return a ? BIT[a] : 0
}

/** Round dead zone, then 0..1 up to the outer ring. pow > 1 gives fine control near the centre. */
export function stick(x: number, y: number, dead: number, outer: number, pow: number): { x: number; y: number; m: number } {
  const r = Math.hypot(x, y)
  if (!(r > dead)) return { x: 0, y: 0, m: 0 }
  const m = Math.min(1, (r - dead) / (outer - dead)) ** pow
  return { x: (x / r) * m, y: (y / r) * m, m }
}

const DEAD_L = 0.16
const DEAD_R = 0.12
/** camera speed at full tilt, radians per second */
const YAW_RATE = 3.1
const PITCH_RATE = 1.9
/** extra turn speed after the stick stays at the edge */
const BOOST = 0.55
const RT_WAIT = 0.05

/** What the code reads from a Gamepad (a plain object in the tests). */
export type PadLike = {
  id: string
  connected: boolean
  mapping: string
  axes: readonly number[]
  buttons: readonly { pressed: boolean; value: number }[]
  vibrationActuator?: { playEffect?: (type: string, p: Record<string, number>) => Promise<unknown> } | null
}

export function padStyleOf(id: string): PadStyle {
  return /054c|playstation|dualshock|dualsense/i.test(id) ? 'shapes' : 'letters'
}

export class PadInput {
  /** result of the last poll */
  mx = 0
  mz = 0
  /** tilt of the camera stick after the dead zone, 0..1 */
  look = 0
  connected = false
  /** pad buttons that went down in this poll (menus read it) */
  pressed: number[] = []
  /** raw left stick, for menu focus */
  lx = 0
  ly = 0
  private down = new Set<number>()
  /** pad button -> the Intent button it got when it went down, so a skill stays held after LT goes up */
  private act = new Map<number, number>()
  private taps = 0
  private r3 = false
  private r3Used = false
  private bothSticks = false
  /** RT waits this long for LT, so LT + RT pressed together is the dragon and not the super */
  private wait = 0
  private edge = 0
  private pad: PadLike | null = null
/** right stick click: lock on an enemy */
  onLock: () => void = () => {}
  onZoom: () => void = () => {}
  onLost: () => void = () => {}

  constructor(private readonly pads: () => readonly (PadLike | null)[] = readPads) {}

  /** Once per frame. menu: a menu has the pad, so nothing goes to the game. */
  poll(dt: number, menu: boolean): { yaw: number; pitch: number } {
    this.pressed.length = 0
    const pad = this.pick()
    if (!pad) {
      if (this.connected) {
        this.connected = false
        this.release()
        this.down.clear()
        if (device.current === 'pad') this.onLost()
      }
      return { yaw: 0, pitch: 0 }
    }
    this.connected = true
    this.pad = pad
    const hot = (i: number): boolean => {
      const b = pad.buttons[i]
      // the triggers are analog: a light touch must not fire
      return !!b && (i === PAD.LT || i === PAD.RT ? b.value > 0.35 || (b.pressed && b.value === 0) : b.pressed)
    }
    const left = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, DEAD_L, 0.92, 1)
    const right = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, DEAD_R, 0.95, 1.9)
    // LT first, so LT and a face button in the same frame is a skill
    const skill = hot(PAD.LT)
    for (let i = 0; i < 16; i++) {
      const on = hot(i)
      if (on && !this.down.has(i)) {
        this.down.add(i)
        this.pressed.push(i)
        if (menu) continue
        if (i === PAD.RT && !skill && binds.padAct(i, true) !== binds.padAct(i, false)) this.wait = RT_WAIT
        else this.fire(i, skill)
      } else if (!on && this.down.has(i)) {
        this.down.delete(i)
        this.act.delete(i)
        if (i === PAD.RT && this.wait > 0) {
          this.wait = 0
          this.fire(PAD.RT, false)
          this.act.delete(PAD.RT)
        }
      }
    }
    if (this.wait > 0) {
      this.wait -= dt
      if (skill || this.wait <= 0) {
        this.wait = 0
        this.fire(PAD.RT, skill)
      }
    }
    const both = this.down.has(PAD.L3) && this.down.has(PAD.R3)
    if (both && !this.bothSticks && !menu) this.taps |= BTN.POWER
    // a click of the right stick alone: lock (on release, so L3 + R3 stays the transformation)
    const r3 = this.down.has(PAD.R3)
    if (both) this.r3Used = true
    if (this.r3 && !r3 && !this.r3Used && !menu && binds.padAct(PAD.R3, false) === 'lock') this.onLock()
    if (!r3) this.r3Used = false
    this.r3 = r3
    this.bothSticks = both
    if (this.pressed.length || left.m > 0.25 || right.m > 0.1) device.use('pad', padStyleOf(pad.id))
    this.lx = left.x
    this.ly = left.y
    if (menu) {
      this.release()
      return { yaw: 0, pitch: 0 }
    }
    this.mx = left.x
    this.mz = -left.y
    this.look = right.m
    this.edge = right.m > 0.97 ? Math.min(1, this.edge + dt * 3) : 0
    const k = speedFactor(inputSettings.stick) * dt
    return {
      yaw: -right.x * YAW_RATE * (1 + BOOST * this.edge) * k,
      pitch: -right.y * PITCH_RATE * k * (inputSettings.invertY ? -1 : 1),
    }
  }

  /** A pad button goes down in the fight. */
  private fire(i: number, skill: boolean): void {
    const b = padButton(i, skill), a = binds.padAct(i, skill)
    if (b) {
      this.act.set(i, b)
      this.taps |= b
    } else if (a === 'zoom') this.onZoom()
    // the right stick locks when it goes up again: see r3Used
    else if (a === 'lock' && i !== PAD.R3) this.onLock()
  }

  get buttons(): number {
    let b = this.taps
    for (const v of this.act.values()) b |= v
    return b
  }

  /** LT is held now: the HUD can show the skill layer. */
  get skillLayer(): boolean {
    return this.down.has(PAD.LT)
  }

  isDown(i: number): boolean {
    return this.down.has(i)
  }

  used(): void {
    this.taps = 0
  }

  /** Let go of everything. A button that is still down does nothing until it is pressed again. */
  release(): void {
    this.act.clear()
    this.taps = 0
    this.wait = 0
    this.mx = this.mz = this.look = 0
  }

  rumble(strong: number, weak: number, ms: number): void {
    if (!inputSettings.rumble) return
    try {
      void this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {})
    } catch {
      /* no motor */
    }
  }

  /** The pad in use; another pad takes over when somebody presses a button on it. */
  private pick(): PadLike | null {
    const list = this.pads()
    let first: PadLike | null = null
    let same: PadLike | null = null
    let busy: PadLike | null = null
    for (const p of list) {
      if (!p?.connected || p.buttons.length < 10) continue
      first ??= p.mapping === 'standard' ? p : null
      if (this.pad && p.id === this.pad.id) same ??= p
      if (p.buttons.some(b => b.pressed)) busy ??= p
    }
    if (same && (!busy || same.buttons.some(b => b.pressed))) return same
    return busy ?? same ?? first ?? list.find(p => p?.connected && p.buttons.length >= 10) ?? null
  }
}

function readPads(): readonly (PadLike | null)[] {
  try {
    return (navigator.getGamepads?.() ?? []) as unknown as (PadLike | null)[]
  } catch {
    return []
  }
}
