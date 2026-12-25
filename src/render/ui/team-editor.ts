// WATCH: who fights whom. Up to four teams, any fighters in them, also the same one more than once. All with the mouse:
// click a team, click a fighter to put him in, click a fighter in a team to take him out.
import { sound } from '../../audio/sound'
import { HERO_DEFS, PLAYABLE } from '../../data/heroes'
import { MOST_FIGHTERS, MOST_IN_TEAM, MOST_TEAMS, TEAMS, type Roster } from '../../data/teams'
import { title } from './glyphs'
import { portrait } from './portraits'
import { el } from './theme'

const CSS = `
.bk-te{display:flex;flex-direction:column;gap:14px;align-items:center;width:760px}
.bk-te .sizes,.bk-te .pool,.bk-te .kos{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;font:800 12px system-ui;letter-spacing:.2em;color:var(--gold-l)}
.bk-te .bk-btn{font-size:12px;letter-spacing:.08em;padding:8px 14px}
.bk-te .teams{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;width:100%}
.bk-te .t{min-height:206px;padding:10px 8px;background:rgba(13,9,18,.62);box-shadow:inset 0 0 0 1.5px rgba(233,184,92,.25);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:7px;border:0;color:inherit;font:inherit}
.bk-te .t.on{box-shadow:inset 0 0 0 3px var(--t)}.bk-te .t.none{opacity:.45}
.bk-te .t>b{font:800 12px system-ui;letter-spacing:.18em;color:var(--t)}
.bk-te .in{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.bk-te .f{position:relative;border:0;padding:3px;cursor:pointer;background:rgba(255,240,210,.07);color:#fff;font:700 10px system-ui;letter-spacing:.06em;display:flex;flex-direction:column;align-items:center;gap:2px;width:76px}
.bk-te .f:hover{background:rgba(255,120,90,.28)}.bk-te .f:hover:after{content:'✕';position:absolute;right:5px;top:3px;font-size:13px;color:#ffb09a}
.bk-te .add{opacity:.6;font:700 11px system-ui;letter-spacing:.06em;text-align:center;padding:6px}
.bk-te .pool .p{border:0;cursor:pointer;color:#fff;font:800 11px system-ui;letter-spacing:.1em;background:var(--panel) 0 0/100% 100% no-repeat;padding:8px 16px 6px;display:flex;flex-direction:column;align-items:center;gap:3px}
.bk-te .pool .p:hover{filter:brightness(1.3)}.bk-te .pool .p:disabled{opacity:.4;cursor:default}
`
let styled = false
const SIZES: [string, number[]][] = [['1 v 1', [1, 1]], ['2 v 2', [2, 2]], ['3 v 3', [3, 3]], ['4 v 4', [4, 4]], ['1 v 3', [1, 3]], ['2 v 2 v 2', [2, 2, 2]], ['4 TEAMS OF 2', [2, 2, 2, 2]], ['ALL AGAINST ALL', [1, 1, 1, 1]]]

export function teamEditor(from: Roster, ko: number, done: (r: Roster, ko: number) => void): HTMLElement {
  if (!styled) {
    styled = true
    el('style', '', CSS, document.head)
  }
  const teams: string[][] = Array.from({ length: MOST_TEAMS }, (_, i) => [...(from[i] ?? [])])
  let at = 0
  const root = el('div', 'bk-te')
  const btn = (cls: string, html: string, host: HTMLElement, on: () => void): HTMLButtonElement => {
    const b = el('button', cls, html, host)
    b.type = 'button'
    b.onclick = e => {
      e.stopPropagation()
      sound.uiClick()
      on()
      paint()
    }
    return b
  }
  const count = (): number => teams.reduce((a, t) => a + t.length, 0)
  const any = (): string => PLAYABLE[Math.floor(Math.random() * PLAYABLE.length)]!
  const paint = (): void => {
    root.innerHTML = ''
    const sizes = el('div', 'sizes', '', root)
    for (const [name, n] of SIZES) btn('bk-btn', name, sizes, () => {
      // keep who is there, fill up with the others in turn
      teams.forEach((t, i) => {
        t.length = Math.min(t.length, n[i] ?? 0)
        while (t.length < (n[i] ?? 0)) t.push(PLAYABLE[(i + t.length * 2) % PLAYABLE.length]!)
      })
      at = 0
    })
    btn('bk-btn', 'RANDOM FIGHTERS', sizes, () => teams.forEach(t => t.forEach((_, i) => (t[i] = any()))))
    const row = el('div', 'teams', '', root)
    teams.forEach((t, i) => {
      const T = TEAMS[i]!, box = el('div', `t${i === at ? ' on' : ''}${t.length ? '' : ' none'}`, `<b>${T.name}</b>`, row)
      box.style.setProperty('--t', T.color)
      box.onclick = () => {
        at = i
        sound.uiClick()
        paint()
      }
      const list = el('div', 'in', '', box)
      t.forEach((h, k) => {
        const b = btn('f', `${portrait(h, 48)}${HERO_DEFS[h]!.name}`, list, () => t.splice(k, 1))
        b.title = 'Take out'
      })
      if (t.length === 0) el('div', 'add', 'Click here, then click a fighter below', box)
    })
    const pool = el('div', 'pool', '', root)
    for (const h of PLAYABLE) {
      const b = btn('p', `${portrait(h, 46)}${HERO_DEFS[h]!.name}`, pool, () => teams[at]!.push(h))
      b.disabled = teams[at]!.length >= MOST_IN_TEAM || count() >= MOST_FIGHTERS
      b.title = `Put ${HERO_DEFS[h]!.name} into the ${TEAMS[at]!.name}`
    }
    const kos = el('div', 'kos', 'KNOCK-OUTS TO WIN', root)
    for (const n of [3, 5, 10]) btn('bk-btn' + (n === ko ? ' on' : ''), String(n), kos, () => (ko = n))
    const full = teams.filter(t => t.length > 0)
    const go = btn('bk-btn bk-cta', title(full.length < 2 ? 'TWO TEAMS NEEDED' : 'WATCH', 24, { fill: 'url(#bk-pale)' }), root, () => full.length >= 2 && done(full, ko))
    go.style.padding = '12px 60px'
    go.disabled = full.length < 2
  }
  paint()
  return root
}
