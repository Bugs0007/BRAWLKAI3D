// The controls sheet with three tabs (keyboard, gamepad, touch), and the settings of pad and touch.
import { binds, type Act } from '../../input/binds'
import { device, inputSettings, saveInput, type InputSettings } from '../../input/device'
import { sound } from '../../audio/sound'
import { icon } from './icons'
import { padGlyph } from './prompts'
import { remapHtml, stopWait } from './remap'
import { el } from './theme'

const CSS = `
.bk-ctl{min-width:430px}
.bk-set>span{white-space:nowrap}
.bk-ctl-tabs{display:flex;gap:6px;margin-bottom:12px;align-items:center}
.bk-ctl-tabs .bk-btn{padding:6px 12px;font-size:12px;letter-spacing:.1em}
.bk-ctl>div[hidden]{display:none}
.bk-padmap{display:block;width:540px;max-width:100%;height:auto;overflow:visible}
.bk-padmap foreignObject{overflow:visible}
.bk-padmap .ln{fill:none;stroke:rgba(233,184,92,.6);stroke-width:1.1}
.bk-padmap .bd{fill:#241b33;stroke:#e9b85c;stroke-width:1.6}
.bk-padmap .pt{fill:#120c1a;stroke:#8f7cab;stroke-width:1.4}
.bk-padlab{display:flex;align-items:center;gap:6px;height:100%;font-size:12px;font-weight:700;color:#e9defa;white-space:nowrap;line-height:1}
.bk-padlab.l{justify-content:flex-end}
.bk-padlab small{font-size:10px;font-weight:600;color:#bfb2d0}
.bk-layer{display:flex;align-items:stretch;gap:5px;margin-top:8px}
.bk-layer>b{display:flex;align-items:center;gap:3px;font-size:11px;letter-spacing:.1em;color:var(--gold-l);padding-right:4px}
.bk-layer>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;padding:7px 2px 6px;font-size:11px;font-weight:700;background:rgba(255,240,210,.07);border-top:2px solid rgba(233,184,92,.5);white-space:nowrap}
.bk-tkeys{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:7px 10px;align-items:center;font-size:13.5px;color:#e9defa}
.bk-tkeys i{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#ffd879;background:radial-gradient(circle at 50% 35%,#3b2e52,#17111f);box-shadow:0 0 0 1.5px var(--gold)}
`

const SHORT: Record<Act, string> = {
  fwd: '', left: '', back: '', right: '', mute: '', view: '', jump: 'Jump', crouch: 'Slide, smash', shift: 'Hold: Shift move', guard: 'Hold: block', light: 'Light', heavy: 'Heavy', grab: 'Grab',
  skill1: 'Skill 1', skill2: 'Skill 2', art1: 'Attack 1', art2: 'Attack 2', ward1: 'Attack 3', ward2: 'Attack 4', ult: 'Super', special: 'Dragon', power: 'Transform', lock: 'Lock', zoom: 'Distance',
}

function lab(x: number, y: number, w: number, glyph: string, text: string, left = false, small = ''): string {
  const s = small ? `<small>${small}</small>` : ''
  return `<foreignObject x="${x}" y="${y - 11}" width="${w}" height="22"><div xmlns="http://www.w3.org/1999/xhtml" class="bk-padlab${left ? ' l' : ''}">${left ? `<span>${text} ${s}</span>${glyph}` : `${glyph}<span>${text} ${s}</span>`}</div></foreignObject>`
}

function padMap(): string {
  const g = padGlyph
  // what the button does now
  const on = (i: number, skill = false): string => SHORT[binds.padAct(i, skill)!] ?? '-'
  const face = (x: number, y: number, c: string): string => `<circle cx="${x}" cy="${y}" r="7" fill="#120c1a" stroke="${c}" stroke-width="2"/>`
  return (
    '<svg class="bk-padmap" viewBox="-30 0 580 206">' +
    // triggers and bumpers behind the body
    '<path class="pt" d="M182 38q4-18 30-18l8 0 2 18zM338 38q-4-18-30-18l-8 0-2 18z"/><path class="pt" d="M172 56q6-14 30-14l24 0 0 12zM348 56q-6-14-30-14l-24 0 0 12z"/>' +
    '<path class="bd" d="M176 62c14-11 32-11 48-7h72c16-4 34-4 48 7 22 16 38 66 43 106 3 24-13 36-30 25-16-10-27-34-41-42H204c-14 8-25 32-41 42-17 11-33-1-30-25 5-40 21-90 43-106z"/>' +
    '<circle class="pt" cx="190" cy="90" r="16"/><circle class="pt" cx="190" cy="90" r="9"/><circle class="pt" cx="292" cy="126" r="16"/><circle class="pt" cx="292" cy="126" r="9"/>' +
    '<path class="pt" d="M222 108h12v12h12v12h-12v12h-12v-12h-12v-12h12z"/>' +
    '<rect class="pt" x="240" y="80" width="13" height="8" rx="4"/><rect class="pt" x="267" y="80" width="13" height="8" rx="4"/>' +
    face(330, 73, '#ffd35a') + face(347, 90, '#ff7d6b') + face(330, 107, '#8fe36b') + face(313, 90, '#74b8ff') +
    '<path class="ln" d="M130 26h56M130 52h46M130 90h44M130 132h82M390 26h-56M390 52h-46M390 90h-34M390 172h-40l-46-34M273 80V10h20"/>' +
    lab(-30, 26, 156, g('LT'), 'Hold: skills', true) + lab(-30, 52, 156, g('LB'), on(4), true) + lab(-30, 90, 156, g('L'), 'Move', true) +
    lab(-30, 121, 156, g('UP'), on(12), true) + lab(-30, 143, 156, g('LEFT') + g('RIGHT'), `${on(14)}, ${on(15)}`, true) + lab(-30, 165, 156, g('DOWN'), on(13), true) +
    lab(394, 26, 156, g('RT'), on(7)) + lab(394, 52, 156, g('RB'), on(5)) +
    lab(394, 79, 156, g('Y'), on(3)) + lab(394, 101, 156, g('X'), on(2)) + lab(394, 123, 156, g('A'), on(0)) + lab(394, 145, 156, g('B'), on(1)) +
    lab(394, 172, 156, g('R'), 'Camera') + lab(296, 10, 90, g('START'), 'Pause') +
    '</svg>' +
    `<div class="bk-layer"><b>${g('LT')} +</b>` +
    ([['A', 0], ['B', 1], ['X', 2], ['Y', 3], ['RT', 7]] as const).map(([b, i]) => `<div>${g(b)}<span>${on(i, true)}</span></div>`).join('') +
    '</div>'
  )
}

function touchList(): string {
  const rows: [string, string][] = [
    ['orb', 'Left thumb: move'], ['wave', 'Right side: drag to look'], ['fist', 'Light string'], ['smash', 'Heavy (hold to charge)'],
    ['flight', 'Jump, double jump'], ['dash', 'Hold: hero movement'], ['ward', 'Hold: block'], ['earthride', 'Slide. In the air: smash'],
    ['burst', 'E and F: hold to grow'], ['slash', '1 2 3 4: attack skills'], ['star', 'Super: glows when ready'], ['dragon-fire', 'Dragon: glows when ready'],
    ['transform', 'Awaken: comes when power is full'], ['air', 'Drag a held button to aim'],
  ]
  return `<div class="bk-tkeys">${rows.map(([i, t]) => `<i>${icon(i, 20)}</i><span>${t}</span>`).join('')}</div>`
}

let wired = false
/** The controls sheet. It opens on the tab of the device in use. */
export function controlsTabs(): string {
  if (!wired) {
    wired = true
    el('style', '', CSS, document.head)
    document.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-ctl]')
      const box = b?.closest('.bk-ctl')
      if (!b || !box) return
      sound.uiClick()
      stopWait()
      // the picture shows the buttons as they are now
      const map = box.querySelector('[data-padmap]')
      if (map) map.innerHTML = padMap()
      for (const t of box.querySelectorAll<HTMLElement>('[data-ctl]')) t.classList.toggle('on', t === b)
      for (const p of box.querySelectorAll<HTMLElement>('[data-page]')) p.hidden = p.dataset.page !== b.dataset.ctl
    })
  }
  const pages: [string, string, string][] = [['kbm', 'KEYBOARD', remapHtml('keys')], ['pad', 'GAMEPAD', `<div data-padmap>${padMap()}</div>`], ['padkeys', 'CHANGE BUTTONS', remapHtml('pad')], ['touch', 'TOUCH', touchList()]]
  const now = device.current
  return (
    `<div class="bk-ctl"><div class="bk-ctl-tabs">${pages.map(([id, n]) => `<button type="button" class="bk-btn${id === now ? ' on' : ''}" data-ctl="${id}">${n}</button>`).join('')}</div>` +
    pages.map(([id, , html]) => `<div data-page="${id}"${id === now ? '' : ' hidden'}>${html}</div>`).join('') +
    '</div>'
  )
}

type Slider = (parent: HTMLElement, label: string, value: number, on: (v: number) => void) => void

/** Settings rows for pad and touch. Only there when the player uses one. */
type ToggleKey = 'aimHelp' | 'rumble' | 'invertY' | 'autoLock' | 'headHealth' | 'glow' | 'keyCam' | 'fear' | 'foeMark'
function toggleRow(box: HTMLElement, label: string, key: ToggleKey): void {
    el('span', '', label, box)
    const b = el('button', 'bk-btn', '', el('div', 'bk-seg', '', box))
    b.type = 'button'
    const paint = (): void => {
      b.textContent = inputSettings[key] ? 'ON' : 'OFF'
      b.classList.toggle('on', inputSettings[key])
      b.setAttribute('aria-label', `${label} ${b.textContent}`)
    }
    b.onclick = () => {
      saveInput({ [key]: !inputSettings[key] } as Partial<InputSettings>)
      paint()
      sound.uiClick()
    }
    paint()
  }

/** Camera options for every device: auto lock, shake. */
export function cameraRows(box: HTMLElement, slider: Slider): void {
  slider(box, 'Camera shake', inputSettings.shake, v => saveInput({ shake: v }))
  toggleRow(box, 'Auto lock on attack', 'autoLock')
  toggleRow(box, 'Slow motion on knock-outs', 'keyCam')
  toggleRow(box, 'Light at the heart', 'glow')
  toggleRow(box, 'Fear in an island flight', 'fear')
  toggleRow(box, 'Health over fighters', 'headHealth')
  toggleRow(box, 'Enemy pointer at the edge', 'foeMark')
}

export function inputRows(box: HTMLElement, slider: Slider): void {
  const pad = device.current === 'pad' || [...(navigator.getGamepads?.() ?? [])].some(p => p)
  const touch = device.current === 'touch'
  if (!pad && !touch) return
  if (pad) slider(box, 'Stick speed', inputSettings.stick, v => saveInput({ stick: v }))
  if (touch) slider(box, 'Look speed', inputSettings.touch, v => saveInput({ touch: v }))
  const toggle = (label: string, key: ToggleKey): void => toggleRow(box, label, key)
  toggle('Aim help', 'aimHelp')
  toggle('Vibration', 'rumble')
  toggle('Invert up / down', 'invertY')
}
