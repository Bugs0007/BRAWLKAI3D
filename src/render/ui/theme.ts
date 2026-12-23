// Look of every screen: ink panels with rough brush edges, gold lines, paper
// charms. One style sheet, injected once. All art is inline SVG.
import { heroDef } from '../../data/heroes'

export type Accent = { main: string; light: string; dark: string }

const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0')

const ELEMENT: Record<string, Accent> = {
  fire: { main: '#ff6a2b', light: '#ffc65c', dark: '#8a1f16' },
  water: { main: '#2f9bf0', light: '#a9e4ff', dark: '#10386e' },
  earth: { main: '#8fbf3f', light: '#e3d9a0', dark: '#3f4f1c' },
  air: { main: '#6fd6cf', light: '#e6fffb', dark: '#24606e' },
}

export function accentOf(hero: string): Accent {
  const d = heroDef(hero)
  if (d.shift.kind === 'element') return ELEMENT[d.shift.element]!
  const t = d.kit?.e?.tint ?? d.kit?.f?.tint
  const main = t?.main ?? d.look.top
  return { main: hex(main), light: hex(t?.accent ?? 0xffffff), dark: mix(main, 0x140f1e, 0.6) }
}

export function mix(a: number, b: number, k: number): string {
  const c = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)
  return hex((c(16) << 16) | (c(8) << 8) | c(0))
}

/** A rectangle with torn brush edges, as a CSS background image (stretches to the box). */
export function brush(fill: string, opts: { line?: string; seed?: number; rough?: number; w?: number; h?: number } = {}): string {
  const w = opts.w ?? 300
  const h = opts.h ?? 90
  const r = opts.rough ?? 3
  let s = opts.seed ?? 7
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647
  const pts: string[] = []
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number): void => {
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 16))
    for (let i = 0; i < n; i++) {
      const t = (i + (i ? rnd() * 0.7 - 0.35 : 0)) / n
      const o = rnd() * r * (rnd() > 0.88 ? 2.2 : 1)
      pts.push(`${(x0 + (x1 - x0) * t + nx * o).toFixed(1)},${(y0 + (y1 - y0) * t + ny * o).toFixed(1)}`)
    }
  }
  edge(5, 2, w - 2, 1, 0, 1)
  edge(w - 2, 1, w - 8, h - 3, -1, 0)
  edge(w - 8, h - 3, 2, h - 1, 0, -1)
  edge(2, h - 1, 7, 2, 1, 0)
  const p = pts.join(' ')
  const line = opts.line ? `<polygon points="${p}" fill="none" stroke="${opts.line}" stroke-width="1.2" vector-effect="non-scaling-stroke" transform="translate(${w * 0.025} ${h * 0.07}) scale(.95 .86)" stroke-dasharray="${w * 0.7} ${w * 0.04} ${w * 0.3} ${w * 0.1}"/>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polygon points="${p}" fill="${fill}"/>${line}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export const FONT = "'Bahnschrift','Avenir Next Condensed','Roboto Condensed','Fira Sans Condensed','Archivo Narrow','Segoe UI',system-ui,sans-serif"

let done = false
export function injectTheme(): void {
  if (done) return
  done = true
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  defs.setAttribute('width', '0')
  defs.setAttribute('height', '0')
  defs.style.position = 'absolute'
  defs.setAttribute('aria-hidden', 'true')
  defs.innerHTML =
    '<defs><linearGradient id="bk-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8"/><stop offset=".45" stop-color="#ffd879"/><stop offset=".55" stop-color="#f2b447"/><stop offset="1" stop-color="#d9822b"/></linearGradient>' +
    '<linearGradient id="bk-pale" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3d3b4"/></linearGradient></defs>'
  document.body.appendChild(defs)
  const style = document.createElement('style')
  style.id = 'bk-theme'
  style.textContent = `
:root{--ink:#17121f;--gold:#e9b85c;--gold-l:#ffe3a3;--paper:#f6e9cb;--red:#c23b2e;--ui:1;
--panel:${brush('rgba(23,17,32,.9)', { line: 'rgba(233,184,92,.55)', seed: 11 })};
--panel-tall:${brush('rgba(23,17,32,.9)', { line: 'rgba(233,184,92,.55)', seed: 41, w: 340, h: 480 })};
--panel-soft:${brush('rgba(23,17,32,.72)', { seed: 29 })};
--tile:${brush('rgba(30,23,42,.93)', { line: 'rgba(233,184,92,.35)', seed: 5, w: 150, h: 70, rough: 2.4 })};
--tile-on:${brush('#f4e3bd', { line: '#8c5a22', seed: 5, w: 150, h: 70, rough: 2.4 })};
--cta:${brush('#c23b2e', { line: '#ffe3a3', seed: 17, w: 220, h: 60, rough: 3 })};
--charm:${brush('#f6e9cb', { seed: 3, w: 40, h: 22, rough: 1.5 })};}
.bk{font-family:${FONT};font-stretch:condensed;color:#fff7e6;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;user-select:none;letter-spacing:.02em}
.bk *{box-sizing:border-box}
.bk svg{display:block;flex:none}
.bk-btn{font:inherit;color:inherit;background:var(--tile) 0 0/100% 100% no-repeat;border:0;padding:7px 14px;cursor:pointer;font-weight:700;transition:transform .12s,filter .12s,color .12s}
.bk-btn:hover{transform:translateY(-2px);filter:brightness(1.25)}
.bk-btn:focus-visible,.bk input:focus-visible{outline:2px solid var(--gold-l);outline-offset:2px}
.bk-btn.on{background-image:var(--tile-on);color:#2a1a12}
.bk-btn.on:hover{filter:brightness(1.05)}
.bk-cta{background-image:var(--cta);color:#fff3d6;padding:10px 30px;display:flex;align-items:center;justify-content:center;gap:10px}
.bk-h{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;letter-spacing:.22em;color:var(--gold-l);text-transform:uppercase;text-shadow:0 1px 3px #000}
.bk-h:after{content:'';height:2px;flex:1;background:linear-gradient(90deg,var(--gold),transparent)}
.bk input[type=range]{-webkit-appearance:none;appearance:none;background:transparent;height:20px;width:130px;cursor:pointer;margin:0}
.bk input[type=range]::-webkit-slider-runnable-track{height:6px;background:linear-gradient(90deg,#8c5a22,#ffd879);border:1px solid #17121f;transform:skewX(-20deg)}
.bk input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:18px;margin-top:-7px;background:#f6e9cb;border:2px solid #17121f;transform:skewX(-14deg)}
.bk input[type=range]::-moz-range-track{height:6px;background:#8c5a22}
.bk input[type=range]::-moz-range-thumb{width:8px;height:16px;border-radius:0;background:#f6e9cb;border:2px solid #17121f}
.bk kbd{font:700 11px/1 ${FONT};display:inline-block;min-width:20px;text-align:center;color:#2a1a12;background:var(--charm) 0 0/100% 100% no-repeat;padding:4px 6px 3px}
@keyframes bk-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.bk,.bk *{animation:none!important;transition:none!important}}
`
  document.head.appendChild(style)
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '', parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html) e.innerHTML = html
  parent?.appendChild(e)
  return e
}
