// Which key, mouse button or pad button does what. The player can change all of it (render/ui/remap.ts). Stored per browser.
// The names in the prompts ('E', 'CAPS', 'LMB' ...) are the names of the first layout: nameOf() gives what the player really has.
import { BTN } from '../sim/input'

export type Act = 'fwd' | 'left' | 'back' | 'right' | 'jump' | 'crouch' | 'shift' | 'guard' | 'light' | 'heavy' | 'grab' | 'skill1' | 'skill2' | 'art1' | 'art2' | 'ward1' | 'ward2' | 'ult' | 'special' | 'power' | 'lock' | 'view' | 'mute' | 'zoom'

/** The button of the Intent. 0 = not a button of the sim (walking, camera, sound). */
export const BIT: Record<Act, number> = {
  fwd: 0, left: 0, back: 0, right: 0, jump: BTN.JUMP, crouch: BTN.CROUCH, shift: BTN.SHIFT, guard: BTN.GUARD, light: BTN.LIGHT, heavy: BTN.HEAVY, grab: BTN.GRAB,
  skill1: BTN.SKILL1, skill2: BTN.SKILL2, art1: BTN.ART1, art2: BTN.ART2, ward1: BTN.WARD1, ward2: BTN.WARD2, ult: BTN.ULT, special: BTN.SPECIAL, power: BTN.POWER,
  lock: 0, view: 0, mute: 0, zoom: 0,
}
type Keys = Partial<Record<Act, readonly string[]>>
/** KeyboardEvent.code, or Mouse0 (left), Mouse1 (wheel), Mouse2 (right), Mouse3, Mouse4 (the thumb) */
export const KEYS: Keys = {
  fwd: ['KeyW'], left: ['KeyA'], back: ['KeyS'], right: ['KeyD'], jump: ['Space'], crouch: ['KeyC'], shift: ['ShiftLeft', 'ShiftRight'], guard: ['CapsLock', 'KeyX'],
  light: ['Mouse0'], heavy: ['Mouse2'], grab: ['KeyZ', 'Mouse1'], skill1: ['KeyE'], skill2: ['KeyF'], art1: ['Digit1'], art2: ['Digit2'], ward1: ['Digit3'], ward2: ['Digit4'],
  ult: ['KeyR'], special: ['KeyV'], power: ['KeyT'], lock: ['KeyQ'], view: ['KeyG'], mute: ['KeyM'],
}
/** Standard gamepad button numbers. 'LT+0' = held LT and A. '' = none */
export const PADS: Partial<Record<Act, string>> = {
  jump: '0', crouch: '1', light: '2', heavy: '3', guard: '4', shift: '5', ult: '7', power: '12', zoom: '13', ward1: '14', ward2: '15', lock: '11', grab: '',
  skill1: 'LT+0', skill2: 'LT+1', art1: 'LT+2', art2: 'LT+3', special: 'LT+7',
}
/** keys of one action at most */
export const SLOTS = 2
const STORE = 'bk3d.binds'
type Stored = { keys?: Keys; pad?: Partial<Record<Act, string>> }

/** Why this key cannot be used, or '' when it can. */
export function refused(code: string): string {
  if (code === 'Escape') return 'Esc is always pause'
  if (code === 'Tab') return 'Tab opens the training panel'
  if (/^(Control|Alt|Meta|OS|ContextMenu)/.test(code)) return 'The browser needs this key (Ctrl + W closes the game)'
  if (/^F\d+$/.test(code)) return 'The browser needs the F keys'
  if (code === '' || /^(PrintScreen|Pause|ScrollLock|NumLock|Audio|Media|Browser|Launch|Unidentified)/.test(code)) return 'This key does not work in a game'
  return ''
}

export class Binds {
  keys: Partial<Record<Act, string[]>> = {}
  pad: Partial<Record<Act, string>> = {}
  private byKey = new Map<string, Act>()
  private byPad = new Map<string, Act>()
  private readonly heard: (() => void)[] = []

  constructor(private readonly store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) {
    this.load()
  }

  private load(): void {
    let s: Stored = {}
    try {
      s = (JSON.parse(this.store?.getItem(STORE) ?? '{}') as Stored | null) ?? {}
    } catch {
      /* private mode, or broken: the first layout */
    }
    this.keys = {}
    this.pad = {}
    const taken = new Set<string>()
    const own = (a: Act): readonly string[] | null => {
      const l = s.keys?.[a]
      return Array.isArray(l) ? l.filter(c => typeof c === 'string' && !refused(c)).slice(0, SLOTS) : null
    }
    // what the player chose comes first. A key of the first layout that he gave to something else is not used twice
    for (const a of Object.keys(KEYS) as Act[]) for (const c of own(a) ?? []) taken.add(c)
    for (const a of Object.keys(KEYS) as Act[]) this.keys[a] = [...(own(a) ?? KEYS[a]!.filter(c => !taken.has(c)))]
    const used = new Set(Object.values(s.pad ?? {}))
    for (const a of Object.keys(PADS) as Act[]) {
      const p = s.pad?.[a]
      this.pad[a] = typeof p === 'string' && (p === '' || /^(LT\+)?\d+$/.test(p)) ? p : used.has(PADS[a]!) ? '' : PADS[a]!
    }
    this.index()
  }

  private index(): void {
    this.byKey.clear()
    this.byPad.clear()
    for (const [a, l] of Object.entries(this.keys)) for (const c of l) this.byKey.set(c, a as Act)
    for (const [a, b] of Object.entries(this.pad)) if (b) this.byPad.set(b, a as Act)
  }

  private changed(): void {
    this.index()
    // only what is different from the first layout
    const out: Stored = { keys: {}, pad: {} }
    for (const a of Object.keys(KEYS) as Act[]) if (this.keys[a]!.join() !== KEYS[a]!.join()) (out.keys as Record<string, string[]>)[a] = this.keys[a]!
    for (const a of Object.keys(PADS) as Act[]) if (this.pad[a] !== PADS[a]) out.pad![a] = this.pad[a]!
    try {
      if (Object.keys(out.keys!).length + Object.keys(out.pad!).length === 0) this.store?.removeItem(STORE)
      else this.store?.setItem(STORE, JSON.stringify(out))
    } catch {
      /* private mode */
    }
    for (const f of this.heard) f()
  }
  onChange(f: () => void): void {
    this.heard.push(f)
  }

  actOf(code: string): Act | undefined {
    return this.byKey.get(code)
  }
  /** Is one of the keys of this action in the set? */
  has(a: Act, down: { has(c: string): boolean }): boolean {
    for (const c of this.keys[a]!) if (down.has(c)) return true
    return false
  }
  /** What a pad button does. skill: LT is held; without an own action there it does the same as without LT. */
  padAct(index: number, skill: boolean): Act | undefined {
    return (skill ? this.byPad.get(`LT+${index}`) : undefined) ?? this.byPad.get(String(index))
  }

  /** A new key. If another action has it, that one gets the old key of this place: nothing is lost. Returns that action. */
  setKey(a: Act, slot: number, code: string): Act | null {
    const l = this.keys[a]!, old = l[slot] ?? '', same = l.indexOf(code)
    if (same === slot) return null
    let other: Act | null = null
    if (same >= 0) l[same] = old
    else {
      other = this.byKey.get(code) ?? null
      if (other) this.keys[other] = this.keys[other]!.map(c => (c === code ? old : c)).filter(Boolean)
    }
    l[Math.min(slot, l.length)] = code
    this.keys[a] = l.filter(Boolean)
    this.changed()
    return other
  }
  /** Take a key away. The last one stays. */
  dropKey(a: Act, slot: number): boolean {
    if (this.keys[a]!.length < 2 || slot >= this.keys[a]!.length) return false
    this.keys[a]!.splice(slot, 1)
    this.changed()
    return true
  }
  setPad(a: Act, b: string): Act | null {
    const old = this.pad[a] ?? ''
    if (b === old) return null
    const other = this.byPad.get(b) ?? null
    if (other) this.pad[other] = old
    this.pad[a] = b
    this.changed()
    return other
  }
  reset(what: 'keys' | 'pad'): void {
    if (what === 'keys') for (const a of Object.keys(KEYS) as Act[]) this.keys[a] = [...KEYS[a]!]
    else this.pad = { ...PADS }
    this.changed()
  }
  /** actions without any key now */
  get empty(): Act[] {
    return (Object.keys(KEYS) as Act[]).filter(a => this.keys[a]!.length === 0)
  }
}

function browserStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}
export const binds = new Binds(browserStore())

// ---- names -----------------------------------------------------------------------------------------
const NAMES: Record<string, string> = {
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5', Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R SHIFT', CapsLock: 'CAPS', Enter: 'ENTER', Backspace: 'BACK', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<',
  Insert: 'INS', Delete: 'DEL', Home: 'HOME', End: 'END', PageUp: 'PG UP', PageDown: 'PG DN', NumpadEnter: 'N ENTER', NumpadAdd: 'N+', NumpadSubtract: 'N-', NumpadMultiply: 'N*', NumpadDivide: 'N/', NumpadDecimal: 'N.',
}
/** letters as they are printed on this keyboard (AZERTY, QWERTZ ...), where the browser tells it */
let printed: { get(c: string): string | undefined } | null = null
export function codeName(code: string): string {
  const p = printed?.get(code)
  if (p && p.length === 1 && /^(Key|Digit|Semicolon|Quote|Comma|Period|Slash|Bracket|Back|Minus|Equal|Intl)/.test(code)) return p.toUpperCase()
  return NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'N').toUpperCase()
}
export async function readLayout(): Promise<void> {
  try {
    const k = (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard
    const m = await k?.getLayoutMap?.()
    if (m) printed = m
  } catch {
    /* names of the US keyboard */
  }
}

/** The name in a text -> the action */
export const HINT: Record<string, Act> = { SPACE: 'jump', C: 'crouch', LMB: 'light', RMB: 'heavy', Z: 'grab', CAPS: 'guard', SHIFT: 'shift', R: 'ult', E: 'skill1', F: 'skill2', 1: 'art1', 2: 'art2', V: 'special', 3: 'ward1', 4: 'ward2', T: 'power', WHEEL: 'zoom', Q: 'lock', G: 'view', M: 'mute' }
/** What stands on the key that does this now. name: the name of the first layout. */
export function nameOf(name: string): string {
  if (name === 'WASD') {
    const l = (['fwd', 'left', 'back', 'right'] as const).map(a => codeName(binds.keys[a]![0] ?? ''))
    return l.join(l.every(x => x.length === 1) ? '' : ' ')
  }
  const a = HINT[name], c = a && KEYS[a] ? binds.keys[a]![0] : undefined
  return a && KEYS[a] ? (c ? codeName(c) : '-') : name
}
