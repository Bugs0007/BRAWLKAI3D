// ?lab=move panel: live sliders for every movement number of the current
// hero, hero select, speed and state readout, ghost arcs, slow motion.
// A dev tool: it edits world.profiles and the fighter between ticks, never
// during a step. Every control works with the mouse.
import { HERO_IDS, HEROES, heroTuning, type HeroId } from '../sim/movement/tuning'
import type { World } from '../sim/world'

export type LabState = { ghosts: boolean; slowmo: boolean; resetPos: boolean }

const CSS = `
#lab{position:fixed;right:0;top:0;bottom:0;width:300px;overflow:auto;background:rgba(16,19,24,.92);color:#d7dde6;
font:12px system-ui,sans-serif;padding:10px 12px;box-sizing:border-box;z-index:5}
#lab h3{margin:10px 0 4px;font-size:12px;letter-spacing:.06em;color:#8fa3bf}
#lab details{margin:4px 0;border-top:1px solid #2a313b;padding-top:4px}
#lab summary{cursor:pointer;color:#c4cfdd;font-weight:600}
#lab .row{display:grid;grid-template-columns:1fr 70px 42px;gap:4px;align-items:center;margin:2px 0}
#lab .row label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#lab input[type=range]{width:70px}
#lab .v{text-align:right;font-variant-numeric:tabular-nums}
#lab button{background:#2a3340;color:#e6edf3;border:1px solid #3b4656;border-radius:4px;padding:4px 8px;margin:2px;cursor:pointer;font:12px system-ui}
#lab button.on{background:#2f81f7;border-color:#2f81f7}
#lab .ro{font:12px ui-monospace,monospace;white-space:pre;line-height:1.45;background:#0d1015;padding:6px;border-radius:4px}
#lab .help{color:#8b949e;line-height:1.5}
`

function step(v: number): number {
  const a = Math.abs(v)
  return a >= 20 ? 0.5 : a >= 5 ? 0.1 : a >= 1 ? 0.05 : 0.01
}

export class MoveLab {
  readonly state: LabState = { ghosts: true, slowmo: false, resetPos: false }
  private root: HTMLDivElement
  private readout: HTMLDivElement
  private tuning: HTMLDivElement
  private heroButtons = new Map<HeroId, HTMLButtonElement>()

  constructor(private readonly world: World) {
    const style = document.createElement('style')
    style.textContent = CSS
    document.head.appendChild(style)
    this.root = document.createElement('div')
    this.root.id = 'lab'
    this.root.innerHTML = `<h3>MOVE LAB</h3><div class="help">Click the game to play. Esc frees the mouse for this panel.<br>
WASD move · Space jump (twice = double jump, near a wall = wall kick) · Shift move · Q air dash · C slide / ground pound / drop · wheel zoom<br>Windows: pressing Shift 5 times opens Sticky Keys and steals focus. Turn it off in Settings &gt; Accessibility &gt; Keyboard.</div>`
    const heroes = document.createElement('div')
    for (const h of HERO_IDS) {
      const b = document.createElement('button')
      b.textContent = `${HEROES[h]!.name} (${HEROES[h]!.element})`
      b.onclick = () => this.setHero(h)
      this.heroButtons.set(h, b)
      heroes.appendChild(b)
    }
    this.root.appendChild(heroes)
    const tools = document.createElement('div')
    tools.appendChild(this.toggle('Ghost arcs', 'ghosts'))
    tools.appendChild(this.toggle('Slow motion x0.25', 'slowmo'))
    tools.appendChild(this.button('Reset position', () => (this.state.resetPos = true)))
    tools.appendChild(this.button('Reset numbers', () => this.resetNumbers()))
    tools.appendChild(this.button('Copy numbers (JSON)', () => this.copy()))
    this.root.appendChild(tools)
    this.readout = document.createElement('div')
    this.readout.className = 'ro'
    this.root.appendChild(this.readout)
    this.tuning = document.createElement('div')
    this.root.appendChild(this.tuning)
    document.body.appendChild(this.root)
    this.setHero(world.fighters[0]!.hero)
  }

  private button(text: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = fn
    return b
  }

  private toggle(text: string, key: 'ghosts' | 'slowmo'): HTMLButtonElement {
    const b = this.button(text, () => {
      this.state[key] = !this.state[key]
      b.classList.toggle('on', this.state[key])
    })
    b.classList.toggle('on', this.state[key])
    return b
  }

  private setHero(h: HeroId): void {
    const f = this.world.fighters[0]!
    f.hero = h
    f.element = HEROES[h]!.element
    for (const [id, b] of this.heroButtons) b.classList.toggle('on', id === h)
    this.buildTuning()
  }

  private resetNumbers(): void {
    const h = this.world.fighters[0]!.hero
    this.world.profiles[h] = heroTuning(h)
    this.buildTuning()
  }

  private copy(): void {
    const h = this.world.fighters[0]!.hero
    void navigator.clipboard?.writeText(JSON.stringify(this.world.profiles[h], null, 2))
  }

  private buildTuning(): void {
    const h = this.world.fighters[0]!.hero
    this.tuning.innerHTML = `<h3>${HEROES[h]!.name} NUMBERS</h3>`
    this.addGroup(this.tuning, this.world.profiles[h]! as unknown as Record<string, unknown>, '', true)
  }

  private addGroup(parent: HTMLElement, obj: Record<string, unknown>, title: string, open: boolean): void {
    const box = title ? document.createElement('details') : parent
    if (title && box instanceof HTMLDetailsElement) {
      box.open = open
      const s = document.createElement('summary')
      s.textContent = title
      box.appendChild(s)
      parent.appendChild(box)
    }
    for (const key of Object.keys(obj)) {
      const v = obj[key]
      if (typeof v === 'string') continue
      if (v && typeof v === 'object') {
        this.addGroup(box, v as Record<string, unknown>, title ? `${title} / ${key}` : key, key === 'base')
        continue
      }
      const row = document.createElement('div')
      row.className = 'row'
      const label = document.createElement('label')
      label.textContent = key
      label.title = key
      row.appendChild(label)
      if (typeof v === 'boolean') {
        const c = document.createElement('input')
        c.type = 'checkbox'
        c.checked = v
        c.onchange = () => (obj[key] = c.checked)
        row.appendChild(c)
        row.appendChild(document.createElement('span'))
      } else if (typeof v === 'number') {
        const r = document.createElement('input')
        r.type = 'range'
        const st = step(v)
        r.step = String(st)
        r.min = String(v < 0 ? v * 3 : 0)
        r.max = String(Math.max(v * 3, st * 20, 1))
        r.value = String(v)
        const out = document.createElement('span')
        out.className = 'v'
        out.textContent = String(v)
        r.oninput = () => {
          obj[key] = Number(r.value)
          out.textContent = r.value
        }
        row.appendChild(r)
        row.appendChild(out)
      }
      box.appendChild(row)
    }
  }

  updateReadout(fps: number): void {
    const f = this.world.fighters[0]!
    const hs = Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z)
    this.readout.textContent =
      `speed    ${hs.toFixed(2)} m/s\n` +
      `vert     ${f.vel.y.toFixed(2)} m/s\n` +
      `height   ${f.pos.y.toFixed(2)} m\n` +
      `state    ${f.state}${f.grounded ? ' (grounded)' : ''}\n` +
      `jumps    ${f.airJumps}  dashes ${f.airDashes}\n` +
      `shift cd ${(f.shiftCd / 60).toFixed(2)} s\n` +
      `pos      ${f.pos.x.toFixed(1)}, ${f.pos.z.toFixed(1)}\n` +
      `fps      ${fps.toFixed(0)}`
  }
}
