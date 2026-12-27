// PLAY WITH FRIENDS: the list of games (same Wi-Fi first, then open games), and the room with its players and rules.
// The match runs in a frame on top of this page, so the lines between the devices stay open while matches come and go.
import { sound } from '../../audio/sound'
import { BOT_LEVELS } from '../../data/bots'
import { HERO_DEFS, PLAYABLE } from '../../data/heroes'
import { KO_CHOICES } from '../../data/match'
import { MOST_PLAYERS, partyProblem, type Party } from '../../data/party'
import { TEAMS } from '../../data/teams'
import { PadInput } from '../../input/gamepad'
import { MenuNav } from '../../input/menu-nav'
import { cleanName } from '../../me'
import { netName, openMail, type Mail } from '../../net/mail'
import { cleanCode, Finder, GuestRoom, HostRoom, type Found, type Profile, type Room } from '../../net/room'
import { RULES, type RuleKind } from '../../sim/rules'
import type { Probe } from '../app'
import { MAPS } from '../menu'
import { logo, title } from './glyphs'
import { portrait } from './portraits'
import { startPrompts } from './prompts'
import { RULE_NAME, RULE_NOTE } from './rulebar'
import { accentOf, el, injectTheme } from './theme'

const CSS = `
#bk-rooms{position:fixed;inset:0;z-index:20;overflow:auto;background:radial-gradient(120% 90% at 50% 0,#3a2350,#160c22 62%,#0c0714);-webkit-overflow-scrolling:touch}
#bk-rooms .wrap{max-width:1180px;margin:0 auto;padding:14px max(18px,env(safe-area-inset-right,0px)) 24px max(18px,env(safe-area-inset-left,0px))}
#bk-rooms .hd{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
#bk-rooms .hd .sp{flex:1}
#bk-rooms .bk-btn{font-size:15px;letter-spacing:.06em;padding:11px 18px;min-height:42px}
#bk-rooms .bk-btn:disabled{filter:grayscale(1) brightness(.65);cursor:default;transform:none}
#bk-rooms .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;margin-top:14px}
#bk-rooms .box{background:rgba(16,10,26,.62);box-shadow:inset 0 0 0 1px rgba(233,184,92,.28);padding:16px 18px;min-width:0}
#bk-rooms .bk-h{margin-bottom:9px}
#bk-rooms .bk-h+.say{margin-top:-4px}
#bk-rooms .say{font-size:14px;line-height:1.4;color:#d8cbe8}
#bk-rooms input{font:700 20px/1 inherit;font-family:inherit;color:#fff;background:rgba(255,240,210,.09);border:0;border-bottom:2px solid var(--gold);padding:10px 12px;user-select:text;width:100%;min-width:0;letter-spacing:.04em}
#bk-rooms .hs{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
#bk-rooms .hs button{border:0;padding:5px 0 4px;cursor:pointer;color:#fff;font:700 11px inherit;font-family:inherit;background:rgba(255,240,210,.07);opacity:.62;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}
#bk-rooms .hs button svg{width:min(64px,100%);height:auto}
#bk-rooms .hs button:hover{opacity:1}#bk-rooms .hs button.on{opacity:1;background:color-mix(in srgb,var(--ac) 55%,transparent);box-shadow:inset 0 0 0 2px var(--ac-l)}
#bk-rooms .game{width:100%;display:flex;align-items:center;gap:12px;text-align:left;border:0;color:#fff;font:700 16px inherit;font-family:inherit;padding:11px 14px;margin-top:6px;cursor:pointer;background:rgba(255,240,210,.08);border-left:4px solid var(--gold);min-height:52px}
#bk-rooms .game:hover{background:rgba(255,240,210,.18)}#bk-rooms .game.wifi{border-left-color:#7be07a}
#bk-rooms .game small{display:block;font-size:12px;font-weight:600;color:#cbbfdd;letter-spacing:.04em}
#bk-rooms .game b{flex:1;min-width:0}#bk-rooms .game .jo{color:var(--gold-l)}
#bk-rooms .none{padding:13px 14px;margin-top:6px;font-size:14px;color:#a99bc0;background:rgba(255,255,255,.03)}
#bk-rooms .code{font-size:50px;font-weight:900;letter-spacing:.16em;line-height:1;color:var(--gold-l);user-select:text}
#bk-rooms .pl{display:flex;align-items:center;gap:10px;padding:5px 10px 5px 6px;margin-top:6px;background:linear-gradient(90deg,color-mix(in srgb,var(--t) 34%,transparent),rgba(20,13,30,.6) 60%);border-left:4px solid var(--t);min-height:52px;font-size:17px;font-weight:700}
#bk-rooms .pl .nm{flex:1;min-width:0}#bk-rooms .pl small{display:block;font-size:12px;font-weight:600;color:#cbbfdd}
#bk-rooms .pl .ms{font-size:12px;color:#a7e8a0}#bk-rooms .pl .ms.slow{color:#ffcf5c}#bk-rooms .pl .ms.bad{color:#ff8a7a}
#bk-rooms .pl.bot{opacity:.6}
#bk-rooms .pl button{border:0;background:rgba(255,240,210,.12);color:#fff;font:800 13px inherit;font-family:inherit;min-width:40px;min-height:38px;cursor:pointer}
#bk-rooms .sg{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px}
#bk-rooms .sg button{flex:1 1 auto;border:0;cursor:pointer;color:#d8cde8;background:rgba(255,240,210,.09);font:800 13px inherit;font-family:inherit;letter-spacing:.03em;min-height:36px;padding:0 11px;white-space:nowrap}
#bk-rooms .sg button:hover:not(:disabled){background:rgba(255,240,210,.24);color:#fff}#bk-rooms .sg button.on{background:var(--gold-l);color:#24150c}#bk-rooms .sg button:disabled{cursor:default}
#bk-rooms .rules.see .sg button:not(.on){display:none}#bk-rooms .rules.see .sg button{flex:0 0 auto}
#bk-rooms .go .bk-cta{width:100%;min-height:72px}
#bk-rooms .toast{position:sticky;top:0;z-index:2;margin:8px 0 0;padding:11px 16px;font-weight:700;font-size:15px;background:#7a2a22;color:#fff}
#bk-rooms .two{display:flex;gap:10px}#bk-rooms .two>*{flex:1}
#bk-match-frame{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:40;background:#17101f}
@media (max-width:760px){#bk-rooms .cols{grid-template-columns:minmax(0,1fr);gap:12px}#bk-rooms .hd svg.bk-logo{height:54px;width:auto}#bk-rooms .hs button span{display:none}}
@media (max-height:520px){#bk-rooms .wrap{padding-top:8px}#bk-rooms .hd svg.bk-logo{height:46px;width:auto}#bk-rooms .box{padding:11px 13px}}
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

export async function showRooms(host: HTMLElement, probe: Probe): Promise<void> {
  injectTheme()
  startPrompts()
  el('style', '', CSS, document.head)
  const root = el('div', 'bk', '', host)
  root.id = 'bk-rooms'
  const wrap = el('div', 'wrap', '', root)
  const me: Profile = { name: cleanName(load('name', '')), hero: PLAYABLE.includes(load('hero', 'ember')) ? load('hero', 'ember') : 'ember', team: 1 }
  let mail: Mail | null = null, net: string | null = null, finder: Finder | null = null, room: Room | null = null, says = '', frame: HTMLIFrameElement | null = null
  const code0 = cleanCode(new URLSearchParams(location.search).get('room') ?? '')
  let typed = code0
  const address = (code: string): void => {
    const q = new URLSearchParams(location.search)
    q.set('room', code)
    history.replaceState(null, '', `${location.pathname}?${q}`)
  }

  const btn = (cls: string, html: string, box: HTMLElement, act: () => void, label = ''): HTMLButtonElement => {
    const b = el('button', cls, html, box)
    b.type = 'button'
    if (label) b.setAttribute('aria-label', label)
    b.onclick = () => {
      sound.unlock()
      sound.uiClick()
      act()
    }
    b.onpointerenter = e => void (e.pointerType === 'mouse' && sound.uiHover())
    return b
  }
  const heroes = (box: HTMLElement, pick: () => void): void => {
    const hs = el('div', 'hs', '', box)
    for (const h of PLAYABLE) {
      const b = btn(me.hero === h ? 'on' : '', `${portrait(h, 64)}<span>${HERO_DEFS[h]!.name}</span>`, hs, () => {
        me.hero = h
        save('hero', h)
        pick()
      }, HERO_DEFS[h]!.name)
      const a = accentOf(h)
      b.style.setProperty('--ac', a.main)
      b.style.setProperty('--ac-l', a.light)
    }
  }
  const head = (right: (box: HTMLElement) => void): void => {
    const hd = el('div', 'hd', logo(76), wrap)
    el('div', 'sp', '', hd)
    right(hd)
    if (says) el('div', 'toast', says, wrap).setAttribute('role', 'status')
  }

  // --- the first page ---
  let enable = (): void => {}
  let lists: { wifi: HTMLElement; all: HTMLElement } | null = null
  const paintLists = (): void => {
    if (!lists || !finder) return
    const fill = (box: HTMLElement, list: Found[], none: string): void => {
      box.innerHTML = ''
      if (list.length === 0) el('div', 'none', none, box)
      for (const f of list) {
        const full = f.n >= MOST_PLAYERS
        const b = btn(`game${f.wifi ? ' wifi' : ''}`, `<b>${cleanName(f.name)}<small>${RULE_NAME[f.rule as RuleKind]} · ${f.n} of ${MOST_PLAYERS} players${f.live ? ' · match runs' : ''}</small></b><span class="jo">${full ? 'FULL' : 'JOIN'}</span>`, box, () => join(f.code), `Join the game of ${cleanName(f.name)}`)
        b.disabled = full
      }
    }
    const all = finder.list
    fill(lists.wifi, all.filter(f => f.wifi), mail?.kind === 'lan' || net ? 'No game yet. When a friend on your Wi-Fi makes a game, it shows here.' : 'This network has no name here. Use the code of your friend.')
    fill(lists.all, all.filter(f => !f.wifi), mail?.up ? 'No open game now. Make one, others can join you.' : 'Looking for games...')
  }
  const first = (): void => {
    room = null
    wrap.innerHTML = ''
    head(hd => btn('bk-btn', 'BACK TO THE MENU', hd, () => (location.href = location.pathname)))
    const cols = el('div', 'cols', '', wrap)
    const a = el('div', 'box', '<div class="bk-h">You</div>', cols), b = el('div', 'box', '', cols)
    const name = el('input', '', '', a)
    name.value = me.name === 'PLAYER' ? '' : me.name
    name.placeholder = 'YOUR NAME'
    name.maxLength = 12
    name.setAttribute('aria-label', 'Your name')
    name.oninput = () => {
      me.name = cleanName(name.value)
      save('name', name.value.trim() ? me.name : '')
    }
    const pick = el('div', '', '', a)
    pick.style.marginTop = '12px'
    const paintHeroes = (): void => {
      pick.innerHTML = ''
      heroes(pick, paintHeroes)
    }
    paintHeroes()
    const go = el('div', 'go', '', a)
    go.style.marginTop = '14px'
    const make = btn('bk-btn bk-cta', title('MAKE A GAME', 30, { fill: 'url(#bk-pale)' }), go, () => create(), 'Make a game')
    el('div', 'bk-h', 'Join with a code', a).style.marginTop = '18px'
    const two = el('div', 'two', '', a), code = el('input', '', '', two)
    code.value = typed
    code.placeholder = 'ABCD'
    code.maxLength = 6
    code.autocapitalize = 'characters'
    code.autocomplete = 'off'
    code.style.cssText = 'text-transform:uppercase;letter-spacing:.3em;text-align:center'
    code.setAttribute('aria-label', 'Code of the game')
    enable = () => {
      make.disabled = !mail
      jb.disabled = typed.length !== 4 || !mail
    }
    code.oninput = () => {
      typed = cleanCode(code.value)
      enable()
    }
    code.onkeydown = e => void (e.key === 'Enter' && !jb.disabled && jb.click())
    const jb = btn('bk-btn', 'JOIN', two, () => join(typed))
    enable()
    el('div', 'bk-h', 'Games on your Wi-Fi', b)
    const wifi = el('div', '', '', b)
    if (mail?.kind !== 'lan') el('div', 'bk-h', 'Open games', b).style.marginTop = '20px'
    lists = { wifi, all: el('div', '', '', b) }
    if (mail?.kind === 'lan') lists.all.hidden = true
    paintLists()
  }

  // --- the room ---
  const link = (): string => `${location.origin}${location.pathname}?room=${room?.party.code ?? ''}`
  const seg = <T>(box: HTMLElement, list: readonly { t: string; v: T; tip?: string }[], now: T, set: ((v: T) => void) | null): void => {
    const s = el('div', 'sg', '', box)
    for (const q of list) {
      const b = btn(q.v === now ? 'on' : '', q.t, s, () => set?.(q.v), q.t)
      if (q.tip) b.title = q.tip
      b.disabled = !set
      b.setAttribute('aria-pressed', String(q.v === now))
    }
  }
  const inside = (): void => {
    const r = room
    if (!r) return
    const p = r.party, h = r instanceof HostRoom ? r : null, mine = h ? r.meId : (r as GuestRoom).seat
    const keep = root.scrollTop, focus = document.activeElement?.getAttribute('aria-label') ?? ''
    lists = null
    wrap.innerHTML = ''
    head(hd => {
      el('div', '', `<div class="say">CODE</div><div class="code">${p.code}</div>`, hd)
      btn('bk-btn', 'SEND THE LINK', hd, () => {
        const url = link()
        if (navigator.share && matchMedia('(pointer:coarse)').matches) void navigator.share({ title: 'BRAWLKAI 3D', text: `Fight me in BRAWLKAI 3D. Code: ${p.code}`, url }).catch(() => {})
        else void navigator.clipboard?.writeText(url).then(() => note('THE LINK IS COPIED. PASTE IT TO YOUR FRIEND'), () => note(url))
      })
      btn('bk-btn', 'LEAVE', hd, () => r.leave())
    })
    if (r instanceof GuestRoom && !r.inside) {
      el('div', 'box say', 'Looking for the game. This can take some seconds...', wrap).style.marginTop = '18px'
      return
    }
    const cols = el('div', 'cols', '', wrap)
    const a = el('div', 'box', `<div class="bk-h">Players · ${p.members.length} of ${MOST_PLAYERS}</div>`, cols), b = el('div', `box rules${h ? '' : ' see'}`, '', cols)
    const color = (team: number, i: number): string => (p.rule === 'waves' ? TEAMS[2]!.color : p.teams ? TEAMS[team - 1]!.color : TEAMS[(i + 4) % TEAMS.length]!.color)
    p.members.forEach((m, i) => {
      const ms = i === 0 ? '<span class="ms">HOST</span>' : `<span class="ms ${m.ping > 180 ? 'bad' : m.ping > 90 ? 'slow' : ''}">${m.gone ? 'GONE' : `${m.ping} ms`}</span>`
      const row = el('div', 'pl', `${portrait(m.hero, 42)}<span class="nm">${cleanName(m.name)}${m.id === mine ? ' (you)' : ''}<small>${HERO_DEFS[m.hero]!.name}${p.teams && p.rule !== 'waves' ? ` · ${TEAMS[m.team - 1]!.name}` : ''}</small></span>${ms}`, a)
      row.style.setProperty('--t', color(m.team, i))
      if (h && i > 0) btn('', '✕', row, () => h.kick(m.id), `Remove ${cleanName(m.name)}`)
    })
    const bots = p.rule === 'waves' ? 0 : Math.max(0, p.size - p.members.length)
    for (let k = 0; k < bots; k++) el('div', 'pl bot', '<span class="nm">BOT</span>', a).style.setProperty('--t', '#6d6284')
    el('div', 'bk-h', 'Your fighter', a).style.marginTop = '16px'
    heroes(a, () => {
      r.profile({ hero: me.hero })
      inside()
    })
    if (p.teams && p.rule !== 'waves') {
      el('div', 'bk-h', 'Your team', a).style.marginTop = '14px'
      seg(a, [1, 2].map(t => ({ t: TEAMS[t - 1]!.name, v: t })), p.members.find(m => m.id === mine)?.team ?? 1, t => {
        me.team = t
        r.profile({ team: t })
      })
    }

    const go = el('div', 'go', '', a)
    go.style.marginTop = '16px'
    if (h) {
      const bad = partyProblem(p)
      btn('bk-btn bk-cta', title('START', 38, { fill: 'url(#bk-pale)' }), go, () => h.start(), 'Start the match').disabled = !!bad || p.live
      if (bad) el('div', 'say', bad, go).style.marginTop = '8px'
    } else el('div', 'say bk-pulse', p.live ? 'A match runs now. You are in the next one.' : 'The host starts the match.', go).style.cssText = 'font-size:18px;font-weight:700;padding:16px 0'

    const set = <K extends keyof Party>(k: K): ((v: Party[K]) => void) | null => (h && !p.live ? v => h.rules({ [k]: v }) : null)
    el('div', 'bk-h', 'Rules', b)
    seg(b, RULES.map(k => ({ t: RULE_NAME[k], v: k, tip: RULE_NOTE[k] })), p.rule, set('rule'))
    el('div', 'say', RULE_NOTE[p.rule] + '.', b).style.cssText = 'margin:-4px 0 12px'
    if (p.rule !== 'waves') {
      el('div', 'bk-h', 'Sides', b)
      seg(b, [{ t: 'ALL AGAINST ALL', v: false }, { t: 'TWO TEAMS', v: true }], p.teams, set('teams'))
      el('div', 'bk-h', 'Fighters (bots fill up)', b)
      seg(b, [1, 2, 3, 4, 6, 8, 10].map(n => ({ t: n === 1 ? 'NO BOTS' : String(n), v: n })), p.size, set('size'))
    }
    el('div', 'bk-h', 'Bots', b)
    seg(b, BOT_LEVELS.map(l => ({ t: l.name, v: l.skill, tip: l.note })), p.skill, set('skill'))
    if (p.rule === 'ko') {
      el('div', 'bk-h', 'Knock-outs to win', b)
      seg(b, KO_CHOICES.map(k => ({ t: String(k), v: k as number })), p.ko, set('ko'))
    }
    el('div', 'bk-h', 'Map', b)
    seg(b, MAPS.map(([id, t]) => ({ t, v: id })), p.map, set('map'))
    if (mail?.kind !== 'lan') {
      el('div', 'bk-h', 'Who sees this game', b)
      seg(b, [{ t: 'EVERYBODY', v: 'all' as const }, { t: 'SAME WI-FI', v: 'wifi' as const }, { t: 'ONLY WITH THE CODE', v: 'code' as const }], p.open, h ? v => h.rules({ open: v }) : null)
    }
    root.scrollTop = keep
    if (focus) [...root.querySelectorAll<HTMLElement>('[aria-label]')].find(e => e.getAttribute('aria-label') === focus)?.focus({ preventScroll: true })
  }
  let toastT = 0
  const note = (s: string): void => {
    says = s
    room ? inside() : first()
    window.clearTimeout(toastT)
    toastT = window.setTimeout(() => {
      says = ''
      root.querySelector('.toast')?.remove()
    }, 6000)
  }

  const use = (r: Room): void => {
    room = r
    ;(window as unknown as { __bkRoom: Room }).__bkRoom = r
    finder?.close()
    finder = null
    says = ''
    // the picture of the room is not thrown away while a finger is on a button
    let last = ''
    r.onChange = () => {
      const now = JSON.stringify([r.party, r instanceof GuestRoom && r.inside]).replace(/"ping":(\d+)/g, (_, n: string) => `"ping":${Math.round(Number(n) / 25)}`)
      if (now === last || frame) return
      last = now
      inside()
    }
    r.onMatch = () => {
      frame?.remove()
      frame = null
      if (r.match) {
        frame = document.createElement('iframe')
        frame.id = 'bk-match-frame'
        frame.allow = 'fullscreen; gamepad; autoplay; screen-wake-lock'
        const q = new URLSearchParams(location.search), f = new URLSearchParams({ mode: 'net' })
        for (const k of ['quality', 'webgl']) if (q.has(k)) f.set(k, q.get(k)!)
        frame.src = `${location.pathname}?${f}`
        host.appendChild(frame)
        frame.onload = () => frame?.contentWindow?.focus()
      } else {
        last = ''
        if (room) inside()
        window.focus()
      }
    }
    r.onOver = why => {
      frame?.remove()
      frame = null
      room = null
      address('')
      search()
      if (why) note(why)
      else first()
    }
    inside()
  }
  const create = (): void => {
    if (!mail) return
    const r = new HostRoom(mail, net, me)
    address('')
    use(r)
  }
  const join = (code: string): void => {
    if (!mail || code.length !== 4) return
    const line = finder?.take(code)
    address(code)
    use(new GuestRoom(mail, code, me, line))
  }
  const search = (): void => {
    finder?.close()
    if (!mail) return
    finder = new Finder(mail, net)
    finder.onChange = paintLists
  }

  first()
  probe.ready = true
  // the pad works here too
  const pad = new PadInput(), nav = new MenuNav()
  let last = performance.now()
  const turn = (): void => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!frame) {
      pad.poll(dt, true)
      nav.update(dt, pad)
    }
    requestAnimationFrame(turn)
  }
  turn()
  window.addEventListener('pagehide', () => room?.leave())
  ;[mail, net] = await Promise.all([openMail(), netName()])
  // somebody sent a link: go in at once
  if (code0.length === 4) join(code0)
  else {
    search()
    // do not take the name field away from somebody who types
    if (mail.kind === 'lan') first()
    enable()
    paintLists()
  }
}
