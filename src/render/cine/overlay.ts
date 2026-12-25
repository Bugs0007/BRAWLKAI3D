// What lies over the picture of a replay: film bars, titles, black between two places. One painter for the screen and for the file,
// so the film that is saved looks like the one that was watched.
import { HERO_DEFS } from '../../data/heroes'
import { accentOf } from '../ui/theme'
import type { Cine } from './cine'

const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
/** 0..1..0: in for a seconds, out for b seconds before the end */
const show = (t: number, from: number, to: number, a = 0.35, b = 0.45): number => sat((t - from) / a) * sat((to - t) / b)
const FONT = '"Barlow Condensed","Oswald","Arial Narrow",Impact,system-ui,sans-serif'

export class Overlay {
  private names: { text: string; at: number; color: string } | null = null
  private won = -1

  constructor(private readonly cine: Cine, private readonly mark = true) {}

  /** A name on the lower left: a form that wakes up. */
  say(text: string, hero: string): void {
    this.names = { text, at: this.cine.film, color: accentOf(hero).light }
  }

  paint(g: CanvasRenderingContext2D, w: number, h: number): void {
    const c = this.cine, t = c.film, bar = Math.round(h * 0.085), u = h / 1080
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
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, bar)
    g.fillRect(0, h - bar, w, bar)
    const [a, b] = c.tape.heroes as [string, string]
    const name = (id: string): string => HERO_DEFS[id]!.name
    // the opening card: the names run in from both sides
    const k = show(t, 0.45, 3.3), run = 1 - (1 - sat((t - 0.45) / 0.5)) ** 3, y = h * 0.73
    word(name(a), w / 2 - 74 * u - (1 - run) * 260 * u, y, 104, accentOf(a).light, 'right', k)
    word(name(b), w / 2 + 74 * u + (1 - run) * 260 * u, y, 104, accentOf(b).light, 'left', k)
    word('VS', w / 2, y + 4 * u, 54, '#fff', 'center', k)
    if (this.names) {
      const q = t - this.names.at, s = show(q, 0, 2.1, 0.2, 0.5)
      word(this.names.text, 70 * u + (1 - sat(q / 0.25)) * -60 * u, h - bar - 78 * u, 62, this.names.color, 'left', s)
      if (q > 2.3) this.names = null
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
}
