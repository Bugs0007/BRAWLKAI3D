// Before a fight every fighter shows himself: a close, low camera, a pose of his own with his element, his name. The sim waits.
// Used by matches (after the first click), by the watch mode and at the beginning of a replay, so it is in the video file too.
import * as THREE from 'three/webgpu'
import { heroDef } from '../data/heroes'
import { teamLook } from '../data/teams'
import { sound } from '../audio/sound'
import { ANNOUNCER, take } from '../audio/voice'
import type { World } from '../sim/world'
import type { FighterViews } from './fighters'
import { BEAT } from './char/enter'
import { title } from './ui/glyphs'
import { accentOf, el, injectTheme } from './ui/theme'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
const LINES: Record<string, string> = {
  ember: 'FISTS OF FIRE', tide: 'CALM WATER, COLD ICE', gale: 'NOBODY CATCHES THE WIND', boulder: 'THE MOUNTAIN STANDS',
  volt: 'BLINK AND YOU MISS IT', umbra: 'THE LIGHT GOES OUT',
}
export const lineOf = (hero: string): string => LINES[hero] ?? ''
const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

/** Who comes on, in which order: the enemies first, the player last. Not more than three. */
export function castList(w: World): number[] {
  const all = w.fighters.filter(f => f.clone === 0)
  if (all.length < 2) return []
  // watch mode: the first fighter of every team
  if (all.every(f => f.bot > 0)) return all.filter((f, i) => all.findIndex(q => q.team === f.team) === i).slice(0, 4).map(f => f.id)
  const me = all.find(f => f.bot === 0)!
  return [...all.filter(f => f.team !== me.team).slice(0, all.length > 2 ? 2 : 1).map(f => f.id), me.id]
}

export class Entrance {
  active = false
  /** the fighter on the screen, seconds since he is there */
  who = -1
  t = 0
  /** feet of the fighter on the screen, for light and grass */
  readonly at = new THREE.Vector3()
  private list: number[] = []
  private i = 0
  private len = 2.5
  private side = 1
  private beat = false
  private room = 1
  private done: () => void = () => {}
  private readonly card: HTMLDivElement | null
  private readonly eye = new THREE.Vector3()
  private readonly look = new THREE.Vector3()
  private readonly ray = new THREE.Vector3()

  /** dom: false = somebody else writes the names (the film paints them into the picture) */
  constructor(private readonly w: World, private readonly views: FighterViews, dom: boolean) {
    this.card = null
    if (!dom) return
    injectTheme()
    el('style', '', `body.bk-enter .bk-hud,body.bk-enter #bk-watch,body.bk-enter #bk-intro,body.bk-enter #hud{opacity:0!important}
#bk-enter{position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden}
#bk-enter::before,#bk-enter::after{content:'';position:absolute;left:0;right:0;height:9vh;background:#000}#bk-enter::before{top:0}#bk-enter::after{bottom:0}
#bk-enter .c{position:absolute;bottom:15vh;left:6vw;transform-origin:left bottom}#bk-enter.r .c{left:auto;right:6vw;text-align:right;transform-origin:right bottom}
#bk-enter .c b{display:block;font:800 italic clamp(13px,2.1vh,24px) var(--bk-font,system-ui);letter-spacing:.26em;color:#fff;text-shadow:0 2px 10px #000,0 0 3px #000;margin-top:4px}
#bk-enter .s{position:absolute;right:26px;bottom:2.9vh;z-index:1;font:700 13px system-ui;letter-spacing:.12em;color:#cfc8dd}`, document.head)
    const card = el('div', 'bk', '', document.body)
    card.id = 'bk-enter'
    card.hidden = true
    this.card = card
  }

  /** seconds of the fighter who is on the screen: the game master calls his name to the end */
  get seconds(): number {
    return this.len
  }

  start(done: () => void = () => {}): void {
    this.list = castList(this.w)
    if (this.list.length === 0) return done()
    this.done = done
    this.active = true
    this.i = -1
    if (this.card) {
      document.body.classList.add('bk-enter')
      this.card.hidden = false
      const skip = (e: Event): void => {
        if (!e.isTrusted || !this.active || (this.i === 0 && this.t < 0.35)) return
        this.end()
      }
      const o = { capture: true }
      window.addEventListener('keydown', skip, o)
      window.addEventListener('pointerdown', skip, o)
      this.off = () => {
        window.removeEventListener('keydown', skip, o)
        window.removeEventListener('pointerdown', skip, o)
      }
    }
    this.next()
  }
  private off: () => void = () => {}

  private next(): void {
    this.i++
    if (this.i >= this.list.length) return this.end()
    this.who = this.list[this.i]!
    this.t = 0
    this.beat = false
    this.side = 0
    sound.drum(0.8)
    const f = this.w.fighters[this.who]!
    this.len = Math.max(2.5, ((ANNOUNCER && take(`intro-${f.hero}`)?.[2]) || 0) + 0.45)
    sound.say(`intro-${f.hero}`, 9 + this.i, 0.8)
    if (!this.card) return
    const crowd = this.w.fighters.every(q => q.bot > 0) && this.w.fighters.filter(q => q.clone === 0).length > 2, team = teamLook(f.team), alone = this.w.fighters.filter(q => q.team === f.team && q.clone === 0).length < 2
    const a = accentOf(f.hero)
    this.card.className = 'bk' + (this.i % 2 ? ' r' : '')
    this.card.innerHTML = `<div class="c">${title(heroDef(f.hero).name, 92, { fill: a.light })}<b${crowd ? ` style="color:${team.color}"` : ''}>${crowd && !alone ? team.name : lineOf(f.hero)}</b></div><div class="s">ANY KEY: SKIP</div>`
    const c = this.card.firstElementChild as HTMLElement, s = this.i % 2 ? 1 : -1
    c.animate([{ opacity: 0, translate: `${s * 120}px 0`, scale: 1.25 }, { opacity: 1, translate: '0 0', scale: 1, offset: 0.14 }, { opacity: 1, translate: `${-s * 14}px 0`, scale: 1.02, offset: 0.9 }, { opacity: 0, translate: `${-s * 20}px 0`, scale: 1.02 }], { duration: this.len * 1000, easing: 'ease-out', fill: 'both' })
  }

  private end(): void {
    if (!this.active) return
    this.active = false
    this.who = -1
    this.views.entrance = null
    this.off()
    document.body.classList.remove('bk-enter')
    if (this.card) this.card.hidden = true
    this.done()
  }

  /** Once per frame while active. */
  update(dt: number, cam: THREE.PerspectiveCamera, clear: Clear, floor: (x: number, z: number) => number): void {
    this.t += dt
    if (this.t >= this.len) this.next()
    if (!this.active) return
    const f = this.w.fighters[this.who]!
    this.views.entrance = { id: this.who, t: this.t }
    this.at.set(f.pos.x, floor(f.pos.x, f.pos.z), f.pos.z)
    if (Math.abs(this.at.y - f.pos.y) > 1.5) this.at.y = f.pos.y // a bridge or a roof
    if (!this.beat && this.t >= (BEAT[f.hero] ?? 1)) {
      this.beat = true
      this.views.flourish(this.who)
      sound.onEvents([{ kind: 'castgo', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: 0 }], this.w, cam)
    }
    const s = this.views.sizeOf(this.who), k = this.t / this.len
    const from = (side: number, q: number, out: THREE.Vector3): THREE.Vector3 => {
      const a = f.facing + Math.PI + side * (0.62 - 0.4 * ease(q)), d = (3.5 - 0.95 * ease(q)) * s
      return out.set(this.at.x + Math.sin(a) * d, this.at.y + (0.5 + 0.55 * ease(q)) * s, this.at.z + Math.cos(a) * d)
    }
    this.look.set(this.at.x, this.at.y + 1.12 * s, this.at.z)
    const free = (side: number): number => {
      const l = this.ray.copy(from(side, 0, this.eye)).sub(this.look).length()
      return Math.min(1, clear(this.look, this.ray.divideScalar(l), l + 0.3) / (l + 0.3))
    }
    if (this.side === 0) {
      // he stands on the other half of the picture than his name
      this.side = this.i % 2 ? -1 : 1
      if (free(this.side) < free(-this.side) - 0.1) this.side = -this.side
      this.room = Math.max(0.55, free(this.side))
    }
    from(this.side, k, this.eye).sub(this.look).multiplyScalar(this.room).add(this.look)
    const g = floor(this.eye.x, this.eye.z) + 0.25
    if (this.eye.y < g) this.eye.y = g
    cam.position.copy(this.eye)
    cam.up.set(0, 1, 0)
    cam.lookAt(this.look)
    // the name is on the left (first) or on the right (second): move the picture to the other side
    cam.translateX((this.i % 2 ? 0.62 : -0.62) * s)
    cam.rotateZ((this.i % 2 ? -1 : 1) * 0.05 * (1 - ease(k)))
    cam.fov = 44 - 6 * ease(k) - 5 * Math.exp(-(((this.t - (BEAT[f.hero] ?? 1) - 0.08) / 0.12) ** 2))
    cam.near = 0.08
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
}
