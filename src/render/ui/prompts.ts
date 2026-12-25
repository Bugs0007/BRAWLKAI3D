// Button prompts that follow the device in use: key names, pad buttons, or none (touch).
// Write kbd('E') in a screen, or prompt('fight') for a sentence. Everything on the page changes by itself.
import { device } from '../../input/device'
import { startPhone } from './phone'
import { el } from './theme'

type Pad = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'START' | 'BACK' | 'L' | 'R' | 'L3' | 'R3'

/** keyboard name -> pad buttons */
const PAD_OF: Record<string, Pad[]> = {
  WASD: ['L'], MOUSE: ['R'], SPACE: ['A'], C: ['B'], LMB: ['X'], RMB: ['Y'], Z: ['X', 'Y'], CAPS: ['LB'], SHIFT: ['RB'], R: ['RT'],
  E: ['LT', 'A'], F: ['LT', 'B'], 1: ['LT', 'X'], 2: ['LT', 'Y'], V: ['LT', 'RT'], 3: ['LEFT'], 4: ['RIGHT'], T: ['UP'], WHEEL: ['DOWN'], Q: ['R3'], ESC: ['START'], TAB: ['BACK'],
}

const SHAPE: Record<string, string> = {
  A: '<path d="M3 3l8 8M11 3l-8 8"/>',
  B: '<circle cx="7" cy="7" r="4.6"/>',
  X: '<path d="M2.8 2.8h8.4v8.4H2.8z"/>',
  Y: '<path d="M7 2.2l5 8.6H2z"/>',
}
const NAME2: Partial<Record<Pad, string>> = { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', START: 'OPTIONS', BACK: 'SHARE' }
const CROSS = '<path d="M5 1h4v4h4v4H9v4H5V9H1V5h4z" fill="#8c7aa6"/>'
const ARM: Record<string, string> = { UP: 'M5 1h4v4H5z', DOWN: 'M5 9h4v4H5z', LEFT: 'M1 5h4v4H1z', RIGHT: 'M9 5h4v4H9z' }

/** One pad button as a picture. */
export function padGlyph(b: Pad): string {
  const shapes = device.padStyle === 'shapes'
  if (SHAPE[b]) return `<i class="pg f${b}">${shapes ? `<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${SHAPE[b]}</svg>` : b}</i>`
  if (ARM[b]) return `<i class="pg dp"><svg viewBox="0 0 14 14">${CROSS}<path d="${ARM[b]}" fill="#fff"/></svg></i>`
  if (b === 'L' || b === 'R' || b === 'L3' || b === 'R3') return `<i class="pg st">${b}</i>`
  return `<i class="pg sh">${(shapes && NAME2[b]) || b}</i>`
}

function keyInner(key: string): string {
  if (device.current !== 'pad') return key
  const p = PAD_OF[key]
  return p ? p.map(padGlyph).join('') : key
}

/** A key label that follows the device. */
export function kbd(key: string): string {
  return `<kbd data-key="${key}">${keyInner(key)}</kbd>`
}

/** Short plain text for a key, for places without HTML. */
export function keyText(key: string): string {
  if (device.current === 'touch') return key === 'T' ? 'AWAKEN' : ''
  if (device.current === 'kbm') return key
  return (PAD_OF[key] ?? []).map(b => ({ UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶' })[b as string] ?? b).join('+') || key
}

const TEXT = {
  fight: ['CLICK TO FIGHT', 'PRESS {A} TO FIGHT', 'TAP TO FIGHT'],
  resume: ['click to resume', 'press {A} or {START} to resume', 'tap to resume'],
  launch: ['RIGHT CLICK: LAUNCH', '{Y} LAUNCH', 'HEAVY: LAUNCH'],
  awaken: ['T · AWAKEN', '{UP} AWAKEN', 'AWAKEN READY'],
  dragon: ['PRESS V', 'PRESS {LT}{RT}', 'TAP THE DRAGON'],
} as const
export type PromptId = keyof typeof TEXT

function promptInner(id: PromptId): string {
  const t = TEXT[id][device.current === 'kbm' ? 0 : device.current === 'pad' ? 1 : 2]
  return t.replace(/\{(\w+)\}/g, (_, b: Pad) => padGlyph(b))
}

/** A sentence that follows the device. */
export function prompt(id: PromptId): string {
  return `<span data-prompt="${id}">${promptInner(id)}</span>`
}

const CSS = `
.pg{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;font:800 11px/1 inherit;font-style:normal;height:17px;min-width:17px;border-radius:9px;background:#1b1524;color:#fff;box-shadow:0 0 0 1.5px currentColor,0 1px 3px rgba(0,0,0,.6);margin:0 2px;text-shadow:none;letter-spacing:0}
.pg svg{width:11px;height:11px}
.pg.fA{color:#8fe36b}.pg.fB{color:#ff7d6b}.pg.fX{color:#74b8ff}.pg.fY{color:#ffd35a}
.pg.sh{padding:0 5px;border-radius:4px;color:#ffe3a3;font-size:10px}
.pg.st{color:#d9cdea;border-radius:50%;box-shadow:0 0 0 1.5px currentColor,inset 0 0 0 3px #1b1524,inset 0 0 0 4px rgba(217,205,234,.5)}
.pg.dp{background:none;box-shadow:none}.pg.dp svg{width:19px;height:19px;filter:drop-shadow(0 0 1px #000) drop-shadow(0 1px 1px #000)}
body.bk-pad .bk kbd[data-key]{background:none;padding:1px 0;white-space:nowrap}
#startmenu .mv .pg{height:13px;min-width:13px;font-size:8.5px;margin:0 1.5px}#startmenu .mv .pg.sh{padding:0 4px}#startmenu .mv .pg.dp svg{width:13px;height:13px}
body.bk-pad #startmenu .mv kbd{padding:0;line-height:1}
body.bk-touch .bk kbd[data-key]{display:none}
body.bk-pad .bk button:focus,body.bk-pad .bk input:focus,body.bk-pad .bk [tabindex]:focus{outline:3px solid #fff3c4!important;outline-offset:3px;filter:brightness(1.18)}
body.bk-pad #app canvas{cursor:none}
`

/** Change every prompt on the page to the device in use. */
export function paintPrompts(): void {
  const c = document.body.classList
  c.toggle('bk-pad', device.current === 'pad')
  c.toggle('bk-touch', device.current === 'touch')
  for (const k of document.querySelectorAll<HTMLElement>('kbd[data-key]')) k.innerHTML = keyInner(k.dataset.key!)
  for (const p of document.querySelectorAll<HTMLElement>('[data-prompt]')) p.innerHTML = promptInner(p.dataset.prompt as PromptId)
}

let started = false
export function startPrompts(): void {
  if (started) return
  started = true
  el('style', '', CSS, document.head)
  device.onChange(paintPrompts)
  paintPrompts()
  startPhone()
}
