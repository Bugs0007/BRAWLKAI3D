import { heroHp } from '../sim/combat/tuning'
// Training mode panel (?mode=train): hero select, dummy options, toggles, and
// the move list with cooldowns and last damage. Every control works with the
// mouse (press Esc to free the pointer, click, then click the game).
// Dev tool: it edits sim state between ticks like the move lab does.
import { HERO_DEFS, HERO_IDS, heroDef, PLAYABLE } from '../data/heroes'
import { shiftName } from './hud'
import { el as make, injectTheme } from './ui/theme'
import { kbd, keyText } from './ui/prompts'
import { title } from './ui/glyphs'
import { elementOf } from '../sim/movement/tuning'
import { abilityOf, cdLeft, initAbilities, SLOTS } from '../sim/abilities/engine'
import { formLevel, setForm } from '../sim/abilities/forms'
import { ACT } from '../sim/fighter'
import { BTN, NO_INPUT, quantPitch, quantYaw, type Intent } from '../sim/input'
import type { SimEvent } from '../sim/events'
import { atan2 } from '../sim/dmath'
import { combat as C } from '../sim/combat/tuning'
import { resetYard, type World } from '../sim/world'
import { launchFighter } from '../sim/physics/launch'
import { frameData, listMoves } from '../data/heroes/moves'
import { currentMove } from '../sim/combat/moves'

const CHOICE = new URLSearchParams(location.search).has('allheroes') ? HERO_IDS : PLAYABLE

export type DummyMode = 'stand' | 'guard' | 'bot'
const KEYS = ['E', 'F', 'R', 'V', '1', '2', '3', '4'] // by ability slot
const LIST = [4, 5, 0, 1, 6, 7, 2, 3] // order in the move table
const WIDTH = 312

const CSS = `
#trainpanel{position:fixed;right:0;top:0;bottom:0;width:${WIDTH}px;z-index:5;display:flex;flex-direction:column;font-size:12px;background:linear-gradient(90deg,rgba(21,14,30,.9),rgba(21,14,30,.96));border-left:2px solid rgba(233,184,92,.6)}
#trainpanel.closed{bottom:auto;top:10px;right:10px;width:auto;background:var(--panel) 0 0/100% 100% no-repeat;border:0}
#trainpanel.closed .body{display:none}
#trainpanel .tab{display:flex;align-items:center;gap:10px;cursor:pointer;background:none;border:0;color:inherit;font:inherit;font-weight:800;padding:8px 14px;text-align:left}
#trainpanel .tab kbd{margin-left:auto}
#trainpanel .body{overflow:auto;padding:0 12px 16px;scrollbar-width:thin;scrollbar-color:#8c5a22 transparent}
#trainpanel .help{color:#c3b6d6;line-height:1.35}
#trainpanel .bk-h{font-size:11px;margin:12px 0 5px}
#trainpanel .bk-btn{font-size:11px;padding:4px 9px;margin:2px 1px;letter-spacing:.03em}
#trainpanel .rows b{color:var(--gold-l)}
`

export class TrainPanel {
  readonly el = document.createElement('div')
  dummy: DummyMode = 'stand'
  hitboxes = false
  slowmo = false
  lockForm = -1
  private dmg: Record<string, number> = {}
  private cur = ''
  private curT = 0
  private prevHp = 0
  private rows!: HTMLDivElement
  private ftHero = ''
  private ftHtml = ''
  launchSpeed = 18
  private speedEl!: HTMLInputElement
  private speedLabel!: HTMLSpanElement
  private impactEl!: HTMLDivElement
  private statusEl!: HTMLDivElement
  private btn = new Map<string, HTMLButtonElement>()
  onHitboxes: (on: boolean) => void = () => {}
  private open = false
  private tab!: HTMLButtonElement
  private body!: HTMLDivElement
  private lastRows = ''

  constructor(host: HTMLElement, private w: World) {
    injectTheme()
    make('style', '', CSS, document.head)
    this.el.id = 'trainpanel'
    this.el.className = 'bk'
    host.appendChild(this.el)
    this.prevHp = this.dummyHp()
    this.build()
    this.setOpen(false)
    window.addEventListener('keydown', e => {
      if (e.code !== 'Tab' || e.repeat) return
      e.preventDefault()
      this.setOpen(!this.open)
    })
  }

  /** The panel starts as a small tab so the game is visible. Tab or a click opens it. */
  setOpen(on: boolean): void {
    this.open = on
    this.el.classList.toggle('closed', !on)
    this.tab.innerHTML = title('TRAINING', 15, { shadow: false }) + kbd('TAB')
    this.tab.setAttribute('aria-label', 'TRAINING')
    this.tab.setAttribute('aria-expanded', String(on))
    const width = on ? WIDTH : 0
    this.el.dataset.width = String(width)
    window.dispatchEvent(new CustomEvent('bk:panel', { detail: width }))
    if (on) {
      this.lastRows = ''
      this.update()
    }
  }

  private dummyHp(): number {
    const d = this.w.fighters[1]
    return d ? d.hp : 0
  }

  private button(label: string, on: () => void, id?: string): HTMLButtonElement {
    const b = document.createElement('button')
    b.textContent = label
    b.className = 'bk-btn'
    b.onclick = e => {
      e.stopPropagation()
      on()
      this.refresh()
    }
    if (id) this.btn.set(id, b)
    return b
  }

  private head(t: string): HTMLDivElement {
    const h = document.createElement('div')
    h.textContent = t
    h.className = 'bk-h'
    return h
  }

  private build(): void {
    this.tab = make('button', 'tab', '', this.el)
    this.tab.type = 'button'
    this.tab.onclick = e => {
      e.stopPropagation()
      this.setOpen(!this.open)
    }
    const e = (this.body = make('div', 'body', '<div class="help">Esc frees the mouse. Click a button. Click the game to play. B = reset. Tab opens and closes this panel.</div>', this.el))
    e.appendChild(this.head('YOUR HERO'))
    const me = document.createElement('div')
    for (const id of CHOICE) me.appendChild(this.button(HERO_DEFS[id]!.name, () => this.setHero(0, id), 'me:' + id))
    e.appendChild(me)
    e.appendChild(this.head('DUMMY HERO'))
    const du = document.createElement('div')
    for (const id of CHOICE) du.appendChild(this.button(HERO_DEFS[id]!.name, () => this.setHero(1, id), 'du:' + id))
    e.appendChild(du)
    e.appendChild(this.head('DUMMY DOES'))
    for (const m of ['stand', 'guard', 'bot'] as DummyMode[]) e.appendChild(this.button(m === 'stand' ? 'STAND STILL' : m === 'guard' ? 'GUARD' : 'ACT AS BOT', () => (this.dummy = m), 'dm:' + m))
    e.appendChild(this.head('OPTIONS'))
    e.appendChild(this.button('RESET (B)', () => this.reset()))
    e.appendChild(this.button('ORBS: finite', () => (this.w.infOrbs = !this.w.infOrbs), 'orbs'))
    e.appendChild(this.button('COOLDOWNS: normal', () => (this.w.free = !this.w.free), 'free'))
    e.appendChild(this.button('HITBOXES: off', () => this.setHit(!this.hitboxes), 'hit'))
    e.appendChild(this.button('SLOW MOTION: off', () => (this.slowmo = !this.slowmo), 'slow'))
    e.appendChild(this.head('DESTRUCTION YARD'))
    e.appendChild(this.button('GO TO YARD', () => this.goYard()))
    e.appendChild(this.button('RESET YARD', () => resetYard(this.w)))
    const sl = document.createElement('div')
    sl.style.cssText = 'margin:4px 0'
    this.speedEl = document.createElement('input')
    this.speedEl.type = 'range'
    this.speedEl.min = '8'
    this.speedEl.max = '40'
    this.speedEl.value = String(this.launchSpeed)
    this.speedEl.style.cssText = 'width:150px;vertical-align:middle'
    this.speedLabel = document.createElement('span')
    this.speedEl.oninput = () => {
      this.launchSpeed = Number(this.speedEl.value)
      this.speedLabel.textContent = ` ${this.launchSpeed} m/s`
    }
    this.speedLabel.textContent = ` ${this.launchSpeed} m/s`
    sl.append('launch speed', this.speedEl, this.speedLabel)
    e.appendChild(sl)
    e.appendChild(this.button('LAUNCH DUMMY AWAY FROM ME', () => this.launch(1)))
    e.appendChild(this.button('LAUNCH ME FORWARD', () => this.launch(0)))
    this.impactEl = document.createElement('div')
    this.impactEl.style.cssText = 'margin-top:4px;color:#9ad1ff;font:11px ui-monospace,monospace'
    e.appendChild(this.impactEl)
    e.appendChild(this.head('FORM LEVEL (you)'))
    for (let l = -1; l <= 4; l++) e.appendChild(this.button(l < 0 ? 'ORBS' : 'LOCK ' + l, () => this.lock(l), 'form:' + l))
    e.appendChild(this.button('FILL POWER (then T)', () => { const p = this.w.fighters[0]; if (p) p.power = 100 }))
    e.appendChild(this.head('MOVES (button, cooldown, last damage)'))
    this.rows = document.createElement('div')
    this.rows.className = 'rows'
    e.appendChild(this.rows)
    this.statusEl = document.createElement('div')
    this.statusEl.style.cssText = 'margin-top:8px;color:#9aa4b2'
    e.appendChild(this.statusEl)
    this.refresh()
  }

  /** Put the player in front of the yard, the dummy next to them. */
  private goYard(): void {
    const me = this.w.fighters[0]
    const d = this.w.fighters[1]
    if (!me) return
    me.pos = { x: -30, y: 0.3, z: -3 }
    me.vel = { x: 0, y: 0, z: 0 }
    me.facing = 0.51
    if (d) {
      d.pos = { x: -33, y: 0.3, z: -4 }
      d.vel = { x: 0, y: 0, z: 0 }
    }
  }

  /** Launch the dummy (who = 1, away from you) or yourself (who = 0, along your facing). */
  private launch(who: number): void {
    const me = this.w.fighters[0]
    const t = this.w.fighters[who]
    if (!me || !t) return
    let dx = -Math.sin(me.facing)
    let dz = -Math.cos(me.facing)
    if (who === 1) {
      dx = t.pos.x - me.pos.x
      dz = t.pos.z - me.pos.z
      const l = Math.hypot(dx, dz) || 1
      dx /= l
      dz /= l
    }
    launchFighter(t, dx, dz, this.launchSpeed, 2)
  }

  private setHit(on: boolean): void {
    this.hitboxes = on
    this.onHitboxes(on)
  }

  setHero(i: number, id: string): void {
    const f = this.w.fighters[i]
    if (!f) return
    const d = heroDef(id)
    f.hero = id
    f.element = elementOf(id)
    f.shiftKind = d.shift.kind
    f.maxHp = heroHp(id)
    f.hp = f.maxHp
    f.formHp = 0
    f.poise = d.stats.poise
    f.fly = 0
    f.giant = 1
    f.bT = 0
    f.burnT = 0
    f.cast = 0
    f.dfT = 0
    f.dfKind = 0
    f.pyT = 0
    if (f.act === ACT.CAST || f.act === ACT.STAGGER) f.act = ACT.NONE
    initAbilities(f)
    if (i === 0) for (const k of Object.keys(this.dmg)) delete this.dmg[k]
  }

  private lock(l: number): void {
    this.lockForm = l
  }

  reset(): void {
    const w = this.w
    w.fighters.forEach((f, i) => {
      const s = w.level.spawns[i === 0 ? 0 : 4] ?? w.level.spawns[0]!
      f.pos = { x: s.x, y: s.y + 0.3, z: s.z + (i === 1 ? 6 : 0) }
      if (i === 1) f.pos = { x: s.x, y: s.y + 0.3, z: w.level.spawns[0]!.z - 8 }
      f.vel = { x: 0, y: 0, z: 0 }
      f.state = 'air'
      setForm(f, 0)
      f.hp = f.maxHp
      f.act = ACT.NONE
      f.stagger = 0
      f.kbT = 0
      f.cast = 0
      f.burnT = 0
      f.slowT = 0
      f.fly = 0
      f.giant = 1
      f.bT = 0
      f.guardHp = C.guard.max
      f.poise = heroDef(f.hero).stats.poise
      f.invuln = 0
      initAbilities(f)
      f.dfT = 0
      f.dfKind = 0
      f.pyT = 0
      for (let s2 = 0; s2 < SLOTS; s2++) {
        f.cd[s2] = 0
        f.chT[s2] = 0
        const ab = abilityOf(f, s2)
        f.ch[s2] = ab ? (ab.charges ?? 1) : 0
      }
    })
    w.projs.length = 0
    w.shots.length = 0
    w.zones.length = 0
    w.dragons.length = 0
    for (const k of Object.keys(this.dmg)) delete this.dmg[k]
    this.prevHp = this.dummyHp()
  }

  /** Intent for the dummy (fighter 1). Bots drive themselves in the sim. */
  dummyIntent(): Intent {
    const me = this.w.fighters[0]
    const d = this.w.fighters[1]
    if (!me || !d) return NO_INPUT
    d.bot = this.dummy === 'bot' ? 70 : 0
    const dx = me.pos.x - d.pos.x
    const dz = me.pos.z - d.pos.z
    const yaw = quantYaw(atan2(-dx, -dz))
    const pitch = quantPitch(0)
    return { ...NO_INPUT, yaw, pitch, buttons: this.dummy === 'guard' ? BTN.GUARD : 0 }
  }

  /** After each sim tick: apply form lock, keep the dummy alive, attribute damage. */
  tick(events: readonly SimEvent[]): void {
    const w = this.w
    const me = w.fighters[0]
    const d = w.fighters[1]
    if (!me || !d) return
    for (const e of events) {
      if (e.f !== 0) continue
      if (e.kind === 'cast') this.start(KEYS[e.a] ?? '?')
      else if (e.kind === 'swing') this.start('LIGHT')
      else if (e.kind === 'shoot') this.start('HEAVY')
    }
    if (this.lockForm >= 0 && formLevel(me) !== this.lockForm) setForm(me, this.lockForm)
    if (w.infOrbs) {
      for (const o of w.orbs) o.on = true
    }
    const hp = this.dummyHp()
    if (hp < this.prevHp && this.cur) this.dmg[this.cur] = (this.dmg[this.cur] ?? 0) + (this.prevHp - hp)
    this.prevHp = hp
    if (d.act === ACT.DEAD) d.respawnT = Math.min(d.respawnT, 30)
    if (this.curT > 0) this.curT -= 1
  }

  private start(k: string): void {
    if (this.curT <= 0 || this.cur !== k) this.dmg[k] = 0
    this.cur = k
    this.curT = 240
  }

  private refresh(): void {
    const me = this.w.fighters[0]
    const d = this.w.fighters[1]
    if (!me || !d) return
    for (const [id, b] of this.btn) {
      const on = id.startsWith('me:') ? me.hero === id.slice(3) : id.startsWith('du:') ? d.hero === id.slice(3) : id.startsWith('dm:') ? this.dummy === id.slice(3) : id.startsWith('form:') ? this.lockForm === Number(id.slice(5)) : false
      b.classList.toggle('on', on)
    }
    this.btn.get('orbs')!.textContent = 'ORBS: ' + (this.w.infOrbs ? 'infinite' : 'finite')
    this.btn.get('free')!.textContent = 'COOLDOWNS: ' + (this.w.free ? 'zero' : 'normal')
    this.btn.get('hit')!.textContent = 'HITBOXES: ' + (this.hitboxes ? 'on' : 'off')
    this.btn.get('slow')!.textContent = 'SLOW MOTION: ' + (this.slowmo ? '0.25x' : 'off')
  }

  /** Per frame: the move table. */
  update(): void {
    const me = this.w.fighters[0]
    if (!me || !this.open) return
    const def = heroDef(me.hero)
    const row = (key: string, name: string, cd: string, dmg: string, note: string): string =>
      `<div style="display:grid;grid-template-columns:20px 1fr 44px 44px;gap:4px;padding:2px 0;border-bottom:1px solid rgba(233,184,92,.18)"><b>${key && keyText(key)}</b><span title="${note.replace(/"/g, "'")}">${name}</span><span>${cd}</span><span style="color:#ffd35a">${dmg}</span></div>`
    let h = row('', '<i>move</i>', '<i>cd</i>', '<i>last</i>', '')
    h += row('LMB', 'Light string', '', fmt(this.dmg['LIGHT']), 'hold it: the whole string')
    h += row('RMB', 'Charged bolt', '', fmt(this.dmg['HEAVY']), 'tap: heavy melee, aim up: launcher, in the air: slam. Hold: charged bolt')
    h += row('SHIFT', shiftName(me.hero), me.shiftCd > 3 ? (me.shiftCd / 60).toFixed(1) + 's' : 'ready', '', def.shift.kind === 'element' ? 'element move' : `hero move (${def.shift.kind})`)
    for (const s of LIST) {
      const ab = abilityOf(me, s)
      if (!ab) continue
      const left = cdLeft(me, s)
      const need = (ab.minForm ?? 0) > formLevel(me) ? ` (form ${ab.minForm})` : ''
      const ch = (ab.charges ?? 1) > 1 ? ` [${me.ch[s]}/${ab.charges}]` : ''
      h += row(KEYS[s]!, ab.name + need + ch, left > 0.05 ? left.toFixed(1) + 's' : 'ready', fmt(this.dmg[KEYS[s]!]), `${ab.note ?? ''} [${ab.status ?? 'approximated'}]`)
    }
    if (def.moves) {
      if (this.ftHero !== me.hero) {
        this.ftHero = me.hero
        const cell = (a: string | number, w = 34): string => `<span style="width:${w}px;display:inline-block;text-align:right">${a}</span>`
        let t = '<div style="margin-top:8px;font-weight:bold;color:#9ad1ff">BASIC MOVES: frame data (60 fps, before attack speed)</div>'
        t += `<div style="font:10px ui-monospace,monospace;color:#9aa4b2">${cell('', 150)}${cell('st')}${cell('act')}${cell('rec')}${cell('dmg')}${cell('kb')}</div>`
        for (const { slot, move } of listMoves(def.moves)) {
          const fd = frameData(move)
          t += `<div style="font:10px ui-monospace,monospace;white-space:nowrap" title="${move.style}, ${fd.total} frames"><span style="display:inline-block;width:150px;overflow:hidden;vertical-align:bottom">${slot} ${move.name}</span>${cell(fd.startup)}${cell(fd.active)}${cell(fd.recovery)}${cell(fd.damage.toFixed(0))}${cell(fd.launch)}</div>`
        }
        this.ftHtml = t
      }
      const cm = currentMove(me)
      h += this.ftHtml + (cm ? `<div style="color:#ffd35a;font:11px ui-monospace,monospace">now: ${cm.name} frame ${me.actT}</div>` : '')
    }
    if (h !== this.lastRows) {
      this.lastRows = h
      this.rows.innerHTML = h
    }
    const li = this.w.phys.last
    const kinds = ['-', 'broke through', 'ground bounce', 'ceiling bonk', 'wall splat']
    this.impactEl.textContent = li.tick < 0 ? 'last impact: none yet' : `last impact (${kinds[li.kind] ?? '-'}): ${(li.energy / 1000).toFixed(1)} kJ, wall took ${(li.absorbed / 1000).toFixed(1)} kJ, hit speed ${li.speed.toFixed(1)} m/s, speed lost ${(li.lost * 100).toFixed(0)}%, damage ${li.damage.toFixed(1)}`
    const hp = this.w.fighters[1]
    this.statusEl.textContent = `${def.name}  form ${formLevel(me)}  |  dummy ${hp ? Math.ceil(hp.hp) : 0} / ${hp?.maxHp ?? 0} HP`
  }
}

const fmt = (n: number | undefined): string => (n === undefined ? '-' : n.toFixed(1))
