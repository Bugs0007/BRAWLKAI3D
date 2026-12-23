// BRAWLKAI brush lettering: our own display capitals, drawn as SVG polygons
// with a slanted flat-brush nib. No font files, the same look on every machine.
// Each glyph is a list of strokes on a grid 14 units high: "x,y x,y; x,y x,y".

const G: Record<string, [number, string]> = {
  A: [10, '0,14 4.6,0 5.4,0 10,14;2.2,9.4 8,9.4'],
  B: [9, '.6,14 .6,0;0,.4 6,.4 8.2,2 8.2,4.8 6,6.6 .8,6.8;.8,6.8 6.8,6.8 9,8.6 9,11.8 6.8,13.6 0,13.6'],
  C: [9, '9,2.4 6.8,.4 3,.4 .6,3 .6,11 3,13.6 6.8,13.6 9,11.4'],
  D: [9.5, '.6,0 .6,14;0,.4 5.6,.4 9,3.6 9,10.4 5.6,13.6 0,13.6'],
  E: [8, '8,.4 .6,.4 .6,13.6 8.4,13.6;.8,6.8 6.6,6.8'],
  F: [8, '8.4,.4 .6,.4 .6,14;.8,6.8 6.8,6.8'],
  G: [10, '9.4,2.6 7,.4 3,.4 .6,3 .6,11 3,13.6 7.4,13.6 9.4,11.6 9.4,7.6 5.4,7.6'],
  H: [9, '.6,0 .6,14;8.4,0 8.4,14;.8,6.8 8.2,6.8'],
  I: [3, '1.5,0 1.5,14'],
  J: [7.5, '6.8,0 6.8,10.8 4.6,13.6 2.4,13.6 .2,11'],
  K: [9, '.6,0 .6,14;8.6,0 .9,8;3.6,5.8 9,14'],
  L: [7.5, '.6,0 .6,13.6 7.8,13.6'],
  M: [12, '.4,14 1.2,0 6,9 10.8,0 11.6,14'],
  N: [10, '.6,14 .6,0 9.4,14 9.4,0'],
  O: [10, '3,.4 7,.4 9.4,3 9.4,11 7,13.6 3,13.6 .6,11 .6,3 3.4,.2'],
  P: [8.5, '.6,14 .6,0;0,.4 6.2,.4 8.4,2.4 8.4,5.8 6.2,7.8 .8,7.8'],
  Q: [10, '3,.4 7,.4 9.4,3 9.4,11 7,13.6 3,13.6 .6,11 .6,3 3.4,.2;5.8,9.6 10.4,14.6'],
  R: [9, '.6,14 .6,0;0,.4 6.2,.4 8.4,2.4 8.4,5.2 6.2,7.2 .8,7.2;4.4,7.2 9.2,14'],
  S: [8.6, '8,2 6,.4 2.8,.4 .8,2.4 .8,5 2.6,6.6 6.2,7.4 8,9.2 8,11.8 6,13.6 2.6,13.6 .4,11.8'],
  T: [8.6, '0,.5 8.8,.5;4.4,.6 4.4,14'],
  U: [9.4, '.6,0 .6,11 3,13.6 6.4,13.6 8.8,11 8.8,0'],
  V: [10, '0,0 5,14 10,0'],
  W: [13, '0,0 3.2,14 6.5,3.6 9.8,14 13,0'],
  X: [9, '.4,0 8.8,14;8.6,0 .2,14'],
  Y: [9.4, '0,0 4.7,6.8 9.4,0;4.7,6.8 4.7,14'],
  Z: [8.6, '.4,.4 8.2,.4 .4,13.6 8.8,13.6'],
  '0': [9, '3,.4 6,.4 8.4,3 8.4,11 6,13.6 3,13.6 .6,11 .6,3 3.2,.2'],
  '1': [6, '.8,3 4,.4 4,14'],
  '2': [8.6, '.8,2.8 2.8,.4 6,.4 8,2.4 8,5.2 .8,13.6 8.8,13.6'],
  '3': [8.6, '.8,1.6 3,.4 6,.4 8,2.2 8,4.8 5.6,6.8 2.8,6.8;5.6,6.8 8.2,8.8 8.2,11.6 6,13.6 3,13.6 .6,12'],
  '4': [9, '6.6,14 6.6,0 .4,9.8 9,9.8'],
  '5': [8.6, '7.8,.4 1.4,.4 .9,6.4 6,6.2 8.2,8.4 8.2,11.4 6,13.6 3,13.6 .6,12'],
  '6': [8.8, '7.6,1 4.8,.4 2,2.8 .7,6.6 .7,11 3,13.6 5.8,13.6 8.2,11.4 8.2,8.8 6,6.8 1,7.4'],
  '7': [8.4, '.4,.4 8.2,.4 3.4,14'],
  '8': [9, '4.5,6.6 2,5 2,2.2 3.6,.4 5.4,.4 7,2.2 7,5 4.5,6.6 1,8.8 1,11.6 3.2,13.6 5.8,13.6 8,11.6 8,8.8 4.5,6.6'],
  '9': [8.8, '7.8,6.6 2.8,7.2 .7,5.2 .7,2.6 3,.4 5.8,.4 8.1,3 8.1,7.4 6.8,11.2 4,13.6 1.4,13'],
  '!': [3, '1.5,0 1.5,9;1.5,12.4 1.5,14'],
  '.': [2.6, '1.3,12.4 1.3,14'],
  ':': [2.6, '1.3,3.6 1.3,5.2;1.3,10.4 1.3,12'],
  '-': [6, '.6,7.4 5.4,7.4'],
  '?': [8, '.8,2.6 2.8,.4 5.6,.4 7.4,2.4 7.4,5 4,7.8 4,9.6;4,12.4 4,14'],
  "'": [2.4, '1.6,0 .8,3.4'],
  '/': [7, '6.6,0 .4,14'],
  '+': [8, '4,3.6 4,11;.4,7.3 7.6,7.3'],
}

type P = [number, number]
const NIB = -0.62 // nib angle in radians

/** Polygon for one brush stroke: flat slanted nib, tapered tail, slightly dry ends. */
function stroke(pts: P[], w: number, seed: number): string {
  const nx = Math.cos(NIB)
  const ny = Math.sin(NIB)
  let out = ''
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    const px = -dy / l
    const py = dx / l
    // thick across the nib, thinner along it (never a hairline)
    const k = 0.66 + 0.34 * Math.abs(px * nx + py * ny)
    const h = (w * k) / 2
    const last = i === pts.length - 2
    const first = i === 0
    const h2 = last ? h * 0.72 : h
    const ex = (dx / l) * h * 0.55
    const ey = (dy / l) * h * 0.55
    const j = (((seed + i * 7) % 5) - 2) * 0.06
    const q: P[] = [
      [a[0] - ex * (first ? 1.15 : 1) + px * h, a[1] - ey * (first ? 1.15 : 1) + py * h],
      [b[0] + ex * (last ? 0.3 : 1) + px * h2, b[1] + ey * (last ? 0.3 : 1) + py * h2],
      [b[0] + ex * (last ? 1.5 + j : 1) - px * h2 * 0.5, b[1] + ey * (last ? 1.5 + j : 1) - py * h2 * 0.5],
      [b[0] + ex * (last ? 0.4 : 1) - px * h2, b[1] + ey * (last ? 0.4 : 1) - py * h2],
      [a[0] - ex * (first ? 0.3 : 1) - px * h, a[1] - ey * (first ? 0.3 : 1) - py * h],
    ]
    // one winding for every piece, so overlaps stay solid with the nonzero rule
    let area = 0
    for (let n = 0; n < q.length; n++) area += q[n]![0] * q[(n + 1) % q.length]![1] - q[(n + 1) % q.length]![0] * q[n]![1]
    if (area < 0) q.reverse()
    out += 'M' + q.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z'
  }
  return out
}

/** Path data and width (grid units) of a line of text. */
export function glyphPath(text: string, weight = 2.5, gap = 2.1): { d: string; w: number } {
  let x = 0
  let d = ''
  let n = 0
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') {
      x += 5
      continue
    }
    const g = G[ch]
    if (!g) continue
    for (const s of g[1].split(';')) {
      const pts = s
        .trim()
        .split(' ')
        .map(p => {
          const [a, b] = p.split(',')
          return [x + Number(a), Number(b)] as P
        })
      d += stroke(pts, weight, n++)
    }
    x += g[0] + gap
  }
  return { d, w: Math.max(1, x - gap) }
}

export type TitleOpts = { fill?: string; outline?: string; weight?: number; slant?: number; shadow?: boolean; cls?: string }

/** A line of brush text as an inline SVG, `h` CSS pixels high. The text is also in aria-label. */
export function title(text: string, h: number, o: TitleOpts = {}): string {
  const weight = o.weight ?? 2.6
  const { d, w } = glyphPath(text, weight)
  const slant = o.slant ?? 0.14
  const pad = weight + 1
  const vw = w + pad * 2 + 14 * slant
  const vh = 14 + pad * 2
  const tf = `translate(${pad + 14 * slant} ${pad}) skewX(${(-Math.atan(slant) * 180) / Math.PI})`
  const k = h / 14
  return (
    `<svg class="bk-title ${o.cls ?? ''}" role="img" aria-label="${text}" width="${(vw * k).toFixed(0)}" height="${(vh * k).toFixed(0)}" style="margin:${(-pad * k).toFixed(1)}px 0" viewBox="0 0 ${vw.toFixed(2)} ${vh.toFixed(2)}">` +
    `<g transform="${tf}">` +
    (o.shadow === false ? '' : `<path d="${d}" transform="translate(.5 1.1)" fill="rgba(8,5,14,.55)" stroke="rgba(8,5,14,.55)" stroke-width="1.1"/>`) +
    `<path d="${d}" fill="none" stroke="${o.outline ?? '#1a1222'}" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="${o.fill ?? 'url(#bk-gold)'}"/></g></svg>`
  )
}

/** The game logo: the wordmark on a red brush slash with a small seal. */
export function logo(height: number): string {
  const { d, w } = glyphPath('BRAWLKAI', 3.1, 1.7)
  const vw = w + 24
  const slash = `M1 15.6 L9 11.2 L${w * 0.45} 8.4 L${w + 7} 1.6 L${w + 3.5} 5.4 L${w + 11} 5 L${w * 0.72} 14.6 L${w * 0.3} 18.4 L14 18 L6 20.6 L8 17.4 Z`
  return (
    `<svg class="bk-logo" role="img" aria-label="BRAWLKAI" viewBox="-6 -7 ${vw} 29" height="${height}" width="${(height * vw) / 29}">` +
    `<path d="${slash}" fill="#b8322c"/><path d="M${w * 0.2} 19.6 L${w * 0.66} 15.4 L${w * 0.6} 16.8 Z" fill="#b8322c"/>` +
    `<g transform="translate(2.4 0) skewX(-9)"><path d="${d}" transform="translate(.6 1.3)" fill="#160d1c" stroke="#160d1c" stroke-width="2.2" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="#2a1426" stroke-width="1.9" stroke-linejoin="round"/><path d="${d}" fill="url(#bk-gold)"/></g>` +
    `<g transform="translate(${w + 6.5} 8) rotate(6)"><path d="M0 0 L8.6 .5 L8.2 8.8 L.4 8.4 Z" fill="#b8322c" stroke="#ffe3a3" stroke-width=".5"/>` +
    `<g transform="translate(1.6 2.1) scale(.34)"><path d="${glyphPath('3D', 2.9, 1.8).d}" fill="#fff3d6"/></g></g></svg>`
  )
}
