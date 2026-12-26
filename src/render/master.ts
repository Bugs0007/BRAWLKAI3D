// The big titles of a film (watch mode and replays): who is down, who comes back, who transforms, match point, the end. The voice is
// switched off for now (audio/voice.ts): a short sting of drums and horns comes with a title.
// The game master. He is quiet until something serious happens: a knock-out, match point, critical health, a blow to another island,
// an awakening, dragon against dragon, a landmark that falls, the end. No small talk: critical hits, walls, houses, supers and long
// combos speak for themselves. One line at a time, and silence between them (REST). GameMaster is the pure part (tested); MasterBar draws a line on the page (the
// film of a replay paints it into the picture, see cine/overlay.ts). The voice: recorded lines, see audio/voice.ts and tools/voice.
import { HERO_DEFS } from '../data/heroes'
import { sideName, teamLook } from '../data/teams'
import { sound } from '../audio/sound'
import { ANNOUNCER, nth, take } from '../audio/voice'
import { formDef } from '../sim/abilities/forms'
import type { SimEvent } from '../sim/events'
import { ACT, type Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import { title } from './ui/glyphs'
import { accentOf, el, injectTheme } from './ui/theme'

export type Line = { text: string; sub?: string; color: string; /** 9 = the end of the fight ... 1 = nice to know */ prio: number; hold: number; /** the recorded line: audio/voice.json. '' = he only shows it */ clip: string; /** the sound of the title */ sting?: 'down' | 'back' | 'form' }
/** Only these come on the screen: a knock-out, a return, a transformation, match point, the end. The others he only says. */
export const onScreen = (l: Line): boolean => l.prio >= 8 || l.clip.startsWith('point-')
const RED = '#ff6a55', GOLD = '#ffd34d', STONE = '#e2c9a0', SKY = '#8fe9ff'
/** share of the health at which it gets serious */
export const CRITICAL = 0.25
/** seconds of silence after a line, before one that is not a matter of life and death (prio below 7) */
const REST = 8
/** the places that everybody knows. Other houses fall without a word */
const HOUSES: Record<string, [string, string]> = {
  hall: ['THE GREAT HALL IS DESTROYED', 'hall'], 'bell tower': ['THE BELL TOWER IS DESTROYED', 'bell'], 'drum tower': ['THE DRUM TOWER IS DESTROYED', 'drum'],
  'pagoda 1': ['THE PAGODA IS DESTROYED', 'pagoda'], bridge: ['THE BRIDGE IS DESTROYED', 'bridge'], 'giant sword': ['THE GIANT SWORD COMES DOWN', 'sword'],
}

export class GameMaster {
  now: Line | null = null
  /** seconds since the line came */
  t = 0
  private queue: { l: Line; until: number }[] = []
  private clock = 0
  private readonly low: boolean[] = []
  private kos = 0
  /** when his last line ended or will end */
  private end = -99
  private point = -1
  /** a new line came: speak it */
  onLine: (l: Line) => void = () => {}

  /** me: the fighter of the player, -1 = nobody plays */
  constructor(private readonly me = -1) {}

  private name(f: Fighter | undefined): string {
    return !f ? 'SOMEBODY' : f.id === this.me ? 'YOU' : HERO_DEFS[f.hero]!.name.toUpperCase()
  }

  /** who, for the recorded lines */
  private key(f: Fighter): string {
    return f.id === this.me ? 'you' : f.hero
  }
  private readonly told = new Map<string, number>()
  /** the line, a new way to say it every time */
  private line(id: string): string {
    const n = this.told.get(id) ?? 0
    this.told.set(id, n + 1)
    return nth(id, n)
  }

  private tell(text: string, clip: string, color: string, prio: number, hold = 2, sub?: string, sting?: Line['sting']): void {
    // not serious enough to break the silence: it is dropped, not kept for later
    if (prio < 7 && this.clock < this.end + REST) return
    const l = this.make({ text, clip, color, prio, hold, ...(sub ? { sub } : {}), ...(sting ? { sting } : {}) })
    if (!this.now || (prio > this.now.prio && this.t > 0.45) || prio >= this.now.prio + 3) this.show(l)
    else {
      this.queue.push({ l, until: this.clock + (prio >= 6 ? 4.5 : 2.4) })
      this.queue.sort((a, b) => b.l.prio - a.l.prio)
      this.queue.length = Math.min(3, this.queue.length)
    }
  }
  /** the words stay as long as he talks */
  private make(l: Line): Line {
    return { ...l, hold: ANNOUNCER ? Math.max(l.hold, (take(l.clip)?.[2] ?? 0) + 0.25) : l.hold }
  }
  private show(l: Line): void {
    this.now = l
    this.t = 0
    this.end = this.clock + l.hold
    this.onLine(l)
  }

  /** quiet: the film runs through ticks that nobody sees. He watches, but he does not talk. */
  onEvents(events: readonly SimEvent[], w: World, quiet = false): void {
    const real = (i: number | undefined): Fighter | undefined => {
      const f = w.fighters[i ?? -1]
      return f && f.clone === 0 ? f : undefined
    }
    for (const e of events) {
      const f = real(e.f), by = real(e.src)
      const me = f !== undefined && f.id === this.me
      const n = this.name(f), who = f ? this.key(f) : ''
      switch (e.kind) {
        case 'ko': {
          if (!f) break
          this.low[f.id] = false
          const k = f.lastHitBy >= 0 && f.lastHitBy !== f.id ? real(f.lastHitBy) : undefined
          this.kos++
          if (quiet) break
          const duel = w.fighters.filter(q => q.clone === 0)
          // teams with more than one fighter: the team has the score
          const sum = (t: number): number => duel.reduce((a, q) => a + (q.team === t ? q.kills : 0), 0)
          const inTeams = duel.length > 2 && this.me < 0
          const sides = [...new Set(duel.map(q => q.team))]
          // many sides: only the one that has the point
          const score = inTeams ? (sides.length > 4 ? (k ? [k.team] : []) : sides).map(t => `${sideName(duel, t).replace(' TEAM', '').toUpperCase()} ${sum(t)}`).join('   ') : duel.length === 2 ? `${HERO_DEFS[duel[0]!.hero]!.name.toUpperCase()}  ${duel[0]!.kills} : ${duel[1]!.kills}  ${HERO_DEFS[duel[1]!.hero]!.name.toUpperCase()}` : k ? `${this.name(k)}: ${k.kills}` : undefined
          const K = this.name(k)
          const said: [string, string] = !ANNOUNCER && !me ? [`${n} IS DOWN`, `down-${who}`] : me ? ['YOU ARE DOWN', 'down-you']
            : !k ? [`${n} FALLS`, `falls-${who}`]
              : this.kos === 1 ? ['FIRST KNOCK-OUT', `first-${who}`]
                : k.hp < k.maxHp * 0.15 ? [`${K} ${K === 'YOU' ? 'TURN' : 'TURNS'} IT AROUND`, `turn-${this.key(k)}`]
                  : ([[`DOWN GOES ${n}`, `down-${who}`], [`${n} IS KNOCKED OUT`, `down-${who}-2`], [`${n} IS FINISHED`, `down-${who}-3`]] as [string, string][])[this.kos % 3]!
          this.tell(said[0], said[1], RED, 8, 2.6, score, 'down')
          if (k && w.killLimit > 1 && w.winner < 0 && sum(k.team) === w.killLimit - 1 && this.point !== k.team) {
            this.point = k.team
            const T = teamLook(k.team)
            if (inTeams) this.tell(`MATCH POINT: ${sideName(duel, k.team).toUpperCase()}`, `point-${T.id}`, T.color, 7, 2.2)
            else this.tell(`MATCH POINT: ${K}`, `point-${this.key(k)}`, GOLD, 7, 2.2)
          }
          break
        }
        case 'gather':
          if (f) this.low[f.id] = false
          if (f && !quiet && !me && w.winner < 0) this.tell(`${n} RETURNS`, '', accentOf(f.hero).light, 8, 2.2, undefined, 'back')
          break
        case 'sky':
          if (f && by && !quiet) this.tell(`${n} ${me ? 'LEAVE' : 'LEAVES'} THE ISLAND`, this.line(`sky-${who}`), SKY, 6, 2.4)
          break
        case 'transform': {
          const d = f && formDef(f)
          if (f && d && !quiet && !me) this.tell(d.name.toUpperCase(), this.line(`awaken-${who}`), accentOf(f.hero).light, 8, 2.4, `${n} TRANSFORMS`, 'form')
          break
        }
        case 'dragon':
          if (e.a === 3 && !quiet) this.tell('DRAGON AGAINST DRAGON', this.line('dragon'), GOLD, 6, 2.4)
          break
        case 'demolish': {
          const h = HOUSES[w.level.landmarks?.marks[e.a]?.name ?? '']
          if (h && !quiet) this.tell(h[0], h[1], STONE, 5, 2.2)
          break
        }
        case 'victory': {
          const v = real(e.f)
          this.queue.length = 0
          const T = v && this.me < 0 && w.fighters.filter(q => q.clone === 0).length > 2 ? teamLook(v.team) : null
          if (v && T && !quiet) this.show(this.make({ text: `${sideName(w.fighters, v.team).toUpperCase()} WINS`, clip: `win-${T.id}`, color: T.color, prio: 9, hold: 3.4 }))
          else if (v && !quiet) this.show(this.make({ text: v.id === this.me ? 'YOU WIN' : `${this.name(v)} WINS THE FIGHT`, clip: `win-${this.key(v)}`, color: accentOf(v.hero).light, prio: 9, hold: 3.4 }))
          break
        }
      }
    }
    // health
    for (const f of w.fighters) {
      if (f.clone > 0 || f.act === ACT.DEAD) continue
      const k = f.hp / f.maxHp
      if (k > 0.45) this.low[f.id] = false
      else if (k > 0 && k < CRITICAL && !this.low[f.id] && w.winner < 0) {
        this.low[f.id] = true
        if (quiet) continue
        const n = this.name(f), me = f.id === this.me
        this.tell(me ? 'YOUR HEALTH IS CRITICAL' : `${n} IS IN DANGER`, this.line(`danger-${this.key(f)}`), RED, 7, 2.1, me ? 'GET AWAY OR FIGHT BACK' : 'CRITICAL HEALTH')
      }
    }
  }

  /** dt: real seconds. */
  update(dt: number): void {
    this.clock += dt
    this.t += dt
    if (this.now && this.t < this.now.hold) return
    this.now = null
    this.queue = this.queue.filter(q => q.until > this.clock)
    const q = this.queue.shift()
    if (q) this.show(q.l)
  }
}

// ---- the voice -------------------------------------------------------------------------------
export { ANNOUNCER, rememberVoice, storedVoice } from '../audio/voice'
export function speak(l: Line): void {
  if (!ANNOUNCER) {
    if (l.sting) sound.title(l.sting)
    return
  }
  if (l.clip) sound.say(l.clip, l.prio, l.prio >= 8 ? 0.9 : 0)
}

// ---- the line on the page -----------------------------------------------------------------------
export class MasterBar {
  private readonly root: HTMLDivElement
  private shown: Line | null = null
  constructor(host: HTMLElement, readonly master: GameMaster, big: boolean) {
    injectTheme()
    el('style', '', `#bk-master{position:fixed;left:50%;top:${big ? '21vh' : 'calc(118px * var(--ui,1))'};transform:translateX(-50%);z-index:7;pointer-events:none;text-align:center;opacity:0;white-space:nowrap}
#bk-master .w{display:inline-block;padding:${big ? '8px 64px 10px' : '4px 46px 7px'};background:linear-gradient(90deg,transparent,rgba(12,8,18,.78) 18%,rgba(12,8,18,.78) 82%,transparent)}
#bk-master .w::before,#bk-master .w::after{content:'';display:block;height:2px;background:linear-gradient(90deg,transparent,var(--c),transparent)}
#bk-master b{display:block;font:800 italic ${big ? 17 : 13}px system-ui;letter-spacing:.24em;color:#fff;margin:2px 0 5px;text-shadow:0 1px 4px #000;white-space:pre}
body.bk-enter #bk-master,body.bk-menu #bk-master{display:none}`, document.head)
    this.root = el('div', 'bk', '', host)
    this.root.id = 'bk-master'
    this.size = big ? 50 : 32
    master.onLine = speak
  }
  private readonly size: number

  update(dt: number): void {
    this.master.update(dt)
    const l = this.master.now && onScreen(this.master.now) ? this.master.now : null
    if (l === this.shown) return
    this.shown = l
    if (!l) return
    this.root.innerHTML = `<div class="w" style="--c:${l.color}">${title(l.text, l.text.length > 22 ? this.size * 0.82 : this.size, { fill: l.color })}${l.sub ? `<b>${l.sub}</b>` : ''}</div>`
    this.root.getAnimations().forEach(a => a.cancel())
    const bad = l.prio >= 7
    this.root.animate([{ opacity: 0, scale: bad ? 1.7 : 1.25 }, { opacity: 1, scale: 1, offset: 0.09 }, { opacity: 1, scale: 1.02, offset: 0.88 }, { opacity: 0, scale: 1.02 }], { duration: l.hold * 1000, easing: 'ease-out' })
  }
}
