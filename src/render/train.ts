// Training mode panel (?mode=train): hero select, dummy options, toggles, and
// the move list with cooldowns and last damage. Every control works with the
// mouse (press Esc to free the pointer, click, then click the game).
// Dev tool: it edits sim state between ticks like the move lab does.
import { HERO_DEFS, HERO_IDS, heroDef } from '../data/heroes'
import { shiftName } from './hud'
import { elementOf } from '../sim/movement/tuning'
import { abilityOf, cdLeft, initAbilities } from '../sim/abilities/engine'
import { layerOf, formLevel } from '../sim/abilities/forms'
import { ACT } from '../sim/fighter'
import { BTN, NO_INPUT, quantPitch, quantYaw, type Intent } from '../sim/input'
import type { SimEvent } from '../sim/events'
import { atan2 } from '../sim/dmath'
import { combat as C } from '../sim/combat/tuning'
import type { World } from '../sim/world'

export type DummyMode = 'stand' | 'guard' | 'bot'
const KEYS = ['E', 'F', 'R', 'V']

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
  private statusEl!: HTMLDivElement
  private btn = new Map<string, HTMLButtonElement>()
  onHitboxes: (on: boolean) => void = () => {}

  constructor(host: HTMLElement, private w: World) {
    this.el.id = 'trainpanel'
    this.el.style.cssText = 'position:fixed;right:0;top:0;bottom:0;width:300px;overflow:auto;background:rgba(14,17,22,.92);color:#e8edf4;font:12px system-ui;padding:8px 10px;z-index:5;box-sizing:border-box'
    host.appendChild(this.el)
    this.prevHp = this.dummyHp()
    this.build()
  }

  private dummyHp(): number {
    const d = this.w.fighters[1]
    return d ? d.hp + d.formHp : 0
  }

  private button(label: string, on: () => void, id?: string): HTMLButtonElement {
    const b = document.createElement('button')
    b.textContent = label
    b.style.cssText = 'margin:2px;padding:3px 6px;border:1px solid #3a4352;border-radius:4px;background:#1d2430;color:#e8edf4;font:11px system-ui;cursor:pointer'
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
    h.style.cssText = 'margin:8px 0 3px;font:700 12px system-ui;color:#ffd35a'
    return h
  }

  private build(): void {
    const e = this.el
    e.innerHTML = '<div style="font:800 14px system-ui">TRAINING</div><div style="color:#9aa4b2">Esc frees the mouse. Click a button. Click the game to play. T = reset.</div>'
    e.appendChild(this.head('YOUR HERO'))
    const me = document.createElement('div')
    for (const id of HERO_IDS) me.appendChild(this.button(HERO_DEFS[id]!.name, () => this.setHero(0, id), 'me:' + id))
    e.appendChild(me)
    e.appendChild(this.head('DUMMY HERO'))
    const du = document.createElement('div')
    for (const id of HERO_IDS) du.appendChild(this.button(HERO_DEFS[id]!.name, () => this.setHero(1, id), 'du:' + id))
    e.appendChild(du)
    e.appendChild(this.head('DUMMY DOES'))
    for (const m of ['stand', 'guard', 'bot'] as DummyMode[]) e.appendChild(this.button(m === 'stand' ? 'STAND STILL' : m === 'guard' ? 'GUARD' : 'ACT AS BOT', () => (this.dummy = m), 'dm:' + m))
    e.appendChild(this.head('OPTIONS'))
    e.appendChild(this.button('RESET (T)', () => this.reset()))
    e.appendChild(this.button('ORBS: finite', () => (this.w.infOrbs = !this.w.infOrbs), 'orbs'))
    e.appendChild(this.button('COOLDOWNS: normal', () => (this.w.free = !this.w.free), 'free'))
    e.appendChild(this.button('HITBOXES: off', () => this.setHit(!this.hitboxes), 'hit'))
    e.appendChild(this.button('SLOW MOTION: off', () => (this.slowmo = !this.slowmo), 'slow'))
    e.appendChild(this.head('FORM LEVEL (you)'))
    for (let l = -1; l <= 4; l++) e.appendChild(this.button(l < 0 ? 'ORBS' : 'LOCK ' + l, () => this.setForm(l), 'form:' + l))
    e.appendChild(this.head('MOVES (button, cooldown, last damage)'))
    this.rows = document.createElement('div')
    e.appendChild(this.rows)
    this.statusEl = document.createElement('div')
    this.statusEl.style.cssText = 'margin-top:8px;color:#9aa4b2'
    e.appendChild(this.statusEl)
    this.refresh()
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
    f.maxHp = d.stats.hp
    f.hp = f.maxHp
    f.formHp = 0
    f.poise = d.stats.poise
    f.fly = 0
    f.giant = 1
    f.bT = 0
    f.burnT = 0
    f.cast = 0
    if (f.act === ACT.CAST || f.act === ACT.STAGGER) f.act = ACT.NONE
    initAbilities(f)
    if (i === 0) for (const k of Object.keys(this.dmg)) delete this.dmg[k]
  }

  private setForm(l: number): void {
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
      f.hp = f.maxHp
      f.formHp = 0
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
      for (let s2 = 0; s2 < 4; s2++) {
        f.cd[s2] = 0
        f.chT[s2] = 0
        const ab = abilityOf(f, s2)
        f.ch[s2] = ab ? (ab.charges ?? 1) : 0
      }
    })
    w.projs.length = 0
    w.shots.length = 0
    w.zones.length = 0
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
    if (this.lockForm >= 0) me.formHp = this.lockForm * layerOf(me.hero)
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
      b.style.background = on ? '#3b6ea5' : '#1d2430'
    }
    this.btn.get('orbs')!.textContent = 'ORBS: ' + (this.w.infOrbs ? 'infinite' : 'finite')
    this.btn.get('free')!.textContent = 'COOLDOWNS: ' + (this.w.free ? 'zero' : 'normal')
    this.btn.get('hit')!.textContent = 'HITBOXES: ' + (this.hitboxes ? 'on' : 'off')
    this.btn.get('slow')!.textContent = 'SLOW MOTION: ' + (this.slowmo ? '0.25x' : 'off')
  }

  /** Per frame: the move table. */
  update(): void {
    const me = this.w.fighters[0]
    if (!me) return
    const def = heroDef(me.hero)
    const row = (key: string, name: string, cd: string, dmg: string, note: string): string =>
      `<div style="display:grid;grid-template-columns:20px 1fr 44px 44px;gap:4px;padding:2px 0;border-bottom:1px solid #232b37"><b>${key}</b><span title="${note.replace(/"/g, "'")}">${name}</span><span>${cd}</span><span style="color:#ffd35a">${dmg}</span></div>`
    let h = row('', '<i>move</i>', '<i>cd</i>', '<i>last</i>', '')
    h += row('LMB', 'Light string', '', fmt(this.dmg['LIGHT']), '3 hits')
    h += row('RMB', 'Charged bolt', '', fmt(this.dmg['HEAVY']), 'hold to charge')
    h += row('SHIFT', shiftName(me.hero), me.shiftCd > 3 ? (me.shiftCd / 60).toFixed(1) + 's' : 'ready', '', def.shift.kind === 'element' ? 'element move' : `hero move (${def.shift.kind})`)
    for (let s = 0; s < 4; s++) {
      const ab = abilityOf(me, s)
      if (!ab) continue
      const left = cdLeft(me, s)
      const need = (ab.minForm ?? 0) > formLevel(me) ? ` (form ${ab.minForm})` : ''
      const ch = (ab.charges ?? 1) > 1 ? ` [${me.ch[s]}/${ab.charges}]` : ''
      h += row(KEYS[s]!, ab.name + need + ch, left > 0.05 ? left.toFixed(1) + 's' : 'ready', fmt(this.dmg[KEYS[s]!]), `${ab.note ?? ''} [${ab.status ?? 'approximated'}]`)
    }
    this.rows.innerHTML = h
    const hp = this.w.fighters[1]
    this.statusEl.textContent = `${def.name}  form ${formLevel(me)}  |  dummy ${hp ? Math.ceil(hp.hp) : 0} / ${hp?.maxHp ?? 0} HP`
  }
}

const fmt = (n: number | undefined): string => (n === undefined ? '-' : n.toFixed(1))
