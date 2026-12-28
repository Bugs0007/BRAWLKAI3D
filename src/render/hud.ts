// Play HUD: hero plate (health, forms, guard), ability wheels, match score,
// kill feed, reticle, damage numbers, KO, intro, pause and victory. Reads sim
// state and events only. DOM is built once and updated by diffing values.
import { ME, NAMES } from '../me'
import type { NetPlay } from '../net/play'
import { canBreak, canSlip } from '../sim/combat/breakout'
import { canRecover } from '../sim/combat/crit'
import * as THREE from 'three/webgpu'
import { heroDef } from '../data/heroes'
import { ACT, type Fighter } from '../sim/fighter'
import { combat as CB } from '../sim/combat/tuning'
import type { Tuning } from '../sim/movement/tuning'
import type { World } from '../sim/world'
import type { SimEvent } from '../sim/events'
import { abilityOf, MANA, manaCost } from '../sim/abilities/engine'
import { canTransform, formLevel, layerOf, maxForms, POWER } from '../sim/abilities/forms'
import { sound } from '../audio/sound'
import { accentOf, el, injectTheme, mix, type Accent } from './ui/theme'
import { title } from './ui/glyphs'
import { launchReady } from '../sim/combat/moves'
import { shiftWait, staminaOf } from '../sim/movement/flow'
import { abilityIcon, heroIcon, icon, shiftIcon } from './ui/icons'
import { formFrame, portrait } from './ui/portraits'
import { AWAKEN_CAST, formAt } from './fx/awaken'
import { device } from '../input/device'
import { kbd, keyText, prompt, startPrompts } from './ui/prompts'
import { RULE_NAME, RULE_NOTE } from './ui/rulebar'
import type { RuleKind } from '../sim/rules'
import { Intro, PauseScreen, VictoryScreen } from './ui/screens'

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

const ALLY = '#4fc3ff'
const ENEMY = '#ff5d4d'
const FFA = ['#ffd35a', '#ff5d4d', '#b07cff', '#57e08a', '#ff9a3d', '#ff6fb5', '#4fe0d8', '#c9d64f', '#5fa8ff', '#e8ecf5', '#c98a5a']

const CSS = `
.bk-hud{position:fixed;inset:0;pointer-events:none;z-index:2;overflow:hidden}
body.bk-scene .bk-hud,body.bk-scene #bk-master{opacity:0;transition:opacity .12s}
body.bk-menu .bk-hud,body.bk-menu #bk-pause,body.bk-menu #bk-intro{display:none}
.bk-corner{position:absolute;transform:scale(var(--ui));text-shadow:0 1px 2px #000,0 0 6px rgba(0,0,0,.6)}
#combathud{left:14px;bottom:12px;transform-origin:left bottom;width:400px;height:112px}
#combathud .plate{position:absolute;left:46px;right:0;top:9px;bottom:10px;background:var(--panel) 0 0/100% 100% no-repeat}
#combathud .emblem{position:absolute;left:0;bottom:6px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
#combathud .elem{position:absolute;left:70px;bottom:2px;width:36px;height:36px;border-radius:50%;background:var(--ink);border:2px solid var(--ac);color:var(--ac);display:flex;align-items:center;justify-content:center}
#combathud .elem svg{--hi:var(--ac-l)}
#combathud .name{position:absolute;left:118px;top:17px;display:flex;align-items:center;gap:10px}
#combathud .emblem{width:100px;height:100px}
#combathud .emblem .bk-portrait{position:absolute;inset:0}
.bk-hp{position:absolute;left:112px;right:20px;top:55px;height:19px;transform:skewX(-18deg);background:#0d0912;border:2px solid #0d0912;box-shadow:0 0 0 1px rgba(233,184,92,.7);overflow:hidden}
.bk-hp i{position:absolute;inset:0;transform-origin:left;display:block}
.bk-hp .trail{background:#fff0c8;transition:transform .45s ease-out .35s}
.bk-hp .fill{background:linear-gradient(#b7ff8a,#4fd65a 45%,#2b9c48)}
.bk-hp.low .fill{background:linear-gradient(#ffb08a,#ff5140 45%,#b3211f)}
.bk-hp .seg{background:repeating-linear-gradient(90deg,transparent 0 calc(var(--seg) - 2px),rgba(10,6,16,.75) calc(var(--seg) - 2px) var(--seg))}
.bk-under{position:absolute;left:112px;right:20px;top:79px;display:flex;align-items:center;gap:8px}
#chtext{font-size:15px;font-weight:800;white-space:nowrap}
#chtext small{font-size:10px;letter-spacing:.14em;color:#d9cdea;margin-left:2px}
.bk-stam{position:absolute;left:50%;top:71%;width:190px;margin-left:-95px;text-align:center;pointer-events:none}
.bk-stam .bar{height:7px;transform:skewX(-18deg);background:rgba(13,9,18,.75);box-shadow:0 0 0 1px rgba(233,184,92,.55);overflow:hidden;opacity:0;transition:opacity .25s}
.bk-stam.on .bar{opacity:1}
.bk-stam .bar i{display:block;height:100%;transform-origin:left;background:linear-gradient(90deg,var(--ac),var(--ac-l,#fff2c0))}
.bk-stam.empty .bar i{background:#ff5140}
.bk-stam .tip{display:inline-block;margin-top:8px;padding:2px 10px;font-weight:800;font-size:13px;letter-spacing:.06em;color:#fff;background:rgba(13,9,18,.7);opacity:0;transition:opacity .08s}
.bk-stam.launch .tip{opacity:1}
.bk-slot.hold:after{content:'HOLD';position:absolute;left:50%;top:-9px;transform:translateX(-50%);font-size:9px;font-weight:900;letter-spacing:.12em;color:#ffe3a3;text-shadow:0 1px 2px #000}
.bk-pow{position:absolute;left:112px;right:20px;top:42px;height:9px}
.bk-pow .tr{position:absolute;inset:0;transform:skewX(-18deg);background:#0d0912;box-shadow:0 0 0 1px rgba(233,184,92,.5);overflow:hidden}
.bk-pow .tr i{position:absolute;inset:0;transform-origin:left;transform:scaleX(0);background:linear-gradient(180deg,rgba(255,255,255,.55),transparent 38%,rgba(0,0,0,.25)),linear-gradient(90deg,var(--pw-d),var(--pw) 45%,var(--pw-l));transition:transform .18s ease-out}
.bk-pow .tr u{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(25% - 2px),#0d0912 calc(25% - 2px) 25%)}
.bk-pow .tr s{position:absolute;top:0;bottom:0;width:70px;left:-90px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);opacity:0}
.bk-pow.full .tr{box-shadow:0 0 0 1.5px #fff6dc,0 0 14px var(--pw),0 0 4px var(--pw-l)}
.bk-pow.full .tr i{background:linear-gradient(180deg,#fff,var(--pw-l) 45%,var(--pw))}
.bk-pow.full .tr s{opacity:1;animation:bk-sheen 1.15s linear infinite}
@keyframes bk-sheen{to{left:112%}}
.bk-call{position:absolute;right:16px;top:-40px;display:flex;align-items:center;gap:9px;padding:5px 16px 5px 6px;white-space:nowrap;opacity:0;transform:translateY(14px) scale(.8);transform-origin:right bottom;transition:opacity .15s,transform .22s cubic-bezier(.2,1.7,.4,1)}
.bk-call.on{opacity:1;transform:none}
.bk-call:before{content:'';position:absolute;inset:0;transform:skewX(-14deg);background:linear-gradient(90deg,var(--pw),var(--pw-d) 90%);border:2px solid var(--pw-l);box-shadow:0 0 0 2px #17121f,0 0 18px var(--pw)}
.bk-call.on:before{animation:bk-call .55s ease-in-out infinite alternate}
@keyframes bk-call{from{filter:brightness(.85)}to{filter:brightness(1.3)}}
.bk-call>*{position:relative}
.bk .bk-call kbd{font-size:21px;min-width:33px;padding:6px 8px 5px;text-shadow:none;filter:drop-shadow(0 2px 0 rgba(0,0,0,.55))}
.bk-call.on kbd{animation:bk-key .55s ease-in-out infinite alternate}
@keyframes bk-key{from{transform:translateY(-2px)}to{transform:translateY(1.5px)}}
.bk-call small{display:block;font-size:10px;font-weight:800;letter-spacing:.2em;line-height:1;margin-bottom:3px;color:#fff}
.bk-form{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;letter-spacing:.1em;color:var(--pw-l);white-space:nowrap}
.bk-form .pips{gap:3px}
.bk-pips{display:inline-flex;gap:5px}
.bk-pips i{width:8px;height:8px;transform:rotate(45deg);background:#0d0912;box-shadow:0 0 0 1.2px rgba(255,240,210,.55)}
.bk-pips i.on{background:var(--pw-l);box-shadow:0 0 0 1.2px #17121f,0 0 8px var(--pw)}
#combathud .emblem .bk-frame{position:absolute;left:-20px;top:-20px;filter:drop-shadow(0 0 7px var(--pw))}
.bk-frame .rays{transform-origin:50px 50px;animation:bk-turn 16s linear infinite}
.bk-frame .run{transform-origin:50px 50px;animation:bk-turn 7s linear infinite reverse}
@keyframes bk-turn{to{transform:rotate(360deg)}}
.bk-card{position:absolute;left:0;right:0;top:9%;display:flex;flex-direction:column;align-items:center;opacity:0;pointer-events:none}
.bk-card .in{position:relative;display:flex;flex-direction:column;align-items:center;gap:9px;padding:15px 90px 13px;transform:scale(var(--ui))}
.bk-card .in:before{content:'';position:absolute;inset:0;transform:skewX(-20deg);background:linear-gradient(90deg,transparent,rgba(18,12,26,.82) 22% 78%,transparent)}
.bk-card .in:after{content:'';position:absolute;left:4%;right:4%;bottom:0;height:3px;transform:skewX(-20deg);background:linear-gradient(90deg,transparent,var(--pw),var(--pw-l),var(--pw),transparent)}
.bk-card .in>*{position:relative}
.bk-card .bk-pips{gap:13px}
.bk-card .bk-pips i{width:12px;height:12px}
.bk-hint{position:absolute;left:calc(126px * var(--ui));bottom:calc(168px * var(--ui));transform:scale(var(--ui));transform-origin:left bottom;max-width:330px;padding:9px 16px;font-size:14px;font-weight:700;line-height:1.35;background:var(--panel) 0 0/100% 100% no-repeat;opacity:0;transition:opacity .25s}
.bk-hint.on{opacity:1}
.bk-hint kbd{margin:0 3px}
.bk-brk{position:fixed;left:50%;top:71%;transform:translate(-50%,0) skewX(-8deg);padding:7px 18px;font-size:19px;font-weight:900;letter-spacing:.1em;color:#1a0f08;background:linear-gradient(#fff6c8,#ffc23a);box-shadow:0 0 22px rgba(255,190,60,.7);opacity:0;transition:opacity .08s;pointer-events:none}
.bk-brk.on{opacity:1;animation:bk-brk .22s ease-in-out infinite alternate}
@keyframes bk-brk{to{transform:translate(-50%,0) skewX(-8deg) scale(1.07)}}
.bk-mana{position:absolute;left:104px;bottom:calc(100% - 2px);width:206px;display:flex;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.1em;color:#bfe0ff;text-shadow:0 1px 3px #000}
.bk-mana .tr{position:relative;flex:1;height:11px;transform:skewX(-18deg);background:rgba(13,9,18,.85);box-shadow:0 0 0 1.5px rgba(140,190,255,.6);overflow:hidden}
.bk-mana .tr i{position:absolute;inset:0;transform-origin:left;background:linear-gradient(180deg,rgba(255,255,255,.5),transparent 40%,rgba(0,0,0,.2)),linear-gradient(90deg,#2a5cff,#5cc8ff)}
.bk-mana em{font-style:normal;min-width:24px;text-align:right}
.bk-mana.low .tr i{background:#7a5cff}
.bk-mana.no .tr{animation:bk-no .3s;box-shadow:0 0 0 2px #ff4a3d}
.bk-guard{flex:1;height:4px;background:rgba(0,0,0,.6);transform:skewX(-18deg)}
.bk-guard i{display:block;height:100%;background:#9fdcff;transform-origin:left}
.bk-charms{display:flex;gap:7px;padding:0 3px}
.bk-charm{width:13px;height:13px;transform:rotate(45deg);background:#0d0912;box-shadow:0 0 0 1.5px var(--gold);overflow:hidden;position:relative}
.bk-charm i{position:absolute;inset:0;background:linear-gradient(135deg,var(--ac-l),var(--ac));transform-origin:left bottom;transform:scale(0)}
.bk-charm.full{box-shadow:0 0 0 1.5px #fff,0 0 10px var(--ac)}
#abilityrow{right:12px;bottom:10px;transform-origin:right bottom;display:flex;gap:8px;align-items:flex-end}
.bk-rows{display:flex;flex-direction:column;gap:7px;align-items:flex-end}
.bk-row2{display:flex;gap:4px;align-items:flex-end}
.bk-sep{width:2px;height:40px;margin:0 3px 18px;background:linear-gradient(transparent,var(--gold),transparent);transform:skewX(-16deg)}
.bk-big{display:flex;gap:6px;align-items:flex-end}
.bk-slot{display:flex;flex-direction:column;align-items:center;gap:2px;width:56px;position:relative}
.bk-slot.big{width:70px}
.bk-slot.dragon{width:94px}
.bk-slot.sm{width:44px}
.bk-halo{filter:drop-shadow(0 3px 5px rgba(0,0,0,.55))}
.bk-ring{position:relative;width:56px;height:56px;border-radius:50%;background:radial-gradient(circle at 50% 35%,#3b2e52,#17111f 72%);color:var(--ac)}
.bk-slot.big .bk-ring{width:68px;height:68px}
.bk-slot.sm .bk-ring{width:42px;height:42px}
.bk-slot.def .bk-ring{border-radius:0;clip-path:polygon(6% 7%,50% 1%,94% 7%,93% 55%,84% 76%,50% 99%,16% 76%,7% 55%);background:linear-gradient(#31455c,#141b28 80%)}
.bk-slot.def .ic{inset:14% 19% 24%;width:62%;height:62%}
.bk-slot.def .rim{stroke-dasharray:none;stroke:#7b8fae;stroke-width:4.5}
.bk-slot.def.ready .rim{stroke:#d9ecff}
.bk-slot.dragon .bk-ring{width:92px;height:92px;overflow:hidden;box-shadow:inset 0 0 0 3px #17111f}
.bk-slot.dragon .fill{position:absolute;inset:0;transform-origin:bottom;background:linear-gradient(var(--ac-l),var(--ac) 10%,var(--ac-d) 85%);transition:transform .2s linear}
.bk-slot.dragon .ic{inset:12%;width:76%;height:76%;color:#f3e9ff;--hi:#241026;filter:drop-shadow(0 0 3px #000) drop-shadow(0 2px 1px #000)}
.bk-slot.dragon.cool .ic,.bk-slot.dragon.locked .ic{opacity:.8;filter:drop-shadow(0 0 3px #000)}
.bk-slot.dragon .rim{stroke-width:2.5}
.bk-slot.dragon.ready .rim{stroke:#fff3c4;stroke-width:4}
.bk-slot.dragon.ready .ic{color:#ffefbd}
.bk-slot.dragon.ready .bk-halo{animation:bk-dragon .8s ease-in-out infinite alternate}
@keyframes bk-dragon{from{filter:drop-shadow(0 0 4px var(--ac));transform:scale(1)}to{filter:drop-shadow(0 0 16px var(--ac-l));transform:scale(1.05)}}
.bk-ring>svg{position:absolute;inset:0;width:100%;height:100%}
.bk-ring>.ic{inset:17%;width:66%;height:66%;--hi:var(--ac-l);filter:drop-shadow(0 2px 1px rgba(0,0,0,.6))}
.bk-ring .rim{fill:none;stroke:#6d5c80;stroke-width:3;stroke-dasharray:70 3 46 5 30 3}
.bk-slot.ready .rim{stroke:var(--gold)}
.bk-slot.super.ready .rim{stroke:#fff3c4;stroke-width:5}
.bk-slot.super.ready .bk-halo{filter:drop-shadow(0 0 12px var(--ac))}
.bk-ring .sweep{fill:none;stroke:rgba(8,5,14,.8);stroke-width:30;stroke-dasharray:94.25;stroke-dashoffset:94.25}
.bk-slot.cool .ic,.bk-slot.locked .ic{opacity:.45;filter:grayscale(.7)}
.bk-slot.locked .bk-ring{background:#1b1622;color:#8d829c}
.bk-slot .num{position:absolute;left:0;right:0;top:0;height:54px;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:800}
.bk-slot.big .num{height:68px}
.bk-slot.dragon .num{height:92px;align-items:flex-end;padding-bottom:8px;font-size:17px}
.bk-slot.sm .num{height:42px;font-size:14px}
.bk-slot.locked .num{font-size:11px;line-height:1.05;text-align:center;letter-spacing:.06em;white-space:pre-line}
.bk-slot .cnt{position:absolute;right:-2px;top:-3px;min-width:18px;height:18px;border-radius:9px;background:var(--red);border:1.5px solid #ffe3a3;font-size:12px;font-weight:800;text-align:center;line-height:15px;text-shadow:none}
.bk-slot .cnt:empty{display:none}
.bk-slot kbd{text-shadow:none}
.bk-slot.flash .bk-ring{animation:bk-ready .45s ease-out}
@keyframes bk-ready{0%{transform:scale(1.22);filter:brightness(2.4)}100%{transform:none;filter:none}}
.bk-slot.no .bk-ring{animation:bk-no .3s}
.bk-slot.no .rim{stroke:#ff4a3d;stroke-width:6}
@keyframes bk-no{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.bk-def{position:absolute;left:96px;bottom:109px;display:flex;align-items:center;gap:9px;padding:3px 18px 3px 4px;background:var(--panel-soft) 0 0/100% 100% no-repeat;opacity:0;transform:translateY(8px);transition:opacity .15s,transform .15s;white-space:nowrap}
.bk-def.on{opacity:1;transform:none}
.bk-def .ring{position:relative;width:44px;height:44px;color:var(--ac);--hi:var(--ac-l)}
.bk-def .ring svg{position:absolute;inset:0;width:100%;height:100%}
.bk-def .ring circle{fill:#17111f;stroke:var(--ac-l);stroke-width:4;stroke-dasharray:132;transform:rotate(-90deg);transform-origin:center}
.bk-def .ring span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.bk-def .ring span svg{position:static;width:28px;height:28px}
.bk-def b{display:block;font-size:13px;letter-spacing:.12em}
.bk-def small{font-size:12px;color:var(--ac-l);font-weight:700}
#bk-match{left:50%;top:8px;transform:translateX(-50%) scale(var(--ui));transform-origin:center top;display:flex;align-items:flex-start;gap:8px}
.bk-side{display:flex;gap:4px;padding-top:3px;min-width:52px}
.bk-side.l{justify-content:flex-end}
.bk-chip{position:relative;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 3px 5px rgba(0,0,0,.5))}
.bk-chip.dead{opacity:.45;filter:grayscale(1)}
.bk-chip b{font-size:13px;margin-top:-6px;min-width:22px;text-align:center;background:var(--ink);border-bottom:2px solid var(--team);padding:0 4px}
.bk-score{display:flex;align-items:center;gap:6px;background:var(--panel) 0 0/100% 100% no-repeat;padding:6px 16px 7px}
.bk-score .n{min-width:40px;display:flex;justify-content:center}
.bk-score .mid{font-size:10px;font-weight:700;letter-spacing:.2em;text-align:center;line-height:1.25;color:#cfc2e2;padding:0 4px}
.bk-score .mid b{display:block;font-size:17px;color:var(--gold-l);letter-spacing:.04em}
#scoreboard{left:12px;top:10px;transform-origin:left top;font-size:13px;font-weight:700;line-height:22px}
body.bk-hasmap #scoreboard{top:calc(24px + 148px*var(--ui,1))}
#kobanner.small{top:auto;bottom:26%;transform:none}#kobanner.small svg{height:34px;width:auto}
#scoreboard div{display:block;white-space:nowrap;background:linear-gradient(90deg,rgba(18,12,26,.82),rgba(18,12,26,.25));border-left:3px solid var(--team);padding:1px 8px 1px 5px;margin-bottom:2px}
#scoreboard svg{display:inline-block;vertical-align:-5px;margin-right:6px}
#scoreboard span{display:inline-block}
#scoreboard .nm{min-width:68px}
#scoreboard .me{color:var(--gold-l)}
#bk-feed{right:12px;top:12px;transform-origin:right top;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.bk-kill{display:flex;align-items:center;gap:8px;background:var(--panel-soft) 0 0/100% 100% no-repeat;padding:3px 12px;font-size:13px;font-weight:800;animation:bk-in .2s both;transition:opacity .4s}
.bk-kill.mine{background-image:var(--panel)}
.bk-ret{position:absolute;left:50vw;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;transform:scale(var(--ui))}
.bk-ret svg{position:absolute;inset:0;overflow:visible}
.bk-ret .ticks{transition:transform .12s ease-out;transform-origin:32px 32px}
.bk-ret.swing .ticks{transform:scale(1.5) rotate(45deg)}
.bk-ret .mark{opacity:0}
.bk-ret .charge{fill:none;stroke:#ffd879;stroke-width:3;stroke-dasharray:100.5;stroke-dashoffset:100.5}
.bk-num{position:absolute;left:0;top:0;will-change:transform,opacity;filter:drop-shadow(0 2px 2px rgba(0,0,0,.6))}
#kobanner{position:absolute;left:50%;top:26%;transform:translateX(-50%) scale(var(--ui));display:none;flex-direction:column;align-items:center;gap:22px;font-size:18px;font-weight:800;letter-spacing:.14em;text-shadow:0 2px 6px #000;white-space:nowrap}
.bk-vig{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,transparent 52%,rgba(200,20,20,.75) 100%)}
.bk-vig.low{animation:bk-low 1.1s ease-in-out infinite alternate}
@keyframes bk-low{from{opacity:.22}to{opacity:.6}}
#focustoast{position:absolute;left:50%;top:78%;transform:translateX(-50%) scale(var(--ui));padding:10px 26px;background:var(--panel) 0 0/100% 100% no-repeat;font-size:14px;font-weight:700;letter-spacing:.08em;white-space:nowrap;display:none}
#hudtext{display:none}
`

/** SURVIVAL: the best wave of this browser. */
function bestWave(n: number): string {
  let best = 0
  try {
    best = Number(localStorage.getItem('bk3d.wave') ?? 0)
    if (n > best) localStorage.setItem('bk3d.wave', String(n))
  } catch {
    /* private mode */
  }
  return n > best ? 'Your best so far' : `Your best: wave ${best}`
}
const DEFENCE = ['', 'FLAME CLOAK', 'WATER SHELL', 'STONE SKIN', 'GALE MIRROR']
const DEFENCE_ICON = ['', 'cloak', 'shell', 'stoneskin', 'windmirror']
const SLOT_KEY = ['E', 'F', 'R', 'V', '1', '2', '3', '4', 'T']

type Slot = { fill: HTMLElement | null; root: HTMLElement; sweep: SVGCircleElement; num: HTMLElement; cnt: HTMLElement; k: number; cls: string; text: string; count: string; sw: number; noT: number; flashT: number }
type Num = { el: HTMLDivElement; t: number; life: number; pos: THREE.Vector3; dx: number }

/** The hint about the power bar comes one time only. */
function seenHint(): boolean {
  try {
    if (localStorage.getItem('bk3d.hint.power')) return true
    localStorage.setItem('bk3d.hint.power', '1')
  } catch {
    /* private mode */
  }
  return false
}

const setText = (e: HTMLElement, v: string, prev: string): string => {
  if (v !== prev) e.textContent = v
  return v
}

export class PlayHud {
  private root: HTMLDivElement
  private camera: THREE.Camera | null = null
  private world: World | null = null
  private params = new URLSearchParams(location.search)
  private rightOffset: number
  private mana!: { root: HTMLElement; bar: HTMLElement; num: HTMLElement; no: number }
  private stam!: { root: HTMLElement; fill: HTMLElement }
  private me: { plate: HTMLDivElement; emblem: HTMLElement; name: HTMLElement; form: HTMLElement; hp: HTMLElement; fill: HTMLElement; trail: HTMLElement; seg: HTMLElement; text: HTMLElement; guard: HTMLElement; charms: HTMLElement; elem: HTMLElement }
  private hero = ''
  private sig = ''
  private vals: Record<string, string> = {}
  private abil: HTMLDivElement
  private slots: Slot[] = []
  private light!: Slot
  private heavy!: Slot
  private shift: Slot | null = null
  private blockSlot!: Slot
  private dragonReady = true
  private def!: { root: HTMLElement; ic: HTMLElement; ring: SVGCircleElement; name: HTMLElement; secs: HTMLElement }
  private defKind = ''
  private defTotal = 1
  private match: HTMLDivElement
  private matchSig = ''
  private score: HTMLDivElement
  private scoreSig = ''
  private feed: HTMLDivElement
  private ret: HTMLDivElement
  private mark: SVGGElement
  private chargeRing: SVGCircleElement
  private nums: Num[] = []
  private numNext = 0
  private banner: HTMLDivElement
  private bannerCount!: HTMLElement
  private vig: HTMLDivElement
  private toast: HTMLDivElement
  private damage: number[] = []
  private intro: Intro
  private pause: PauseScreen
  readonly victory: VictoryScreen
  private won = false
  private lockedOnce = false
  private lastNow = performance.now()
  private readonly brk = el('div', 'bk-brk', '')
  private pow!: { root: HTMLElement; bar: HTMLElement; call: HTMLElement; line: HTMLElement; name: HTMLElement }
  private card!: HTMLDivElement
  private hint!: HTMLDivElement
  private hintT = 0
  private wasFull = false
  private v = new THREE.Vector3()
  private centre: THREE.Vector3 | null = null

  constructor(host: HTMLElement, rightOffset: number) {
    injectTheme()
    startPrompts()
    el('style', '', CSS + (this.params.has('debug') ? '#hudtext{display:block}' : ''), document.head)
    const panel = document.getElementById('trainpanel')
    this.rightOffset = panel ? Number(panel.dataset.width ?? 0) : rightOffset
    this.root = el('div', 'bk bk-hud', '', host)

    this.vig = el('div', 'bk-vig', '', this.root)
    const plate = el('div', 'bk-corner', '', this.root)
    plate.id = 'combathud'
    plate.innerHTML =
      '<div class="plate"></div><div class="emblem"></div><div class="elem"></div><div class="name"><span class="nm"></span><span class="form-name bk-form"></span></div>' +
      '<div class="bk-pow"><div class="tr"><i></i><u></u><s></s></div></div>' +
      '<div class="bk-hp"><i class="trail"></i><i class="fill"></i><i class="seg"></i></div>' +
      '<div class="bk-under"><span id="chtext"></span><span class="bk-guard"><i></i></span><span class="bk-charms"></span></div><div class="bk-mana"><b>MANA</b><span class="tr"><i></i></span><em></em></div>' +
      '<div class="bk-call">' + kbd('T') + '<span><small></small><b></b></span></div>'
    const q = (s: string): HTMLElement => plate.querySelector(s)!
    this.me = { plate, emblem: q('.emblem'), name: q('.nm'), form: q('.form-name'), hp: q('.bk-hp'), fill: q('.fill'), trail: q('.trail'), seg: q('.seg'), text: q('#chtext'), guard: q('.bk-guard i'), charms: q('.bk-charms'), elem: q('.elem') }

    this.brk.innerHTML = `<span class="p">${kbd('LMB')} PUSH!</span><span class="b">${kbd('CAPS')} BREAK FREE</span><span class="s"> ${kbd('SHIFT')} SLIP</span><span class="r">${kbd('SPACE')} GET UP</span>`
    this.root.appendChild(this.brk)
    this.mana = { root: q('.bk-mana'), bar: q('.bk-mana i'), num: q('.bk-mana em'), no: 0 }
    this.pow = { root: q('.bk-pow'), bar: q('.bk-pow .tr i'), call: q('.bk-call'), line: q('.bk-call small'), name: q('.bk-call b') }
    this.card = el('div', 'bk-card', '', this.root)
    this.hint = el('div', 'bk-hint', 'You fill the power bar when you fight. It is full now: press ' + kbd('T') + ' to transform. You get a new super on ' + kbd('R') + '.', this.root)
    const stam = el('div', 'bk-stam', '<div class="bar"><i></i></div><span class="tip">' + prompt('launch') + '</span>', this.root)
    this.stam = { root: stam, fill: stam.querySelector('i')! }
    this.abil = el('div', 'bk-corner', '', this.root)
    this.abil.id = 'abilityrow'
    const def = el('div', 'bk-def', '<div class="ring"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/></svg><span></span></div><div><b></b><small></small></div>', plate)
    this.def = { root: def, ic: def.querySelector('span')!, ring: def.querySelector('circle')!, name: def.querySelector('b')!, secs: def.querySelector('small')! }
    this.match = el('div', 'bk-corner', '', this.root)
    this.match.id = 'bk-match'
    this.score = el('div', 'bk-corner', '', this.root)
    this.score.id = 'scoreboard'
    this.feed = el('div', 'bk-corner', '', this.root)
    this.feed.id = 'bk-feed'

    this.ret = el('div', 'bk-ret', '', this.root)
    this.ret.innerHTML =
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="2.6" fill="#fff" stroke="#17121f" stroke-width="1.4"/>' +
      '<g class="ticks"><path d="M32 20v6M32 38v6M20 32h6M38 32h6" stroke="#17121f" stroke-width="4" stroke-linecap="round"/><path d="M32 20v6M32 38v6M20 32h6M38 32h6" stroke="#fff6dc" stroke-width="1.8" stroke-linecap="round"/></g>' +
      '<circle class="charge" cx="32" cy="32" r="16" transform="rotate(-90 32 32)"/>' +
      '<g class="mark"><path d="M18 18l9 9M46 18l-9 9M18 46l9-9M46 46l-9-9" stroke="#17121f" stroke-width="6" stroke-linecap="round"/><path class="mk" d="M18 18l9 9M46 18l-9 9M18 46l9-9M46 46l-9-9" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g></svg>'
    this.mark = this.ret.querySelector('.mark')!
    this.chargeRing = this.ret.querySelector('.charge')!
    for (let i = 0; i < 20; i++) {
      const d = el('div', 'bk-num', '', this.root)
      d.style.display = 'none'
      this.nums.push({ el: d, t: 0, life: 0, pos: new THREE.Vector3(), dx: 0 })
    }
    this.banner = el('div', '', title('K.O.', 76, { fill: '#ff6a55' }) + '<span></span>', this.root)
    this.banner.id = 'kobanner'
    this.bannerCount = this.banner.querySelector('span')!
    this.toast = el('div', '', 'Game lost focus - click to resume', this.root)
    this.toast.id = 'focustoast'

    this.intro = new Intro(document.body)
    this.pause = new PauseScreen(document.body)
    this.victory = new VictoryScreen(document.body)
    this.pause.onResume = () => this.resume()

    window.addEventListener('resize', () => this.layout())
    window.addEventListener('bk:panel', e => {
      this.rightOffset = (e as CustomEvent<number>).detail
      this.layout()
    })
    this.layout()
    this.bindPause()
    this.startGate()
  }

  /** True while the sim must wait: pause menu, or the intro before FIGHT. */
  get paused(): boolean {
    return this.pause.open || this.intro.active
  }

  /** app.ts: the entrance of the fighters after the first click */
  onReady(show: (then: () => void) => void): void {
    this.intro.before = show
    this.intro.shows = true
  }

  /** A match with friends: ready, wait for the others, 3 2 1 together. */
  friends(net: NetPlay): void {
    const m = net.m, ways = { back: () => m.back(), leave: () => m.leave(), hosts: !!m.host }
    this.pause.net = this.victory.net = ways
    const waits = (): void => {
      if (net.going || gone) return
      this.intro.wait(m.host && m.waits() > 0 ? `WAITING FOR ${m.waits()} ${m.waits() === 1 ? 'PLAYER' : 'PLAYERS'}` : 'WAITING FOR THE OTHERS')
      window.setTimeout(waits, 500)
    }
    let gone = false, then: (() => void) | null = null
    m.onGo = () => {
      gone = true
      // somebody who did not click yet gets the count too
      const start = then ?? (() => this.intro.start())
      start()
      window.setTimeout(() => (net.going = true), m.host ? 2040 : 1500)
    }
    if (m.late) {
      m.ready()
      return
    }
    this.onReady(go => {
      then = go
      if (gone) return
      m.ready()
      waits()
    })
    this.intro.gate(`${RULE_NAME[m.setup.rule?.kind ?? 'ko']}<div style="font-size:13px;letter-spacing:.06em;margin-top:9px;color:#d9cbe8">${RULE_NOTE[m.setup.rule?.kind ?? 'ko']}</div>`, () => this.lock())
  }

  setCamera(c: THREE.Camera): void {
    this.camera = c
  }

  private get isMatch(): boolean {
    return !this.params.has('lab') && this.params.get('mode') !== 'train' && !this.params.has('capture') && !this.params.has('script')
  }

  private startGate(): void {
    const mode = this.params.get('mode')
    if (!this.isMatch || !mode || mode === 'net') return
    const rule = this.params.get('rule') ?? mode
    if (rule in RULE_NAME && rule !== 'ko') return this.intro.gate(`${RULE_NAME[rule as RuleKind]}<div style="font-size:13px;letter-spacing:.06em;margin-top:9px;color:#d9cbe8">${RULE_NOTE[rule as RuleKind]}</div>`, () => this.lock())
    if (mode === 'tutorial') return this.intro.gate('THE BASICS', () => this.lock())
    if (mode === 'learn') return this.intro.gate(`HOW TO FIGHT WITH ${(this.params.get('hero') ?? 'ember').toUpperCase()}`, () => this.lock())
    const label = mode === 'ffa' ? `FREE FOR ALL · ${this.params.get('n') ?? 4} FIGHTERS` : `${mode.replace('v', ' VS ')} · FIRST TO ${mode === '1v1' ? 5 : 10}`
    const n = this.params.get('s')?.split('-').length ?? 0
    this.intro.gate(mode === 'match' ? `${n} FIGHTERS · FIRST TO ${this.params.get('ko') ?? 5}` : label, () => this.lock())
  }

  private lock(): void {
    if (device.current === 'touch') return
    const c = document.querySelector<HTMLCanvasElement>('#app canvas')
    try {
      const p = c?.requestPointerLock?.() as unknown as Promise<void> | undefined
      p?.catch?.(() => {})
    } catch {
      /* the next click on the game locks */
    }
  }

  private resume(): void {
    this.pause.hide()
    this.showFocusToast(false)
    this.lock()
    sound.uiClick()
  }

  private bindPause(): void {
    const stop = (): void => {
      if (this.params.has('capture') || document.body.classList.contains('bk-menu') || this.victory.open || this.intro.active) return
      if (this.isMatch) this.pause.show()
      else if (this.lockedOnce) this.showFocusToast(true)
    }
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) {
        this.lockedOnce = true
        this.pause.hide()
        this.showFocusToast(false)
      } else stop()
    })
    window.addEventListener('keydown', e => {
      if (e.code !== 'Escape' || e.repeat || document.pointerLockElement) return
      if (!this.pause.open) stop()
      else if (performance.now() - this.pause.openedAt > 400) this.resume()
    })
    // pad Start, touch pause button, lost pad: opens the pause screen (also in training), or closes it
    window.addEventListener('bk:pause', e => {
      if (this.pause.open) return void ((e as CustomEvent<boolean>).detail || this.resume())
      if (this.params.has('capture') || document.body.classList.contains('bk-menu') || this.victory.open || this.intro.active) return
      this.pause.show()
      if (document.pointerLockElement) document.exitPointerLock()
    })
    window.addEventListener('blur', () => this.isMatch && this.lockedOnce && stop())
  }

  private layout(): void {
    const w = window.innerWidth - this.rightOffset
    const s = Math.min(2.5, Math.max(0.66, Math.min(w / 1440, window.innerHeight / 800)))
    const st = this.root.style
    st.setProperty('--ui', s.toFixed(3))
    // the map, the bar of the mode and the enemy marks stand outside the root
    document.documentElement.style.setProperty('--ui', s.toFixed(3))
    st.right = this.rightOffset + 'px'
    // the training tab sits top right: keep the kill feed under it
    this.feed.style.top = document.getElementById('trainpanel') && !this.rightOffset ? `${52}px` : '12px'
    this.matchSig = ''
  }

  showFocusToast(on: boolean): void {
    this.toast.style.display = on && device.current === 'kbm' && !this.pause.open ? 'block' : 'none'
  }

  /** "Shift not ready": shake the icon. */
  denied(now: number): void {
    if (this.shift) this.shift.noT = now + 320
  }

  /** All events of one sim tick. */
  onEvents(events: readonly SimEvent[], w: World): void {
    const menu = document.body.classList.contains('bk-menu')
    sound.game = !menu
    if (this.camera) sound.onEvents(events, w, this.camera)
    if (menu) return
    const now = performance.now()
    for (const e of events) {
      const f = w.fighters[e.f]
      switch (e.kind) {
        case 'shift_denied':
          if (e.f === ME.id) this.denied(now)
          break
        case 'denied':
          if (e.f === ME.id) {
            const s = this.slots.find(o => o.k === e.a)
            if (s) s.noT = now + 320
            if (f && f.mana < manaCost(e.a)) this.mana.no = now + 320
          }
          break
        case 'hit':
        case 'block': {
          if (!f) break
          const by = f.lastHitBy
          const guard = e.kind === 'block'
          if (e.a > 0 && by >= 0) this.damage[by] = (this.damage[by] ?? 0) + e.a
          if (e.f === ME.id && e.a > 0) {
            this.vig.animate([{ opacity: Math.min(1, 0.35 + e.a / 30) }, { opacity: 0 }], { duration: 480, easing: 'ease-out' })
            this.number(e, e.a, guard ? '#c9c2d8' : '#ff6a55')
          } else if (by === ME.id && e.f !== ME.id) {
            this.number(e, e.a, guard ? '#c9e8ff' : e.a >= 14 ? 'url(#bk-gold)' : 'url(#bk-pale)')
            this.mark.animate([{ opacity: 1, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: 0.4 }, { opacity: 0, transform: 'scale(1)' }], { duration: 320 })
            this.mark.style.transformOrigin = '32px 32px'
          }
          break
        }
        case 'swing':
          if (e.f === ME.id) {
            this.ret.classList.add('swing')
            window.setTimeout(() => this.ret.classList.remove('swing'), 130)
          }
          break
        case 'ko':
          // two fighters: the big line and the score say it
          if (w.fighters.filter(q => q.clone === 0).length > 2) this.kill(w, e)
          break
        case 'transform':
          if (f && f.cast === AWAKEN_CAST) this.awakened(w, f, e.a)
          break
        case 'victory':
          this.end(w, f?.team ?? -1)
          break
        default:
          break
      }
    }
  }

  /** The colours of a form level. Level 0: the hero's own. */
  private formColors(hero: string, lv: number): Accent {
    const t = formAt(hero, lv)?.tint
    return t ? { main: mix(t.main, 0, 0), light: mix(t.accent, t.main, 0.12), dark: mix(t.main, 0x140f1e, 0.62) } : accentOf(hero)
  }

  private pips(hero: string, lv: number): string {
    return `<span class="bk-pips">${Array.from({ length: maxForms(hero) }, (_, k) => `<i${k < lv ? ' class="on"' : ''}></i>`).join('')}</span>`
  }

  /** You changed form: a card with the name. The keys that are new light up. */
  private awakened(w: World, f: Fighter, lv: number): void {
    const c = this.formColors(f.hero, lv)
    const name = formAt(f.hero, lv)?.name ?? `FORM ${lv}`
    if (f.id !== ME.id) return // the game master says it
    this.card.innerHTML = `<div class="in">${title(name, 50, { fill: c.light, weight: 2.9 })}${this.pips(f.hero, lv)}</div>`
    this.card.animate([{ opacity: 0, scale: 1.7 }, { opacity: 1, scale: 0.97, offset: 0.1 }, { opacity: 1, scale: 1, offset: 0.16 }, { opacity: 1, scale: 1.02, offset: 0.82 }, { opacity: 0, scale: 1.1 }], { duration: 1200, easing: 'ease-out' })
    // what is new on the keys: the super, and the attack skills that changed with this level
    const was = { ...f, cast: 0, formHp: f.castL * layerOf(f.hero) }, now = { ...f, cast: 0 }
    for (const k of [2, 1, 4, 5, 6, 7]) {
      const ab = abilityOf(now, k)
      if (!ab || (abilityOf(was, k)?.name === ab.name && !(k === 2 && lv === 1 && f.castL === 0))) continue
      const s = this.slots.find(o => o.k === k)
      if (s) s.flashT = performance.now() + 900
    }
    this.hint.classList.remove('on')
  }

  /** The power bar, the call to press T, the form on the plate. */
  private updatePower(f: Fighter, now: number): void {
    const lv = formLevel(f), top = maxForms(f.hero)
    // the last form is the end: no call to transform again
    const full = canTransform(f) && f.act !== ACT.DEAD
    this.put('pow', (f.power / POWER.max).toFixed(2), v => (this.pow.bar.style.transform = `scaleX(${v})`))
    this.put('lv', String(lv), () => {
      const c = this.formColors(f.hero, lv)
      const st = this.root.style
      st.setProperty('--pw', c.main)
      st.setProperty('--pw-l', c.light)
      st.setProperty('--pw-d', c.dark)
      this.me.emblem.innerHTML = portrait(f.hero, 100) + formFrame(lv, 100, c.main, c.light)
      this.me.form.innerHTML = lv > 0 ? `<span>${formAt(f.hero, lv)?.name ?? `FORM ${lv}`}</span>` : ''
    })
    this.put('powf', `${full}|${Math.min(top, lv + 1)}|${lv}`, () => {
      this.pow.root.classList.toggle('full', full)
      this.pow.call.classList.toggle('on', full)
      if (!full) return
      this.pow.line.textContent = 'TRANSFORM'
      this.pow.name.innerHTML = title(formAt(f.hero, Math.min(top, lv + 1))?.name ?? `FORM ${Math.min(top, lv + 1)}`, 15, { fill: '#fff', shadow: false })
    })
    if (full && !this.wasFull && !document.body.classList.contains('bk-menu')) {
      sound.powerReady()
      // on a phone the text would lie below the buttons, and there the AWAKEN button says it
      if (device.current !== 'touch' && !seenHint()) {
        this.hint.classList.add('on')
        this.hintT = now + 7000
      }
    }
    if (this.hintT > 0 && (now > this.hintT || !full)) {
      this.hintT = 0
      this.hint.classList.remove('on')
    }
    this.wasFull = full
  }

  private number(e: SimEvent, amount: number, fill: string): void {
    if (amount < 0.5 || !this.camera) return
    const n = this.nums[this.numNext++ % this.nums.length]!
    n.pos.set(e.x, e.y + 1.75, e.z)
    n.t = 0
    n.life = 0.75
    n.dx = ((this.numNext * 37) % 41) - 20
    n.el.innerHTML = title(String(Math.round(amount)), 17 + Math.min(17, amount * 0.7), { fill, shadow: false })
    n.el.style.display = 'block'
    n.el.style.opacity = '0'
  }

  private color(w: World, team: number): string {
    const teams = new Set(w.fighters.map(o => o.team))
    if (teams.size === 2) return team === w.fighters[ME.id]!.team ? ALLY : ENEMY
    return team === w.fighters[ME.id]!.team ? FFA[0]! : FFA[1 + (team % (FFA.length - 1))]!
  }

  private kill(w: World, e: SimEvent): void {
    const v = w.fighters[e.f]
    if (!v) return
    const k = v.lastHitBy >= 0 && v.lastHitT > 0 ? w.fighters[v.lastHitBy] : undefined
    const who = (f: Fighter): string => `${portrait(f.hero, 26, this.color(w, f.team))}<span style="color:${f.id === ME.id ? '#ffe3a3' : '#fff'}">${f.id === ME.id ? 'YOU' : NAMES[f.id] || heroDef(f.hero).name}</span>`
    const row = el('div', `bk-kill${k?.id === ME.id || v.id === ME.id ? ' mine' : ''}`, `${k && k !== v ? who(k) : ''}${icon(k && k !== v ? 'slash' : 'blink', 18)}${who(v)}${e.a ? '<small style="opacity:.7">RING OUT</small>' : ''}`, this.feed)
    while (this.feed.children.length > 4) this.feed.firstElementChild!.remove()
    window.setTimeout(() => (row.style.opacity = '0'), 4200)
    window.setTimeout(() => row.remove(), 4700)
  }

  private end(w: World, team: number): void {
    if (this.won || this.params.has('lab')) return
    this.won = true
    const mine = w.fighters[ME.id]!.team === team
    const me = w.fighters[ME.id]!, all = w.fighters.filter(f => f.owner < 0), place = all.length - w.rule.out.indexOf(me.id)
    const head = w.rule.kind === 'waves' ? { text: `WAVE ${w.rule.wave}`, sub: bestWave(w.rule.wave) } : w.rule.kind === 'royale' && !mine ? { text: `PLACE ${place}`, sub: `of ${all.length} fighters` } : undefined
    window.setTimeout(() => {
      this.pause.hide()
      this.victory.show(
        mine,
        w.fighters.filter(f => f.owner < 0).map(f => ({ hero: f.hero, team: f.team, kills: f.kills, deaths: f.deaths, damage: this.damage[f.id] ?? 0, me: f.id === ME.id, name: NAMES[f.id], ...(w.rule.kind === 'hill' ? { points: Math.floor((w.rule.score[f.team] ?? 0) / 60) } : {}) })),
        t => this.color(w, t),
        head,
      )
      sound.fanfare(mine)
      if (document.pointerLockElement) document.exitPointerLock()
    }, 700)
  }

  private buildHero(f: Fighter): void {
    this.hero = f.hero
    const a = accentOf(f.hero)
    this.root.style.setProperty('--ac', a.main)
    this.root.style.setProperty('--ac-l', a.light)
    this.root.style.setProperty('--ac-d', a.dark)
    this.me.elem.innerHTML = icon(heroIcon(f.hero), 24)
    this.me.name.innerHTML = title(heroDef(f.hero).name, 19, { fill: 'url(#bk-pale)', shadow: false })
    this.me.hp.style.setProperty('--seg', `${((268 * 50) / f.maxHp).toFixed(2)}px`)
    this.me.charms.innerHTML = '<span class="bk-charm"><i></i></span>'.repeat(maxForms(f.hero))
    this.vals = {}
  }

  /**
   * Bottom right: two rows (fists and keys 1 to 4 above, Shift, block, E and F below), then
   * the super and the dragon as big medallions. Heroes without a slot get no frame.
   */
  private buildSlots(f: Fighter): void {
    this.abil.innerHTML = ''
    this.slots = []
    const rows = el('div', 'bk-rows', '', this.abil)
    const top = el('div', 'bk-row2', '', rows)
    const low = el('div', 'bk-row2', '', rows)
    const big = el('div', 'bk-big', '', this.abil)
    const add = (parent: HTMLElement, key: string, ic: string, name: string, k: number, cls = ''): Slot => {
      const dragon = cls.includes('dragon')
      const size = dragon ? 92 : cls.includes('big') ? 68 : cls.includes('sm') ? 42 : 54
      const rim = cls.includes('def')
        ? '<path class="rim" d="M5 6 32 2.5 59 6 58 35Q53 52 32 61.5 11 52 6 35Z"/>'
        : '<circle class="rim" cx="32" cy="32" r="30"/>'
      const root = el('div', `bk-slot ${cls}`, `<div class="bk-halo"><div class="bk-ring">${dragon ? '<div class="fill"></div>' : ''}<svg viewBox="0 0 64 64">${rim}</svg>${icon(ic, size).replace('<svg ', '<svg class="ic" ')}<svg viewBox="0 0 64 64"><circle class="sweep" cx="32" cy="32" r="${cls.includes('def') ? 19 : 15}" transform="rotate(-90 32 32)"/></svg></div></div><div class="num"></div><div class="cnt"></div>${kbd(key)}`, parent)
      root.title = name
      const s: Slot = { root, fill: root.querySelector('.fill'), sweep: root.querySelector('.sweep')!, num: root.querySelector('.num')!, cnt: root.querySelector('.cnt')!, k, cls: '', text: '', count: '', sw: -1, noT: 0, flashT: 0 }
      this.slots.push(s)
      return s
    }
    const skill = (parent: HTMLElement, k: number, cls = ''): void => {
      const ab = abilityOf(f, k)
      if (ab) add(parent, SLOT_KEY[k]!, abilityIcon(ab), ab.name, k, cls)
    }
    this.light = add(top, 'LMB', 'fist', 'Light string', -1, 'sm')
    this.heavy = add(top, 'RMB', 'smash', 'Heavy', -1, 'sm')
    add(top, 'LMB', 'fist', 'Hold: grab', -1, 'sm hold')
    el('i', 'bk-sep', '', top)
    for (const k of [4, 5, 6, 7]) skill(top, k)
    this.shift = add(low, 'SHIFT', shiftIcon(f.hero), shiftName(f.hero), -1)
    this.shift.root.id = 'shifticon'
    this.blockSlot = add(low, 'CAPS', 'ward', 'Block', -1, 'sm')
    el('i', 'bk-sep', '', low)
    skill(low, 0)
    skill(low, 1)
    const v = abilityOf(f, 3)
    const isDragon = v?.do[0]?.kind === 'dragon'
    if (v && !isDragon) skill(low, 3)
    skill(big, 2, 'big super')
    if (isDragon) skill(big, 3, 'dragon')
    this.dragonReady = true
  }

  private slot(s: Slot, now: number, frac: number, text: string, count: string, state: '' | 'cool' | 'locked'): void {
    const sw = Math.round(Math.min(1, Math.max(0, frac)) * 100)
    if (sw !== s.sw) {
      s.sw = sw
      // the dragon medal fills up as it charges; the others uncover clockwise
      if (s.fill) s.fill.style.transform = `scaleY(${(1 - sw / 100).toFixed(2)})`
      else s.sweep.style.strokeDashoffset = String((s.root.classList.contains('def') ? 119.4 : 94.25) * (1 - sw / 100))
    }
    s.text = setText(s.num, text, s.text)
    s.count = setText(s.cnt, count, s.count)
    const ready = state === '' && sw === 0
    const cls = `${ready ? 'ready' : state || 'cool'}${now < s.noT ? ' no' : ''}${now < s.flashT ? ' flash' : ''}`
    if (cls !== s.cls) {
      if (ready && s.cls.startsWith('cool')) {
        s.flashT = now + 450
        s.root.classList.add('flash')
      }
      for (const c of ['ready', 'cool', 'locked', 'no']) s.root.classList.toggle(c, cls.split(' ').includes(c))
      if (now >= s.flashT) s.root.classList.remove('flash')
      s.cls = cls
    }
  }

  private put(key: string, v: string, apply: (v: string) => void): void {
    if (this.vals[key] === v) return
    this.vals[key] = v
    apply(v)
  }

  /** Hero plate, ability wheels, score, reticle charge, KO banner, numbers. */
  updateCombat(w: World, f: Fighter): void {
    this.world = w
    const now = performance.now()
    const dt = Math.min(0.1, (now - this.lastNow) / 1000)
    this.lastNow = now
    if (this.camera) sound.update(w, this.camera, this.paused || this.victory.open)
    if (f.hero !== this.hero) this.buildHero(f)

    const hp = Math.max(0, f.hp / f.maxHp)
    this.put('hp', hp.toFixed(3), v => {
      const t = `scaleX(${v})`
      this.me.fill.style.transform = t
      this.me.trail.style.transform = t
      this.me.hp.classList.toggle('low', Number(v) < 0.3)
    })
    this.put('low', String(f.act !== ACT.DEAD && hp < 0.3), v => this.vig.classList.toggle('low', v === 'true'))
    this.put('brk', `${canBreak(f)}|${canSlip(f)}|${f.duel > 0}|${f.crit > 0 && canRecover(w, f)}`, v => {
      const [b, s, p, r] = v.split('|').map(q => q === 'true')
      this.brk.classList.toggle('on', !!b || !!s || !!p || !!r)
      ;(this.brk.querySelector('.r') as HTMLElement).style.display = r ? '' : 'none'
      ;(this.brk.querySelector('.p') as HTMLElement).style.display = p ? '' : 'none'
      ;(this.brk.querySelector('.b') as HTMLElement).style.display = b ? '' : 'none'
      ;(this.brk.querySelector('.s') as HTMLElement).style.display = s ? '' : 'none'
    })
    this.put('text', `${Math.ceil(Math.max(0, f.hp))}|${Math.ceil(f.maxHp)}|${f.poise > 0 ? Math.ceil(f.poise) : 0}`, v => {
      const [a, b, p] = v.split('|')
      this.me.text.innerHTML = `${a}<small> / ${b} HP${p !== '0' ? ' · ARMOUR ' + p : ''}</small>`
    })
    this.put('launch', String(f.grounded && f.act !== ACT.DEAD && launchReady(f)), v => this.stam.root.classList.toggle('launch', v === 'true'))
    this.put('guard', (f.guardHp / CB.guard.max).toFixed(2), v => (this.me.guard.style.transform = `scaleX(${v})`))
    this.put('form', (f.formHp / layerOf(f.hero)).toFixed(2), v => {
      let i = 0
      for (const c of this.me.charms.children) {
        const k = Math.min(1, Math.max(0, Number(v) - i++))
        ;(c.firstElementChild as HTMLElement).style.transform = `scale(${k > 0 ? Math.max(0.4, k) : 0})`
        c.classList.toggle('full', k >= 0.999)
      }
    })
    this.updatePower(f, now)
    this.put('mana', f.mana.toFixed(0), v => {
      this.mana.bar.style.transform = `scaleX(${(Number(v) / MANA.max).toFixed(2)})`
      this.mana.num.textContent = v
      this.mana.root.classList.toggle('low', Number(v) < 18)
    })
    this.put('manano', String(now < this.mana.no), v => this.mana.root.classList.toggle('no', v === 'true'))

    this.put('ch', f.act === ACT.CHARGE ? (Math.min(1, f.actT / 60)).toFixed(2) : '0', v => (this.chargeRing.style.strokeDashoffset = String(100.5 * (1 - Number(v)))))

    for (const s of this.slots) {
      if (s.k < 0) continue
      const ab = abilityOf(f, s.k)
      if (!ab) continue
      const left = f.cd[s.k] ?? 0
      const locked = (ab.minForm ?? 0) > formLevel(f)
      const total = (ab.charges ?? 1) > 1 && f.ch[s.k]! > 0 ? 12 : Math.max(1, ab.cd * 60)
      const secs = left / 60
      // not enough mana: the icon fills up like a cooldown, without a number
      const lack = f.mana < manaCost(s.k) ? 1 - f.mana / manaCost(s.k) : 0
      const text = locked ? `FORM ${ab.minForm}\nPRESS ${keyText('T')}` : secs > 0.05 ? (secs >= 3 ? String(Math.ceil(secs)) : secs.toFixed(1)) : ''
      this.slot(s, now, locked ? 1 : Math.max(left / total, lack), text, (ab.charges ?? 1) > 1 ? String(f.ch[s.k]) : '', locked ? 'locked' : f.ch[s.k]! <= 0 || lack > 0 ? 'cool' : '')
      if (s.fill) {
        const ready = !locked && left <= 0 && f.ch[s.k]! > 0
        if (ready && !this.dragonReady && !document.body.classList.contains('bk-menu')) {
          s.flashT = now + 1400
          sound.dragonReady()
        }
        this.dragonReady = ready
      }
    }
    if (this.light) {
      this.slot(this.light, now, 0, '', '', '')
      this.slot(this.heavy, now, 0, '', '', '')
      this.slot(this.blockSlot, now, 1 - f.guardHp / CB.guard.max, '', '', f.guardHp > 5 ? '' : 'cool')
    }
    this.updateDefence(f)

    const dead = f.act === ACT.DEAD && f.born !== 1 // his element comes together: look at that, not at a number
    this.put('dead', String(dead), v => (this.banner.style.display = v === 'true' ? 'flex' : 'none'))
    if (dead) {
      const out = f.respawnT > 1e8, all = w.fighters.filter(o => o.clone === 0 && o.owner < 0)
      const text = !out ? `BACK IN ${Math.ceil(f.respawnT / 60)}` : w.rule.kind === 'royale' ? `PLACE ${all.length - w.rule.out.indexOf(f.id)} OF ${all.length} · ${keyText('ESC')}: MENU` : 'BACK WITH THE NEXT WAVE'
      this.put('respawn', text, v => (this.bannerCount.textContent = v))
      // out for good: after a moment the words get small, he watches the others
      this.put('watching', String(out && f.actT > 150), v => this.banner.classList.toggle('small', v === 'true'))
    }

    this.updateScore(w)
    if (w.winner >= 0 && !this.won && !document.body.classList.contains('bk-menu')) this.end(w, w.winner)
    this.updateNumbers(dt)
  }

  /** The defence that is on now, above the health bar, with a draining ring. */
  private updateDefence(f: Fighter): void {
    const counter = f.act !== ACT.DEAD && f.dfT <= 0 && f.pyT > 0
    const ticks = f.act === ACT.DEAD ? 0 : counter ? f.pyT : f.dfT
    const kind = ticks <= 0 ? '' : counter ? 'c' : String(f.dfKind)
    if (kind !== this.defKind) {
      this.defKind = kind
      this.defTotal = 1
      this.def.root.classList.toggle('on', kind !== '')
      if (kind) {
        const k = Number(kind)
        this.def.ic.innerHTML = icon(counter ? (f.element === 'water' ? 'icemirror' : 'rune') : (DEFENCE_ICON[k] ?? 'ward'), 28)
        this.def.name.textContent = counter ? 'COUNTER STANCE' : (DEFENCE[k] ?? 'DEFENCE')
      }
    }
    if (!kind) return
    this.defTotal = Math.max(this.defTotal, ticks)
    this.put('dfr', (ticks / this.defTotal).toFixed(2), v => (this.def.ring.style.strokeDashoffset = String(132 * (1 - Number(v)))))
    this.put('dfs', (ticks / 60).toFixed(1), v => (this.def.secs.textContent = `${v} s`))
  }

  private updateScore(w: World): void {
    const fs = w.fighters
    let sig = String(this.rightOffset)
    for (let i = 0; i < fs.length; i++) sig += `,${fs[i]!.hero}${fs[i]!.kills}.${fs[i]!.deaths}.${fs[i]!.act === ACT.DEAD ? 1 : 0}`
    if (sig === this.scoreSig) return
    this.scoreSig = sig
    const list = fs.filter(f => f.owner < 0 && !f.clone && !(w.rule.kind === 'waves' && f.team !== 0))
    const teams = [...new Set(list.map(f => f.team))]
    const row = (o: Fighter): string =>
      `<div class="${o.id === ME.id ? 'me' : ''}" style="--team:${this.color(w, o.team)}">${portrait(o.hero, 20, this.color(w, o.team))}<span class="nm">${NAMES[o.id] || heroDef(o.hero).name}</span><span>${o.kills} / ${o.deaths}</span></div>`
    this.score.innerHTML = [...list].sort((a, b) => b.kills - a.kills || a.id - b.id).map(row).join('')
    this.score.style.display = list.length > 2 ? '' : 'none'

    if (w.killLimit <= 0) {
      this.match.style.display = 'none'
      return
    }
    const chip = (o: Fighter): string => `<div class="bk-chip${o.act === ACT.DEAD ? ' dead' : ''}" style="--team:${this.color(w, o.team)}">${portrait(o.hero, 42, this.color(w, o.team))}<b>${o.id === ME.id ? 'YOU' : o.kills}</b></div>`
    const total = (t: number): number => fs.reduce((n, f) => n + (f.team === t ? f.kills : 0), 0)
    let left: Fighter[]
    let right: Fighter[]
    let ls: number
    let rs: number
    if (teams.length === 2) {
      const mine = fs[0]!.team
      const other = teams.find(t => t !== mine)!
      left = list.filter(f => f.team === mine)
      right = list.filter(f => f.team === other)
      ls = total(mine)
      rs = total(other)
    } else {
      // free for all: you against the best of the rest
      const rest = list.filter(f => f.id !== ME.id).sort((a, b) => b.kills - a.kills || a.id - b.id)
      left = [fs[0]!]
      right = rest.slice(0, 3)
      ls = fs[0]!.kills
      rs = rest[0]?.kills ?? 0
    }
    const msig = `${left.map(f => f.hero + f.kills + f.act).join()}|${right.map(f => f.hero + f.kills + (f.act === ACT.DEAD)).join()}|${ls}|${rs}`
    if (msig === this.matchSig) return
    this.matchSig = msig
    const num = (n: number, c: string): string => `<span class="n">${title(String(n), 30, { fill: c })}</span>`
    this.match.innerHTML =
      `<div class="bk-side l">${left.map(chip).join('')}</div><div class="bk-score">${num(ls, this.color(w, fs[0]!.team))}<span class="mid">FIRST TO<b>${w.killLimit}</b></span>${num(rs, this.color(w, right[0]?.team ?? 1))}</div><div class="bk-side">${right.map(chip).join('')}</div>`
  }

  private updateNumbers(dt: number): void {
    const cam = this.camera
    if (!cam) return
    const W = window.innerWidth - this.rightOffset
    for (const n of this.nums) {
      if (n.life <= 0) continue
      n.t += dt
      if (n.t >= n.life) {
        n.life = 0
        n.el.style.display = 'none'
        continue
      }
      const k = n.t / n.life
      this.v.copy(n.pos).project(cam)
      const x = ((this.v.x + 1) / 2) * window.innerWidth + n.dx * (0.5 + k)
      const y = ((1 - this.v.y) / 2) * window.innerHeight - 34 * k
      const off = this.v.z > 1 || x > W
      const pop = k < 0.15 ? 1.6 - (k / 0.15) * 0.6 : 1
      n.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(2)})`
      n.el.style.opacity = off ? '0' : k > 0.7 ? ((1 - k) / 0.3).toFixed(2) : '1'
    }
  }

  /** Behind the title menu the camera circles the island. */
  menuCamera(camera: THREE.PerspectiveCamera, now: number): void {
    if (!document.body.classList.contains('bk-menu') || !this.world) return
    if (!this.centre) {
      const s = this.world.level.spawns
      this.centre = new THREE.Vector3()
      for (const p of s) this.centre.x += p.x / s.length
      for (const p of s) this.centre.y += p.y / s.length
      for (const p of s) this.centre.z += p.z / s.length
    }
    const a = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.7 : now * 0.00004
    const c = this.centre
    camera.position.set(c.x + Math.sin(a) * 30, c.y + 12, c.z + Math.cos(a) * 30)
    camera.lookAt(c.x, c.y + 3, c.z)
  }

  update(f: Fighter, t: Tuning, now: number): void {
    const sig = `${f.hero}|${abilityOf(f, 1)?.name}|${abilityOf(f, 2)?.name}|${abilityOf(f, 4)?.name}|${abilityOf(f, 5)?.name}`
    if (sig !== this.sig) {
      this.sig = sig
      this.buildSlots(f)
    }
    const s = this.shift
    if (!s) return
    void t
    // the ring around the Shift icon is the stamina
    const low = f.stam < staminaOf(f).start
    this.slot(s, now, 1 - f.stam / 100, low && this.world ? (shiftWait(this.world, f) / 60).toFixed(1) : '', '', low ? 'cool' : '')
    this.put('stam', (f.stam / 100).toFixed(3), v => (this.stam.fill.style.transform = `scaleX(${v})`))
    this.put('stamc', `${low ? 'empty' : ''}|${f.stam < 99.5 ? 'on' : ''}`, v => {
      this.stam.root.classList.toggle('empty', v.startsWith('empty'))
      this.stam.root.classList.toggle('on', v.endsWith('on'))
    })
  }
}
