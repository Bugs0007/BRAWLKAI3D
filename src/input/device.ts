// Which input the player used last. The HUD, the menus and the touch buttons follow it.
export type Device = 'kbm' | 'pad' | 'touch'
/** Button names on the pad: letters (Xbox and most others) or shapes (PlayStation). */
export type PadStyle = 'letters' | 'shapes'

type Listener = (d: Device) => void

/** A phone or tablet: the finger is the main pointer. A laptop with a touch screen is not one. */
export function isTouchDevice(): boolean {
  if (typeof matchMedia === 'undefined') return false
  return matchMedia('(hover: none) and (pointer: coarse)').matches
}

let current: Device = isTouchDevice() ? 'touch' : 'kbm'
let style: PadStyle = 'letters'
const listeners: Listener[] = []

export const device = {
  get current(): Device {
    return current
  },
  get padStyle(): PadStyle {
    return style
  },
  /** Called by every input source when the player really uses it. */
  use(d: Device, padStyle: PadStyle = style): void {
    if (d === current && padStyle === style) return
    current = d
    style = padStyle
    for (const f of listeners) f(d)
  },
  onChange(f: Listener): void {
    listeners.push(f)
  },
}

/** Player settings of the pad and the touch screen, kept in the browser. */
export type InputSettings = {
  /** camera speed on the stick, 0..1 (0.5 is normal) */
  stick: number
  /** camera speed of the finger, 0..1 */
  touch: number
  aimHelp: boolean
  rumble: boolean
  invertY: boolean
  /** an attack locks the camera on the enemy in front for a short time */
  autoLock: boolean
  /** camera shake and shoves from hits, 0..1 */
  shake: number
  /** a health bar over the other fighters */
  headHealth: boolean
  /** a light at the heart of every fighter, stronger in smoke */
  glow: boolean
  /** slow motion and the camera go to a fighter who is knocked out or comes back */
  keyCam: boolean
  /** a fighter who is thrown to another island is afraid: he fights for balance and shouts */
  fear: boolean
  /** an arrow at the edge of the screen shows where an enemy is who is not in the picture */
  foeMark: boolean
  /** version of the stored settings */
  v: number
}

const KEY = 'bk3d.input'
const DEFAULTS: InputSettings = { stick: 0.5, touch: 0.5, aimHelp: true, rumble: true, invertY: false, autoLock: false, shake: 0.5, headHealth: true, glow: true, keyCam: true, fear: true, foeMark: true, v: 2 }

function load(): InputSettings {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<InputSettings>
    // version 1 stored every setting with the first change, also health over fighters = off, which nobody had chosen. Now it is on
    if ((old.v ?? 1) < 2) delete old.headHealth
    return { ...DEFAULTS, ...old, v: DEFAULTS.v }
  } catch {
    return { ...DEFAULTS }
  }
}

export const inputSettings: InputSettings = load()
// to compare the two flights: ?fear=0 (calm), ?fear=1. Not stored
if (typeof location !== 'undefined') {
  const v = new URLSearchParams(location.search).get('fear')
  if (v !== null) inputSettings.fear = v !== '0'
}

export function saveInput(change: Partial<InputSettings>): void {
  Object.assign(inputSettings, change)
  try {
    localStorage.setItem(KEY, JSON.stringify(inputSettings))
  } catch {
    /* private mode */
  }
}

/** Slider 0..1 to a camera speed factor: 0.4 slow, 1 normal, 2.2 fast. */
export function speedFactor(v: number): number {
  return v < 0.5 ? 0.4 + 1.2 * v : 1 + 2.4 * (v - 0.5)
}
