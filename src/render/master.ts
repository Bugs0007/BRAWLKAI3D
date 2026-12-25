// The game master: he says what happens. Knock-outs, comebacks, critical health, falling buildings, critical hits, new forms, match
// point. One line at a time, the important ones first. GameMaster is the pure part (tested); MasterBar draws a line on the page (the
// film of a replay paints it into the picture, see cine/overlay.ts) and speaks it with a voice of the browser.
import { HERO_DEFS } from '../data/heroes'
import { sound } from '../audio/sound'
import { formDef } from '../sim/abilities/forms'
import { abilityOf } from '../sim/abilities/engine'
import type { SimEvent } from '../sim/events'
import { ACT, type Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import { title } from './ui/glyphs'
import { accentOf, el, injectTheme } from './ui/theme'

export type Line = { text: string; sub?: string; color: string; /** 9 = the end of the fight ... 1 = nice to know */ prio: number; hold: number; say: string }
const RED = '#ff6a55', GOLD = '#ffd34d', PALE = '#ffe9c4', STONE = '#e2c9a0', SKY = '#8fe9ff'
/** share of the health at which it gets serious */
export const CRITICAL = 0.25
const HOUSES: Record<string, [string, string]> = {
  hall: ['THE GREAT HALL COMES DOWN', 'The great hall comes down!'], 'bell tower': ['THE BELL TOWER FALLS', 'The bell tower falls!'], 'drum tower': ['THE DRUM TOWER FALLS', 'The drum tower falls!'],
  'pagoda 1': ['THE PAGODA COLLAPSES', 'The pagoda collapses!'], bridge: ['THE BRIDGE IS GONE', 'The bridge is gone!'], chimney: ['THE FORGE LOSES ITS CHIMNEY', 'There goes the chimney!'], 'giant sword': ['THE GIANT SWORD FALLS', 'The giant sword falls!'],
}
const RUIN: [string, string][] = [['A HOUSE COMES DOWN', 'A house comes down!'], ['NOTHING LEFT BUT DUST', 'Nothing left but dust!'], ['ANOTHER BUILDING GONE', 'Another building gone!'], ['FLAT AS THE FLOOR', 'Flat as the floor!'], ['THE ISLAND SHAKES', 'The whole island shakes!']]
const SMALL = /vine|lantern|hilt|ribbon|mast|trunk|chain| top$|pagoda [23]/

export class GameMaster {
  now: Line | null = null
  /** seconds since the line came */
  t = 0
  private queue: { l: Line; until: number }[] = []
  private clock = 0
  private readonly low: boolean[] = []
  private kos = 0
  private houses = 0
  private lastHouse = -99
  private lastCrit = -99
  private point = -1
  private readonly run: { n: number; t: number; told: number }[] = []
  /** a new line came: speak it */
  onLine: (l: Line) => void = () => {}

  /** me: the fighter of the player, -1 = nobody plays */
  constructor(private readonly me = -1) {}

  private name(f: Fighter | undefined): string {
    return !f ? 'SOMEBODY' : f.id === this.me ? 'YOU' : HERO_DEFS[f.hero]!.name.toUpperCase()
  }

  private tell(text: string, say: string, color: string, prio: number, hold = 2, sub?: string): void {
    const l: Line = { text, say, color, prio, hold, ...(sub ? { sub } : {}) }
    if (!this.now || (prio > this.now.prio && this.t > 0.45) || prio >= this.now.prio + 3) this.show(l)
    else {
      this.queue.push({ l, until: this.clock + (prio >= 6 ? 4.5 : 2.4) })
      this.queue.sort((a, b) => b.l.prio - a.l.prio)
      this.queue.length = Math.min(3, this.queue.length)
    }
  }
  private show(l: Line): void {
    this.now = l
    this.t = 0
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
      const n = this.name(f), low = n.charAt(0) + n.slice(1).toLowerCase()
      switch (e.kind) {
        case 'ko': {
          if (!f) break
          this.low[f.id] = false
          const k = f.lastHitBy >= 0 && f.lastHitBy !== f.id ? real(f.lastHitBy) : undefined
          this.kos++
          if (quiet) break
          const duel = w.fighters.filter(q => q.clone === 0)
          const score = duel.length === 2 ? `${HERO_DEFS[duel[0]!.hero]!.name.toUpperCase()}  ${duel[0]!.kills} : ${duel[1]!.kills}  ${HERO_DEFS[duel[1]!.hero]!.name.toUpperCase()}` : k ? `${this.name(k)}: ${k.kills}` : undefined
          const K = this.name(k), kl = K.charAt(0) + K.slice(1).toLowerCase()
          const said: [string, string] = me ? ['YOU ARE DOWN', 'You are down!']
            : !k ? [`${n} FALLS`, `${low} falls!`]
              : this.kos === 1 ? ['FIRST KNOCK-OUT', `First knock-out! ${low} is down!`]
                : k.hp < k.maxHp * 0.15 ? [`${K} TURNS IT AROUND`, `What a comeback! ${kl} ${K === 'YOU' ? 'take' : 'takes'} it!`]
                  : ([[`${n} IS DOWN`, `${low} is down!`], [`${n} IS KNOCKED OUT`, `${low} is knocked out!`], [`LIGHTS OUT FOR ${n}`, `Lights out for ${low}!`]] as [string, string][])[this.kos % 3]!
          this.tell(said[0], said[1], RED, 8, 2.6, score)
          if (k && w.killLimit > 1 && w.winner < 0 && k.kills === w.killLimit - 1 && this.point !== k.id) {
            this.point = k.id
            this.tell(`MATCH POINT: ${K}`, `Match point for ${kl}!`, GOLD, 7, 2.2)
          }
          break
        }
        case 'respawn':
          if (f) this.low[f.id] = false
          if (f && !quiet) this.tell(me ? 'YOU ARE BACK' : `${n} IS BACK`, me ? 'You are back!' : `${low} is back!`, accentOf(f.hero).light, 6, 1.9, me ? 'FULL HEALTH' : 'WITH FULL HEALTH')
          break
        case 'crit':
          // the player has his own big line for this one
          if (!f || quiet || this.me >= 0 || this.clock - this.lastCrit < 5 || events.some(q => q.kind === 'sky' && q.f === e.f)) break
          this.lastCrit = this.clock
          this.tell('CRITICAL HIT', `Critical hit!`, GOLD, 5, 1.8, `${n} GOES FLYING`)
          break
        case 'sky':
          if (f && by && !quiet) this.tell(`${n} ${me ? 'LEAVE' : 'LEAVES'} THE ISLAND`, me ? 'You leave the island!' : `${low} is thrown to another island!`, SKY, 6, 2.4, 'AND THE FIGHT GOES WITH THEM')
          break
        case 'transform': {
          const d = f && formDef(f)
          if (f && d && !quiet && !me) this.tell(d.name.toUpperCase(), `${low} awakens!`, accentOf(f.hero).light, 6, 2.2, `${n} AWAKENS`)
          break
        }
        case 'cast': {
          if (!f || quiet || me || e.a !== 2) break
          const ab = abilityOf(f, 2)
          if (ab) this.tell(ab.name.toUpperCase(), `Here comes the super of ${low}!`, accentOf(f.hero).light, 4, 1.8, `THE SUPER OF ${n}`)
          break
        }
        case 'dragon':
          if (e.a === 3 && !quiet) this.tell('DRAGON AGAINST DRAGON', 'Dragon against dragon!', GOLD, 6, 2.4)
          break
        case 'demolish': {
          const id = w.level.landmarks?.marks[e.a]?.name ?? ''
          if (SMALL.test(id)) break
          this.houses++
          if (quiet || (this.clock - this.lastHouse < 9 && !HOUSES[id])) break
          this.lastHouse = this.clock
          const [text, say] = HOUSES[id] ?? RUIN[(this.houses + (w.seed % 5)) % RUIN.length]!
          this.tell(text, say, STONE, 5, 2.2, this.houses > 1 ? `${this.houses} BUILDINGS DOWN` : 'THE FIRST ONE TODAY')
          break
        }
        case 'hitfx': {
          const s = e.src ?? -1
          if (!by || e.a <= 0) break
          const r = (this.run[s] ??= { n: 0, t: -99, told: 0 })
          r.n = w.tick - r.t < 50 ? r.n + 1 : 1
          if (r.n === 1) r.told = 0
          r.t = w.tick
          if (r.n >= 12 && r.told < 12 && !quiet) {
            r.told = r.n
            this.tell('12 HITS IN A ROW', `${this.name(by).charAt(0) + this.name(by).slice(1).toLowerCase()} does not stop!`, PALE, 3, 1.6, this.name(by))
          }
          break
        }
        case 'victory': {
          const v = real(e.f)
          this.queue.length = 0
          if (v && !quiet) this.show({ text: v.id === this.me ? 'YOU WIN' : `${this.name(v)} WINS THE FIGHT`, say: v.id === this.me ? 'You win the fight!' : `${this.name(v).charAt(0) + this.name(v).slice(1).toLowerCase()} wins the fight!`, color: accentOf(v.hero).light, prio: 9, hold: 3.4 })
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
        this.tell(me ? 'YOUR HEALTH IS CRITICAL' : `${n} IS IN DANGER`, me ? 'Careful! Your health is critical!' : `${n.charAt(0) + n.slice(1).toLowerCase()} is in danger! Critical health!`, RED, 7, 2.1, me ? 'GET AWAY OR FIGHT BACK' : 'CRITICAL HEALTH')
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
const KEY = 'bk3d.voice'
let voiceOn: boolean | null = null
export function storedVoice(): boolean {
  if (voiceOn !== null) return voiceOn
  try {
    voiceOn = localStorage.getItem(KEY) !== 'off'
  } catch {
    voiceOn = true
  }
  return voiceOn
}
export function rememberVoice(on: boolean): void {
  voiceOn = on
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* private mode */
  }
  if (!on && 'speechSynthesis' in window) speechSynthesis.cancel()
}

/** A deep English voice of the computer. Nothing is downloaded. */
function pickVoice(): SpeechSynthesisVoice | null {
  const all = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'))
  const good = (v: SpeechSynthesisVoice): number => (/guy|ryan|brian|christopher|eric|george|daniel|arthur|david|mark|james|male/i.test(v.name) && !/female/i.test(v.name) ? 4 : 0) + (/natural|neural|online/i.test(v.name) ? 1 : 0) + (v.localService ? 1 : 0) + (/en[-_](GB|US)/i.test(v.lang) ? 1 : 0)
  return all.sort((a, b) => good(b) - good(a))[0] ?? null
}
let said = 0
export function speak(l: Line): void {
  if (!storedVoice() || !('speechSynthesis' in window) || sound.settings.muted || sound.settings.volume <= 0.01) return
  // a weaker line waits for nobody: it stays silent while he talks
  if (speechSynthesis.speaking && l.prio <= said) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(l.say)
  const v = pickVoice()
  if (v) u.voice = v
  u.lang = v?.lang ?? 'en-US'
  u.pitch = 0.72
  u.rate = 1.12
  u.volume = Math.min(1, sound.settings.volume * 1.15)
  said = l.prio
  speechSynthesis.speak(u)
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
    const l = this.master.now
    if (l === this.shown) return
    this.shown = l
    if (!l) return
    this.root.innerHTML = `<div class="w" style="--c:${l.color}">${title(l.text, l.text.length > 22 ? this.size * 0.82 : this.size, { fill: l.color })}${l.sub ? `<b>${l.sub}</b>` : ''}</div>`
    this.root.getAnimations().forEach(a => a.cancel())
    const bad = l.prio >= 7
    this.root.animate([{ opacity: 0, scale: bad ? 1.7 : 1.25 }, { opacity: 1, scale: 1, offset: 0.09 }, { opacity: 1, scale: 1.02, offset: 0.88 }, { opacity: 0, scale: 1.02 }], { duration: l.hold * 1000, easing: 'ease-out' })
  }
}
