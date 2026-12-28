// All input sources merged into one Intent: keyboard and mouse, gamepad, touch.
// They share one camera (yaw, pitch). `device.current` says which one was used last.
import { ME } from '../me'
import { quantAxis, quantPitch, quantYaw, type Intent } from '../sim/input'
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'
import { aimHelp, ATTACKS, wrap } from './aim-help'
import { device, inputSettings } from './device'
import { PadInput } from './gamepad'
import { KeyboardMouse } from './keyboard-mouse'
import { guard } from './nav-guard'
import { LockOn } from './lock'
import { MenuNav } from './menu-nav'
import { rumbleOf } from './rumble'
import { TouchInput } from './touch'

const PITCH_MAX = 1.35
/** Somebody (render/ui/remap.ts) wants the next pad button for himself. */
export const padCatch: { on: ((pressed: readonly number[], skill: boolean) => void) | null } = { on: null }
/** far, near, normal. After the last one: first person */
const ZOOMS = [160, -320, 160]

/** Buttons of all sources together; the stick that is pushed furthest moves the hero. */
export function mergeInput(a: Intent, sources: readonly { buttons: number; mx: number; mz: number }[]): Intent {
  let { buttons, mx, mz } = a
  let best = Math.hypot(mx, mz)
  for (const s of sources) {
    buttons |= s.buttons
    const m = Math.hypot(s.mx, s.mz) * 127
    if (m > best) {
      best = m
      mx = quantAxis(s.mx)
      mz = quantAxis(s.mz)
    }
  }
  return { ...a, buttons, mx, mz }
}

export class InputHub {
  readonly km: KeyboardMouse
  readonly pad = new PadInput()
  readonly touch = new TouchInput()
  private readonly nav = new MenuNav()
  /** seconds since the last attack press, for the aim help */
  private attackT = 9
  readonly lock = new LockOn()
  private wantLock = false
  private lastYaw: number | null = null
  private zoomStep = 0
  private buzzT = 0

  constructor(canvas: HTMLElement) {
    this.km = new KeyboardMouse(canvas)
    if (guard) guard.press = code => {
      if (device.current === 'touch') pauseGame(true) // the back key of a phone
      else if (this.km.locked) this.km.virtual(code)
    }
    canvas.addEventListener('pointerup', e => e.pointerType === 'touch' && guard?.hold())
    this.pad.onZoom = () => {
      const n = this.zoomStep++ % (ZOOMS.length + 2)
      if (n < ZOOMS.length) this.km.onZoom(ZOOMS[n]! * 2)
      else this.km.onView()
    }
    this.km.onLock = () => (this.wantLock = true)
    this.pad.onLock = () => (this.wantLock = true)
    // the pad went away in a fight: wait for the player
    this.pad.onLost = () => pauseGame(true)
    const real = (e: Event): boolean => e.isTrusted
    window.addEventListener('keydown', e => real(e) && device.use('kbm'), true)
    window.addEventListener('pointerdown', e => real(e) && device.use(e.pointerType === 'touch' ? 'touch' : 'kbm'), true)
    window.addEventListener('mousemove', e => {
      // the browser sends a false mouse move after a touch
      if (real(e) && device.current !== 'touch' && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) device.use('kbm')
    })
    window.addEventListener('blur', () => this.release())
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return
      this.release()
      if (device.current !== 'kbm') pauseGame(true)
    })
  }

  get yaw(): number {
    return this.km.yaw
  }
  set yaw(v: number) {
    this.km.yaw = v
  }
  get pitch(): number {
    return this.km.pitch
  }
  set pitch(v: number) {
    this.km.pitch = v
  }
  set onZoom(f: (d: number) => void) {
    this.km.onZoom = f
  }
  set onView(f: () => void) {
    this.km.onView = f
  }
  /** The game has the input (no "click to play" text). */
  get locked(): boolean {
    return this.km.locked || device.current !== 'kbm'
  }

  /** Once per frame, before sample(). paused: the sim waits (menu, intro). */
  poll(dt: number, paused: boolean, w: World): void {
    dt = Math.min(dt, 0.05)
    const menu = (this.pad.connected || device.current === 'touch') && this.nav.scope() !== null
    const p = this.pad.poll(dt, menu || paused)
    // the key screen waits for a pad button: the menu does not get it
    if (padCatch.on) return void padCatch.on(this.pad.pressed, this.pad.skillLayer)
    this.nav.update(dt, this.pad)
    if (menu) return this.touch.release()
    const t = this.touch.poll(dt)
    this.turn(p.yaw + t.yaw, p.pitch + t.pitch)
    // the 3-2-1 count: thumbs can take their place, but a press does not wait for the fight
    if (paused) {
      this.wantLock = false
      return this.touch.used()
    }
    this.buzzT -= dt
    this.lockOn(dt, w)
    if (this.lock.id >= 0) return
    if (!inputSettings.aimHelp || device.current === 'kbm') return
    const me = w.fighters[ME.id]
    this.attackT = (this.pad.buttons | this.touch.buttons) & ATTACKS ? 0 : this.attackT + dt
    if (!me || this.attackT > 0.35 || me.hp <= 0 || me.state === 'wallrun') return
    const look = Math.max(this.pad.look, this.touch.lookT > 0 ? 1 : 0)
    const a = aimHelp(this.yaw, this.pitch, look, dt, me, w.fighters)
    this.turn(a.yaw, a.pitch)
  }

  private lockOn(dt: number, w: World): void {
    const me = w.fighters[ME.id]
    const moved = this.lastYaw === null ? 0 : wrap(this.yaw - this.lastYaw)
    if (me) {
      if (this.wantLock) this.lock.toggle(this.yaw, me, w.fighters)
      const attack = ((this.km.sample().buttons | this.pad.buttons | this.touch.buttons) & ATTACKS) !== 0
      const a = this.lock.update(dt, this.yaw, this.pitch, moved, attack, inputSettings.autoLock, me, w.fighters)
      // on a wall the aim steers the run: the lock waits
      if (me.state !== 'wallrun') this.turn(a.yaw, a.pitch)
    }
    this.wantLock = false
    this.lastYaw = this.yaw
  }

  private turn(yaw: number, pitch: number): void {
    this.km.yaw += yaw
    this.km.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, this.km.pitch + pitch))
  }

  sample(): Intent {
    const i = mergeInput(this.km.sample(), [this.pad, this.touch])
    i.yaw = quantYaw(this.km.yaw)
    i.pitch = quantPitch(this.km.pitch)
    return i
  }

  /** After a sim tick used the sample. */
  used(): void {
    this.km.used()
    this.pad.used()
    this.touch.used()
  }

  /** Rumble from the events of one sim tick. */
  onEvents(events: readonly SimEvent[], w: World): void {
    const me = w.fighters[ME.id]
    if (!me || device.current === 'kbm' || document.body.classList.contains('bk-menu')) return
    const r = rumbleOf(events, me.pos)
    if (!r) return
    if (device.current === 'pad') this.pad.rumble(r.strong, r.weak, r.ms)
    else if (inputSettings.rumble && r.strong > 0.5 && this.buzzT <= 0) {
      this.buzzT = 0.12
      try {
        navigator.vibrate?.(Math.min(60, r.ms * 0.18))
      } catch {
        /* no motor */
      }
    }
  }

  private release(): void {
    this.pad.release()
    this.touch.release()
  }
}

/** Ask the HUD for the pause screen. force: only open it, never close it. */
export function pauseGame(force = false): void {
  window.dispatchEvent(new CustomEvent('bk:pause', { detail: force }))
}
