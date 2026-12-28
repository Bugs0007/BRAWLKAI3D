// What lies over the picture of a replay: film bars, titles, black between two places. One painter for the screen and for the file,
// so the film that is saved looks like the one that was watched.
import { HERO_DEFS } from '../../data/heroes'
import { accentOf } from '../ui/theme'
import { ACT } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { CRITICAL, GameMaster, onScreen } from '../master'
import { lineOf } from '../entrance'
import type { Stage } from '../finale/stage'
import type { Cine } from './cine'

const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
/** 0..1..0: in for a seconds, out for b seconds before the end */
const show = (t: number, from: number, to: number, a = 0.35, b = 0.45): number => sat((t - from) / a) * sat((to - t) / b)
const FONT = '"Barlow Condensed","Oswald","Arial Narrow",Impact,system-ui,sans-serif'

export class Overlay {
  /** the game master of this film, and the fight itself for the health bars */
  readonly master = new GameMaster()
  world: World | null = null
  /** the scene of a super takes the whole picture */
  stage: Stage | null = null
  private readonly shown: number[] = []
  private won = -1

  constructor(private readonly cine: Cine, private readonly mark = true) {}

  paint(g: CanvasRenderingContext2D, w: number, h: number): void {
    const c = this.cine, t = c.film - c.opened, bar = Math.round(h * 0.085), u = h / 1080
    const word = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, a: number, space = 0.04): void => {
      if (a <= 0) return
      g.save()
      g.globalAlpha = a
      g.font = `italic 900 ${Math.round(size * u)}px ${FONT}`
      ;(g as unknown as { letterSpacing: string }).letterSpacing = `${Math.round(size * space * u)}px`
      g.textAlign = align
      g.textBaseline = 'middle'
      g.shadowColor = 'rgba(0,0,0,.75)'
      g.shadowBlur = 18 * u
      g.lineJoin = 'round'
      g.lineWidth = size * 0.1 * u
      g.strokeStyle = 'rgba(14,8,20,.92)'
      g.strokeText(s, x, y)
      g.shadowBlur = 0
      g.fillStyle = color
      g.fillText(s, x, y)
      g.restore()
    }
    if (c.fade > 0) {
      g.fillStyle = `rgba(0,0,0,${c.fade.toFixed(3)})`
      g.fillRect(0, 0, w, h)
    }
    if (this.stage?.paints) {
      this.stage.paint(g, w, h)
      if (this.stage.on) return
    }
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, bar)
    g.fillRect(0, h - bar, w, bar)
    if (c.card) {
      const q = c.card, s = show(q.t, 0.05, q.len, 0.3, 0.25), run = (1 - sat(q.t / 0.35)) ** 3, side = q.right ? 1 : -1
      const x = q.right ? w - 110 * u : 110 * u, al: CanvasTextAlign = q.right ? 'right' : 'left'
      word(HERO_DEFS[q.hero as keyof typeof HERO_DEFS]!.name, x + side * run * 220 * u, h * 0.755, 150, accentOf(q.hero).light, al, s)
      word(lineOf(q.hero), x + side * run * 320 * u, h * 0.755 + 108 * u, 40, '#fff', al, s, 0.18)
      return
    }
    const [a, b] = c.tape.heroes as [string, string]
    const name = (id: string): string => HERO_DEFS[id]!.name
    // the opening card: the names run in from both sides
    const k = c.opened > 0 ? 0 : show(t, 0.45, 3.3), run = 1 - (1 - sat((t - 0.45) / 0.5)) ** 3, y = h * 0.73
    word(name(a), w / 2 - 74 * u - (1 - run) * 260 * u, y, 104, accentOf(a).light, 'right', k)
    word(name(b), w / 2 + 74 * u + (1 - run) * 260 * u, y, 104, accentOf(b).light, 'left', k)
    word('VS', w / 2, y + 4 * u, 54, '#fff', 'center', k)
    this.health(g, w, h, bar, u, sat((t - (c.opened > 0 ? 0.3 : 3.2)) / 0.6) * (c.cut?.kind === 'winner' ? 0 : 1), word)
    const l = this.master.now
    if (l && onScreen(l) && c.cut?.kind !== 'winner') {
      const s = show(this.master.t, 0, l.hold, 0.14, 0.3), y0 = h * 0.235, big = 1 + 0.35 * (1 - sat(this.master.t / 0.16))
      const shade = g.createLinearGradient(w * 0.2, 0, w * 0.8, 0)
      for (const [at, k] of [[0, 0], [0.25, 0.66], [0.75, 0.66], [1, 0]] as const) shade.addColorStop(at, `rgba(12,8,18,${(k * s).toFixed(3)})`)
      g.fillStyle = shade
      g.fillRect(w * 0.2, y0 - 50 * u, w * 0.6, (l.sub ? 134 : 100) * u)
      word(l.text, w / 2, y0, (l.text.length > 22 ? 58 : 72) * big, l.color, 'center', s)
      if (l.sub) word(l.sub, w / 2, y0 + 56 * u, 27, '#fff', 'center', s, 0.2)
    }
    const cut = c.cut
    if (cut?.kind === 'winner') {
      if (this.won < 0) this.won = t
      const q = t - this.won, s = sat((q - 0.5) / 0.35)
      word(`${name(c.tape.heroes[cut.who]!)} WINS`, w / 2, h * 0.76 + (1 - s) * 26 * u, 112, accentOf(c.tape.heroes[cut.who]!).light, 'center', s * (1 - c.fade))
    }
    if (this.mark) {
      g.save()
      g.globalAlpha = 0.5
      g.font = `italic 800 ${Math.round(26 * u)}px ${FONT}`
      g.textAlign = 'right'
      g.textBaseline = 'middle'
      g.fillStyle = '#e9b85c'
      g.fillText('BRAWLKAI 3D', w - 34 * u, h - bar / 2)
      g.restore()
    }
  }

  /** Who fights, how much health is left, and the score. Red and beating when it is critical. */
  private health(g: CanvasRenderingContext2D, w: number, h: number, bar: number, u: number, a: number, word: (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, a: number, space?: number) => void): void {
    const W = this.world
    if (!W || a <= 0) return
    for (const i of [0, 1]) {
      const f = W.fighters[i]
      if (!f) continue
      const k = Math.max(0, f.act === ACT.DEAD ? 0 : f.hp / f.maxHp), L = 430 * u, H = 15 * u, y = bar + 58 * u, r = i === 1
      const x = r ? w - 40 * u - L : 40 * u
      const lag = (this.shown[i] = Math.max(k, (this.shown[i] ?? 1) - 0.006))
      const low = k > 0 && k < CRITICAL, beat = low ? 0.5 + 0.5 * Math.sin(this.cine.film * 11) : 0
      word(HERO_DEFS[f.hero]!.name, r ? x + L : x, y - 24 * u, 36, k <= 0 ? '#8d8696' : accentOf(f.hero).light, r ? 'right' : 'left', a)
      word(k <= 0 ? 'DOWN' : low ? 'CRITICAL' : `${f.kills}`, r ? x : x + L, y - 24 * u, k <= 0 || low ? 24 : 34, k <= 0 || low ? '#ff6a55' : '#fff', r ? 'left' : 'right', a * (low ? 0.6 + 0.4 * beat : 1))
      g.save()
      g.globalAlpha = a
      g.fillStyle = 'rgba(12,8,18,.8)'
      g.fillRect(x - 3 * u, y - 3 * u, L + 6 * u, H + 6 * u)
      const fill = (v: number, c: string): void => {
        g.fillStyle = c
        g.fillRect(r ? x + L * (1 - v) : x, y, L * v, H)
      }
      fill(lag, 'rgba(255,255,255,.55)')
      fill(k, low ? `rgb(255,${Math.round(60 + 70 * beat)},${Math.round(50 + 40 * beat)})` : accentOf(f.hero).main)
      g.restore()
    }
    void h
  }
}
