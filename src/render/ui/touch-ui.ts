// The touch screen: move stick, round buttons with cooldown rings, pause and full screen, turn-your-phone hint.
// Only there while a finger is the input. It reads the fighter and gives the fingers to src/input/touch.ts.
import { BTN } from '../../sim/input'
import { ACT, type Fighter } from '../../sim/fighter'
import { combat as CB } from '../../sim/combat/tuning'
import { staminaOf } from '../../sim/movement/flow'
import { abilityOf, manaCost } from '../../sim/abilities/engine'
import { formLevel, POWER } from '../../sim/abilities/forms'
import { device, isTouchDevice } from '../../input/device'
import { pauseGame, type InputHub } from '../../input/hub'
import { STICK_R } from '../../input/touch'
import { sound } from '../../audio/sound'
import { abilityIcon, icon, shiftIcon } from './icons'
import { accentOf, el, injectTheme } from './theme'
import { title } from './glyphs'

/** Buttons round the right thumb. x: from the right edge, y: from the bottom edge, d: size, CSS pixels at scale 1. k: ability slot. */
export const LAYOUT = [
  { id: 'light', b: BTN.LIGHT, x: 96, y: 90, d: 92, k: -1, ic: 'fist' },
  { id: 'jump', b: BTN.JUMP, x: 42, y: 172, d: 62, k: -1, ic: 'jump' },
  { id: 'shift', b: BTN.SHIFT, x: 184, y: 46, d: 64, k: -1, ic: 'dash' },
  { id: 'heavy', b: BTN.HEAVY, x: 180, y: 124, d: 66, k: -1, ic: 'smash' },
  { id: 'e', b: BTN.SKILL1, x: 120, y: 190, d: 58, k: 0, ic: '' },
  { id: 'f', b: BTN.SKILL2, x: 196, y: 200, d: 58, k: 1, ic: '' },
  { id: 'guard', b: BTN.GUARD, x: 256, y: 42, d: 54, k: -1, ic: 'ward' },
  { id: 'crouch', b: BTN.CROUCH, x: 28, y: 30, d: 42, k: -1, ic: 'slide' },
  { id: 'a1', b: BTN.ART1, x: 246, y: 106, d: 46, k: 4, ic: '' },
  { id: 'a2', b: BTN.ART2, x: 262, y: 162, d: 46, k: 5, ic: '' },
  { id: 'd1', b: BTN.WARD1, x: 312, y: 80, d: 46, k: 6, ic: '' },
  { id: 'd2', b: BTN.WARD2, x: 318, y: 136, d: 46, k: 7, ic: '' },
  { id: 'ult', b: BTN.ULT, x: 46, y: 250, d: 64, k: 2, ic: '' },
  { id: 'special', b: BTN.SPECIAL, x: 124, y: 262, d: 68, k: 3, ic: '' },
  { id: 'power', b: BTN.POWER, x: 204, y: 276, d: 68, k: -1, ic: 'transform' },
] as const

const DEFENCE = new Set(['guard', 'd1', 'd2'])
const LINE = 'fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"'
const OWN: Record<string, string> = {
  jump: `<svg viewBox="0 0 48 48"><path ${LINE} d="M11 25L24 12l13 13M11 38l13-13 13 13"/></svg>`,
  slide: `<svg viewBox="0 0 48 48"><path ${LINE} d="M11 12l13 13 13-13M11 25l13 13 13-13"/></svg>`,
  pause: `<svg viewBox="0 0 48 48"><path ${LINE} d="M17 13v22M31 13v22"/></svg>`,
  full: `<svg viewBox="0 0 48 48"><path ${LINE} d="M11 19v-8h8M29 11h8v8M37 29v8h-8M19 37h-8v-8"/></svg>`,
}

const CSS = `
#bk-touch{position:fixed;inset:0;z-index:4;display:none;touch-action:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
body.bk-touch:not(.bk-menu) #bk-touch{display:block}
html:has(body.bk-touch){touch-action:none;-webkit-text-size-adjust:none;text-size-adjust:none}
body.bk-touch,body.bk-touch *{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
body.bk-touch #trainpanel .body{touch-action:pan-y}
#bk-safe{position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
.bkt{position:absolute;border-radius:50%;color:var(--ac-l);--hi:#fff;opacity:.9;transition:transform .07s ease-out,opacity .15s;contain:layout style;will-change:transform}
.bkt .bg{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 50% 28%,rgba(84,64,116,.82),rgba(20,13,29,.78) 74%);box-shadow:0 3px 9px rgba(0,0,0,.42),inset 0 0 0 1px rgba(0,0,0,.6)}
.bkt.df .bg{background:radial-gradient(circle at 50% 28%,rgba(66,96,128,.82),rgba(15,21,32,.8) 74%)}
.bkt.df{color:#cfe8ff}
.bkt#bkt-light .bg{background:radial-gradient(circle at 50% 28%,var(--ac),var(--ac-d) 78%)}
.bkt#bkt-light,.bkt#bkt-heavy{color:#fff3d6;--hi:#ffd879}
.bkt#bkt-light .rg .rim{stroke:#ffe3a3;stroke-width:2.6}
.bkt .ic{position:absolute;inset:21%}
.bkt .ic svg{width:100%;height:100%;filter:drop-shadow(0 2px 1px rgba(0,0,0,.65))}
.bkt .rg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.bkt .rim{fill:none;stroke:rgba(233,184,92,.75);stroke-width:2.4}
.bkt.df .rim{stroke:rgba(176,212,245,.75)}
.bkt .run{fill:none;stroke:var(--ac-l);stroke-width:5.5;stroke-linecap:round;stroke-dasharray:289;stroke-dashoffset:289;transform:rotate(-90deg);transform-origin:50% 50%}
.bkt.df .run{stroke:#a9dcff}
.bkt b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:calc(var(--d)*.3);font-weight:800;color:#fff;text-shadow:0 1px 3px #000,0 0 5px #000;white-space:pre-line;text-align:center;line-height:1}
.bkt em{position:absolute;right:0;top:-2px;min-width:18px;height:18px;border-radius:9px;background:var(--red);box-shadow:0 0 0 1.5px #ffe3a3;color:#fff;font:800 12px/18px inherit;font-style:normal;text-align:center}
.bkt em:empty,.bkt b:empty{display:none}
.bkt.cool .ic,.bkt.lock .ic{opacity:.34}
.bkt.cool .rim,.bkt.lock .rim{stroke:rgba(140,122,164,.45)}
.bkt.lock{opacity:.62}
.bkt.lock b{font-size:calc(var(--d)*.19);letter-spacing:.04em}
.bkt.in{transform:scale(.89);opacity:1}
.bkt.in .bg{filter:brightness(1.6)}
.bkt.in .rim{stroke:#fff;stroke-width:4}
.bkt.back .bg{animation:bkt-back .4s ease-out}
@keyframes bkt-back{0%{transform:scale(1.35);filter:brightness(3)}100%{transform:none;filter:none}}
.bkt.glow .bg{background:radial-gradient(circle at 50% 28%,var(--ac-l),var(--ac) 45%,var(--ac-d) 96%);animation:bkt-glow .8s ease-in-out infinite alternate}
.bkt.glow{opacity:1;color:#fff8e2;--hi:#2a1426}
.bkt.glow .rim{stroke:#fff3c4;stroke-width:4}
@keyframes bkt-glow{from{box-shadow:0 0 6px var(--ac)}to{box-shadow:0 0 24px 4px var(--ac-l)}}
.bkt#bkt-power{color:#3a1a06;--hi:#fff;display:none}
.bkt#bkt-power.on{display:block;animation:bkt-pop .35s cubic-bezier(.2,1.7,.4,1)}
.bkt#bkt-power .bg{background:radial-gradient(circle at 50% 28%,#fff6c8,#ffc23a 55%,#d9822b);animation:bkt-pow .6s ease-in-out infinite alternate}
@keyframes bkt-pop{from{transform:scale(0)}to{transform:none}}
@keyframes bkt-pow{from{box-shadow:0 0 6px #ffb02e}to{box-shadow:0 0 26px 5px #ffd35a}}
.bkt#bkt-power:after{content:'AWAKEN';position:absolute;left:50%;bottom:100%;transform:translate(-50%,-2px);font-size:12px;font-weight:900;letter-spacing:.12em;color:#ffe27a;text-shadow:0 1px 3px #000,0 0 6px #000}
#bkt-stick{position:absolute;left:0;top:0;pointer-events:none;opacity:.42;transition:opacity .15s}
#bkt-stick.on{opacity:1}
#bkt-stick i{position:absolute;border-radius:50%;left:0;top:0}
#bkt-stick .o{background:radial-gradient(circle,rgba(20,13,29,.12) 55%,rgba(20,13,29,.42));box-shadow:0 0 0 2px rgba(255,227,163,.55),inset 0 0 0 1px rgba(0,0,0,.4)}
#bkt-stick .n{background:radial-gradient(circle at 50% 30%,#fff3d0,#d9a24a 80%);box-shadow:0 3px 8px rgba(0,0,0,.5),inset 0 0 0 2px rgba(90,50,20,.5)}
#bkt-stick:not(.on) .n{background:radial-gradient(circle at 50% 30%,rgba(255,243,208,.6),rgba(217,162,74,.45) 80%)}
.bkt-top{position:absolute;width:42px;height:42px;padding:9px;border:0;border-radius:50%;color:#ffe3a3;background:rgba(20,13,29,.66);box-shadow:0 0 0 1.5px rgba(233,184,92,.6)}
.bkt-top:before{content:'';position:absolute;inset:-5px}
.bkt-top svg{width:100%;height:100%}
#bk-menu-full{position:fixed;z-index:21;right:calc(8px + env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));display:none}
body.bk-touch.bk-menu.bk-canfull #bk-menu-full{display:block}
/* the HUD on a phone: the hero plate goes up, the key wheels go away */
body.bk-touch #abilityrow{display:none!important}
body.bk-touch #combathud{left:calc(4px + env(safe-area-inset-left,0px));top:-6px;bottom:auto;transform-origin:left top;transform:scale(max(.72,var(--ui)))}
body.bk-touch .bk-def{bottom:auto;top:104px}
body.bk-touch #scoreboard{top:92px;left:calc(12px + env(safe-area-inset-left,0px))}
body.bk-touch #bk-feed{top:58px!important;right:calc(12px + env(safe-area-inset-right,0px))}
body.bk-touch .bk-callout{right:auto;left:50%;bottom:13%;transform:translateX(-50%) scale(var(--ui));transform-origin:center bottom}
body.bk-touch #trainpanel.closed{right:calc(108px + env(safe-area-inset-right,0px))}
@media (orientation:portrait){body.bk-touch #bk-match{top:74px}body.bk-touch #bk-feed{top:122px!important}body.bk-touch #scoreboard{top:122px}}
#bk-turn{position:fixed;inset:0;z-index:40;display:none;flex-direction:column;align-items:center;justify-content:center;gap:22px;text-align:center;background:radial-gradient(ellipse at 50% 40%,rgba(74,40,72,.97),rgba(18,11,26,.98));touch-action:none}
#bk-turn.on{display:flex}
#bk-turn .ph{width:74px;height:128px;border-radius:14px;box-shadow:0 0 0 3px #ffd879,inset 0 0 0 6px #17111f;background:linear-gradient(#5a3158,#b8322c);animation:bkt-turn 2.4s cubic-bezier(.6,0,.2,1) infinite}
@keyframes bkt-turn{0%,20%{transform:none}55%,85%{transform:rotate(-90deg)}100%{transform:rotate(-90deg);opacity:0}}
#bk-turn p{margin:0;font-size:15px;letter-spacing:.06em;color:#e9defa}
#bk-turn .bk-btn{font-size:15px;padding:12px 26px;letter-spacing:.1em}
`

type Btn = { root: HTMLElement; run: SVGElement; num: HTMLElement; cnt: HTMLElement; ic: HTMLElement; def: (typeof LAYOUT)[number]; cx: number; cy: number; r: number; on: boolean; cls: string; sw: number; text: string; count: string }

const FULL = 'bk3d.full'
type Doc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }
type Root = HTMLElement & { webkitRequestFullscreen?: () => void }
const canFull = (): boolean => !!(document.documentElement.requestFullscreen || (document.documentElement as Root).webkitRequestFullscreen)
const isFull = (): boolean => !!(document.fullscreenElement || (document as Doc).webkitFullscreenElement)

/** Full screen and, where the phone allows it, turned to landscape. Needs a tap. */
async function goFull(): Promise<void> {
  const r = document.documentElement as Root
  try {
    if (r.requestFullscreen) await r.requestFullscreen({ navigationUI: 'hide' })
    else r.webkitRequestFullscreen?.()
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape')
  } catch {
    /* the phone says no: the game works without it */
  }
}
function toggleFull(): void {
  const on = !isFull()
  try {
    localStorage.setItem(FULL, on ? '1' : '0')
  } catch {
    /* private mode */
  }
  if (on) void goFull()
  else if (document.exitFullscreen) void document.exitFullscreen().catch(() => {})
  else (document as Doc).webkitExitFullscreen?.()
}

export class TouchUi {
  private root: HTMLDivElement
  private btns: Btn[] = []
  private base: HTMLElement
  private stick: HTMLElement
  private knob: HTMLElement
  private safe: HTMLElement
  private turn: HTMLElement
  private tops: HTMLElement[] = []
  private hero = ''
  private sig = ''
  private stickOn: boolean | null = null
  private home = { x: 0, y: 0 }
  private upright = false

  constructor(host: HTMLElement, private readonly hub: InputHub) {
    injectTheme()
    el('style', '', CSS, document.head)
    this.safe = el('div', '', '', host)
    this.safe.id = 'bk-safe'
    this.root = el('div', 'bk', '', host)
    this.root.id = 'bk-touch'
    this.stick = el('div', '', '<i class="o"></i><i class="n"></i>', this.root)
    this.stick.id = 'bkt-stick'
    this.base = this.stick.querySelector('.o')!
    this.knob = this.stick.querySelector('.n')!
    for (const d of LAYOUT) {
      const root = el('div', `bkt${DEFENCE.has(d.id) ? ' df' : ''}`, `<div class="bg"></div><div class="ic">${OWN[d.ic] ?? (d.ic ? icon(d.ic, 40) : '')}</div><svg class="rg" viewBox="0 0 100 100"><circle class="rim" cx="50" cy="50" r="48"/><circle class="run" cx="50" cy="50" r="46"/></svg><b></b><em></em>`, this.root)
      root.id = 'bkt-' + d.id
      this.btns.push({ root, run: root.querySelector('.run')!, num: root.querySelector('b')!, cnt: root.querySelector('em')!, ic: root.querySelector('.ic')!, def: d, cx: 0, cy: 0, r: 0, on: true, cls: '', sw: -1, text: '', count: '' })
    }
    const top = (ic: string, label: string, parent: HTMLElement, on: () => void): HTMLButtonElement => {
      const b = el('button', 'bkt-top', OWN[ic]!, parent)
      b.type = 'button'
      b.setAttribute('aria-label', label)
      b.addEventListener('pointerdown', e => e.stopPropagation())
      b.onclick = () => {
        sound.uiClick()
        on()
      }
      return b
    }
    this.tops.push(top('pause', 'Pause', this.root, () => pauseGame()))
    if (canFull()) {
      document.body.classList.add('bk-canfull')
      this.tops.push(top('full', 'Full screen', this.root, toggleFull))
      top('full', 'Full screen', host, toggleFull).id = 'bk-menu-full'
    }

    this.turn = el('div', 'bk', `<div class="ph"></div>${title('TURN YOUR PHONE', 26)}<p>The game is made for the wide side.</p>`, host)
    this.turn.id = 'bk-turn'
    if (canFull()) {
      const f = el('button', 'bk-btn bk-cta', 'FULL SCREEN', this.turn)
      f.onclick = () => (sound.uiClick(), void goFull())
    }
    const stay = el('button', 'bk-btn', 'PLAY LIKE THIS', this.turn)
    stay.onclick = () => {
      sound.uiClick()
      this.upright = true
      this.layout()
    }

    this.bind()
    device.onChange(() => this.layout())
    window.addEventListener('resize', () => this.layout())
    this.layout()
  }

  private bind(): void {
    const t = this.hub.touch
    const r = this.root
    r.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return
      e.preventDefault()
      try {
        r.setPointerCapture(e.pointerId)
      } catch {
        /* the finger is gone already */
      }
      const b = this.at(e.clientX, e.clientY)
      t.down(e.pointerId, e.clientX, e.clientY, b?.def.b ?? 0, e.clientX < window.innerWidth / 2)
      this.press()
    })
    r.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') return
      // the finger can report many small moves in one frame: only the last point counts
      t.move(e.pointerId, e.clientX, e.clientY)
    })
    const up = (e: PointerEvent): void => {
      t.up(e.pointerId)
      this.press()
    }
    r.addEventListener('pointerup', up)
    r.addEventListener('pointercancel', up)
    // Safari: no magnifier, no double-tap zoom, no pinch, no page scroll
    r.addEventListener('touchstart', e => e.target instanceof Element && !e.target.closest('button') && e.preventDefault(), { passive: false })
    document.addEventListener('gesturestart', e => e.preventDefault())
    document.addEventListener('dblclick', e => device.current === 'touch' && e.preventDefault())
    window.addEventListener('contextmenu', e => device.current === 'touch' && e.preventDefault())
    // a new page leaves full screen: go back with the first tap, if the player had it on
    window.addEventListener('click', () => {
      if (device.current !== 'touch' || isFull() || !document.getElementById('bk-intro')?.isConnected || document.body.classList.contains('bk-menu')) return
      try {
        if (sessionStorage.getItem(FULL) || localStorage.getItem(FULL) !== '1') return
        sessionStorage.setItem(FULL, '1')
      } catch {
        return
      }
      void goFull()
    }, true)
    window.addEventListener('pagehide', () => {
      try {
        sessionStorage.removeItem(FULL)
      } catch {
        /* private mode */
      }
    })
  }

  /** The button under a finger. Round targets with a little extra, the nearest wins. */
  private at(x: number, y: number): Btn | null {
    let best: Btn | null = null
    let d = 1
    for (const b of this.btns) {
      if (!b.on) continue
      const k = Math.hypot(x - b.cx, y - b.cy) / Math.max(24, b.r + 7)
      if (k < d) {
        d = k
        best = b
      }
    }
    return best
  }

  private press(): void {
    const held = this.hub.touch.held
    for (const b of this.btns) b.root.classList.toggle('in', (held & b.def.b) !== 0)
  }

  layout(): void {
    const W = window.innerWidth
    const H = window.innerHeight
    const tall = H > W
    const hint = tall && isTouchDevice() && !this.upright && W < 700
    if (hint && !this.turn.classList.contains('on') && !document.body.classList.contains('bk-menu')) pauseGame(true)
    this.turn.classList.toggle('on', hint)
    if (device.current !== 'touch') return
    const cs = getComputedStyle(this.safe)
    const px = (v: string): number => parseFloat(v) || 0
    const safe = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) }
    const s = tall ? Math.min(1, Math.max(0.74, W / 520)) : Math.min(1.4, Math.max(0.84, Math.min(H / 390, W / 780)))
    this.hub.touch.scale = s
    for (const b of this.btns) {
      const d = b.def.d * s
      b.r = d / 2
      b.cx = W - safe.r - (b.def.x + 6) * s
      b.cy = H - Math.max(safe.b * 0.6, 0) - (b.def.y + 4) * s
      const st = b.root.style
      st.left = `${(b.cx - b.r).toFixed(1)}px`
      st.top = `${(b.cy - b.r).toFixed(1)}px`
      st.width = st.height = `${d.toFixed(1)}px`
      st.setProperty('--d', `${d.toFixed(1)}px`)
    }
    const r = STICK_R * s
    this.base.style.width = this.base.style.height = `${r * 2}px`
    this.base.style.margin = `${-r}px`
    const n = r * 0.46
    this.knob.style.width = this.knob.style.height = `${n * 2}px`
    this.knob.style.margin = `${-n}px`
    this.home = { x: safe.l + (tall ? 72 : 118) * s, y: H - safe.b * 0.6 - (tall ? 96 : 104) * s }
    this.stickOn = null
    this.tops.forEach((t, i) => {
      t.style.right = `${safe.r + 10 + i * 50}px`
      t.style.top = `${safe.t + 8}px`
    })
  }

  /** Once per frame. */
  update(f: Fighter): void {
    if (device.current !== 'touch' || document.body.classList.contains('bk-menu')) return
    const s = this.hub.touch.stick
    if (s || this.stickOn !== false) {
      const p = s ?? { ox: this.home.x, oy: this.home.y, x: this.home.x, y: this.home.y }
      this.base.style.transform = `translate(${p.ox.toFixed(1)}px,${p.oy.toFixed(1)}px)`
      this.knob.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
      if (this.stickOn !== !!s) this.stick.classList.toggle('on', !!s)
      this.stickOn = !!s
    }
    const sig = `${f.hero}|${[0, 1, 2, 3, 4, 5, 6, 7].map(k => abilityOf(f, k)?.name ?? '').join()}`
    if (sig !== this.sig) {
      this.sig = sig
      this.build(f)
    }
    for (const b of this.btns) {
      const d = b.def
      if (d.id === 'power') {
        const full = f.power >= POWER.max && f.act !== ACT.DEAD
        if (full !== b.on) {
          b.on = full
          b.root.classList.toggle('on', full)
        }
        continue
      }
      if (!b.on) continue
      if (d.k >= 0) {
        const ab = abilityOf(f, d.k)
        if (!ab) continue
        const left = f.cd[d.k] ?? 0
        const locked = (ab.minForm ?? 0) > formLevel(f)
        const many = (ab.charges ?? 1) > 1
        const total = many && f.ch[d.k]! > 0 ? 12 : Math.max(1, ab.cd * 60)
        const secs = left / 60
        const ready = !locked && left <= 0 && f.ch[d.k]! > 0 && f.mana >= manaCost(d.k)
        const big = d.k === 2 || d.k === 3
        this.show(b, locked ? 'lock' : ready ? (big ? 'glow' : '') : 'cool', locked || ready ? 0 : 1 - Math.max(left / total, f.mana < manaCost(d.k) ? 1 - f.mana / manaCost(d.k) : 0), locked ? `FORM\n${ab.minForm}` : secs > 0.05 ? (secs >= 3 ? String(Math.ceil(secs)) : secs.toFixed(1)) : '', many ? String(f.ch[d.k]) : '')
      } else if (d.id === 'shift') this.show(b, f.stam < staminaOf(f).start ? 'cool' : '', f.stam > 99.5 ? 0 : f.stam / 100, '', '')
      else if (d.id === 'guard') {
        const g = f.guardHp / CB.guard.max
        this.show(b, f.guardHp > 5 ? '' : 'cool', g > 0.99 ? 0 : g, '', '')
      } else if (d.id === 'heavy') this.show(b, '', f.act === ACT.CHARGE ? Math.min(1, f.actT / 60) : 0, '', '')
    }
  }

  private show(b: Btn, cls: string, ring: number, text: string, count: string): void {
    const sw = Math.round(Math.min(1, Math.max(0, ring)) * 60)
    if (sw !== b.sw) {
      b.sw = sw
      b.run.style.strokeDashoffset = String(289 * (1 - sw / 60))
      b.run.style.opacity = sw ? '1' : '0'
    }
    if (text !== b.text) b.num.textContent = b.text = text
    if (count !== b.count) b.cnt.textContent = b.count = count
    if (cls === b.cls) return
    const back = b.cls === 'cool'
    if (b.cls) b.root.classList.remove(b.cls)
    if (cls) b.root.classList.add(cls)
    b.root.classList.toggle('back', back && b.def.k >= 0)
    b.cls = cls
  }

  private build(f: Fighter): void {
    if (f.hero !== this.hero) {
      this.hero = f.hero
      const a = accentOf(f.hero)
      this.root.style.setProperty('--ac', a.main)
      this.root.style.setProperty('--ac-l', a.light)
      this.root.style.setProperty('--ac-d', a.dark)
    }
    for (const b of this.btns) {
      const d = b.def
      if (d.id === 'power') {
        b.on = b.root.classList.contains('on')
        continue
      }
      if (d.id === 'shift') b.ic.innerHTML = icon(shiftIcon(f.hero), 40)
      if (d.k < 0) continue
      const ab = abilityOf(f, d.k)
      b.on = !!ab
      b.root.style.display = ab ? '' : 'none'
      if (ab) b.ic.innerHTML = icon(abilityIcon(ab), 40)
    }
  }
}
