// Watch mode: two bots fight, you watch. Big health bars like in a fighting game, film bars, and a control
// strip that hides when the mouse rests. It has the same methods that app.ts calls on the player HUD.
import { inputSettings, saveInput } from '../input/device'
import type * as THREE from 'three/webgpu'
import { HERO_DEFS, PLAYABLE } from '../data/heroes'
import { parseMatch, remix, writeMatch } from '../data/match'
import { sideName, teamLook, writeTeams } from '../data/teams'
import { sound } from '../audio/sound'
import { formDef, formLevel, layerOf, POWER } from '../sim/abilities/forms'
import type { SimEvent } from '../sim/events'
import { ACT, type Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import type { CamMode, Director } from './director'
import type { PlayHud } from './hud'
import { ANNOUNCER, rememberVoice, storedVoice } from './master'
import { title } from './ui/glyphs'
import { portrait } from './ui/portraits'
import { accentOf, el, injectTheme } from './ui/theme'

export type MatchHud = Pick<PlayHud, 'paused' | 'setCamera' | 'showFocusToast' | 'onEvents' | 'update' | 'updateCombat' | 'menuCamera'>

const CSS = `
#bk-watch{position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden}
#bk-watch .bar{position:absolute;left:0;right:0;height:7.2vh;background:#000;transition:transform .5s ease}
#bk-watch .bar.t{top:0}#bk-watch .bar.b{bottom:0}
#bk-watch.nofilm .bar.t{transform:translateY(-101%)}#bk-watch.nofilm .bar.b{transform:translateY(101%)}
#bk-watch .side{position:absolute;top:calc(7.2vh + 14px);width:min(39vw,560px);display:flex;gap:12px;align-items:flex-start;transition:opacity .3s}
#bk-watch.nofilm .side{top:14px}
#bk-watch .side.l{left:22px}#bk-watch .side.r{right:22px;flex-direction:row-reverse;text-align:right}
#bk-watch .pt{flex:none;width:74px;height:74px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
#bk-watch .in{flex:1;min-width:0}
#bk-watch .nm{display:flex;align-items:center;gap:10px;height:26px}#bk-watch .r .nm{flex-direction:row-reverse}
#bk-watch .fm{font-size:12px;font-weight:800;letter-spacing:.16em;color:var(--ac-l);text-shadow:0 1px 3px #000}
#bk-watch .hp{position:relative;height:19px;margin-top:4px;background:rgba(13,9,18,.82);box-shadow:0 0 0 2px rgba(233,184,92,.75);transform:skewX(-16deg);overflow:hidden}
#bk-watch .r .hp,#bk-watch .r .pw,#bk-watch .r .mn{transform:skewX(16deg)}
#bk-watch .hp i,#bk-watch .pw i,#bk-watch .mn i{position:absolute;inset:0;transform-origin:left;transform:scaleX(1)}
#bk-watch .r i{transform-origin:right}
#bk-watch .hp .lag{background:#fff3d0;transition:transform .55s .18s ease-out}
#bk-watch .hp .now{background:linear-gradient(180deg,#9dff8a,#38b54a)}#bk-watch .low .hp .now{background:linear-gradient(180deg,#ff9a7a,#d8322a)}
#bk-watch .hp .form{background:linear-gradient(180deg,var(--ac-l),var(--ac));height:6px;bottom:auto}
#bk-watch .pw{position:relative;height:6px;width:62%;margin-top:6px;background:rgba(13,9,18,.8);box-shadow:0 0 0 1px rgba(233,184,92,.5);overflow:hidden}#bk-watch .r .pw{margin-left:auto}
#bk-watch .mn{position:relative;height:5px;width:62%;margin-top:4px;background:rgba(13,9,18,.8);box-shadow:0 0 0 1px rgba(140,190,255,.5);overflow:hidden}#bk-watch .r .mn{margin-left:auto}#bk-watch .mn i{background:linear-gradient(90deg,#2a5cff,#5cc8ff)}
#bk-watch .pw i{background:linear-gradient(90deg,#ff9d2e,#ffe27a)}
#bk-watch .mid{position:absolute;left:50%;top:calc(7.2vh + 10px);transform:translateX(-50%);display:flex;gap:16px;align-items:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,.6))}
#bk-watch.nofilm .mid{top:12px}
#bk-watch .strip{position:absolute;left:50%;bottom:calc(7.2vh + 14px);transform:translateX(-50%);display:flex;gap:6px;align-items:center;pointer-events:auto;transition:opacity .35s;padding:8px 12px;background:rgba(16,10,24,.78);box-shadow:0 0 0 1px rgba(233,184,92,.4);white-space:nowrap}
#bk-watch .strip .bk-btn{font-size:12px;letter-spacing:.06em;padding:7px 11px;min-width:0}
#bk-watch .strip s{width:1px;height:22px;background:rgba(233,184,92,.4);margin:0 5px}
#bk-watch.rest .strip{opacity:0;pointer-events:none}#bk-watch.rest{cursor:none}
#bk-watch.clean .side,#bk-watch.clean .mid{opacity:0!important;animation:none}#bk-watch.clean~#bk-master{opacity:0!important}
#bk-watch .strip{width:max-content;max-width:97vw;flex-wrap:wrap;justify-content:center}
#bk-watch .aim{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.55);opacity:0}#bk-watch.pov .aim{opacity:.85}#bk-watch.clean .aim{opacity:0}
#bk-watch .free{position:absolute;left:50%;bottom:calc(7.2vh + 76px);transform:translateX(-50%);font-size:13px;font-weight:700;text-shadow:0 1px 3px #000}
#bk-watch .free[hidden]{display:none}
#bk-watch .end{position:absolute;left:0;right:0;bottom:17vh;display:flex;flex-direction:column;align-items:center;gap:12px;pointer-events:auto;animation:bk-in .5s ease-out both}
#bk-watch .end[hidden]{display:none}
#bk-watch .end .st{display:flex;gap:34px;font-size:15px;font-weight:700;padding:10px 26px;background:rgba(16,10,24,.8);box-shadow:0 0 0 1px rgba(233,184,92,.45)}
#bk-watch .end .st b{color:var(--ac-l)}
#bk-watch .end .row{display:flex;gap:10px}#bk-watch .end .bk-btn{padding:11px 22px;font-size:15px}
#bk-watch .team{position:absolute;top:calc(7.2vh + 14px);display:flex;flex-direction:column;gap:14px;transition:opacity .3s}#bk-watch.nofilm .team{top:14px}
#bk-watch .team.l{left:22px}#bk-watch .team.r{right:22px;align-items:flex-end}
#bk-watch .tm{display:flex;flex-direction:column;gap:5px}#bk-watch .tm>b{font:800 12px system-ui;letter-spacing:.2em;color:var(--t);text-shadow:0 1px 3px #000}#bk-watch .team.r .tm{align-items:flex-end}
#bk-watch .rw{display:flex;align-items:center;gap:8px;transition:opacity .25s}#bk-watch .team.r .rw{flex-direction:row-reverse;text-align:right}#bk-watch .rw.dead{opacity:.38}
#bk-watch .rw .pt{width:38px;height:38px;border-radius:50%;box-shadow:0 0 0 2px var(--t);background:rgba(13,9,18,.7)}
#bk-watch .rw .nn{font:800 13px system-ui;letter-spacing:.08em;color:#fff;text-shadow:0 1px 3px #000}#bk-watch .rw .nn i{font-style:normal;color:var(--t);margin:0 7px}
#bk-watch .rw .hp{width:min(17vw,210px);height:10px;margin-top:3px;box-shadow:0 0 0 1.5px rgba(0,0,0,.65)}#bk-watch .rw .hp .now{background:var(--t)}
#bk-watch .sc{display:flex;gap:18px;align-items:flex-start}#bk-watch .goal{position:absolute;left:50%;top:calc(7.2vh + 62px);transform:translateX(-50%);font:800 11px system-ui;letter-spacing:.24em;color:#ffe9c4;text-shadow:0 1px 3px #000}#bk-watch.nofilm .goal{top:62px}
#bk-watch.clean .team,#bk-watch.clean .goal{opacity:0!important}
@media (max-width:900px){#bk-watch .strip{transform:translateX(-50%) scale(.78);transform-origin:bottom}#bk-watch .pt{width:46px;height:46px}#bk-watch .bar{height:4vh}#bk-watch .side,#bk-watch .mid{top:calc(4vh + 8px)}}
`

const CAMS: [CamMode, string][] = [['director', 'DIRECTOR'], ['orbit', 'ORBIT'], ['a', 'LEFT'], ['b', 'RIGHT'], ['play', 'PLAYER'], ['eyes', 'EYES'], ['free', 'FREE']]
const TIPS: Partial<Record<CamMode, string>> = { play: 'Behind the fighter, as if you play him', eyes: 'What the fighter sees' }
const SPEEDS = [0.25, 0.5, 1, 2]
const REST = 2600

type Side = { root: HTMLElement; name: HTMLElement; form: HTMLElement; now: HTMLElement; lag: HTMLElement; layer: HTMLElement; pow: HTMLElement; mana: HTMLElement; id: number; seen: string }

export class WatchHud implements MatchHud {
  /** chosen speed of the fight */
  speed = 1
  /** id of the replay of this fight, once it is over */
  replay: () => string | undefined = () => undefined
  /** the match is over: the fight stands still like a photo, only the camera goes on */
  private frozen = false
  private stop = false
  private readonly root: HTMLElement
  private readonly sides: Side[] = []
  private readonly mid: HTMLElement
  private readonly end: HTMLElement
  private readonly free: HTMLElement
  private camera: THREE.Camera | null = null
  private score = ''
  private over = false
  private rest = performance.now() + REST
  private readonly damage: number[] = []
  private readonly best: number[] = []
  private readonly run: { n: number; t: number }[] = []
  private readonly camBtns: HTMLButtonElement[] = []
  private readonly spdBtns: HTMLButtonElement[] = []
  private pauseBtn!: HTMLButtonElement
  private whoBtn!: HTMLButtonElement
  private next = 0

  constructor(host: HTMLElement, private readonly w: World, private readonly dir: Director) {
    injectTheme()
    el('style', '', CSS, document.head)
    this.root = el('div', 'bk', '<div class="bar t"></div><div class="bar b"></div><div class="aim"></div>', host)
    this.root.id = 'bk-watch'
    this.all = w.fighters.filter(f => f.clone === 0)
    this.teams = [...new Set(this.all.map(f => f.team))]
    this.crowd = this.all.length > 2
    if (this.crowd) this.roster()
    else for (const team of [0, 1]) this.sides.push(this.side(team))
    this.mid = el('div', 'mid', '', this.root)
    this.free = el('div', 'free', 'WASD fly · Q E down and up · SHIFT fast · drag to look', this.root)
    this.free.hidden = true
    this.end = el('div', 'end', '', this.root)
    this.end.hidden = true
    this.strip()
    this.input()
    sound.watch = true
    dir.slowMo = localStorageGet('watch.slow') !== '0'
    if (localStorageGet('watch.film') === '0') this.root.classList.add('nofilm')
  }

  /** H: nothing on the picture, also no bars over the heads */
  get plain(): boolean {
    return this.root.classList.contains('clean')
  }
  private readonly all: Fighter[]
  private readonly teams: number[]
  /** more than two fighters */
  private readonly crowd: boolean
  private readonly rows: { f: Fighter; root: HTMLElement; now: HTMLElement; lag: HTMLElement; ko: HTMLElement; seen: string }[] = []
  /** A column of teams on both sides. */
  private roster(): void {
    const cols = ['l', 'r'].map(c => el('div', `team ${c}`, '', this.root))
    this.teams.forEach((t, k) => {
      const T = teamLook(t), alone = this.all.filter(f => f.team === t).length < 2, box = el('div', 'tm', alone ? '' : `<b>${T.name}</b>`, cols[k % 2]!)
      box.style.setProperty('--t', T.color)
      for (const f of this.all) if (f.team === t) {
        const root = el('div', 'rw', `<div class="pt">${portrait(f.hero, 38)}</div><div><div class="nn">${HERO_DEFS[f.hero]!.name}<i></i></div><div class="hp"><i class="lag"></i><i class="now"></i></div></div>`, box)
        const q = (s: string): HTMLElement => root.querySelector<HTMLElement>(s)!
        this.rows.push({ f, root, now: q('.now'), lag: q('.lag'), ko: q('.nn i'), seen: '' })
      }
    })
    el('div', 'goal', `FIRST ${this.teams.length === this.all.length ? '' : 'TEAM '}TO ${this.w.killLimit}`, this.root)
  }
  private total(team: number): number {
    return this.all.reduce((a, f) => a + (f.team === team ? f.kills : 0), 0)
  }

  get paused(): boolean {
    return this.stop
  }

  /** how fast the fight runs now (the slow motion of the director comes on top) */
  get flow(): number {
    return this.stop || this.frozen ? 0 : this.speed
  }

  setCamera(c: THREE.Camera): void {
    this.camera = c
  }

  // not used without a player
  showFocusToast(): void {}
  update(): void {}

  // ---------------------------------------------------------------- build

  private side(team: number): Side {
    const root = el('div', `side ${team === 0 ? 'l' : 'r'}`, '<div class="pt"></div><div class="in"><div class="nm"><span class="n"></span><span class="fm"></span></div><div class="hp"><i class="lag"></i><i class="now"></i><i class="form"></i></div><div class="pw"><i></i></div><div class="mn"><i></i></div></div>', this.root)
    const q = (s: string): HTMLElement => root.querySelector<HTMLElement>(s)!
    return { root, name: q('.n'), form: q('.fm'), now: q('.now'), lag: q('.lag'), layer: q('.form'), pow: q('.pw i'), mana: q('.mn i'), id: -1, seen: '' }
  }

  private button(host: HTMLElement, text: string, tip: string, on: () => void): HTMLButtonElement {
    const b = el('button', 'bk-btn', text, host)
    b.type = 'button'
    b.title = tip
    b.onclick = () => {
      sound.unlock()
      sound.uiClick()
      on()
      b.blur() // Space stays the pause key
    }
    return b
  }

  private strip(): void {
    const s = el('div', 'strip', '', this.root)
    this.pauseBtn = this.button(s, 'PAUSE', 'Space', () => this.togglePause())
    for (const v of SPEEDS) this.spdBtns.push(this.button(s, `${v}×`, 'Speed of the fight', () => this.setSpeed(v)))
    el('s', '', '', s)
    for (const [m, name] of CAMS) this.camBtns.push(this.button(s, name, `${TIPS[m] ?? 'Camera'} (key C)`, () => this.setCam(m)))
    el('s', '', '', s)
    this.whoBtn = this.button(s, '', 'PLAYER and EYES: change the fighter (key V)', () => this.swap())
    const slow = this.button(s, 'SLOW-MO', 'Slow motion on big moments', () => {
      this.dir.slowMo = !this.dir.slowMo
      localStorageSet('watch.slow', this.dir.slowMo ? '1' : '0')
      slow.classList.toggle('on', this.dir.slowMo)
    })
    slow.classList.toggle('on', localStorageGet('watch.slow') !== '0')
    const film = this.button(s, 'FILM BARS', 'Black bars', () => {
      const off = this.root.classList.toggle('nofilm')
      localStorageSet('watch.film', off ? '0' : '1')
      film.classList.toggle('on', !off)
    })
    film.classList.toggle('on', localStorageGet('watch.film') !== '0')
    for (const [name, tip, key] of [['HEART', 'A light at the heart of every fighter: you find him in smoke', 'glow'], ['FEAR', 'Thrown to another island: he fights for balance and shouts', 'fear']] as const) {
      const b = this.button(s, name, tip, () => {
        saveInput({ [key]: !inputSettings[key] })
        b.classList.toggle('on', inputSettings[key])
      })
      b.classList.toggle('on', inputSettings[key])
    }
    const voice = ANNOUNCER && this.button(s, 'VOICE', 'The voice of the game master', () => {
      rememberVoice(!storedVoice())
      if (voice) voice.classList.toggle('on', storedVoice())
    })
    if (voice) voice.classList.toggle('on', storedVoice())
    this.button(s, 'HIDE', 'Hide everything (key H)', () => this.root.classList.toggle('clean'))
    this.button(s, 'MENU', 'Back to the menu', () => (location.href = location.pathname))
    this.setSpeed(1)
    const want = new URLSearchParams(location.search).get('cam')
    if (new URLSearchParams(location.search).get('side') === 'b') this.swap()
    else this.named()
    this.setCam(CAMS.find(c => c[0] === want)?.[0] ?? 'director')
  }

  private setSpeed(v: number): void {
    this.speed = v
    this.spdBtns.forEach((b, i) => b.classList.toggle('on', SPEEDS[i] === v))
  }

  private setCam(m: CamMode): void {
    if (m !== this.dir.mode) this.dir.setMode(m)
    this.camBtns.forEach((b, i) => b.classList.toggle('on', CAMS[i]![0] === m))
    this.free.hidden = m !== 'free'
    this.whoBtn.style.display = m === 'play' || m === 'eyes' ? '' : 'none'
    this.root.classList.toggle('pov', m === 'play' || m === 'eyes')
  }

  /** The other fighter: his back, his eyes. */
  private swap(): void {
    const all = this.w.fighters.filter(f => f.clone === 0)
    this.dir.who = all[(all.findIndex(f => f.id === this.dir.who) + 1) % all.length]?.id ?? 0
    this.named()
  }
  private named(): void {
    const f = this.w.fighters[this.dir.who]!
    this.whoBtn.innerHTML = `⇄ ${HERO_DEFS[f.hero]!.name}`
    this.whoBtn.style.color = this.crowd ? teamLook(f.team).color : ''
  }

  private togglePause(): void {
    this.stop = !this.stop
    this.pauseBtn.innerHTML = this.stop ? 'PLAY' : 'PAUSE'
    this.pauseBtn.classList.toggle('on', this.stop)
  }

  private input(): void {
    const wake = (): void => {
      this.rest = performance.now() + REST
      this.root.classList.remove('rest')
      document.body.style.cursor = ''
    }
    addEventListener('pointermove', e => {
      wake()
      if (e.buttons & 1 && this.dir.mode === 'free') this.dir.drag(e.movementX, e.movementY)
    })
    addEventListener('pointerdown', () => {
      sound.unlock()
      wake()
    })
    addEventListener('keyup', e => this.dir.key(e.code, false))
    addEventListener('blur', () => {
      for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft']) this.dir.key(k, false)
    })
    addEventListener('keydown', e => {
      sound.unlock()
      if (this.dir.mode === 'free') this.dir.key(e.code, true)
      if (e.repeat) return
      if (e.code === 'Space') {
        e.preventDefault()
        this.togglePause()
      } else if (e.code === 'KeyC') this.setCam(CAMS[(CAMS.findIndex(c => c[0] === this.dir.mode) + 1) % CAMS.length]![0])
      else if (e.code === 'KeyV') {
        // from another camera the first press goes to the fighter
        if (this.dir.mode === 'play' || this.dir.mode === 'eyes') this.swap()
        else this.setCam('play')
      } else if (e.code === 'KeyH') this.root.classList.toggle('clean')
      else if (e.code === 'Escape') this.root.classList.remove('clean')
      else if (/^Digit[1-4]$/.test(e.code)) this.setSpeed(SPEEDS[Number(e.code[5]) - 1]!)
      else return
      wake()
    })
  }

  // ---------------------------------------------------------------- the match

  onEvents(events: readonly SimEvent[], w: World): void {
    if (this.camera) {
      sound.game = true
      sound.onEvents(events, w, this.camera)
    }
    for (const e of events) {
      const src = e.src ?? -1
      if (e.kind === 'hitfx' && src >= 0) {
        this.damage[src] = (this.damage[src] ?? 0) + e.a
        const r = (this.run[src] ??= { n: 0, t: 0 })
        r.n = w.tick - r.t < 50 ? r.n + 1 : 1
        r.t = w.tick
        this.best[src] = Math.max(this.best[src] ?? 0, r.n)
      } else if (e.kind === 'victory') this.finish(w, w.fighters[e.f]?.team ?? 0)
    }
  }

  /** The fighter that a side shows: in teams, the one who fights now. */
  private front(team: number): Fighter | undefined {
    const all = this.w.fighters.filter(f => f.clone === 0 && (f.team === this.w.fighters[0]!.team) === (team === 0))
    return all.find(f => f.id === this.dir.shot.a || f.id === this.dir.shot.b) ?? all.find(f => f.act !== ACT.DEAD) ?? all[0]
  }

  updateCombat(w: World): void {
    if (this.camera) sound.update(w, this.camera, this.stop)
    this.sides.forEach((s, team) => {
      const f = this.front(team)
      if (!f) return
      if (f.id !== s.id) {
        s.id = f.id
        const a = accentOf(f.hero)
        s.root.style.setProperty('--ac', a.main)
        s.root.style.setProperty('--ac-l', a.light)
        s.root.querySelector('.pt')!.innerHTML = portrait(f.hero, 74)
        s.name.innerHTML = title(HERO_DEFS[f.hero]!.name, 22, { fill: 'url(#bk-pale)' })
      }
      const hp = Math.max(0, f.hp / f.maxHp), lv = formLevel(f), layer = layerOf(f.hero)
      const part = lv > 0 ? (f.formHp - (lv - 1) * layer) / layer : 0
      const key = `${hp.toFixed(3)}|${part.toFixed(2)}|${lv}|${(f.power / POWER.max).toFixed(2)}|${(f.mana / 100).toFixed(2)}`
      if (key === s.seen) return
      s.seen = key
      const sx = (e: HTMLElement, v: number): string => (e.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`)
      sx(s.now, hp)
      sx(s.lag, hp)
      sx(s.layer, part)
      sx(s.pow, f.power / POWER.max)
      sx(s.mana, f.mana / 100)
      s.root.classList.toggle('low', hp < 0.3)
      s.form.textContent = lv > 0 ? `${formDef(f)?.name ?? 'FORM'} ${lv}` : ''
    })
    for (const r of this.rows) {
      const hp = Math.max(0, r.f.hp / r.f.maxHp), dead = r.f.act === ACT.DEAD, key = `${hp.toFixed(3)}${dead}${r.f.kills}`
      if (key === r.seen) continue
      r.seen = key
      r.now.style.transform = r.lag.style.transform = `scaleX(${dead ? 0 : hp})`
      r.root.classList.toggle('dead', dead)
      r.ko.textContent = r.f.kills > 0 ? `${r.f.kills} KO` : ''
    }
    const score = this.teams.map(t => this.total(t)).join(' - ')
    if (score !== this.score) {
      this.score = score
      this.mid.innerHTML = this.crowd && this.teams.length > 4 ? '' : this.crowd ? `<div class="sc">${this.teams.map(t => title(String(this.total(t)), 40, { fill: teamLook(t).color })).join('')}</div>` : title(score, 40)
    }
    if (performance.now() > this.rest && !this.stop && !this.over && this.dir.mode !== 'free' && !this.root.classList.contains('rest')) {
      this.root.classList.add('rest')
      document.body.style.cursor = 'none'
    }
  }

  menuCamera(): void {}

  private finish(w: World, team: number): void {
    if (this.over) return
    this.over = true
    const win = w.fighters.find(f => f.team === team && f.clone === 0) ?? w.fighters[0]!
    window.setTimeout(() => (this.frozen = true), 6000)
    window.setTimeout(() => {
      sound.fanfare(true)
      this.end.innerHTML = this.crowd ? title(`${sideName(this.all, team).toUpperCase()} WINS`, 62, { fill: teamLook(team).color }) : title(`${HERO_DEFS[win.hero]!.name} WINS`, 62)
      if (this.crowd) return this.finishTeams(w)
      const line = (name: string, list: number[], unit = ''): string => `<span>${name} ${[0, 1].map(t => {
        const ids = w.fighters.filter(f => f.clone === 0 && (f.team === w.fighters[0]!.team) === (t === 0)).map(f => f.id)
        const v = name === 'DAMAGE' ? ids.reduce((a, i) => a + (list[i] ?? 0), 0) : Math.max(0, ...ids.map(i => list[i] ?? 0))
        return `<b style="--ac-l:${accentOf(w.fighters[ids[0]!]!.hero).light}">${Math.round(v)}${unit}</b>`
      }).join(' : ')}</span>`
      el('div', 'st', line('DAMAGE', this.damage) + line('BEST COMBO', this.best) + `<span>TIME <b style="--ac-l:#ffe27a">${Math.floor(w.tick / 3600)}:${String(Math.floor(w.tick / 60) % 60).padStart(2, '0')}</b></span>`, this.end)
      const row = el('div', 'row', '', this.end)
      const id = this.replay()
      if (id) this.button(row, 'CINEMATIC REPLAY', 'Watch this fight as a film, and save it as a video', () => (location.search = `mode=replay&id=${id}`)).classList.add('bk-cta')
      this.button(row, 'REMATCH', 'Same fighters, a new fight', () => this.go({}))
      this.button(row, 'RANDOM MATCH', 'Two other fighters', () => this.go(this.pairs()))
      this.button(row, 'MENU', 'Choose the fighters', () => (location.href = location.pathname))
      const auto = this.button(row, 'AUTO PLAY', 'Go on with random matches by itself', () => {
        const on = localStorageGet('watch.auto') !== '1'
        localStorageSet('watch.auto', on ? '1' : '0')
        auto.classList.toggle('on', on)
        this.arm(on)
      })
      const on = localStorageGet('watch.auto') === '1'
      auto.classList.toggle('on', on)
      this.arm(on)
      this.end.hidden = false
      this.root.classList.remove('rest')
      document.body.style.cursor = ''
    }, 1800)
  }

  /** The end of a fight of teams. */
  private finishTeams(w: World): void {
    const best = [...this.all].sort((a, b) => b.kills - a.kills || (this.damage[b.id] ?? 0) - (this.damage[a.id] ?? 0))[0]!
    // many sides: the best three
    const top = [...this.teams].sort((a, b) => this.total(b) - this.total(a)).slice(0, 4), shown = this.teams.length > 4 ? top : this.teams
    const cell = (name: string, v: (t: number) => number): string => `<span>${name} ${shown.map(t => `<b style="--ac-l:${teamLook(t).color}">${Math.round(v(t))}</b>`).join(' : ')}</span>`
    el('div', 'st', cell('KNOCK-OUTS', t => this.total(t)) + cell('DAMAGE', t => this.all.reduce((a, f) => a + (f.team === t ? this.damage[f.id] ?? 0 : 0), 0)) + `<span>BEST FIGHTER <b style="--ac-l:${teamLook(best.team).color}">${HERO_DEFS[best.hero]!.name}, ${best.kills} KO</b></span>`, this.end)
    const row = el('div', 'row', '', this.end)
    this.button(row, 'WATCH AGAIN', 'The same fight once more, blow for blow', () => this.go({ seed: String(w.seed) })).classList.add('bk-cta')
    this.button(row, 'REMATCH', 'Same teams, a new fight', () => this.go({}))
    this.button(row, 'MIX THE FIGHTERS', 'Same size, other fighters', () => this.go(this.setup() ? { s: writeMatch({ spots: remix(this.setup()!, PLAYABLE), ko: 1, map: '' }) } : { teams: writeTeams(this.teams.map(t => this.all.filter(f => f.team === t).map(() => PLAYABLE[Math.floor(Math.random() * 4)]!))) }))
    this.button(row, 'MENU', 'Change the match', () => (location.href = location.pathname))
    this.end.hidden = false
    this.root.classList.remove('rest')
    document.body.style.cursor = ''
  }

  /** the spots of MATCH SETUP, when the fight comes from there */
  private setup(): ReturnType<typeof parseMatch> {
    const p = new URLSearchParams(location.search)
    return p.get('mode') === 'match' ? parseMatch(p.get('s'), PLAYABLE) : null
  }
  private pairs(): Record<string, string> {
    const s = this.setup()
    return s ? { s: writeMatch({ spots: remix(s, PLAYABLE), ko: 1, map: '' }) } : randomPair()
  }

  private arm(on: boolean): void {
    clearTimeout(this.next)
    if (on) this.next = window.setTimeout(() => this.go(this.pairs()), 9000)
  }

  private go(change: Record<string, string>): void {
    const p = new URLSearchParams(location.search)
    p.delete('seed')
    // the next fight starts with the same camera
    p.set('cam', this.dir.mode === 'free' ? 'director' : this.dir.mode)
    if (this.w.fighters[this.dir.who]?.team !== this.w.fighters[0]!.team) p.set('side', 'b')
    else p.delete('side')
    for (const [k, v] of Object.entries(change)) p.set(k, v)
    location.search = p.toString()
  }
}

function randomPair(): Record<string, string> {
  const n = PLAYABLE.length, a = Math.floor(Math.random() * n)
  return { hero: PLAYABLE[a]!, foe: PLAYABLE[(a + 1 + Math.floor(Math.random() * (n - 1))) % n]! }
}

function localStorageGet(k: string): string | null {
  try {
    return localStorage.getItem('bk3d.' + k)
  } catch {
    return null
  }
}
function localStorageSet(k: string, v: string): void {
  try {
    localStorage.setItem('bk3d.' + k, v)
  } catch {
    /* private mode */
  }
}
