// The tutorial (?mode=tutorial): short lessons with a sparring partner. Every lesson says what to press, and it is done when the
// player has really done it. Enter skips a lesson. Like the training panel it may change the world between ticks (health of the
// partner, power for a lesson); the rules of the game stay the same.
import { MIX } from '../sim/abilities/elements'
import { ACT, type Fighter } from '../sim/fighter'
import { atan2 } from '../sim/dmath'
import type { SimEvent } from '../sim/events'
import { BTN, NO_INPUT, quantYaw, type Intent } from '../sim/input'
import type { World } from '../sim/world'
import { sound } from '../audio/sound'
import { title } from './ui/glyphs'
import { kbd } from './ui/prompts'
import { el, injectTheme } from './ui/theme'

type Partner = 'stand' | 'hit' | 'wave'
type Ctx = { w: World; me: Fighter; foe: Fighter; /** counters of this lesson */ n: Record<string, number>; events: readonly SimEvent[]; yaw: number; locked: boolean }
export type Lesson = {
  name: string
  text: string
  partner?: Partner
  /** before the lesson starts, and every tick */
  start?: (c: Ctx) => void
  each?: (c: Ctx) => void
  /** done 0..1 */
  done: (c: Ctx) => number
}

const SHIFTS = ['firedash', 'earthride', 'icesurf', 'airball', 'rush', 'blinkstep', 'skyflight']
const add = (c: Ctx, k: string, v = 1): void => void (c.n[k] = (c.n[k] ?? 0) + v)
const mine = (c: Ctx, kind: string): boolean => c.events.some(e => e.kind === kind && (e.f === 0 || e.src === 0))
const cast = (c: Ctx, slot: number): boolean => c.events.some(e => e.kind === 'cast' && e.f === 0 && e.a === slot)
const got = (c: Ctx, k: string): number => c.n[k] ?? 0
const refill = (c: Ctx): void => {
  c.me.mana = 100
}

export const LESSONS: Lesson[] = [
  { name: 'MOVE', text: `Run with ${kbd('WASD')}. You run where the camera looks.`, each: c => add(c, 'm', Math.hypot(c.me.vel.x, c.me.vel.z) / 60), done: c => got(c, 'm') / 14 },
  { name: 'LOOK', text: `Turn the camera with the ${kbd('MOUSE')}. Attacks go where you look.`, each: c => add(c, 'y', c.yaw), done: c => got(c, 'y') / 3 },
  { name: 'JUMP', text: `Press ${kbd('SPACE')} to jump. Press it again in the air for a second jump.`, each: c => mine(c, 'jump2') && add(c, 'j'), done: c => got(c, 'j') / 2 },
  { name: 'YOUR SHIFT MOVE', text: `Hold ${kbd('SHIFT')} with ${kbd('WASD')}. Ember shoots forward as fire. It is also your dodge. The small bar under the middle shows how much is left.`, each: c => SHIFTS.some(k => mine(c, k)) && add(c, 's'), done: c => got(c, 's') / 2 },
  { name: 'RUN ON WALLS', text: `Run at a wall of a house, jump, and keep ${kbd('WASD')} pressed to the wall.`, each: c => (mine(c, 'wallrun') || c.me.state === 'wallrun') && add(c, 'w'), done: c => got(c, 'w') / 12 },
  { name: 'LIGHT HITS', text: `Go to Tide and press ${kbd('LMB')} again and again. The last hit of the string throws her away.`, start: c => near(c, 3), each: c => mine(c, 'hitfx') && add(c, 'h'), done: c => got(c, 'h') / 5 },
  { name: 'HEAVY HIT', text: `Press ${kbd('RMB')} close to her: a heavy blow that throws far, also through walls. Hold ${kbd('RMB')} to charge a shot.`, start: c => near(c, 2.5), each: c => { if (mine(c, 'throw')) add(c, 't') }, done: c => got(c, 't') / 1 },
  { name: 'AIR COMBO', text: `${kbd('LMB')} ${kbd('LMB')} then ${kbd('RMB')}: she goes up and you fly after her. Now ${kbd('LMB')} four times. The last hit is a SMASH.`, start: c => near(c, 2.5), each: c => { if (mine(c, 'follow')) c.n.f = 1; if (mine(c, 'smash')) add(c, 's') }, done: c => (got(c, 's') ? 1 : got(c, 'f') * 0.5) },
  { name: 'GRAB', text: `Stand close and press ${kbd('Z')}. You hold her now: ${kbd('LMB')} beats her, ${kbd('RMB')} throws her where ${kbd('WASD')} points, ${kbd('SPACE')} throws her up. A grab goes through a block.`, start: c => near(c, 1.8), each: c => { if (mine(c, 'grab')) c.n.g = 1; if (mine(c, 'heave')) add(c, 'v') }, done: c => (got(c, 'v') ? 1 : got(c, 'g') * 0.5) },
  { name: 'LANDING SMASH', text: `Jump twice, or walk off a roof. In the air press ${kbd('C')}: you come down as a comet on the enemy in front. The higher you are, the harder it hits. On a wind pad flight ${kbd('C')} or a hit key does the same at the landing.`, start: c => near(c, 7), each: c => mine(c, 'pound') && add(c, 'p'), done: c => got(c, 'p') / 2 },
  { name: 'LOCK ON', text: `Press ${kbd('Q')} to keep the camera on an enemy. Press it again to let go.`, start: c => near(c, 6), each: c => c.locked && add(c, 'l'), done: c => got(c, 'l') / 30 },
  { name: 'ELEMENT SKILLS', text: `Press ${kbd('E')} and ${kbd('F')}. Hold the key and the skill grows.`, start: refill, each: c => { if (cast(c, 0)) c.n.e = 1; if (cast(c, 1)) c.n.f = 1 }, done: c => (got(c, 'e') + got(c, 'f')) / 2 },
  { name: 'ATTACK SKILLS', text: `Press ${kbd('1')}, ${kbd('2')}, ${kbd('3')} and ${kbd('4')}. Look at the enemy: every attack finds its way to the one in front of you.`, start: refill, each: c => { for (const k of [4, 5, 6, 7]) if (cast(c, k)) c.n['a' + k] = 1; c.me.mana = Math.max(c.me.mana, 45) }, done: c => (got(c, 'a4') + got(c, 'a5') + got(c, 'a6') + got(c, 'a7')) / 4 },
  { name: 'MANA', text: `Every skill costs mana: the <b>blue bar</b>. Use skills until it is nearly empty, then fight with your fists while it fills again.`, start: refill, each: c => { if (c.me.mana < 40) c.n.low = 1; if (got(c, 'low') && c.me.mana > 60) c.n.up = 1 }, done: c => (got(c, 'up') ? 1 : got(c, 'low') ? 0.5 + Math.max(0, c.me.mana - 40) / 50 : (100 - c.me.mana) / 125) },
  { name: 'BLOCK', text: `Tide attacks now. Hold ${kbd('CAPS')} and look at her to block.`, partner: 'hit', start: c => near(c, 3), each: c => { c.me.guardHp = Math.max(c.me.guardHp, 40); if (c.events.some(e => e.kind === 'block' && e.f === 0)) add(c, 'b') }, done: c => got(c, 'b') / 3 },
  { name: 'BREAK FREE', text: `Let her hit you. When BREAK FREE shows, press ${kbd('CAPS')}: a shock wave throws her away. It costs power, the <b>gold bar</b>. ${kbd('SHIFT')} slips out to the side for some mana.`, partner: 'hit', start: c => near(c, 2), each: c => { c.me.power = Math.max(c.me.power, 60); c.me.brkCd = Math.min(c.me.brkCd, 60); if (c.events.some(e => e.kind === 'breakout' && e.f === 0 && e.a === 0)) add(c, 'b') }, done: c => got(c, 'b') },
  { name: 'POWER UP', text: `Hits fill the gold bar. It is full now: press ${kbd('T')} to transform. Each form is stronger and changes your skills. A form stays for the whole match.`, each: c => { if (!got(c, 't')) c.me.power = 100; if (mine(c, 'transform')) add(c, 't') }, done: c => got(c, 't') },
  { name: 'SUPER AND DRAGON', text: `Press ${kbd('V')} to call your dragon. It circles you and helps: <b>hit</b> and it bites, <b>block</b> and it curls around you, <b>cast</b> and it breathes fire. In a form, ${kbd('R')} is your super. Two enemy dragons fight each other.`, start: c => { refill(c); c.me.ch[2] = c.me.ch[3] = 1; c.me.chT[2] = c.me.chT[3] = c.me.cd[2] = c.me.cd[3] = 0 }, each: c => { if (cast(c, 2) || cast(c, 3)) add(c, 'c') }, done: c => got(c, 'c') },
  { name: 'ELEMENTS MEET', text: `Tide sends a wave. Press ${kbd('1')} at it: fire turns water to <b>steam</b>. Stone walls stop waves, wind makes fire bigger, water and stone make mud.`, partner: 'wave', start: c => { refill(c); near(c, 13) }, each: c => { if (c.w.tick % 150 === 0) { c.me.ch[4] = 1; c.me.chT[4] = c.me.cd[4] = 0 } c.me.mana = Math.max(c.me.mana, 40); if (c.events.some(e => e.kind === 'mix' && (e.a === MIX.STEAM || e.a === MIX.HISS))) add(c, 's') }, done: c => got(c, 's') },
]

/** Put the partner in front of the player, d metres away. */
function near(c: Ctx, d: number): void {
  const { me, foe } = c
  const s = me.aimYaw
  foe.pos.x = me.pos.x - Math.sin(s) * d
  foe.pos.z = me.pos.z - Math.cos(s) * d
  foe.pos.y = me.pos.y + 0.3
  foe.vel.x = foe.vel.y = foe.vel.z = 0
  foe.stagger = foe.launchT = foe.downT = 0
  foe.act = ACT.NONE
  foe.state = 'air'
  foe.invuln = 0
}

const CSS = `
#bk-tut{position:fixed;left:50%;top:74px;transform:translateX(-50%) scale(var(--ui,1));transform-origin:center top;width:560px;max-width:94vw;z-index:6;color:#f4ecff;text-shadow:0 1px 3px #000}
#bk-tut .card{padding:14px 26px 16px;background:linear-gradient(180deg,rgba(26,18,38,.93),rgba(18,12,27,.9));clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%);border-top:3px solid #e9b85c}
#bk-tut .hd{display:flex;align-items:center;gap:12px}#bk-tut .hd small{margin-left:auto;font-weight:800;letter-spacing:.12em;color:#cdbde0;font-size:12px}
#bk-tut p{margin:9px 0 11px;font-size:17px;line-height:1.5;font-weight:600}#bk-tut p kbd{font-size:14px;margin:0 2px}#bk-tut p b{color:#ffe08a}
#bk-tut .bar{height:8px;background:rgba(0,0,0,.6);overflow:hidden;transform:skewX(-18deg)}#bk-tut .bar i{display:block;height:100%;transform-origin:left;transform:scaleX(0);background:linear-gradient(90deg,#ff9d2e,#ffe27a);transition:transform .15s}
#bk-tut .ft{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:12.5px;font-weight:700;color:#cdbde0}#bk-tut .ft .bk-btn{padding:6px 14px;font-size:12.5px;pointer-events:auto}#bk-tut .ft span{margin-left:auto}
#bk-tut.ok .card{border-top-color:#7be36b}#bk-tut.ok .bar i{background:#7be36b}
#bk-tut.ok .card{animation:bk-tut-ok .5s}@keyframes bk-tut-ok{30%{transform:scale(1.04);filter:brightness(1.5)}}
#bk-tut .end{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
`
export const tutorialDone = (): boolean => {
  try {
    return localStorage.getItem('bk3.tutorial') === '1'
  } catch {
    return false
  }
}

export class Tutorial {
  private root: HTMLElement
  private at = -1
  private n: Record<string, number> = {}
  private okT = 0
  private lastYaw: number | null = null
  private fill: HTMLElement | null = null
  private shown = -1

  constructor(host: HTMLElement, private w: World, private locked: () => boolean) {
    injectTheme()
    el('style', '', CSS, document.head)
    this.root = el('div', 'bk', '', host)
    this.root.id = 'bk-tut'
    window.addEventListener('keydown', e => {
      if (e.code === 'Enter' && !e.repeat && this.at < LESSONS.length) this.next()
    })
    this.next()
  }

  get lesson(): number {
    return this.at
  }

  private ctx(events: readonly SimEvent[]): Ctx {
    const me = this.w.fighters[0]!
    let d = this.lastYaw === null ? 0 : me.aimYaw - this.lastYaw
    d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))
    this.lastYaw = me.aimYaw
    return { w: this.w, me, foe: this.w.fighters[1]!, n: this.n, events, yaw: d, locked: this.locked() }
  }

  next(): void {
    this.at++
    this.n = {}
    this.okT = 0
    this.shown = -1
    this.root.classList.remove('ok')
    const l = LESSONS[this.at]
    if (!l) return this.end()
    const me = this.w.fighters[0]!
    if (this.at >= 5 && Math.hypot(me.pos.x, me.pos.z - 5) > 16) {
      // fights need room: back to the middle of the arena
      me.pos = { x: 0, y: 0.2, z: 7 }
      me.vel = { x: 0, y: 0, z: 0 }
    }
    l.start?.(this.ctx([]))
    this.root.innerHTML = `<div class="card"><div class="hd">${title(l.name, 24)}<small>${this.at + 1} / ${LESSONS.length}</small></div><p>${l.text}</p><div class="bar"><i></i></div><div class="ft"></div></div>`
    this.fill = this.root.querySelector('.bar i')
    const ft = this.root.querySelector<HTMLElement>('.ft')!
    const b = el('button', 'bk-btn', 'SKIP', ft)
    b.type = 'button'
    b.onclick = () => this.next()
    el('span', '', 'ENTER: next lesson', ft)
  }

  private end(): void {
    try {
      localStorage.setItem('bk3.tutorial', '1')
    } catch {
      // private window: the hint in the menu stays
    }
    sound.fanfare(true)
    if (document.pointerLockElement) document.exitPointerLock()
    this.root.innerHTML = `<div class="card"><div class="hd">${title('YOU ARE READY', 30)}</div><p>Hit, launch and smash. Watch your mana. Use the arena: houses break, and elements change each other. Every fighter has other skills: point at them in the menu.</p><div class="end"></div></div>`
    const box = this.root.querySelector<HTMLElement>('.end')!
    for (const [name, q] of [['FIGHT A BOT', '?hero=ember&mode=1v1'], ['TRAINING ROOM', '?hero=ember&mode=train'], ['MENU', '']] as const) {
      const b = el('button', 'bk-btn', name, box)
      b.type = 'button'
      b.style.pointerEvents = 'auto'
      b.onclick = () => (q ? (location.search = q) : (location.href = location.pathname))
    }
  }

  /** What the sparring partner (fighter 1) does. */
  partner(): Intent {
    const me = this.w.fighters[0]!, d = this.w.fighters[1]!
    const dx = me.pos.x - d.pos.x, dz = me.pos.z - d.pos.z, dist = Math.hypot(dx, dz)
    const base = { ...NO_INPUT, yaw: quantYaw(atan2(-dx, -dz)) }
    const how = LESSONS[this.at]?.partner ?? 'stand'
    const t = this.w.tick
    if (how === 'hit') return { ...base, mz: dist > 1.7 ? 127 : 0, buttons: dist < 2.4 && t % (LESSONS[this.at]?.name === 'BLOCK' ? 45 : 12) < 3 ? BTN.LIGHT : 0 }
    if (how === 'wave') return { ...base, buttons: t % 200 < 3 && dist > 6 ? BTN.ART2 : 0 }
    // she comes back after a throw
    return this.at >= 5 && dist > 4 ? { ...base, mz: 127 } : base
  }

  /** After each sim tick. */
  tick(events: readonly SimEvent[]): void {
    const l = LESSONS[this.at]
    const c = this.ctx(events)
    // nobody loses in here
    c.me.hp = Math.max(c.me.hp, c.me.maxHp * 0.6)
    if (c.foe.act !== ACT.DEAD) c.foe.hp = c.foe.maxHp
    else c.foe.respawnT = Math.min(c.foe.respawnT, 20)
    if (!l) return
    if (l.partner === 'wave') {
      c.foe.mana = 100
      if (this.w.tick % 200 === 199) {
        c.foe.ch[5] = 1
        c.foe.chT[5] = c.foe.cd[5] = 0
      }
    }
    // she stays near enough to train with
    if (c.foe.state === 'ground' && c.foe.stagger <= 0 && c.foe.downT <= 0 && Math.hypot(c.foe.pos.x - c.me.pos.x, c.foe.pos.z - c.me.pos.z) > 24) near(c, l.partner === 'wave' ? 13 : 6)
    if (this.okT > 0) {
      if (--this.okT === 0) this.next()
      return
    }
    l.each?.(c)
    const k = Math.min(1, l.done(c))
    const s = Math.round(k * 100)
    if (s !== this.shown && this.fill) {
      this.shown = s
      this.fill.style.transform = `scaleX(${k.toFixed(2)})`
    }
    if (k >= 1) {
      this.okT = 60
      this.root.classList.add('ok')
      sound.powerReady()
    }
  }
}
