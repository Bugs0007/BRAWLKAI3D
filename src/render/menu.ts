// Title screen: logo, hero select, mode, map, settings and controls. Shown when
// the page is opened with no address options. It sits over the running game and
// starts a match by loading the page with the chosen options.
import { BOT_LEVELS, botLevel, saveBotLevel } from '../data/bots'
import { active, defaultMatch, KO_CHOICES, matchRule, QUICK, SPOTS, writeMatch, type MatchCfg } from '../data/match'
import type { RuleKind } from '../sim/rules'
import { matchSetup } from './ui/match-setup'
import { HERO_DEFS, PLAYABLE } from '../data/heroes'
import type { Ability } from '../data/heroes/types'
import { heroHp } from '../sim/combat/tuning'
import { sound } from '../audio/sound'
import { shiftName } from './hud'
import { LESSONS, tutorialDone } from './tutorial'
import { accentOf, el, injectTheme } from './ui/theme'
import { logo, title } from './ui/glyphs'
import { abilityIcon, heroIcon, icon, shiftIcon } from './ui/icons'
import { portrait } from './ui/portraits'
import { kbd, startPrompts } from './ui/prompts'
import { shelfList } from './cine/shelf'
import { nameOf } from '../input/binds'
import { controlsHtml, settingsBlock } from './ui/screens'

const ELEMENTALS = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra']
const ROLE: Record<string, { role: string; line: string; diff: number }> = {
  ember: { role: 'PRESSURE', line: 'Fast fire fists. Stays in your face.', diff: 2 },
  tide: { role: 'CONTROL', line: 'Long reach, ice walls, slow pools.', diff: 2 },
  boulder: { role: 'BRUISER', line: 'Heavy hits, armour, stone walls.', diff: 1 },
  gale: { role: 'SPEEDSTER', line: 'Lives in the air. Throws foes around.', diff: 3 },
  volt: { role: 'TEMPO', line: 'Quick hands, quick steps. Calls the storm.', diff: 2 },
  umbra: { role: 'TRICKSTER', line: 'Claws and black holes. Never where you strike.', diff: 3 },
}
const DIFF = ['', 'EASY', 'MEDIUM', 'HARD']
const MODES: [string, string, string, string][] = [
  ['tutorial', 'BASICS', 'Move, hit, block, 5 minutes', 'mode=tutorial'],
  ['learn', 'FIGHTER TUTORIAL', 'Every skill of your fighter', 'mode=learn'],
  ['train', 'TRAINING', 'Dummy and all toggles', 'mode=train'],
  ['1v1', 'QUICK FIGHT', 'You against one bot', 'mode=1v1'],
  ['match', 'MATCH SETUP', '2 to 10 fighters, any teams', ''],
  ['royale', 'BATTLE ROYALE', 'One life, a storm, 8 fighters', 'mode=royale'],
  ['death', 'DEATHMATCH', '3 minutes, all against all', 'mode=death'],
  ['hill', 'KING OF THE HILL', 'Hold the ring of light', 'mode=hill'],
  ['waves', 'SURVIVAL', 'Wave after wave, how far?', 'mode=waves'],
]
export const MAPS: [string, string][] = [
  ['sky-temple', 'SKY TEMPLE'],
  ['test-arena', 'TEST ARENA'],
]

const CSS = `
#startmenu{position:fixed;inset:0;z-index:20;overflow:hidden;background:linear-gradient(180deg,rgba(16,9,28,.55),rgba(16,9,28,.18) 30%,rgba(16,9,28,.45) 68%,rgba(12,6,20,.9))}
#startmenu .stage{position:absolute;left:50%;top:50%;width:1240px;height:720px;margin:-360px 0 0 -620px;transform:scale(var(--fit))}
#startmenu .logo{position:absolute;left:14px;top:6px;filter:drop-shadow(0 8px 12px rgba(0,0,0,.5));animation:bk-in .5s ease-out both}
#startmenu .top{position:absolute;right:16px;top:18px;display:flex;gap:8px}
#startmenu .top .bk-btn{font-size:13px;letter-spacing:.12em;padding:9px 18px}
#startmenu .heroes{position:absolute;left:20px;top:122px;width:848px}
#startmenu .tabs{display:flex;gap:8px;align-items:center;margin-bottom:10px}
#startmenu .tabs .bk-h{flex:1}
#startmenu .tabs .bk-btn{font-size:12px;letter-spacing:.14em}
#startmenu .cards{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;height:328px}
#startmenu .card{position:relative;border:0;padding:0;cursor:pointer;color:inherit;font:inherit;background:var(--panel-tall) 0 0/100% 100% no-repeat;display:flex;flex-direction:column;align-items:center;transition:transform .18s cubic-bezier(.2,1.4,.4,1),filter .18s;animation:bk-in .45s ease-out both}
#startmenu .card:before{content:'';position:absolute;left:9px;right:12px;top:8px;height:166px;background:linear-gradient(180deg,var(--ac),transparent);opacity:.3;clip-path:polygon(0 3%,100% 0,98% 100%,2% 92%)}
#startmenu .card:hover{transform:translateY(-6px);filter:brightness(1.18)}
#startmenu .card.on{transform:translateY(-10px)}
#startmenu .card.on:after{content:'';position:absolute;inset:-4px;border:3px solid var(--gold-l);clip-path:polygon(0 0,34px 0,34px 3px,3px 3px,3px 34px,0 34px,0 100%,34px 100%,34px calc(100% - 3px),3px calc(100% - 3px),3px calc(100% - 34px),100% calc(100% - 34px),100% 100%,calc(100% - 34px) 100%,calc(100% - 34px) 0,100% 0,100% 34px,0 34px);pointer-events:none;box-shadow:inset 0 0 22px var(--ac)}
#startmenu .card:focus-visible{outline:2px solid #fff}
#startmenu .card .pt{margin-top:14px;position:relative;filter:drop-shadow(0 8px 10px rgba(0,0,0,.55))}
#startmenu .card .el{position:absolute;left:8px;top:8px;width:34px;height:34px;border-radius:50%;background:var(--ink);border:2px solid var(--ac);color:var(--ac);display:flex;align-items:center;justify-content:center;--hi:var(--ac-l)}
#startmenu .card .nm{margin-top:12px;position:relative}
#startmenu .card .role{margin-top:7px;font-size:12px;font-weight:800;letter-spacing:.14em;color:var(--ac-l)}
#startmenu .card .line{font-size:12px;color:#d8cbe8;padding:4px 9px 0;text-align:center;line-height:1.25;min-height:64px}
#startmenu .card .diff{display:flex;gap:6px;align-items:center;margin-top:5px;font-size:10px;letter-spacing:.18em;color:#bfb2d0}
#startmenu .card .diff i{width:9px;height:9px;transform:rotate(45deg);background:#0d0912;box-shadow:0 0 0 1.2px var(--gold)}
#startmenu .card .diff i.f{background:var(--gold-l)}
#startmenu .grid{display:grid;grid-template-columns:repeat(8,1fr);gap:8px;height:342px;align-content:start}
#startmenu .mini{border:0;cursor:pointer;color:inherit;font:inherit;font-size:12px;font-weight:700;line-height:1.1;height:134px;overflow:hidden;display:flex;flex-direction:column;align-items:center;gap:4px;padding:9px 2px 4px;background:var(--panel) 0 0/100% 100% no-repeat;transition:transform .15s,filter .15s}
#startmenu .mini span{max-width:100%}
#startmenu .mini small{font-size:9px;color:#b9abd0;text-align:center;line-height:1.1}
#startmenu .mini:hover{transform:translateY(-4px);filter:brightness(1.3)}
#startmenu .mini.on{background-image:var(--tile-on);color:#2a1a12}
#startmenu .mini.on small{color:#5a4030}
#startmenu .modes{position:absolute;left:20px;top:536px;width:848px}
#startmenu .lv{position:absolute;right:0;top:-8px;display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;letter-spacing:.22em;color:var(--gold-l)}#startmenu .lv.off{opacity:.35;pointer-events:none}
#startmenu .lv .bk-btn{font-size:11px;letter-spacing:.1em;padding:5px 12px}
#startmenu .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:6px 8px;margin-top:8px}
#startmenu .tiles .bk-btn{height:49px;padding:4px 6px;font-size:17px;letter-spacing:.03em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
#startmenu .tiles small{font-size:11.5px;font-weight:600;opacity:.75;letter-spacing:0}
#startmenu .maps{display:flex;align-items:center;gap:8px;margin-top:9px;font-size:12px;font-weight:800;letter-spacing:.22em;color:var(--gold-l)}
#startmenu .maps .bk-btn{font-size:12px;letter-spacing:.1em;margin-left:2px}
#startmenu .detail{position:absolute;right:16px;top:122px;width:340px;height:484px;padding:20px 22px;background:var(--panel-tall) 0 0/100% 100% no-repeat}
#startmenu .detail .an{font-size:11px;letter-spacing:.26em;color:var(--ac-l);font-weight:800;text-transform:uppercase;margin:8px 0 4px}
#startmenu .detail .bk-h{font-size:10px;margin:7px 0 4px}
#startmenu .mvs{display:grid;grid-template-columns:1fr 1fr;gap:4px 6px}
#startmenu .mv{display:flex;gap:6px;align-items:center;height:36px;min-width:0;padding:0 2px;cursor:help;border-bottom:1px solid transparent}
#startmenu .mv.on{background:rgba(255,230,180,.1);border-bottom-color:var(--gold)}
#startmenu .mv .ic{flex:none;width:31px;height:31px;border-radius:50%;background:radial-gradient(circle at 50% 35%,#3b2e52,#17111f);border:1.5px solid var(--gold);color:var(--ac);--hi:var(--ac-l);display:flex;align-items:center;justify-content:center}
#startmenu .mv>div:last-child{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0}
#startmenu .mv kbd{font-size:9px;min-width:16px;padding:2px 5px 1px}
#startmenu .mv b{font-size:11.5px;line-height:1.05;letter-spacing:0;max-width:108px}
#startmenu .detail .note{position:absolute;left:22px;right:22px;bottom:16px;height:47px;overflow:hidden;font-size:12px;line-height:1.3;color:#e3d8f2;border-top:1px solid rgba(233,184,92,.4);padding-top:6px}
#startmenu .go{position:absolute;right:16px;bottom:30px;width:340px;height:80px}
#startmenu .go .bk-cta{width:100%;height:100%}
#startmenu .hint{position:absolute;right:16px;bottom:8px;width:340px;text-align:center;font-size:11px;letter-spacing:.14em;color:#cbbfdd}
#startmenu .pop{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,6,18,.7);z-index:3}
#startmenu .pop[hidden]{display:none}
#startmenu .pop>div{background:var(--panel) 0 0/100% 100% no-repeat;padding:32px 44px;scale:min(1.8,var(--fit));display:flex;flex-direction:column;align-items:center;gap:18px;min-width:500px;animation:bk-in .2s both}
`

const load = (k: string, d: string): string => {
  try {
    return localStorage.getItem('bk3d.' + k) ?? d
  } catch {
    return d
  }
}
const save = (k: string, v: string): void => {
  try {
    localStorage.setItem('bk3d.' + k, v)
  } catch {
    /* private mode */
  }
}

function lastMatch(hero: string): MatchCfg {
  const d = defaultMatch(PLAYABLE, hero)
  try {
    const c = JSON.parse(load('match', '')) as MatchCfg
    if (Array.isArray(c.spots)) d.spots = d.spots.map((q, i) => {
      const s = { ...q, ...c.spots[i] }
      return { ...s, hero: s.hero === 'any' || PLAYABLE.includes(s.hero) ? s.hero : q.hero }
    }).slice(0, SPOTS)
    if ((KO_CHOICES as readonly number[]).includes(c.ko)) d.ko = c.ko
    d.rule = matchRule(c.rule)
  } catch {
    /* the first time */
  }
  return d
}

export function showMenu(host: HTMLElement): void {
  injectTheme()
  startPrompts()
  el('style', '', CSS, document.head)
  document.body.classList.add('bk-menu')
  const root = el('div', 'bk', '', host)
  root.id = 'startmenu'
  root.addEventListener('keydown', e => e.code === 'Space' && e.stopPropagation())
  const stage = el('div', 'stage', '', root)
  const fit = (): void => root.style.setProperty('--fit', String(Math.min(window.innerWidth / 1256, window.innerHeight / 724)))
  window.addEventListener('resize', fit)
  fit()

  let hero = load('hero', 'ember')
  if (!PLAYABLE.includes(hero)) hero = 'ember'
  let mode = load('mode', tutorialDone() ? '1v1' : 'tutorial') // new players start with the lessons
  if (!MODES.some(m => m[0] === mode)) mode = '1v1'
  let map = load('map', 'sky-temple')
  if (!MAPS.some(m => m[0] === map)) map = 'sky-temple'

  /** the last match that was set up in this browser */
  const match = lastMatch(hero)
  let setup: HTMLElement | null = null

  const button = (cls: string, html: string, parent: HTMLElement, on: () => void): HTMLButtonElement => {
    const b = el('button', cls, html, parent)
    b.type = 'button'
    b.onclick = () => {
      sound.unlock()
      sound.uiClick()
      on()
    }
    b.onpointerenter = () => sound.uiHover()
    return b
  }

  el('div', 'logo', logo(112), stage)
  const top = el('div', 'top', '', stage)
  const pop = el('div', 'pop', '', root)
  pop.hidden = true
  const openPop = (name: string, body: HTMLElement, close = 'DONE'): void => {
    pop.innerHTML = ''
    const sheet = el('div', '', title(name, 34), pop)
    sheet.appendChild(body)
    const b = button('bk-btn bk-cta', title(close, 16, { fill: 'url(#bk-pale)' }), sheet, () => (pop.hidden = true))
    b.setAttribute('aria-label', close)
    pop.hidden = false
    b.focus()
  }
  pop.onclick = e => e.target === pop && (pop.hidden = true)
  window.addEventListener('keydown', e => {
    if (e.code !== 'Escape') return
    if (!pop.hidden) pop.hidden = true
    else if (setup) {
      setup.remove()
      setup = null
    }
  })
  const together = button('bk-btn bk-cta', 'PLAY WITH FRIENDS', top, () => (location.search = '?room'))
  together.title = 'Online, or on the same Wi-Fi'
  button('bk-btn', 'REPLAYS', top, () => openPop('REPLAYS', shelfList()))
  button('bk-btn', 'CONTROLS', top, () => openPop('CONTROLS', el('div', '', controlsHtml())))
  button('bk-btn', 'SETTINGS', top, () => openPop('SETTINGS', settingsBlock()))
  const close = button('bk-btn', 'FREE PLAY ✕', top, () => {
    root.remove()
    document.body.classList.remove('bk-menu')
  })
  close.title = 'Close the menu and keep the running match'

  let fight: HTMLButtonElement | null = null
  let hint: HTMLDivElement | null = null
  function paintGo(): void {
    if (!fight || !hint) return
    const label = mode === 'tutorial' || mode === 'learn' ? 'LEARN' : mode === 'train' ? 'TRAIN' : mode === 'match' ? 'SET UP' : 'FIGHT'
    fight.innerHTML = title(label, 40, { fill: 'url(#bk-pale)' })
    fight.setAttribute('aria-label', label)
    hint.textContent = mode === 'tutorial' ? `EMBER · ${LESSONS.length} short lessons` : mode === 'learn' ? `${HERO_DEFS[hero]!.name} · all skills, two combos, one fight` : mode === 'match' ? `${active(match).length} FIGHTERS` : `${HERO_DEFS[hero]!.name} · ${MODES.find(m => m[0] === mode)![1]}`
  }

  // --- heroes ---
  const heroes = el('div', 'heroes', '', stage)
  el('div', 'tabs', '<div class="bk-h">Choose your fighter</div>', heroes)
  const cards = el('div', 'cards', '', heroes)
  const heroBtns = new Map<string, HTMLButtonElement>()

  const detail = el('div', 'detail', '', stage)
  const vars = (e: HTMLElement, id: string): void => {
    const a = accentOf(id)
    e.style.setProperty('--ac', a.main)
    e.style.setProperty('--ac-l', a.light)
  }
  let shown = ''
  const showMoves = (id: string): void => {
    if (id === shown) return
    shown = id
    const d = HERO_DEFS[id]!
    vars(detail, id)
    // hero notes carry porting remarks: show the player only the sentences about the move
    const plain = (note: string): string => note.split(/(?<=\.)\s+/).filter(t => !/2D|\bpx\b|port|not done|approximat/i.test(t)).join(' ')
    const notes: string[] = []
    const move = (ic: string, key: string, name: string, note: string): string => {
      notes.push(note || name)
      return `<div class="mv" tabindex="0" data-n="${notes.length - 1}"><div class="ic">${icon(ic, 22)}</div><div>${kbd(key)}<b>${name}</b></div></div>`
    }
    const ab = (key: string, a: Ability | undefined): string => (a ? move(abilityIcon(a), key, a.name, plain(a.note ?? '')) : '')
    const group = (name: string, body: string): string => (body ? `<div class="bk-h">${name}</div><div class="mvs">${body}</div>` : '')
    const kit = d.kit
    const dragon = kit?.q?.do[0]?.kind === 'dragon'
    const shiftNote = d.shift.kind === 'element' ? 'Your element carries you across the arena.' : d.shift.kind === 'flight' ? 'Take off and steer with your aim.' : d.shift.kind === 'blink' ? 'A short, fast step.' : 'A charge with a shoulder hit.'
    const attack =
      move('fist', 'LMB', d.moves?.light?.[0]?.name ?? 'Light string', d.moves ? `${d.moves.light.length} step string. ${nameOf('RMB')} is ${d.moves.heavy.name}.` : `${nameOf('RMB')}: charged heavy.`) +
      ab('1', kit?.a1) + ab('2', kit?.a2) + ab('3', kit?.a3) + ab('4', kit?.a4) + ab('E', kit?.e) + ab('F', kit?.f) + (dragon ? '' : ab('V', kit?.q))
    const movement = move(shiftIcon(id), 'SHIFT', shiftName(id), shiftNote)
    detail.innerHTML =
      title(d.name, d.name.length > 9 ? 22 : 30) +
      `<div class="an">${d.anime === 'original' ? (ROLE[id]?.role ?? 'ORIGINAL') : d.anime} · ${heroHp(id)} HP</div>` +
      group('Attack', attack) +
      group('Movement', movement) +
      group(dragon ? 'Dragon and super' : 'Super', (dragon ? ab('V', kit?.q) : '') + ab('R', kit?.ult?.[0])) +
      '<div class="note"></div>'
    const noteBox = detail.querySelector<HTMLElement>('.note')!
    // until a skill is pointed at, the note shows the biggest move
    const first = [...detail.querySelectorAll<HTMLElement>('.mv')].at(-2) ?? null
    const say = (m: HTMLElement | null): void => {
      if (!m) return
      noteBox.textContent = notes[Number(m.dataset.n)] ?? ''
      for (const o of detail.querySelectorAll('.mv')) o.classList.toggle('on', o === m)
    }
    for (const m of detail.querySelectorAll<HTMLElement>('.mv')) {
      m.onpointerenter = () => say(m)
      m.onfocus = () => say(m)
    }
    say(first)
  }
  const paintHeroes = (): void => {
    for (const [k, b] of heroBtns) {
      const on = k === hero
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', String(on))
    }
  }
  const pick = (id: string): void => {
    hero = id
    save('hero', id)
    paintHeroes()
    showMoves(id)
    paintGo()
  }
  const hover = (b: HTMLButtonElement, id: string): void => {
    b.onpointerenter = () => {
      sound.uiHover()
      showMoves(id)
    }
    b.onpointerleave = () => showMoves(hero)
    b.onfocus = () => showMoves(id)
  }
  ELEMENTALS.forEach((id, i) => {
    const d = HERO_DEFS[id]
    if (!d) return
    const r = ROLE[id]!
    const b = button(
      'card',
      `<div class="pt">${portrait(id, 128)}</div><div class="el">${icon(heroIcon(id), 24)}</div><div class="nm">${title(d.name, 20, { fill: 'url(#bk-pale)' })}</div>` +
        `<div class="role">${r.role}</div><div class="line">${r.line}</div><div class="diff">${[1, 2, 3].map(n => `<i class="${n <= r.diff ? 'f' : ''}"></i>`).join('')} ${DIFF[r.diff]}</div>`,
      cards,
      () => pick(id),
    )
    b.style.animationDelay = `${i * 0.06}s`
    b.setAttribute('aria-label', d.name)
    vars(b, id)
    hover(b, id)
    heroBtns.set(id, b)
  })
  // --- modes and map ---
  const modes = el('div', 'modes', '<div class="bk-h">Mode</div>', stage)
  // how good the bot of the quick fight is. MATCH SETUP has a level for every bot
  const lv = el('div', 'lv', 'BOTS', modes)
  const lvBtns = BOT_LEVELS.map(l => {
    const b = button('bk-btn', l.name, lv, () => {
      saveBotLevel(false, l.id)
      paintLevels()
    })
    b.title = l.note
    return b
  })
  const paintLevels = (): void => {
    const now = botLevel(false).id
    lv.classList.toggle('off', mode !== '1v1' && !(QUICK[mode as RuleKind] && mode !== 'waves'))
    lvBtns.forEach((b, i) => {
      b.classList.toggle('on', BOT_LEVELS[i]!.id === now)
      b.setAttribute('aria-pressed', String(BOT_LEVELS[i]!.id === now))
    })
  }
  const tiles = el('div', 'tiles', '', modes)
  const modeBtns = MODES.map(([id, name, sub]) =>
    button('bk-btn', `<span>${name}</span><small>${sub}</small>`, tiles, () => {
      mode = id
      save('mode', id)
      paintModes()
      if (id === 'match') openSetup()
    }),
  )
  function openSetup(): void {
    setup?.remove()
    // the fighter of the menu is yours there too
    const mine = match.spots.find(q => q.who === 'you')
    if (mine) mine.hero = hero
    match.map = map
    const keep = (c: MatchCfg): void => {
      save('match', JSON.stringify(c))
      const you = c.spots.find(q => q.who === 'you')
      if (you && PLAYABLE.includes(you.hero)) save('hero', (hero = you.hero))
      save('map', (map = c.map))
    }
    setup = matchSetup(root, match, {
      save: keep,
      start: c => (location.search = `?mode=match&s=${writeMatch(c)}&ko=${c.ko}${c.rule === 'ko' ? '' : `&rule=${c.rule}`}${c.map === 'sky-temple' ? '' : `&map=${c.map}`}`),
      back: () => {
        setup?.remove()
        setup = null
        paintModes()
        paintMaps()
        showMoves(hero)
      },
    }, MAPS)
  }
  const paintModes = (): void => {
    modeBtns.forEach((b, i) => {
      b.classList.toggle('on', MODES[i]![0] === mode)
      b.setAttribute('aria-pressed', String(MODES[i]![0] === mode))
    })
    paintHeroes()
    paintLevels()
    paintGo()
  }
  const maps = el('div', 'maps', 'MAP', modes)
  const mapBtns = MAPS.map(([id, name]) =>
    button('bk-btn', name, maps, () => {
      map = id
      save('map', id)
      paintMaps()
    }),
  )
  const paintMaps = (): void => mapBtns.forEach((b, i) => b.classList.toggle('on', MAPS[i]![0] === map))

  const go = el('div', 'go', '', stage)
  fight = button('bk-btn bk-cta', '', go, () => {
    if (mode === 'match') return openSetup()
    const q = MODES.find(m => m[0] === mode)![3]
    location.search = `?hero=${mode === 'tutorial' ? 'ember' : hero}&${q}${map === 'sky-temple' ? '' : `&map=${map}`}`
  })
  hint = el('div', 'hint', '', stage)
  paintModes()
  paintMaps()
  paintHeroes()
  showMoves(hero)
}
