// Full-screen layers over play: the start gate and "3 2 1 FIGHT", pause,
// victory, plus the controls list and settings shared with the menu.
import { el, injectTheme } from './theme'
import { title } from './glyphs'
import { portrait } from './portraits'
import { nameOf } from '../../input/binds'
import { heroDef } from '../../data/heroes'
import { sound } from '../../audio/sound'
import { CHOICES, nameOfTrack } from '../../audio/tracks'
import { QUALITY_KEY, remember, type Tier } from '../quality'
import { ANNOUNCER, rememberVoice, storedVoice } from '../master'
import { firstPerson, rememberFirstPerson, rememberPowerCam, rememberWallCam, storedPowerCam, storedWallCam } from '../wallcam'
import { cameraRows, controlsTabs, inputRows } from './controls'
import { prompt } from './prompts'

const CSS = `
.bk-screen{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:12;pointer-events:auto}
.bk-screen[hidden]{display:none}
.bk-dim{background:radial-gradient(ellipse at center,rgba(20,12,30,.55),rgba(12,7,20,.86))}
.bk-sheet{display:flex;flex-direction:column;align-items:center;gap:14px;background:var(--panel) 0 0/100% 100% no-repeat;padding:34px 46px 30px;animation:bk-in .25s ease-out both;scale:var(--fit,1)}
.bk-set{display:grid;grid-template-columns:auto auto 42px;gap:8px 12px;align-items:center;font-size:14px;font-weight:700}
.bk-seg{display:flex;gap:4px;grid-column:2/4}
.bk-seg .bk-btn{padding:5px 10px;font-size:12px}
.bk-row{display:flex;gap:12px;align-items:center}
.bk-table{border-collapse:separate;border-spacing:0 5px;font-size:17px;font-weight:700;min-width:520px}
.bk-table th{font-size:11px;letter-spacing:.2em;color:var(--gold-l);text-align:right;padding:0 14px}
.bk-table td{background:rgba(255,240,210,.07);padding:4px 14px;text-align:right;white-space:nowrap}
.bk-table tr.me td{background:linear-gradient(rgba(233,184,92,.3),rgba(233,184,92,.18))}
.bk-table td:first-child{text-align:left;display:flex;gap:10px;align-items:center;border-left:4px solid var(--team,#e9b85c)}
.bk-count{animation:bk-pop .55s cubic-bezier(.2,1.6,.4,1) both;filter:drop-shadow(0 6px 14px rgba(0,0,0,.55))}
@keyframes bk-pop{from{opacity:0;transform:scale(2.4) rotate(-6deg)}to{opacity:1;transform:none}}
.bk-go{animation:bk-go .9s ease-in both}
@keyframes bk-go{0%{opacity:0;transform:scale(.4)}20%{opacity:1;transform:scale(1.08)}75%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.4)}}
.bk-pulse{animation:bk-pulse 1.3s ease-in-out infinite alternate}
@keyframes bk-pulse{from{opacity:.65}to{opacity:1}}
`
let styled = false
function css(): void {
  injectTheme()
  if (styled) return
  styled = true
  el('style', '', CSS, document.head)
}

export function controlsHtml(): string {
  return controlsTabs()
}

function slider(parent: HTMLElement, label: string, value: number, on: (v: number) => void): void {
  el('span', '', label, parent)
  const i = el('input', '', '', parent)
  i.type = 'range'
  i.min = '0'
  i.max = '100'
  i.value = String(Math.round(value * 100))
  i.setAttribute('aria-label', label)
  const out = el('span', '', i.value + '%', parent)
  i.oninput = () => {
    out.textContent = i.value + '%'
    on(Number(i.value) / 100)
  }
  i.onchange = () => sound.uiClick()
}

export function storedQuality(): Tier | 'auto' {
  try {
    const v = localStorage.getItem(QUALITY_KEY)
    return v === 'high' || v === 'medium' || v === 'low' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

/** Which song plays: one step back, one step on. It starts at once. */
function songRow(box: HTMLElement): void {
  el('span', '', 'Song', box)
  const row = el('div', 'bk-seg', '', box)
  const step = (d: number): void => {
    const i = CHOICES.indexOf(sound.settings.track)
    sound.setTrack(CHOICES[(i + d + CHOICES.length) % CHOICES.length]!)
    sound.uiClick()
    paint()
  }
  const back = el('button', 'bk-btn', '\u2039', row), name = el('button', 'bk-btn on', '', row), on = el('button', 'bk-btn', '\u203a', row)
  back.setAttribute('aria-label', 'Song before')
  on.setAttribute('aria-label', 'Next song')
  name.style.minWidth = '11.5em'
  name.dataset['song'] = ''
  const paint = (): void => void (name.textContent = nameOfTrack(sound.settings.track).toUpperCase())
  back.onclick = () => step(-1)
  on.onclick = name.onclick = () => step(1)
  paint()
}

/** Volume, music, mute and quality. Quality applies from the next match or reload. */
export function settingsBlock(): HTMLDivElement {
  css()
  const box = el('div', 'bk-set')
  slider(box, 'Volume', sound.settings.volume, v => sound.setVolume(v))
  slider(box, 'Music', sound.settings.music, v => sound.setMusic(v))
  songRow(box)
  el('span', '', 'Sound', box)
  const mute = el('div', 'bk-seg', '', box)
  const mb = el('button', 'bk-btn', '', mute)
  const paint = (): void => {
    mb.textContent = `${sound.settings.muted ? 'MUTED' : 'ON'} (${nameOf('M')})`
    mb.classList.toggle('on', !sound.settings.muted)
  }
  mb.onclick = () => {
    sound.setMuted(!sound.settings.muted)
    sound.uiClick()
  }
  window.addEventListener('bk:mute', paint)
  paint()
  el('span', '', 'Quality', box)
  const seg = el('div', 'bk-seg', '', box)
  const btns = (['auto', 'high', 'medium', 'low'] as const).map(q => {
    const b = el('button', 'bk-btn' + (storedQuality() === q ? ' on' : ''), q.toUpperCase(), seg)
    b.onclick = () => {
      if (q === 'auto') {
        try {
          localStorage.removeItem(QUALITY_KEY)
        } catch {
          /* private mode */
        }
      } else remember(q)
      for (const o of btns) o.classList.toggle('on', o === b)
      sound.uiClick()
    }
    return b
  })
  el('span', '', `View (key ${nameOf('G')})`, box)
  const vs = el('div', 'bk-seg', '', box)
  const vb = ([false, true] as const).map(on => {
    const b = el('button', 'bk-btn' + (firstPerson() === on ? ' on' : ''), on ? 'FIRST PERSON' : 'BEHIND', vs)
    b.title = on ? 'You see the fight through the eyes of your hero' : 'The camera is behind your hero'
    b.onclick = () => {
      rememberFirstPerson(on)
      for (const o of vb) o.classList.toggle('on', o === b)
      sound.uiClick()
    }
    return b
  })
  el('span', '', 'Wall run camera', box)
  const ws = el('div', 'bk-seg', '', box)
  const wb = (['steady', 'roll'] as const).map(q => {
    const b = el('button', 'bk-btn' + (storedWallCam() === q ? ' on' : ''), q.toUpperCase(), ws)
    b.onclick = () => {
      rememberWallCam(q)
      for (const o of wb) o.classList.toggle('on', o === b)
      sound.uiClick()
    }
    return b
  })
  el('span', '', 'Transform camera', box)
  const ps = el('div', 'bk-seg', '', box)
  const pb = ([true, false] as const).map(on => {
    const b = el('button', 'bk-btn' + (storedPowerCam() === on ? ' on' : ''), on ? 'ON' : 'OFF', ps)
    b.title = on ? 'The camera swings to the front of your hero' : 'The camera stays behind your hero'
    b.onclick = () => {
      rememberPowerCam(on)
      for (const o of pb) o.classList.toggle('on', o === b)
      sound.uiClick()
    }
    return b
  })
  if (ANNOUNCER) el('span', '', 'Game master voice', box)
  const gs = el('div', 'bk-seg', '', ANNOUNCER ? box : undefined)
  const gb = ([true, false] as const).map(on => {
    const b = el('button', 'bk-btn' + (storedVoice() === on ? ' on' : ''), on ? 'ON' : 'OFF', gs)
    b.title = on ? 'A voice says what happens in the fight' : 'You only read it'
    b.onclick = () => {
      rememberVoice(on)
      for (const o of gb) o.classList.toggle('on', o === b)
      sound.uiClick()
    }
    return b
  })
  cameraRows(box, slider)
  inputRows(box, slider)
  return box
}

export const goMenu = (): void => {
  location.href = location.pathname
}

function screen(host: HTMLElement, id: string, dim = true): HTMLDivElement {
  css()
  const d = el('div', `bk bk-screen${dim ? ' bk-dim' : ''}`, '', host)
  d.id = id
  d.hidden = true
  // Space presses a focused button here; the game's key handler must not eat it
  d.addEventListener('keydown', e => e.code === 'Space' && e.stopPropagation())
  return d
}

function fit(sheet: HTMLElement): void {
  sheet.style.setProperty('--fit', '1')
  const s = Math.min(window.innerWidth / (sheet.offsetWidth + 24), window.innerHeight / (sheet.offsetHeight + 24))
  sheet.style.setProperty('--fit', String(Math.min(2, Math.max(0.5, document.body.classList.contains('bk-phone') ? Math.min(1.3, s) : Math.min(s, window.innerHeight / 760)))))
}

export class PauseScreen {
  /** a match with friends: it does not stop, and the way out goes to the room */
  net: { back(): void; leave(): void; hosts: boolean } | null = null
  readonly root: HTMLDivElement
  openedAt = 0
  onResume: () => void = () => {}

  constructor(host: HTMLElement) {
    this.root = screen(host, 'bk-pause')
  }

  get open(): boolean {
    return !this.root.hidden
  }

  show(): void {
    if (this.open) return
    this.openedAt = performance.now()
    this.root.innerHTML = ''
    const s = el('div', 'bk-sheet', title(this.net ? 'MENU' : 'PAUSED', 46), this.root)
    const resume = el('button', 'bk-btn bk-cta', title('RESUME', 20, { fill: 'url(#bk-pale)' }), s)
    resume.setAttribute('aria-label', 'Click to resume')
    resume.onclick = () => this.onResume()
    el('div', 'bk-pulse', prompt('resume'), s).style.cssText = 'font-size:13px;letter-spacing:.2em;margin-top:-8px'
    const row = el('div', 'bk-row', '', s)
    row.style.cssText = 'align-items:flex-start;gap:34px'
    const a = el('div', '', '<div class="bk-h" style="margin-bottom:10px">Controls</div>' + controlsHtml(), row)
    a.style.width = '590px'
    const b = el('div', '', '<div class="bk-h" style="margin-bottom:10px">Settings</div>', row)
    b.appendChild(settingsBlock())
    const ways = el('div', 'bk-row', '', s)
    if (this.net) {
      el('div', '', 'The match goes on while this menu is open.', s).style.cssText = 'font-size:13px;color:#d9cbe8;order:-1'
      el('button', 'bk-btn', this.net.hosts ? 'END THE MATCH FOR ALL' : 'BACK TO THE ROOM', ways).onclick = () => this.net!.back()
    }
    el('button', 'bk-btn', this.net ? 'LEAVE THE ROOM' : 'BACK TO MENU', ways).onclick = this.net ? () => this.net!.leave() : goMenu
    this.root.hidden = false
    fit(s)
    resume.focus()
  }

  hide(): void {
    this.root.hidden = true
  }
}

export type ResultRow = { hero: string; team: number; kills: number; deaths: number; damage: number; me: boolean; /** a player in a match with friends */ name?: string; /** seconds on the hill */ points?: number }

export class VictoryScreen {
  net: { back(): void; leave(): void } | null = null
  readonly root: HTMLDivElement

  constructor(host: HTMLElement) {
    this.root = screen(host, 'bk-victory')
  }

  get open(): boolean {
    return !this.root.hidden
  }

  /** id of the replay of this match, when there is one */
  replay: () => string | undefined = () => undefined

  show(won: boolean, rows: ResultRow[], teamColor: (team: number) => string, head?: { text: string; sub: string }): void {
    this.root.innerHTML = ''
    const s = el('div', 'bk-sheet', title(head?.text ?? (won ? 'VICTORY' : 'DEFEAT'), 84, won || head ? {} : { fill: '#c9b8d8' }) + (head ? `<div style="font-size:17px;font-weight:800;letter-spacing:.14em;margin-top:-6px">${head.sub.toUpperCase()}</div>` : ''), this.root)
    const hill = rows.some(r => r.points !== undefined)
    const sorted = [...rows].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || b.kills - a.kills || a.deaths - b.deaths)
    el(
      'table',
      'bk-table',
      `<tr><th></th>${hill ? '<th>HILL</th>' : ''}<th>KOs</th><th>FALLS</th><th>DAMAGE</th></tr>` +
        sorted
          .map((r, i) => `<tr class="${r.me ? 'me' : ''}" style="animation:bk-in .3s ${0.15 + i * 0.07}s both"><td style="--team:${teamColor(r.team)}">${portrait(r.hero, 38, teamColor(r.team))}<span>${r.name || heroDef(r.hero).name}${r.me ? ' <small style="color:#ffd879">YOU</small>' : ''}</span></td><td>${r.kills}</td><td>${r.deaths}</td><td>${Math.round(r.damage)}</td></tr>`)
          .join(''),
      s,
    )
    const row = el('div', 'bk-row', '', s)
    const again = el('button', 'bk-btn bk-cta', title(this.net ? 'BACK TO THE ROOM' : 'REMATCH', 20, { fill: 'url(#bk-pale)' }), row)
    again.id = 'bk-rematch'
    again.setAttribute('aria-label', this.net ? 'BACK TO THE ROOM' : 'REMATCH')
    again.onclick = () => (this.net ? this.net.back() : location.reload())
    const id = this.replay()
    if (id) {
      const film = el('button', 'bk-btn', 'CINEMATIC REPLAY', row)
      film.style.cssText = 'padding:12px 28px;font-size:18px'
      film.title = 'Watch this fight as a film, and save it as a video'
      film.onclick = () => (location.search = `mode=replay&id=${id}`)
    }
    const menu = el('button', 'bk-btn', 'MENU', row)
    menu.style.cssText = 'padding:12px 28px;font-size:18px'
    menu.onclick = this.net ? () => this.net!.leave() : goMenu
    this.root.hidden = false
    fit(s)
    again.focus()
  }
}

/** "Click to fight", then 3 2 1 FIGHT. `active` stays true until FIGHT. */
export class Intro {
  readonly root: HTMLDivElement
  active = false
  private timers: number[] = []
  /** what comes between the click and the count */
  before: (then: () => void) => void = then => then()
  shows = false

  constructor(host: HTMLElement) {
    this.root = screen(host, 'bk-intro', false)
  }

  gate(subtitle: string, onClick: () => void): void {
    this.active = true
    this.root.hidden = false
    this.root.style.cursor = 'pointer'
    this.root.innerHTML =
      `<div style="display:flex;flex-direction:column;align-items:center;gap:16px;background:var(--panel-soft) 0 0/100% 100% no-repeat;padding:26px 70px">${title('READY?', 58)}` +
      `<div style="font-size:16px;font-weight:700;letter-spacing:.18em">${subtitle}</div><div class="bk-pulse" style="font-size:14px;letter-spacing:.3em;color:#ffe3a3">${prompt('fight')}</div></div>`
    this.root.onclick = () => {
      this.root.onclick = null
      this.root.style.cursor = ''
      this.root.style.pointerEvents = 'none'
      onClick()
      // the fighters show themselves first (render/entrance.ts), then the count
      this.before(() => {
        this.root.hidden = false
        this.count()
      })
      if (this.shows) this.root.hidden = true
    }
  }

  /** what the screen says while the others are not there yet */
  wait(text: string): void {
    this.root.hidden = false
    this.root.innerHTML = `<div class="bk-pulse" style="font-size:20px;font-weight:800;letter-spacing:.2em;background:var(--panel-soft) 0 0/100% 100% no-repeat;padding:20px 60px">${text}</div>`
  }

  start(): void {
    this.root.onclick = null
    this.root.style.pointerEvents = 'none'
    this.root.hidden = false
    this.count()
  }

  private count(): void {
    const say = (text: string, h: number, cls: string): void => {
      this.root.innerHTML = `<div class="${cls}">${title(text, h)}</div>`
    }
    const at = (ms: number, f: () => void): void => void this.timers.push(window.setTimeout(f, ms))
    ;['3', '2', '1'].forEach((n, i) =>
      at(i * 680, () => {
        say(n, 120, 'bk-count')
        sound.say(`n${n}`, 10 + i)
        sound.drum(0.7)
      }),
    )
    at(2040, () => {
      say('FIGHT!', 130, 'bk-go')
      sound.drum(1)
      sound.say('fight', 14, 1)
      this.active = false
    })
    at(2940, () => (this.root.hidden = true))
  }
}
