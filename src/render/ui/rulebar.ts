// The mode in one look, at the top of the screen: the clock, who still stands, the storm, the hill, the wave. BATTLE ROYALE and KING OF
// THE HILL also have a small map. Used by the play HUD and by WATCH.
import { teamLook } from '../../data/teams'
import { ACT, type Fighter } from '../../sim/fighter'
import { inRing, ROYALE, worldSize, WAVES } from '../../sim/rules'
import { ticks } from '../../sim/combat/tuning'
import type { World } from '../../sim/world'
import { portrait } from './portraits'
import { el } from './theme'

export const RULE_NAME = { ko: 'KNOCK-OUTS', death: 'DEATHMATCH', royale: 'BATTLE ROYALE', hill: 'KING OF THE HILL', waves: 'SURVIVAL' } as const
export const RULE_NOTE = {
  ko: 'The first side with enough knock-outs wins', death: 'Three minutes. The most knock-outs win', royale: 'One life. The storm closes in. The last one wins',
  hill: 'Stand alone in the ring of light: 45 seconds win', waves: 'You against wave after wave',
} as const

const CSS = `
#bk-rule{position:fixed;left:50%;top:10px;z-index:4;pointer-events:none;color:#fff;font:800 15px/1 system-ui,sans-serif;text-shadow:0 1px 3px #000;transform:translateX(-50%) scale(var(--ui,1));transform-origin:center top;display:flex;flex-direction:column;align-items:center;gap:6px}
body.bk-menu #bk-rule,body.bk-menu #bk-map{display:none}
#bk-rule .b{display:flex;align-items:center;gap:16px;padding:8px 24px 9px;background:linear-gradient(180deg,rgba(26,18,38,.86),rgba(16,10,24,.8));clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%);border-bottom:2px solid #e9b85c}
#bk-rule .big{font-size:26px;font-variant-numeric:tabular-nums;letter-spacing:.02em}
#bk-rule small{font-size:11px;letter-spacing:.16em;color:#d9cbe8}
#bk-rule .s{display:flex;align-items:center;gap:6px}#bk-rule .s svg{display:block}
#bk-rule .s i{display:block;width:74px;height:7px;background:rgba(0,0,0,.6);transform:skewX(-18deg);overflow:hidden}#bk-rule .s i u{display:block;height:100%;transform-origin:left;background:var(--c)}
#bk-rule.hot .b{border-bottom-color:#ff5d4d}
#bk-rule .w{padding:6px 18px;background:rgba(120,20,60,.88);clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%);font-size:14px;letter-spacing:.08em;animation:bk-warn .5s ease-in-out infinite alternate}
@keyframes bk-warn{from{opacity:.75}to{opacity:1}}
#bk-map{position:fixed;left:14px;top:14px;width:148px;height:148px;z-index:4;pointer-events:none;transform:scale(var(--ui,1));transform-origin:left top;filter:drop-shadow(0 3px 8px rgba(0,0,0,.5))}
body.bk-touch #bk-map{top:74px;left:calc(14px + env(safe-area-inset-left,0px))}body.bk-touch.bk-hasmap #scoreboard{display:none}
body.bk-touch #bk-rule{left:57%}body.bk-touch #bk-rule .b{padding:7px 18px;gap:12px}body.bk-touch #bk-rule .s i{display:none}
@media (orientation:portrait){body.bk-touch #bk-rule{left:50%;top:78px}body.bk-touch #bk-map{top:122px}}
#bk-veil{position:fixed;inset:0;z-index:3;pointer-events:none;opacity:0;transition:opacity .35s;background:radial-gradient(75% 70% at 50% 50%,transparent 45%,rgba(120,30,190,.62));mix-blend-mode:normal}
#bk-veil.on{opacity:1}
`
const clock = (t: number): string => {
  const s = Math.max(0, Math.ceil(t / 60))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const real = (w: World): Fighter[] => w.fighters.filter(f => f.clone === 0 && f.owner < 0)

export class RuleBar {
  private readonly root: HTMLElement
  private readonly veil: HTMLElement
  private readonly map: HTMLCanvasElement | null = null
  private seen = ''
  private mapT = 0
  private readonly all: { x: number; z: number; r: number }

  /** me: fighter of the player, -1 when nobody plays */
  constructor(private readonly w: World, private readonly me: number) {
    el('style', '', CSS, document.head)
    this.root = el('div', '', '', document.body)
    this.root.id = 'bk-rule'
    this.veil = el('div', '', '', document.body)
    this.veil.id = 'bk-veil'
    this.all = worldSize(w)
    if (w.rule.kind === 'royale' || w.rule.kind === 'hill') {
      this.map = document.createElement('canvas')
      this.map.id = 'bk-map'
      this.map.width = this.map.height = 296
      document.body.appendChild(this.map)
    }
  }

  private side(team: number, v: number, text: string): string {
    const f = real(this.w).find(q => q.team === team)!
    const c = this.me >= 0 && team === this.w.fighters[this.me]!.team ? '#5fe07a' : teamLook(team).color
    return `<div class="s" style="--c:${c}">${portrait(f.hero, 30)}<i><u style="transform:scaleX(${v.toFixed(3)})"></u></i><span>${text}</span></div>`
  }

  update(hide: boolean, dt: number): void {
    const w = this.w, r = w.rule, me = this.w.fighters[this.me]
    this.root.style.display = hide ? 'none' : ''
    if (this.map) this.map.style.display = hide ? 'none' : ''
    let html = '', hot = false, warn = ''
    if (r.kind === 'death') {
      hot = r.sudden || r.left < 1800
      const best = real(w).sort((a, b) => b.kills - a.kills)[0]!
      html = `<span class="big">${r.sudden ? 'NEXT KNOCK-OUT WINS' : clock(r.left)}</span>${best.kills > 0 && !r.sudden ? `<div class="s">${portrait(best.hero, 30)}<span>${best.id === this.me ? 'YOU LEAD' : 'LEADS'} ${best.kills}</span></div>` : ''}`
    } else if (r.kind === 'royale') {
      const g = r.ring, wait = ticks(g.step === 0 ? ROYALE.first : ROYALE.wait), up = real(w).filter(f => f.act !== ACT.DEAD).length
      const moves = g.t > wait
      hot = moves
      html = `<span class="big">${up}</span><small>LEFT</small><small>${moves ? 'THE STORM MOVES' : `STORM IN ${Math.max(0, Math.ceil((wait - g.t) / 60))}`}</small>`
      if (me && me.act !== ACT.DEAD && !inRing(g, me.pos.x, me.pos.z)) {
        const d = Math.hypot(me.pos.x - g.x, me.pos.z - g.z) - g.r
        // which way: seen from where he looks
        const a = Math.atan2(-(g.x - me.pos.x), -(g.z - me.pos.z)) - me.aimYaw, q = Math.atan2(Math.sin(a), Math.cos(a))
        warn = `${q > 0.5 ? '◀ ' : ''}${Math.abs(q) <= 0.5 ? '▲ ' : ''}GET OUT OF THE STORM · ${Math.ceil(d)} M${q < -0.5 ? ' ▶' : ''}`
      }
    } else if (r.kind === 'hill') {
      hot = r.sudden || r.left < 1800
      const teams = [...new Set(real(w).map(f => f.team))].sort((a, b) => (a === me?.team ? -1 : b === me?.team ? 1 : (r.score[b] ?? 0) - (r.score[a] ?? 0))).slice(0, 4)
      html = teams.map(t => this.side(t, (r.score[t] ?? 0) / r.goal, String(Math.floor((r.score[t] ?? 0) / 60)))).join('') + `<span class="big" style="font-size:20px">${r.sudden ? 'LAST POINT' : clock(r.left)}</span>`
    } else if (r.kind === 'waves') {
      const foes = w.fighters.filter(f => f.team !== 0 && f.clone === 0 && (f.act !== ACT.DEAD || f.respawnT < 1e8)).length
      html = `<small>WAVE</small><span class="big">${Math.max(1, r.wave)}</span><small>${foes > 0 ? `${foes} ${foes === 1 ? 'ENEMY' : 'ENEMIES'} LEFT` : r.wave === 0 ? 'GET READY' : 'WELL DONE. THE NEXT WAVE COMES'}</small>`
      hot = r.wave > 0 && r.wave % WAVES.boss === 0
    }
    this.veil.classList.toggle('on', warn !== '' && !hide)
    const key = html + warn + hot
    if (key !== this.seen) {
      this.seen = key
      this.root.className = hot ? 'hot' : ''
      this.root.innerHTML = `<div class="b">${html}</div>${warn ? `<div class="w">${warn}</div>` : ''}`
    }
    this.mapT -= dt
    if (this.map && !hide && this.mapT <= 0) {
      this.mapT = 0.08
      this.paint(this.map.getContext('2d')!)
    }
  }

  private paint(c: CanvasRenderingContext2D): void {
    const w = this.w, g = w.rule.ring, S = 296, M = S / 2, me = w.fighters[this.me], royale = w.rule.kind === 'royale'
    // the hill is on the main island: the map shows only that
    const home = w.level.nav?.isles[0], R = royale || !home ? this.all.r : home.r * 1.25, k = (M - 8) / R
    const X = (x: number): number => M + (x - this.all.x) * k, Y = (z: number): number => M + (z - this.all.z) * k
    const ring = (x: number, z: number, r: number): void => {
      c.beginPath()
      c.arc(X(x), Y(z), Math.max(0.1, r * k), 0, 7)
    }
    c.clearRect(0, 0, S, S)
    c.save()
    c.beginPath()
    c.arc(M, M, M - 4, 0, 7)
    c.clip()
    c.fillStyle = 'rgba(22,15,34,.82)'
    c.fillRect(0, 0, S, S)
    c.fillStyle = '#8fae72'
    for (const q of w.level.nav?.isles ?? []) {
      ring(q.x, q.z, q.r)
      c.fill()
    }
    if (royale) {
      // the storm covers all that is outside of the ring
      c.beginPath()
      c.rect(0, 0, S, S)
      c.arc(X(g.x), Y(g.z), Math.max(0.1, g.r * k), 0, Math.PI * 2, true)
      c.fillStyle = 'rgba(128,44,205,.62)'
      c.fill()
      c.lineWidth = 4
      c.strokeStyle = '#d79bff'
      ring(g.x, g.z, g.r)
      c.stroke()
      if (g.nr < g.r - 0.5) {
        c.lineWidth = 3
        c.strokeStyle = '#fff'
        c.setLineDash([9, 7])
        ring(g.nx, g.nz, g.nr)
        c.stroke()
        c.setLineDash([])
      }
    } else {
      ring(g.x, g.z, g.r)
      c.fillStyle = 'rgba(255,205,80,.9)'
      c.fill()
    }
    for (const f of w.fighters) {
      if (f.clone > 0 || f.act === ACT.DEAD || f === me) continue
      const mate = me && f.team === me.team
      // in a battle royale nobody knows where the far ones are
      if (royale && me && !mate && Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z) > 60) continue
      c.fillStyle = mate ? '#5fe07a' : me ? '#ff5d4d' : teamLook(f.team).color
      c.beginPath()
      c.arc(X(f.pos.x), Y(f.pos.z), 7, 0, 7)
      c.fill()
    }
    if (me && me.act !== ACT.DEAD) {
      c.translate(X(me.pos.x), Y(me.pos.z))
      c.rotate(-me.aimYaw)
      c.beginPath()
      c.moveTo(0, -14)
      c.lineTo(9, 10)
      c.lineTo(0, 4)
      c.lineTo(-9, 10)
      c.closePath()
      c.fillStyle = '#fff'
      c.strokeStyle = '#1a0f28'
      c.lineWidth = 3
      c.stroke()
      c.fill()
    }
    c.restore()
    c.lineWidth = 5
    c.strokeStyle = '#e9b85c'
    c.beginPath()
    c.arc(M, M, M - 4, 0, 7)
    c.stroke()
  }
}
