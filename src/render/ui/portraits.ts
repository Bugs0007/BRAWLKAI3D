// Faceted bust portraits in code. The four original heroes get a drawn bust
// (after references/heroes). Other heroes get a medal in their own colours with
// their initial, so no face of a canon character is guessed here.
import { heroDef } from '../../data/heroes'
import { accentOf, mix } from './theme'
import { glyphPath } from './glyphs'

const poly = (c: string, p: string): string => `<polygon fill="${c}" points="${p}"/>`

const face = (skin: string, shade: string): string =>
  poly(shade, '42,66 58,66 58,80 50,86 42,80') +
  poly(skin, '31,36 69,36 69,54 63,66 50,74 37,66 31,54') +
  poly(shade, '69,36 69,54 63,66 50,74 60,60 63,44') +
  poly(skin, '31,46 27,47 28,55 33,58') +
  poly(shade, '69,46 73,47 72,55 67,58')

const eyes = (iris: string, brow: string, angry: number): string => {
  const a = angry * 5
  return (
    poly(brow, `34,${44 - a * 0.4} 47,${46 + a * 0.6} 46.5,${48.6 + a * 0.6} 34,${47 - a * 0.4}`) +
    poly(brow, `66,${44 - a * 0.4} 53,${46 + a * 0.6} 53.5,${48.6 + a * 0.6} 66,${47 - a * 0.4}`) +
    poly('#fff', '36,50 45,50.5 44,55 37,54.5') +
    poly('#fff', '64,50 55,50.5 56,55 63,54.5') +
    poly(iris, '39,50.2 44,50.5 43.4,55 39.6,54.8') +
    poly(iris, '61,50.2 56,50.5 56.6,55 60.4,54.8') +
    poly('#1d1014', '40.6,51 42.8,51.2 42.5,54.4 40.8,54.3') +
    poly('#1d1014', '59.4,51 57.2,51.2 57.5,54.4 59.2,54.3') +
    poly('#1d1014', '35.5,49 45.5,49.6 45,51 36,50.6') +
    poly('#1d1014', '64.5,49 54.5,49.6 55,51 64,50.6') +
    '<path d="M46 65.5q4 1.6 8 -.8" fill="none" stroke="#6b2a20" stroke-width="1.3" stroke-linecap="round"/>'
  )
}

const BUST: Record<string, () => string> = {
  ember: () =>
    // hair back
    poly('#7d1a1c', '24,46 12,34 24,32 18,14 32,22 36,4 46,18 58,2 62,18 78,8 74,26 90,28 78,36 86,50 74,48 70,58 30,58') +
    poly('#b3261e', '16,100 24,80 40,74 60,74 76,80 84,100') +
    poly('#e0702a', '40,74 50,96 60,74 55,74 50,86 45,74') +
    face('#e0a272', '#c07f58') +
    eyes('#e06a1d', '#6b1414', 0.9) +
    poly('#9c1f1f', '28,44 26,24 40,16 60,14 74,26 73,46 68,34 62,45 58,30 50,44 46,29 39,43 36,32') +
    poly('#d0402a', '32,26 40,16 58,2 56,18 72,14 66,26 58,24 50,36 46,24 38,32') +
    poly('#e8622a', '46,16 58,2 55,17') +
    // scarf
    poly('#4a1418', '32,70 50,79 68,70 74,80 56,88 44,88 26,80') +
    poly('#671c1f', '68,70 92,60 82,72 98,72 74,82'),
  tide: () =>
    poly('#144a52', '58,16 76,12 88,26 92,50 84,78 80,52 74,36 64,30') +
    poly('#2c7a80', '70,14 84,24 88,44 80,30') +
    poly('#1b5a62', '27,66 24,30 36,16 56,12 70,22 75,40 72,66') +
    poly('#1d2b4f', '16,100 24,80 40,73 60,73 76,80 84,100') +
    poly('#3fb8c8', '46,74 54,74 66,100 62,100') +
    poly('#dfe9f2', '41,70 50,78 59,70 60,77 50,84 40,77') +
    face('#f3cdb0', '#d9a98e') +
    eyes('#2e8c8a', '#173e44', 0.15) +
    poly('#cfeef2', '37,61 39,61 38.6,69 37.4,69') +
    poly('#1f6068', '29,44 29,24 46,15 64,17 72,30 71,46 64,30 50,26 36,32') +
    poly('#cfeff5', '40,19 50,16 45,28 34,40 30,60 27,40 30,27') +
    poly('#8fd6e0', '45,28 34,40 30,60 33,42') +
    poly('#dff6fa', '68,24 76,24 77,20 68,18') +
    '<circle cx="14" cy="42" r="2.4" fill="#bfeaff"/><circle cx="19" cy="31" r="1.5" fill="#bfeaff"/><circle cx="86" cy="86" r="2.6" fill="#bfeaff"/>',
  boulder: () =>
    poly('#3a2417', '28,52 20,36 26,32 22,20 34,22 36,10 46,16 56,8 62,17 72,13 72,24 82,26 76,34 80,46 72,54') +
    poly('#556b28', '8,100 18,76 36,70 64,70 82,76 92,100') +
    poly('#3f501e', '36,70 50,92 64,70 58,70 50,82 42,70') +
    poly('#c98658', '40,66 60,66 62,78 50,88 38,78') +
    poly('#c6f25a', '50,86 55,92 50,98 45,92') +
    face('#c98658', '#a86a40') +
    eyes('#5a3418', '#2a1a10', 0.55) +
    poly('#6f8f2e', '29,34 71,34 71,43 29,43') +
    poly('#55701f', '29,40 71,40 71,43 29,43') +
    poly('#6f8f2e', '70,36 88,30 80,39 94,46 70,43') +
    poly('#4b2f1d', '29,35 28,22 40,14 52,18 62,12 72,22 71,35 62,28 56,35 48,26 42,34 36,28') +
    poly('#6a442b', '40,14 46,16 56,8 55,18 48,24') +
    // rock pauldron
    poly('#8a7d74', '2,82 12,68 30,68 36,82 22,92 8,92') +
    poly('#a99c92', '12,68 30,68 24,78 10,78') +
    poly('#6c6058', '22,92 36,82 24,78') ,
  gale: () =>
    poly('#b9b2d4', '24,54 14,44 24,40 14,24 30,26 30,8 42,18 52,4 60,18 74,10 72,26 88,26 78,38 88,50 74,52 72,60 28,60') +
    poly('#eceae4', '14,100 22,78 34,68 42,76 58,76 66,68 78,78 86,100') +
    poly('#4f86c6', '34,68 46,82 50,100 40,100 30,74') +
    poly('#4f86c6', '66,68 54,82 50,100 60,100 70,74') +
    poly('#26355f', '42,76 58,76 54,82 50,100 46,82') +
    face('#f2c9a8', '#d8a686') +
    eyes('#3d6fbe', '#6f6a8c', 0.5) +
    '<path d="M62 60q5-2 5 2t-4 3q-2-1 0-3M66 59l3-2" fill="none" stroke="#38bdf0" stroke-width="1.6" stroke-linecap="round"/>' +
    poly('#d9d4ea', '27,46 24,26 38,14 60,12 75,24 74,46 68,32 64,44 58,28 52,42 47,28 40,45 38,30 31,40') +
    poly('#f4f2fc', '32,24 38,14 52,4 50,18 66,14 60,24 52,22 45,34 42,22 34,30'),
}

/**
 * The frame around the big portrait for a form level: 1 a burning ring, 2 armour plates, 3 wings, 4 a crown with rays.
 * Drawn on the same 100 grid as the portrait, with room around it (viewBox -20 .. 120).
 */
export function formFrame(level: number, size: number, main: string, light: string): string {
  if (level <= 0) return ''
  const ink = '#17121f'
  const at = (deg: number, r: number): string => {
    const a = ((deg - 90) * Math.PI) / 180
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`
  }
  const shape = (fill: string, pts: string[], extra = ''): string => `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round" ${extra}/>`
  let back = '', front = ''
  // rays behind the head, they turn slowly
  if (level >= 4) back += `<g class="rays">${Array.from({ length: 12 }, (_, k) => shape(k % 2 ? main : light, [at(k * 30 - 5, 48), at(k * 30, k % 2 ? 62 : 69), at(k * 30 + 5, 48)])).join('')}</g>`
  // wings: three blades to each side
  if (level >= 3) for (const s of [1, -1]) for (let k = 0; k < 3; k++) back += shape(k === 1 ? light : main, [at(s * (62 + k * 22), 45), at(s * (48 + k * 24), 68 - k * 5), at(s * (76 + k * 22), 47)])
  // the ring
  front += `<circle cx="50" cy="50" r="48" fill="none" stroke="${ink}" stroke-width="7.5"/><circle cx="50" cy="50" r="48" fill="none" stroke="${main}" stroke-width="4.6"/><circle class="run" cx="50" cy="50" r="48" fill="none" stroke="${light}" stroke-width="2.4" stroke-dasharray="${level >= 2 ? '34 16.3' : '62 38.5'}"/>`
  // plates at the corners
  if (level >= 2) for (const d of [135, 180, 225]) front += shape(main, [at(d - 11, 44), at(d - 7, 54), at(d, d === 180 ? 60 : 56), at(d + 7, 54), at(d + 11, 44)]) + shape(light, [at(d - 4, 48), at(d, 54), at(d + 4, 48)])
  // a crown on top
  if (level >= 4) front += shape(light, ['32,6', '30,-14', '40,-4', '50,-19', '60,-4', '70,-14', '68,6', '50,1']) + shape(main, ['47,-3', '50,-9', '53,-3', '50,1'])
  else if (level >= 2) front += shape(light, [at(-13, 45), at(-8, 54), at(0, level >= 3 ? 65 : 59), at(8, 54), at(13, 45)]) + shape(main, [at(-4, 49), at(0, 56), at(4, 49)])
  return `<svg class="bk-frame" viewBox="-20 -20 140 140" width="${size * 1.4}" height="${size * 1.4}" aria-hidden="true"><g>${back}</g><g class="face"></g>${front}</svg>`
}

/** Round portrait, `size` px. ring = team or accent colour. */
export function portrait(hero: string, size: number, ring?: string): string {
  const a = accentOf(hero)
  const d = heroDef(hero)
  const id = `p-${hero}`
  const bust = BUST[hero]
  let body: string
  if (bust) body = bust()
  else {
    const g = glyphPath(d.name.slice(0, 1), 3.2)
    const s = 3.3
    body =
      poly(mix(d.look.top2, 0xffffff, 0.15), '58,0 80,0 34,100 12,100') +
      poly(mix(d.look.top, 0xffffff, 0.1), '84,0 92,0 46,100 38,100') +
      poly(mix(d.look.top, 0x140f1e, 0.15), '0,100 20,62 50,54 80,62 100,100') +
      poly(mix(d.look.top2, 0x140f1e, 0.2), '38,60 50,100 62,60 50,56') +
      `<g transform="translate(${50 - (g.w * s) / 2} 22) scale(${s}) skewX(-6)"><path d="${g.d}" fill="none" stroke="#17121f" stroke-width="1.8" stroke-linejoin="round"/><path d="${g.d}" fill="url(#bk-pale)"/></g>`
  }
  return (
    `<svg class="bk-portrait" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">` +
    `<defs><radialGradient id="${id}" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="${a.light}"/><stop offset=".45" stop-color="${a.main}"/><stop offset="1" stop-color="${a.dark}"/></radialGradient>` +
    `<clipPath id="${id}c"><circle cx="50" cy="50" r="45"/></clipPath></defs>` +
    `<circle cx="50" cy="50" r="47" fill="url(#${id})"/><g clip-path="url(#${id}c)">${body}</g>` +
    `<circle cx="50" cy="50" r="46" fill="none" stroke="#17121f" stroke-width="6"/>` +
    `<circle cx="50" cy="50" r="46" fill="none" stroke="${ring ?? '#e9b85c'}" stroke-width="3" stroke-dasharray="120 6 80 10 60 13"/></svg>`
  )
}
