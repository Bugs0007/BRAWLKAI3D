// Play HUD: the Shift icon with a cooldown ring, the "not ready" flash and
// tick, the lost-focus toast, and (Phase 4) HP, form layers, guard meter,
// scoreboard and the KO banner. Reads sim state only.
import { heroDef } from '../data/heroes'
import { ACT, type Fighter } from '../sim/fighter'
import { combat as CB } from '../sim/combat/tuning'
import { formOf } from '../sim/combat/combat'
import type { Tuning } from '../sim/movement/tuning'
import type { World } from '../sim/world'
import { abilityOf, cdLeft } from '../sim/abilities/engine'
import { formLevel, maxFormHp } from '../sim/abilities/forms'

const R = 24
const CIRC = 2 * Math.PI * R

export function shiftCooldownSeconds(t: Tuning, f: Pick<Fighter, 'hero' | 'element'>): number {
  const d = heroDef(f.hero).shift
  if (d.kind !== 'element') return d.cooldown
  const s = t.shift
  return d.element === 'fire' ? s.fire_dash.cooldown : d.element === 'earth' ? s.earth_ride.cooldown : d.element === 'water' ? s.ice_surf.cooldown : s.air_ball.cooldown
}

const ELEMENT_SHIFT_NAME = { fire: 'FIRE DASH', earth: 'EARTH RIDE', water: 'ICE SURF', air: 'AIR BALL' } as const
/** Name of the hero's Shift move, for the HUD icon and the help text. */
export function shiftName(hero: string): string {
  const d = heroDef(hero).shift
  return d.kind === 'element' ? ELEMENT_SHIFT_NAME[d.element] : d.name
}

export class PlayHud {
  private icon: HTMLDivElement
  private ring: SVGCircleElement
  private toast: HTMLDivElement
  private audio: AudioContext | null = null
  private flashUntil = 0
  private lastCd = -1
  private lastName = ''
  private panel: HTMLDivElement
  private score: HTMLDivElement
  private banner: HTMLDivElement
  private bars: { hp: HTMLDivElement; form: HTMLDivElement; guard: HTMLDivElement; text: HTMLDivElement }
  private lastScore = ''
  private abil: HTMLDivElement
  private lastAbil = ''

  constructor(host: HTMLElement, rightOffset: number) {
    this.icon = document.createElement('div')
    this.icon.style.cssText = `position:fixed;right:${rightOffset + 18}px;bottom:18px;width:64px;height:64px;pointer-events:none;font:700 11px system-ui;color:#fff;text-shadow:0 1px 2px #000`
    this.icon.innerHTML =
      `<svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R + 4}" fill="rgba(16,19,24,.55)"/>` +
      `<circle cx="32" cy="32" r="${R}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="5"/>` +
      `<circle id="shiftring" cx="32" cy="32" r="${R}" fill="none" stroke="#7fd3ff" stroke-width="5" stroke-linecap="round" transform="rotate(-90 32 32)" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/></svg>` +
      `<div id="shiftname" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.05;font-size:9px">SHIFT</div>`
    host.appendChild(this.icon)
    this.ring = this.icon.querySelector('#shiftring')!
    this.icon.id = 'shifticon'

    this.panel = document.createElement('div')
    this.panel.id = 'combathud'
    this.panel.style.cssText = 'position:fixed;left:18px;bottom:18px;width:260px;pointer-events:none;font:700 12px system-ui;color:#fff;text-shadow:0 1px 2px #000'
    this.panel.innerHTML =
      '<div id="chtext" style="margin-bottom:4px"></div>' +
      '<div style="height:14px;background:rgba(16,19,24,.7);border-radius:3px;overflow:hidden"><div id="chhp" style="height:100%;width:100%;background:#4ad66d"></div></div>' +
      '<div style="height:8px;margin-top:3px;background:rgba(16,19,24,.7);border-radius:3px;overflow:hidden"><div id="chform" style="height:100%;width:0;background:#ffd35a"></div></div>' +
      '<div style="height:5px;margin-top:3px;background:rgba(16,19,24,.7);border-radius:3px;overflow:hidden"><div id="chguard" style="height:100%;width:100%;background:#8fd6ff"></div></div>'
    host.appendChild(this.panel)
    this.bars = {
      hp: this.panel.querySelector('#chhp')!,
      form: this.panel.querySelector('#chform')!,
      guard: this.panel.querySelector('#chguard')!,
      text: this.panel.querySelector('#chtext')!,
    }
    this.abil = document.createElement('div')
    this.abil.id = 'abilityrow'
    this.abil.style.cssText = `position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:6px;pointer-events:none;font:700 11px system-ui;color:#fff;text-shadow:0 1px 2px #000;margin-left:${-rightOffset / 2}px`
    host.appendChild(this.abil)
    this.score = document.createElement('div')
    this.score.id = 'scoreboard'
    this.score.style.cssText = 'position:fixed;right:12px;top:8px;font:12px system-ui;color:#fff;text-shadow:0 1px 2px #000;text-align:right;pointer-events:none;line-height:1.5'
    host.appendChild(this.score)
    this.banner = document.createElement('div')
    this.banner.id = 'kobanner'
    this.banner.style.cssText = 'position:fixed;left:50%;top:30%;transform:translateX(-50%);font:800 40px system-ui;color:#fff;text-shadow:0 2px 6px #000;display:none;pointer-events:none'
    host.appendChild(this.banner)

    this.toast = document.createElement('div')
    this.toast.id = 'focustoast'
    this.toast.textContent = 'Game lost focus - click to resume'
    this.toast.style.cssText =
      'position:fixed;left:50%;top:22%;transform:translateX(-50%);padding:10px 18px;border-radius:6px;background:rgba(16,19,24,.85);color:#fff;font:14px system-ui;display:none;pointer-events:none;z-index:6'
    host.appendChild(this.toast)
    // the browser allows audio only after a user gesture
    window.addEventListener('pointerdown', () => this.unlockAudio(), { once: false })
  }

  private unlockAudio(): void {
    if (!this.audio) {
      try {
        this.audio = new AudioContext()
      } catch {
        this.audio = null
      }
    }
    void this.audio?.resume()
  }

  showFocusToast(on: boolean): void {
    this.toast.style.display = on ? 'block' : 'none'
  }

  /** Sound of a Shift move: blink = a high chirp, rush = a low thump with noise, flight = a rising whoosh. */
  shiftSound(kind: string): void {
    const a = this.audio
    if (!a || a.state !== 'running') return
    const o = a.createOscillator()
    const g = a.createGain()
    const t0 = a.currentTime
    if (kind === 'blinkstep') {
      o.type = 'sine'
      o.frequency.setValueAtTime(1800, t0)
      o.frequency.exponentialRampToValueAtTime(500, t0 + 0.12)
      g.gain.setValueAtTime(0.06, t0)
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.14)
    } else if (kind === 'rush') {
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(140, t0)
      o.frequency.exponentialRampToValueAtTime(55, t0 + 0.3)
      g.gain.setValueAtTime(0.08, t0)
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.32)
    } else {
      o.type = 'triangle'
      o.frequency.setValueAtTime(260, t0)
      o.frequency.exponentialRampToValueAtTime(900, t0 + 0.35)
      g.gain.setValueAtTime(0.0005, t0)
      g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.2)
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.4)
    }
    o.connect(g).connect(a.destination)
    o.start(t0)
    o.stop(t0 + 0.45)
  }

  /** "Shift not ready": soft tick and a red flash on the icon. */
  denied(now: number): void {
    this.flashUntil = now + 250
    const a = this.audio
    if (!a || a.state !== 'running') return
    const o = a.createOscillator()
    const g = a.createGain()
    o.type = 'triangle'
    o.frequency.value = 900
    g.gain.setValueAtTime(0.05, a.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0005, a.currentTime + 0.06)
    o.connect(g).connect(a.destination)
    o.start()
    o.stop(a.currentTime + 0.07)
  }

  /** HP, form layers, guard meter, scoreboard and the KO banner. */
  updateCombat(w: World, f: Fighter): void {
    const form = formOf(f)
    this.bars.hp.style.width = `${Math.max(0, (f.hp / f.maxHp) * 100)}%`
    this.bars.hp.style.background = f.hp < f.maxHp * 0.3 ? '#e0453a' : '#4ad66d'
    this.bars.form.style.width = `${(f.formHp / maxFormHp(f.hero)) * 100}%`
    this.bars.guard.style.width = `${(f.guardHp / CB.guard.max) * 100}%`
    this.bars.text.textContent = `${Math.ceil(Math.max(0, f.hp))} HP${form > 0 ? '  |  FORM ' + form : ''}${f.poise > 0 ? '  |  ARMOUR ' + Math.ceil(f.poise) : ''}`
    const keys = ['E', 'F', 'R', 'V']
    let ah = ''
    for (let k = 0; k < 4; k++) {
      const ab = abilityOf(f, k)
      if (!ab) continue
      const left = cdLeft(f, k)
      const locked = (ab.minForm ?? 0) > formLevel(f)
      const ready = left <= 0.05 && !locked && f.ch[k]! > 0
      ah += `<div style="min-width:78px;padding:4px 6px;border-radius:5px;background:rgba(16,19,24,${ready ? 0.85 : 0.55});border:1px solid ${ready ? '#ffd35a' : '#3a4352'};text-align:center"><div style="color:#ffd35a">${keys[k]}${(ab.charges ?? 1) > 1 ? ' x' + f.ch[k] : ''}</div><div style="font-weight:600">${ab.name}</div><div>${locked ? 'FORM ' + ab.minForm : left > 0.05 ? left.toFixed(1) + 's' : 'READY'}</div></div>`
    }
    if (ah !== this.lastAbil) {
      this.lastAbil = ah
      this.abil.innerHTML = ah
    }
    const dead = f.act === ACT.DEAD
    this.banner.style.display = dead ? 'block' : 'none'
    if (dead) this.banner.textContent = `KO - back in ${Math.ceil(f.respawnT / 60)}`
    const rows = w.fighters.map(o => `${o.id === 0 ? '> ' : ''}${o.hero.toUpperCase()}${o.bot ? ' (bot)' : ''}  T${o.team + 1}  ${o.kills} / ${o.deaths}`)
    const text = rows.join('|')
    if (text !== this.lastScore) {
      this.lastScore = text
      this.score.innerHTML = rows.join('<br>')
    }
  }

  update(f: Fighter, t: Tuning, now: number): void {
    const total = shiftCooldownSeconds(t, f) * 60
    const nm = shiftName(f.hero)
    if (nm !== this.lastName) {
      this.lastName = nm
      this.icon.querySelector('#shiftname')!.textContent = nm
    }
    const cd = f.shiftCd
    if (cd !== this.lastCd) {
      this.lastCd = cd
      const ready = total > 0 ? 1 - Math.min(1, cd / total) : 1
      this.ring.setAttribute('stroke-dashoffset', String(CIRC * (1 - ready)))
    }
    const flash = now < this.flashUntil
    this.ring.setAttribute('stroke', flash ? '#ff5a4d' : cd === 0 ? '#7fd3ff' : '#5f7d91')
    this.icon.style.transform = flash ? `translateX(${Math.sin(now / 20) * 3}px)` : ''
  }
}
