// Start screen: pick a hero and a mode with the mouse. Shown when the page is
// opened with no address options. It sits over the running game and starts a
// match by loading the page with the chosen options.
import { HERO_DEFS, HERO_IDS } from '../data/heroes'

export function showMenu(host: HTMLElement): void {
  const el = document.createElement('div')
  el.id = 'startmenu'
  el.style.cssText = 'position:fixed;inset:0;background:rgba(10,13,18,.88);color:#e8edf4;font:14px system-ui;z-index:20;overflow:auto;padding:24px 32px;box-sizing:border-box'
  let hero = 'ember'
  const st = 'margin:3px;padding:6px 12px;border:1px solid #3a4352;border-radius:6px;background:#1d2430;color:#e8edf4;font:13px system-ui;cursor:pointer'
  el.innerHTML = '<div style="font:800 28px system-ui">BRAWLKAI 3D <span style="font-size:14px;color:#9aa4b2">test build · Test Arena</span></div><div style="margin:14px 0 4px;font:700 14px system-ui;color:#ffd35a">1. PICK YOUR HERO</div>'
  const grid = document.createElement('div')
  const heroBtns = new Map<string, HTMLButtonElement>()
  for (const id of HERO_IDS) {
    const d = HERO_DEFS[id]!
    const b = document.createElement('button')
    b.style.cssText = st
    b.textContent = `${d.name}  (${d.anime})`
    b.onclick = () => {
      hero = id
      for (const [k, v] of heroBtns) v.style.background = k === id ? '#3b6ea5' : '#1d2430'
    }
    heroBtns.set(id, b)
    grid.appendChild(b)
  }
  heroBtns.get(hero)!.style.background = '#3b6ea5'
  el.appendChild(grid)
  const h2 = document.createElement('div')
  h2.style.cssText = 'margin:18px 0 4px;font:700 14px system-ui;color:#ffd35a'
  h2.textContent = '2. PICK A MODE'
  el.appendChild(h2)
  const go = (q: string): void => {
    location.search = `?hero=${hero}&${q}`
  }
  const modes: [string, string][] = [
    ['TRAINING (dummy, all toggles)', 'mode=train'],
    ['1v1 vs bot', 'mode=1v1'],
    ['2v2 team match', 'mode=2v2'],
    ['3v3 team match', 'mode=3v3'],
    ['FREE FOR ALL 4', 'mode=ffa&n=4'],
    ['FREE FOR ALL 8', 'mode=ffa&n=8'],
  ]
  for (const [label, q] of modes) {
    const b = document.createElement('button')
    b.style.cssText = st + ';font-weight:700;padding:10px 16px'
    b.textContent = label
    b.onclick = () => go(q)
    el.appendChild(b)
  }
  const keys = document.createElement('div')
  keys.style.cssText = 'margin-top:22px;color:#9aa4b2;line-height:1.6'
  keys.innerHTML = 'Keys: WASD move · Space jump · Shift move (each hero has its own) · LMB light · RMB heavy (hold) · X guard · <b>E / F</b> moves · <b>R</b> super (needs a form: grab a power orb) · <b>V</b> chord special · Q air dash · C slide · Esc frees the mouse<br>Gamepad and touch controls come later. Click the game, then play.'
  el.appendChild(keys)
  const close = document.createElement('button')
  close.style.cssText = st
  close.textContent = 'close (keep the default match)'
  close.onclick = () => el.remove()
  el.appendChild(close)
  host.appendChild(el)
}
