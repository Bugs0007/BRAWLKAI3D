// The keys of the player: click a key, press the new one. One list for keyboard and mouse, one for the gamepad (input/binds.ts).
// If the new key is in use, the two actions change places, and a line says so.
import { binds, codeName, KEYS, PADS, refused, SLOTS, type Act } from '../../input/binds'
import { padCatch } from '../../input/hub'
import { CATCH, guard } from '../../input/nav-guard'
import { sound } from '../../audio/sound'
import { kbd, padGlyph, padNames } from './prompts'
import { el } from './theme'

/** the order on the screen: [action, what it does] */
const LIST: readonly [Act, string][] = [
  ['fwd', 'Move forward'], ['back', 'Move back'], ['left', 'Move left'], ['right', 'Move right'], ['jump', 'Jump, double jump'], ['shift', 'Hold: hero movement'],
  ['crouch', 'Slide. In the air: smash'], ['guard', 'Hold: block, break free'], ['light', 'Light string'], ['heavy', 'Heavy (hold: charge)'], ['grab', 'Grab'], ['lock', 'Lock on an enemy'],
  ['skill1', 'Skill 1 (hold: it grows)'], ['skill2', 'Skill 2 (hold: it grows)'], ['art1', 'Attack skill 1'], ['art2', 'Attack skill 2'], ['ward1', 'Attack skill 3'], ['ward2', 'Attack skill 4'],
  ['ult', 'Super'], ['special', 'Dragon'], ['power', 'Transform'], ['view', 'First person / behind'], ['mute', 'Mute sound'], ['zoom', 'Camera distance'],
]
export const textOf = (a: Act | undefined): string => LIST.find(l => l[0] === a)?.[1] ?? 'Nothing'

const CSS = `
[data-mapbox]{width:590px;max-width:100%}
.bk-map{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:4px 10px;align-items:center;font-size:13px;color:#e9defa;white-space:nowrap}
.bk-map .ks{display:flex;gap:4px;justify-content:flex-end}
.bk-map button{all:unset;box-sizing:border-box;cursor:pointer;min-width:34px;height:23px;padding:0 6px;text-align:center;font:700 11px/23px system-ui,sans-serif;color:#2a1a12;background:#f0dcae;border-radius:4px;box-shadow:0 2px 0 #a07c43;position:relative}
.bk-map button:hover{background:#fff3cf}
.bk-map button.no{background:rgba(255,240,210,.1);color:#9f8fb4;box-shadow:inset 0 0 0 1.5px rgba(233,184,92,.35)}
.bk-map button.pad{background:#2a2038;color:#fff;box-shadow:inset 0 0 0 1.5px rgba(233,184,92,.55)}
.bk-map button.wait{background:#ff8a3a;color:#1a0b06;box-shadow:0 0 0 2px #fff0c8,0 0 14px #ff8a3a;animation:bk-wait .4s ease-in-out infinite alternate}
.bk-map button.bad{background:#ff5140;color:#fff}
@keyframes bk-wait{from{filter:brightness(.9)}to{filter:brightness(1.25)}}
.bk-map-foot{display:flex;align-items:center;gap:12px;margin-top:10px;min-height:32px}
.bk-map-foot p{flex:1;margin:0;font-size:12.5px;line-height:1.3;color:#cbbde0;white-space:normal}
.bk-map-foot p.hot{color:#ffd879;font-weight:700}
.bk-map-tips{display:flex;flex-wrap:wrap;gap:5px 16px;margin-top:8px;padding-top:9px;border-top:1px solid rgba(233,184,92,.3);font-size:12px;color:#cbbde0}
.bk-map-foot .bk-btn{padding:6px 12px;font-size:12px;white-space:nowrap}`

type Wait = { kind: 'keys' | 'pad'; act: Act; slot: number; box: HTMLElement; button: HTMLElement }
let wait: Wait | null = null
let wired = false
/** the click that ends a choice belongs to the choice, not to the button under it */
let eatClick = false

const HELP = { keys: 'Click a key, then press the new key or mouse button. Right click: take a second key away.', pad: 'Click a button, then press the new one on the gamepad. Hold LT and press a button for the skill layer.' }

function row(kind: 'keys' | 'pad', a: Act, text: string): string {
  if (kind === 'keys') {
    const l = KEYS[a] ? binds.keys[a]! : null
    if (!l) return `<div class="ks"><kbd>WHEEL</kbd></div><span>${text}</span>`
    const slot = (i: number): string => `<button type="button" data-map="keys" data-act="${a}" data-slot="${i}" class="${l[i] ? '' : l.length ? 'no' : i ? 'no' : 'bad'}" aria-label="${text}, key ${i + 1}">${l[i] ? codeName(l[i]).replace(/</g, '&lt;') : l.length || i ? '+' : '!'}</button>`
    return `<div class="ks">${Array.from({ length: SLOTS }, (_, i) => slot(i)).join('')}</div><span>${text}</span>`
  }
  const b = binds.pad[a] ?? ''
  return `<div class="ks"><button type="button" data-map="pad" data-act="${a}" data-slot="0" class="${b ? 'pad' : 'no'}" aria-label="${text}">${b ? padNames(b).map(padGlyph).join('') : '+'}</button></div><span>${a === 'grab' && !b ? 'Grab (or light + heavy)' : text}</span>`
}

function inner(kind: 'keys' | 'pad'): string {
  const all = LIST.filter(([a]) => (kind === 'keys' ? true : PADS[a] !== undefined)), half = Math.ceil(all.length / 2)
  let h = ''
  // down the first column, then down the second one
  for (let i = 0; i < half; i++) for (const q of [all[i], all[i + half]]) h += q ? row(kind, ...q) : '<i></i><i></i>'
  return h
}

const TIPS = (): string => `<div class="bk-map-tips"><span>${kbd('LMB')} ${kbd('LMB')} ${kbd('RMB')} launch into the air, then ${kbd('LMB')}</span><span>Keep ${kbd('LMB')} down: grab him and beat him, ${kbd('RMB')} throws, ${kbd('SPACE')} throws up</span><span>Super against super: press ${kbd('LMB')} fast</span><span>${kbd('ESC')} pause, free the mouse</span></div>`

/** The list as HTML. It looks after itself: see wire(). */
export function remapHtml(kind: 'keys' | 'pad'): string {
  wire()
  return `<div data-mapbox="${kind}"><div class="bk-map">${inner(kind)}</div><div class="bk-map-foot"><p>${HELP[kind]}</p><button type="button" class="bk-btn" data-mapreset="${kind}">RESET</button></div>${kind === 'keys' ? TIPS() : ''}</div>`
}

function say(box: HTMLElement, text: string, hot: boolean): void {
  const p = box.querySelector('p')
  if (!p) return
  p.textContent = text
  p.classList.toggle('hot', hot)
}

function paint(box: HTMLElement, note = ''): void {
  const kind = box.dataset.mapbox as 'keys' | 'pad', a = (document.activeElement as HTMLElement | null)?.dataset?.act, s = (document.activeElement as HTMLElement | null)?.dataset?.slot
  box.querySelector('.bk-map')!.innerHTML = inner(kind)
  // the focus of the gamepad stays where it was
  if (a) box.querySelector<HTMLElement>(`[data-act="${a}"][data-slot="${s}"]`)?.focus()
  const none = kind === 'keys' ? binds.empty : []
  if (none.length) say(box, `${none.map(textOf).join(', ')}: no key now. Click the red mark.`, true)
  else say(box, note || HELP[kind], note !== '')
}

export function stopWait(): void {
  if (!wait) return
  wait.button.classList.remove('wait')
  const box = wait.box
  wait = null
  padCatch.on = CATCH.on = null
  if (box.isConnected) paint(box)
}

function begin(b: HTMLElement): void {
  stopWait()
  const box = b.closest<HTMLElement>('[data-mapbox]')!, act = b.dataset.act as Act, slot = Number(b.dataset.slot), kind = b.dataset.map as 'keys' | 'pad'
  // after stopWait the list is new
  const button = box.querySelector<HTMLElement>(`[data-act="${act}"][data-slot="${slot}"]`) ?? b
  wait = { kind, act, slot, box, button }
  button.classList.add('wait')
  button.textContent = '...'
  say(box, kind === 'keys' ? `${textOf(act)}: press a key, or click here with a mouse button. Esc: cancel.` : `${textOf(act)}: press a button on the gamepad. Esc: cancel.`, true)
  if (kind === 'keys') {
    // the thumb buttons of some mice only come as 'go back' and 'go forward'
    guard?.arm()
    CATCH.on = code => wait && (wait.box.isConnected ? take(code) : stopWait())
  }
  if (kind === 'pad') {
    padCatch.on = (pressed, skill) => {
      // the screen was closed with the mouse
      if (!wait || !wait.box.isConnected || wait.box.getClientRects().length === 0) return stopWait()
      const p = pressed.find(i => i !== 6)
      if (p === undefined) return
      if (p === 8 || p === 9 || p === 10) return say(wait.box, p === 10 ? 'L3 stays: L3 + R3 is transform' : 'Start and Back are for the menus', true)
      done(binds.setPad(wait.act, `${skill ? 'LT+' : ''}${p}`), wait.box)
    }
  }
}

function done(other: Act | null, box: HTMLElement): void {
  const act = wait!.act
  wait = null
  padCatch.on = CATCH.on = null
  sound.uiClick()
  paint(box, other ? `${textOf(act)} and ${textOf(other)} changed places.` : 'Saved.')
}

function take(code: string): void {
  const w = wait!, why = refused(code)
  if (why) return say(w.box, `${why}. Press another key.`, true)
  done(binds.setKey(w.act, w.slot, code), w.box)
}

function wire(): void {
  if (wired) return
  wired = true
  el('style', '', CSS, document.head)
  const eat = (e: Event): void => {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  addEventListener('keydown', e => {
    if (!wait) return
    // nobody else gets this key: Esc would close the screen
    eat(e)
    if (e.repeat) return
    if (e.code === 'Escape' || !wait.box.isConnected) return stopWait()
    if (wait.kind === 'keys') take(e.code)
  }, true)
  addEventListener('mousedown', e => {
    eatClick = false
    if (!wait || wait.kind !== 'keys') return
    // the left button only on the key itself: a click beside it is a no
    if (e.button === 0 && e.target !== wait.button) return stopWait()
    eat(e)
    eatClick = true
    take(`Mouse${e.button}`)
  }, true)
  for (const t of ['mouseup', 'click', 'auxclick', 'contextmenu'] as const) addEventListener(t, e => {
    if (eatClick) eat(e)
    if (t === 'click') eatClick = false
  }, true)
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement, b = t.closest?.<HTMLElement>('[data-map]'), r = t.closest?.<HTMLElement>('[data-mapreset]')
    if (b) {
      sound.uiClick()
      begin(b)
    } else if (r) {
      stopWait()
      sound.uiClick()
      binds.reset(r.dataset.mapreset as 'keys' | 'pad')
      paint(r.closest<HTMLElement>('[data-mapbox]')!, 'All keys are as at the start.')
    }
  })
  document.addEventListener('contextmenu', e => {
    const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-map="keys"]')
    if (!b) return
    e.preventDefault()
    if (binds.dropKey(b.dataset.act as Act, Number(b.dataset.slot))) paint(b.closest<HTMLElement>('[data-mapbox]')!, 'Key taken away.')
  })
}
