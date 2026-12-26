// MATCH SETUP: one screen for every kind of match. Ten spots like in Brawlkai 2D: each one is empty, you or a bot, with a fighter, a
// team, a skill and a form. One click for every choice, nothing is hidden in lists. Nobody is YOU: then you watch.
import { sound } from '../../audio/sound'
import { BOT_LEVELS } from '../../data/bots'
import { HERO_DEFS, PLAYABLE } from '../../data/heroes'
import { active, emptySpot, KO_CHOICES, MATCH_RULES, MOST_FORM, problem, SPOTS, watched, type MatchCfg, type Spot } from '../../data/match'
import { TEAMS } from '../../data/teams'
import { title } from './glyphs'
import { RULE_NAME, RULE_NOTE } from './rulebar'
import { portrait } from './portraits'
import { accentOf, el } from './theme'

const CSS = `
.bk-ms{position:absolute;inset:0;z-index:2;background:radial-gradient(120% 90% at 50% 0,#26183c,#0c0714);animation:bk-in .22s both}
.bk-ms[hidden]{display:none}
.bk-ms .st{position:absolute;left:50%;top:50%;width:1240px;height:720px;margin:-360px 0 0 -620px;transform:scale(var(--fit))}
.bk-ms .hd{position:absolute;left:20px;top:12px;right:20px;display:flex;align-items:center;gap:18px}
.bk-ms .hd .cnt{margin-left:auto;display:flex;align-items:center;gap:10px;font-size:12px;font-weight:800;letter-spacing:.2em;color:var(--gold-l)}
.bk-ms .hd .cnt b{font-size:28px;letter-spacing:0;color:#fff;min-width:38px;text-align:center;font-variant-numeric:tabular-nums}
.bk-ms .bk-btn{font-size:12px;letter-spacing:.08em;padding:8px 13px;min-width:0}
.bk-ms .hd .cnt .bk-btn{font-size:20px;line-height:1;padding:7px 15px}
.bk-ms .cols,.bk-ms .rw{display:grid;grid-template-columns:26px 112px 298px 144px 138px 1fr;align-items:center;column-gap:11px}
.bk-ms .cols{position:absolute;left:20px;top:76px;width:872px;font-size:10px;font-weight:800;letter-spacing:.2em;color:#a99bc0}
.bk-ms .list{position:absolute;left:20px;top:96px;width:872px;display:flex;flex-direction:column;gap:6px}
.bk-ms .rw{height:54px;padding-right:10px;background:linear-gradient(90deg,color-mix(in srgb,var(--t) 26%,transparent),rgba(20,13,30,.72) 34%);border-left:5px solid var(--t);box-shadow:inset 0 0 0 1px rgba(233,184,92,.13)}
.bk-ms .rw .n{text-align:center;font-weight:800;font-size:15px;color:#cfc3e2}
.bk-ms .rw.none{background:rgba(255,255,255,.03);border-left-color:rgba(255,255,255,.12);grid-template-columns:30px 1fr}
.bk-ms .add{height:100%;border:0;background:none;color:#a99bc0;font:800 12px system-ui;letter-spacing:.18em;text-align:left;cursor:pointer}.bk-ms .add:hover{color:#fff}
.bk-ms .sg{display:flex;gap:2px}
.bk-ms .fm button{flex:none}
.bk-ms .sg button{border:0;cursor:pointer;color:#d8cde8;background:rgba(255,240,210,.09);font:800 11px system-ui;letter-spacing:.05em;height:32px;min-width:32px;padding:0 8px}
.bk-ms .sg button:hover{background:rgba(255,240,210,.24);color:#fff}.bk-ms .sg button.on{background:var(--gold-l);color:#24150c}
.bk-ms .hs{display:flex;gap:3px}
.bk-ms .hs button{position:relative;border:0;padding:0;width:40px;height:44px;cursor:pointer;background:rgba(255,240,210,.06);opacity:.5;display:flex;align-items:center;justify-content:center;color:#fff;font:800 20px system-ui}
.bk-ms .hs button:hover{opacity:.95}.bk-ms .hs button.on{opacity:1;background:color-mix(in srgb,var(--ac) 55%,transparent);box-shadow:inset 0 0 0 2px var(--ac-l)}
.bk-ms .tm{display:flex;gap:5px}
.bk-ms .tm button{width:24px;height:24px;border:0;cursor:pointer;background:var(--c);opacity:.4;transform:rotate(45deg) scale(.8)}.bk-ms .tm button:hover{opacity:.85}
.bk-ms .tm button.on{opacity:1;transform:rotate(45deg) scale(.95);box-shadow:0 0 0 2.5px #fff}
.bk-ms .tm button.solo{background:repeating-linear-gradient(0deg,#d8cde8 0 3px,#3a2e4a 3px 6px)}
.bk-ms .me{font-size:12px;font-weight:700;color:#d8cde8}
.bk-ms .fm{display:flex;gap:4px;align-items:center;justify-content:flex-end}
.bk-ms .fm button{width:17px;height:30px;border:0;cursor:pointer;background:rgba(255,240,210,.12)}.bk-ms .fm button.f{background:linear-gradient(180deg,#ffe27a,#ff9d2e)}.bk-ms .fm button:hover{filter:brightness(1.5)}
.bk-ms .side{position:absolute;right:16px;top:64px;width:308px;height:562px;padding:14px 22px 10px;background:var(--panel-tall) 0 0/100% 100% no-repeat;display:flex;flex-direction:column;gap:4px}
.bk-ms .side .bk-h{font-size:10px;margin-top:3px}
.bk-ms .side .sg{flex-wrap:wrap;gap:4px}.bk-ms .side .sg button{flex:1;height:25px;white-space:nowrap}
.bk-ms .side .two button{flex:1 0 44%}
.bk-ms .side .say{margin-top:4px;font-size:12px;line-height:1.25;color:#e3d8f2;border-top:1px solid rgba(233,184,92,.4);padding-top:5px}
.bk-ms .go{position:absolute;right:16px;bottom:16px;width:308px;height:74px}.bk-ms .go .bk-cta{width:100%;height:100%}.bk-ms .go .bk-cta:disabled{filter:grayscale(1) brightness(.7);cursor:default}
`
let styled = false

type Fill = [string, string, (i: number, n: number) => number, number]
/** name, tip, team of spot i, number of fighters (0: as many as there are now) */
const FILLS: Fill[] = [
  ['1 V 1', 'A duel', () => 0, 2], ['2 V 2', 'Two teams of two', (i, n) => 1 + Math.floor((i * 2) / n), 4], ['3 V 3', 'Two teams of three', (i, n) => 1 + Math.floor((i * 2) / n), 6],
  ['5 V 5', 'Two teams of five', (i, n) => 1 + Math.floor((i * 2) / n), 10], ['4 TEAMS', 'Four teams of two', i => 1 + (i >> 1), 8], ['ALL AGAINST ALL', 'Everybody alone', () => 0, 0],
  ['ALL AGAINST YOU', 'One team against the first spot', i => (i === 0 ? 1 : 2), 0],
]

export function matchSetup(host: HTMLElement, cfg: MatchCfg, on: { save(c: MatchCfg): void; start(c: MatchCfg): void; back(): void }, maps: readonly [string, string][]): HTMLElement {
  if (!styled) {
    styled = true
    el('style', '', CSS, document.head)
  }
  const root = el('div', 'bk-ms', '', host), st = el('div', 'st', '', root)
  const shuffled = (): string => PLAYABLE[Math.floor(Math.random() * PLAYABLE.length)]!
  const btn = (cls: string, html: string, box: HTMLElement, tip: string, act: () => void): HTMLButtonElement => {
    const b = el('button', cls, html, box)
    b.type = 'button'
    if (tip) {
      b.title = tip
      b.setAttribute('aria-label', tip)
    }
    b.onclick = () => {
      sound.unlock()
      sound.uiClick()
      act()
      on.save(cfg)
      paint()
    }
    b.onpointerenter = () => sound.uiHover()
    return b
  }
  const seg = (box: HTMLElement, cls: string, list: readonly { t: string; tip?: string; on: boolean; act: () => void }[]): HTMLElement => {
    const s = el('div', cls, '', box)
    for (const q of list) btn(q.on ? 'on' : '', q.t, s, q.tip ?? q.t, q.act).setAttribute('aria-pressed', String(q.on))
    return s
  }
  const S = cfg.spots
  while (S.length < SPOTS) S.push(emptySpot(S.length, PLAYABLE))
  const play = (i: number): void => S.forEach((s, k) => (s.who = k === i ? 'you' : s.who === 'you' ? 'bot' : s.who))
  /** exactly n fighters: fill empty spots from the top, or empty them from the bottom */
  const count = (n: number): void => {
    for (let i = 0; i < SPOTS && active(cfg).length < n; i++) if (S[i]!.who === 'empty') S[i]!.who = 'bot'
    for (let i = SPOTS - 1; i >= 0 && active(cfg).length > n; i--) if (S[i]!.who === 'bot') S[i]!.who = 'empty'
  }

  const row = (s: Spot, i: number, list: HTMLElement): void => {
    const r = el('div', `rw${s.who === 'empty' ? ' none' : ''}`, `<div class="n">${i + 1}</div>`, list)
    r.style.setProperty('--t', s.team > 0 ? TEAMS[s.team - 1]!.color : '#8d80a8')
    if (s.who === 'empty') {
      btn('add', '+ ADD A FIGHTER', r, `Spot ${i + 1}: add a fighter`, () => (s.who = 'bot'))
      return
    }
    const me = `Spot ${i + 1}`
    seg(r, 'sg', [
      { t: 'YOU', tip: `${me}: you play`, on: s.who === 'you', act: () => play(i) },
      { t: 'BOT', tip: `${me}: a bot plays`, on: s.who === 'bot', act: () => (s.who = 'bot') },
      { t: '✕', tip: `${me}: empty`, on: false, act: () => (s.who = 'empty') },
    ])
    const hs = el('div', 'hs', '', r)
    for (const h of [...PLAYABLE, 'any']) {
      const b = btn(s.hero === h ? 'on' : '', h === 'any' ? '?' : portrait(h, 38), hs, `${me}: ${h === 'any' ? 'any fighter' : HERO_DEFS[h]!.name}`, () => (s.hero = h))
      const a = h === 'any' ? { main: '#e9b85c', light: '#ffe3a3' } : accentOf(h)
      b.style.setProperty('--ac', a.main)
      b.style.setProperty('--ac-l', a.light)
    }
    const tm = el('div', 'tm', '', r)
    for (let t = 0; t <= 4; t++) {
      const b = btn(`${t === 0 ? 'solo' : ''}${s.team === t ? ' on' : ''}`, '', tm, `${me}: ${t === 0 ? 'alone' : TEAMS[t - 1]!.name}`, () => (s.team = t))
      if (t > 0) b.style.setProperty('--c', TEAMS[t - 1]!.color)
    }
    if (s.who === 'you') el('div', 'me', 'Your hands', r)
    else seg(r, 'sg', BOT_LEVELS.map(l => ({ t: l.name[0]!, tip: `${me}: ${l.name}. ${l.note}`, on: s.skill === l.skill, act: () => (s.skill = l.skill) })))
    const fm = el('div', 'fm', '', r)
    for (let k = 1; k <= MOST_FORM; k++) btn(k <= s.form ? 'f' : '', '', fm, `${me}: starts in form ${k}`, () => (s.form = s.form === k ? 0 : k))
  }

  function paint(): void {
    st.innerHTML = ''
    const n = active(cfg).length, w = watched(cfg), bad = problem(cfg)
    const hd = el('div', 'hd', title('MATCH SETUP', 40), st)
    const c = el('div', 'cnt', 'FIGHTERS', hd)
    btn('bk-btn', '−', c, 'One fighter less', () => count(Math.max(watched(cfg) ? 0 : 1, n - 1))).disabled = n === 0
    el('b', '', String(n), c)
    btn('bk-btn', '+', c, 'One fighter more', () => count(n + 1)).disabled = n >= SPOTS
    btn('bk-btn', 'SHUFFLE FIGHTERS', hd, 'Another fighter for every bot', () => S.forEach(s => s.who === 'bot' && (s.hero = shuffled())))
    btn('bk-btn', 'BACK', hd, 'Back to the menu', () => on.back())
    el('div', 'cols', '<span></span><span>WHO</span><span>FIGHTER</span><span>TEAM</span><span>BOT SKILL</span><span style="text-align:right">FORM</span>', st)
    const list = el('div', 'list', '', st)
    S.forEach((s, i) => row(s, i, list))

    const side = el('div', 'side', '', st)
    el('div', 'bk-h', 'You', side)
    seg(side, 'sg', [
      { t: 'I FIGHT', on: !w, act: () => w && play(Math.max(0, S.findIndex(s => s.who !== 'empty'))) },
      { t: 'I WATCH', tip: 'Only bots fight, with the film camera', on: w, act: () => S.forEach(s => s.who === 'you' && (s.who = 'bot')) },
    ])
    el('div', 'bk-h', 'Rules', side)
    seg(side, 'sg two', MATCH_RULES.map(k => ({ t: RULE_NAME[k], tip: RULE_NOTE[k], on: cfg.rule === k, act: () => (cfg.rule = k) })))
    el('div', 'bk-h', 'Quick fill', side)
    seg(side, 'sg two', FILLS.map(([t, tip, team, size]) => ({
      t, tip, on: false, act: () => {
        const m = size || Math.max(2, n)
        // your spot first
        S.sort((a, b) => Number(b.who === 'you') - Number(a.who === 'you') || Number(a.who === 'empty') - Number(b.who === 'empty'))
        count(m)
        S.filter(s => s.who !== 'empty').forEach((s, i) => (s.team = team(i, m)))
      },
    })))
    el('div', 'bk-h', 'All bots', side)
    seg(side, 'sg two', BOT_LEVELS.map(l => ({ t: l.name, tip: l.note, on: S.some(s => s.who === 'bot') && S.every(s => s.who !== 'bot' || s.skill === l.skill), act: () => S.forEach(s => (s.skill = l.skill)) })))
    if (cfg.rule === 'ko') el('div', 'bk-h', 'Knock-outs to win', side)
    if (cfg.rule === 'ko') seg(side, 'sg', KO_CHOICES.map(k => ({ t: String(k), tip: `First to ${k}`, on: cfg.ko === k, act: () => (cfg.ko = k) })))
    el('div', 'bk-h', 'Map', side)
    seg(side, 'sg', maps.map(([id, name]) => ({ t: name, on: cfg.map === id, act: () => (cfg.map = id) })))
    const sides = new Set(active(cfg).map((s, i) => (s.team > 0 ? `t${s.team}` : `s${i}`))).size
    el('div', 'say', bad ?? `${n} fighters, ${sides} sides. ${cfg.rule !== 'ko' ? RULE_NOTE[cfg.rule] + '.' : cfg.ko === 1 ? 'The first knock-out wins.' : `The first side with ${cfg.ko} knock-outs wins.`}${n > 6 ? ' Many fighters need a fast computer.' : ''}`, side)
    const go = btn('bk-btn bk-cta', title(w ? 'WATCH' : 'FIGHT', 36, { fill: 'url(#bk-pale)' }), el('div', 'go', '', st), w ? 'Watch the bots' : 'Start the match', () => !problem(cfg) && on.start(cfg))
    go.disabled = bad !== null
  }
  paint()
  return root
}
