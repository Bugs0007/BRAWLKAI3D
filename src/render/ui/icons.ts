// Original icons, 48x48 grid, one colour plus a light accent (currentColor / var(--hi)).
import { heroDef } from '../../data/heroes'
import type { Ability, Pattern } from '../../data/heroes/types'

const F = 'fill="currentColor"'
const HI = 'fill="var(--hi,#fff)"'
const S = 'fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"'
const SH = 'fill="none" stroke="var(--hi,#fff)" stroke-width="2.4" stroke-linecap="round"'

export const ICON: Record<string, string> = {
  fire: `<path ${F} d="M25 3c2 9 14 14 13 27-1 9-7 15-15 15S9 39 9 30c0-7 4-10 6-15 1 4 2 6 5 7-1-8 1-14 5-19z"/><path ${HI} d="M24 23c1 6 8 8 7 15-1 4-4 6-7 6s-8-2-7-8c1-4 3-5 4-8 1 2 1 3 3 3-1-3-1-5 0-8z"/>`,
  water: `<path ${F} d="M4 31c4-17 17-26 30-22 8 3 11 12 7 17-4 4-10 3-11-2 0-3 2-5 5-4-2-5-11-4-14 3-3 8 4 15 11 14 5 0 9-2 12-6-3 10-11 15-21 15-9 0-16-5-19-15z"/><path ${SH} d="M11 27c2-7 8-12 14-13"/><circle ${HI} cx="39" cy="11" r="3"/>`,
  earth: `<path ${F} d="M18 6l14 3 10 13-3 16-14 6-17-6-3-16z"/><path ${HI} d="M18 6l14 3-8 11-13 2z" opacity=".75"/><path fill="none" stroke="#241a14" stroke-width="2.4" d="M24 20l-2 12 8 6M22 32l-13 3"/>`,
  air: `<path ${S} d="M5 17h22c9 0 9-12 1-11-3 0-5 2-5 4M5 27h32c10 0 9 14 0 13-3 0-5-2-5-4"/><path ${SH} d="M9 37h13M15 8h3"/>`,
  firebird: `<path ${F} d="M24 14c3-6 8-10 21-11-3 4-5 6-9 7 3 0 5 1 8 0-3 6-7 8-12 9 2 2 4 2 7 2-4 5-9 6-13 5 1 6-2 11-8 19 1-6 0-9-2-11-1 2-3 3-6 3 2-3 2-5 1-7-5 1-8-1-10-5 3 0 5 0 7-2C3 22 2 16 2 9c8 3 14 5 18 9z"/><circle ${HI} cx="23" cy="21" r="3.4"/>`,
  comet: `<path ${F} d="M31 15c8 0 12 6 12 12s-5 13-13 13-13-6-12-13L4 30l12-9-9-3 17-3L13 4z"/><circle ${HI} cx="30" cy="28" r="6"/><path ${SH} d="M22 45h18M30 41v-1"/>`,
  cloak: `<path ${F} d="M24 2c3 6 9 8 11 13l8-3c-1 6-2 10 0 15 2 8-3 17-10 19l2-9c-4 3-7 2-11-4-4 6-7 7-11 4l2 9C8 44 3 35 5 27c2-5 1-9 0-15l8 3c2-5 8-7 11-13z"/><circle ${HI} cx="24" cy="18" r="5"/><path ${HI} d="M17 31q7-10 14 0l-7 4z"/>`,
  phoenix: `<path ${F} d="M24 5l5 8-3 3v6c5-10 12-13 20-13-1 6-4 8-7 10l6 1c-3 6-7 7-11 8l4 4c-5 3-9 2-12 0l3 12-5-5v8l-5-9-2 7-1-13c-3 2-7 3-12 0l4-4c-4-1-8-2-11-8l6-1c-3-2-6-4-7-10 8 0 15 3 20 13v-6l-3-3z"/><circle ${HI} cx="24" cy="11" r="2.6"/>`,
  lances: `<path ${F} d="M46 2L31 11l4 1L8 39l3 3 27-27 1 4zM34 2l-9 6h3L5 31l3 3 23-23v3zM46 16l-6 10v-4L17 45l3 2 23-23h3z"/><path ${HI} d="M46 2l-9 5 4 4z"/>`,
  wave: `<path ${F} d="M2 43C3 22 15 7 29 7c10 0 17 7 16 15-2-5-6-7-10-6-6 2-7 10-2 13 3 2 7 1 9-1-1 9 1 12 4 15z"/><path ${SH} d="M9 38c2-13 9-22 18-24M17 40c1-7 4-11 8-14"/><circle ${HI} cx="43" cy="10" r="2.6"/>`,
  shell: `<circle cx="24" cy="24" r="20" fill="currentColor" opacity=".4"/><circle ${S} cx="24" cy="24" r="20"/><path ${SH} d="M11 21q2-9 11-11M37 29q-3 8-10 9"/><path ${F} d="M24 14c4 7 8 11 8 16a8 8 0 0 1-16 0c0-5 4-9 8-16z"/>`,
  icemirror: `<path ${F} d="M24 2l17 11v22L24 46 7 35V13z" opacity=".5"/><path ${S} d="M24 2l17 11v22L24 46 7 35V13z"/><path ${HI} d="M14 16l11-7-11 24zM29 14l6 4-17 22-3-2z" opacity=".85"/>`,
  rock: `<path ${F} d="M22 9l14-2 9 11-4 15-13 8-14-6-2-15z"/><path ${HI} d="M22 9l14-2-8 11-12 2z" opacity=".75"/><path fill="none" stroke="#241a14" stroke-width="2.4" d="M28 18l-1 12 9 7"/><path ${SH} d="M2 32h7M4 40h12M3 22h5"/>`,
  fault: `<path ${F} d="M2 44l7-12 5 12zM12 44l9-22 8 22zM26 44l12-38 9 38z"/><path ${HI} d="M38 6l-4 38h-4zM21 22l-2 22h-3z" opacity=".7"/><path ${SH} d="M1 47h46"/>`,
  stoneskin: `<path ${F} d="M24 3l19 7-2 21-17 15L7 31 5 10z"/><path fill="none" stroke="#241a14" stroke-width="2.6" d="M5 20l14 3 6-9 16 4M19 23l3 12-10 1M22 35l12-4 7 1M25 14l-2-10"/><path ${HI} d="M24 5L9 11l1 8 9 2 5-8z" opacity=".5"/>`,
  rune: `<ellipse ${S} cx="24" cy="35" rx="21" ry="10"/><path ${F} d="M24 3l10 14-10 22-10-22z"/><path fill="none" stroke="#241a14" stroke-width="3" d="M24 11l-5 7 5 9 5-9z"/><path ${SH} d="M7 24l4 5M41 24l-4 5"/>`,
  blades: `<path ${F} d="M7 5c18 1 28 9 29 26C28 17 19 11 7 12zM3 20c14 1 23 8 24 23-6-12-13-17-24-17zM20 1c16 0 27 9 26 25C41 13 33 7 20 7z"/><path ${SH} d="M9 37l7 7"/>`,
  drill: `<path ${F} d="M46 2L32 37l-6-12-12-6z"/><path ${S} d="M27 33c-6 5-12 4-14 0M20 29c-9 5-15 2-15-4M17 43c-6 2-11 0-13-3"/><path ${HI} d="M46 2L28 23l-6-2z"/>`,
  windmirror: `<path ${F} d="M24 3l18 7c0 18-6 29-18 35C12 39 6 28 6 10z" opacity=".45"/><path ${S} d="M24 3l18 7c0 18-6 29-18 35C12 39 6 28 6 10z"/><path ${SH} d="M13 19h17l-5-5M35 28H18l5 5"/>`,
  feather: `<path ${F} d="M44 3C25 5 13 16 12 31l-7 12 4 2 7-10c14 1 24-7 25-15l-8 2 10-8c2-4 2-7 1-11z"/><path ${SH} d="M13 36C20 24 28 16 37 10M4 16h9M2 24h7"/>`,
  'dragon-fire': `<path ${F} d="M46 26L33 21l5-4c-2-4-6-7-11-7l5-8c-8 1-12 4-14 9L8 5c1 6 2 9 4 11L2 17c4 3 6 4 9 4-5 6-7 13-5 24 3-7 7-9 11-8-1 4 0 7 2 9 2-6 6-9 12-9l11 3-4-6 8-1-7-3z"/><path ${HI} d="M24 19l9 1-6 4zM33 29l-3 5-2-5z"/><path ${F} d="M45 30c2 5 1 9-4 13 1-4 0-6-3-7z"/>`,
  'dragon-water': `<path ${F} d="M46 24l-11-8c-3-5-8-8-14-8L8 2c2 5 3 8 6 11-6 1-9 4-12 9l10-2c-6 8-6 16 1 25 0-7 2-10 6-11 1 4 4 7 8 7-2-5 0-9 5-10l13 1-6-4 7-4z"/><path ${HI} d="M23 17l9 2-7 4z"/><path ${SH} d="M29 33l-1 5M36 32v4M5 34q4 4 2 9"/>`,
  'dragon-earth': `<path ${F} d="M46 23l-8-9-10-3-4-9-6 11L4 6l5 13-7 7 8 3-4 11 11-3 3 10 8-10 15-1-5-6z"/><path ${HI} d="M24 19l10 2-8 5z"/><path fill="none" stroke="#241a14" stroke-width="2.4" d="M18 13l-2 14 8 7M28 32h11"/>`,
  'dragon-air': `<path ${F} d="M47 21c-7-1-9-5-14-8-6-4-13-2-17 1L2 6c4 7 7 10 10 12L2 25l12-1c-6 7-7 13-4 22 2-9 6-13 12-12-1 4 1 7 4 8-1-7 3-11 9-12l10-1-7-3z"/><path ${HI} d="M24 19l10 1-8 4z"/><path ${SH} d="M31 4c6 0 12 3 14 9M27 42c6 0 12-3 14-7"/>`,
  star: `<path ${F} d="M24 3l5 16 16 5-16 5-5 16-5-16-16-5 16-5z"/><circle ${HI} cx="24" cy="24" r="5"/>`,
  fist: `<path ${F} d="M13 16q0-4 4-4t4 3q1-4 5-4t4 4q1-3 4-3t4 4q1-2 3-2 3 0 3 4v10c0 9-6 14-15 14-8 0-11-3-16-10l-4-6q-1-4 2-5t6 3z"/><path ${SH} d="M21 16v8M29 16v8M37 17v7"/>`,
  smash: `<path ${HI} d="M31 2l2 9 9-6-4 10 9 1-9 5z" opacity=".9"/><path ${F} d="M6 24q0-4 4-4t4 3q1-4 4-4t4 4q1-3 4-3t4 4q3-1 3 3v7c0 8-5 12-13 12-7 0-10-3-14-9l-2-5q-1-4 1-5t4 2z"/><path ${SH} d="M14 23v8M22 23v8"/>`,
  dash: `<path ${F} d="M20 9l18 15-18 15 6-15z"/><path ${HI} d="M34 13l12 11-12 11 4-11z"/><path ${SH} d="M3 17h13M7 24h13M3 31h13"/>`,
  firedash: `<path ${F} d="M45 24C35 9 20 12 15 19c5-1 8 0 9 2-8 0-17 2-22 8 7-2 12-1 14 1-4 2-6 5-7 9 6-5 12-5 15-3-1 2-1 3 0 5 10 2 18-5 21-17z"/><path ${HI} d="M40 24c-5-6-12-6-16-2 5 0 8 3 8 6 4 0 7-1 8-4z"/>`,
  icesurf: `<path ${F} d="M3 39l12-10 8 3 11-13 4 8 8-5-6 17z"/><path ${HI} d="M15 29l3 7 5-4zM34 19l-1 13 5-5z"/><path ${SH} d="M4 44h38M8 17h14M4 23h9"/>`,
  earthride: `<path ${F} d="M4 42l10-13 8 4 9-18 13 27z"/><path ${HI} d="M31 15l-3 14 7 3z"/><path ${SH} d="M3 17h13M6 9h16"/>`,
  airball: `<circle ${S} cx="24" cy="22" r="15"/><path ${SH} d="M14 22q4-11 14-8t4 12q-7 5-10-2t5-6M5 42h38M10 46h20"/>`,
  flight: `<path ${F} d="M24 4l9 17-9-5-9 5z"/><path ${F} d="M24 18l13 17-13-7-13 7z" opacity=".75"/><path ${SH} d="M17 40v5M24 34v12M31 40v5"/>`,
  blink: `<path ${F} d="M33 8l11 16-11 16-11-16z"/><path ${F} opacity=".55" d="M18 12l8 12-8 12-8-12z"/><path ${F} opacity=".28" d="M7 16l5 8-5 8-5-8z"/><path ${HI} d="M33 17l5 7-5 7-5-7z"/>`,
  orb: `<circle ${F} cx="30" cy="20" r="14"/><circle ${HI} cx="34" cy="16" r="5"/><path ${S} d="M4 44l13-12M4 32l8-6M17 46l8-9"/>`,
  crescent: `<path ${F} d="M10 4c22 2 34 14 34 32 0 4-1 6-2 8C41 26 28 13 8 12c-1-3 0-6 2-8z"/><path ${SH} d="M6 22c11 3 19 10 22 21"/>`,
  spear: `<path ${F} d="M45 3L32 8l3 3-22 22-4-1 2 5-8 8 4 2 8-8 5 2-1-4 22-22 3 3z"/><path ${HI} d="M45 3L34 9l5 5z"/>`,
  arrow: `<path ${S} d="M7 41L36 12"/><path ${F} d="M45 3L27 8l13 13zM4 34l3 7 7 3-2-10z"/>`,
  shuriken: `<path ${F} d="M24 2l5 17 17 5-17 5-5 17-5-17-17-5 17-5z" transform="rotate(20 24 24)"/><circle fill="#1c1626" cx="24" cy="24" r="4"/>`,
  leaf: `<path ${F} d="M41 6C16 7 6 20 9 39c19 3 32-9 32-33z"/><path ${SH} d="M10 40l22-24"/>`,
  bolt: `<path ${F} d="M30 2L9 27h12l-5 19 23-27H27z"/><path ${HI} d="M29 6L15 24h10l-3 10 12-13H23z" opacity=".55"/>`,
  burst: `<path ${F} d="M24 2l5 11 11-6-3 13 9 4-10 6 6 11-13-2-5 9-6-10-12 5 5-12-9-5 12-4-4-13 11 6z"/><circle ${HI} cx="24" cy="24" r="8"/>`,
  beam: `<circle ${F} cx="11" cy="24" r="9"/><path ${F} d="M14 16l32-8v32l-32-8z" opacity=".85"/><path ${HI} d="M12 21l34-3v12l-34-3z"/><circle ${HI} cx="11" cy="24" r="4"/>`,
  stretch: `<path ${S} d="M3 36q6-10 11-4t11-3q4-6 9-7"/><path ${F} d="M30 9l9-4 8 7-1 10-9 5-9-7z"/><path ${SH} d="M35 11l8 6"/>`,
  flurry: `<path ${F} d="M27 7h9l5 4v8l-5 4h-9l-4-6v-4zM34 25h8l4 4v7l-4 4h-8l-4-5v-5zM16 30h8l4 3v7l-4 4h-8l-3-5v-4z"/><path ${SH} d="M3 11h15M7 18h11M2 37h8M18 25h9"/>`,
  slash: `<path ${F} d="M44 3C28 12 13 27 4 45c14-13 27-24 40-42z"/><path ${F} d="M45 18c-11 7-20 15-25 27 9-8 17-15 25-27zM29 2C19 8 9 17 3 29c8-9 17-17 26-27z" opacity=".7"/><path ${SH} d="M38 9C28 17 19 26 12 35"/>`,
  buff: `<path ${F} d="M24 3l15 17h-8v13H17V20H9z"/><path ${HI} d="M24 11l6 8h-12z"/><path ${S} d="M10 39q14 9 28 0"/>`,
  summon: `<circle ${F} cx="24" cy="12" r="7"/><path ${F} d="M13 42q0-20 11-20t11 20z"/><g opacity=".6"><circle ${F} cx="8" cy="18" r="5"/><path ${F} d="M1 40q0-15 7-15 4 0 6 4l-4 11z"/><circle ${F} cx="40" cy="18" r="5"/><path ${F} d="M47 40q0-15-7-15-4 0-6 4l4 11z"/></g>`,
  transform: `<path ${F} d="M24 2l6 14 8-7-1 13 10-2-9 11 6 2-12 5-8 9-8-9-12-5 6-2-9-11 10 2-1-13 8 7z"/><path ${HI} d="M24 17l7 11-7 11-7-11z"/>`,
  'stone-wall': `<path ${F} d="M4 14l12-4 1 13-13 1zM19 9l13 2-1 12-12-1zM34 12l10 3-1 10-9-2zM4 27l15-1-1 14-13-2zM21 26l13 1 1 13-14 1zM37 27l7 2-2 10-5 1z"/><path ${SH} d="M3 45h42"/>`,
  pillar: `<path ${F} d="M16 12l8-9 9 8 3 31H12z"/><path ${HI} d="M24 3l-2 39h-7l2-30z" opacity=".6"/><path ${SH} d="M4 45l8-3M44 45l-8-3M6 34l3 2M42 34l-3 2"/>`,
  'ice-wall': `<path ${F} d="M3 43l6-28 6 14 8-26 7 24 7-16 8 32z"/><path ${HI} d="M23 3l-1 40h-6zM9 15l1 28H4zM37 11l1 32h-5z" opacity=".7"/>`,
  'frost-pool': `<ellipse ${F} cx="24" cy="35" rx="21" ry="10" opacity=".8"/><path ${SH} d="M24 3v24M14 9l20 12M34 9L14 21M20 6l4 4 4-4M20 24l4-4 4 4"/>`,
  ward: `<path ${F} d="M24 3l18 7c0 18-6 29-18 35C12 39 6 28 6 10z"/><path ${SH} d="M15 23q3-9 12-7t4 10q-6 4-8-2t5-5"/>`,
  'fire-ring': `<ellipse ${S} cx="24" cy="34" rx="19" ry="9"/><path ${F} d="M8 33c-3-8 3-11 3-17 5 4 7 10 4 17zM20 27c-4-10 4-13 4-23 7 8 10 15 3 23zM34 33c-3-8 2-10 3-17 4 5 7 11 3 18z"/>`,
}

export function icon(name: string, size: number): string {
  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${ICON[name] ?? ICON.star}</svg>`
}

function patternIcon(p: Pattern): string {
  switch (p.kind) {
    case 'projectile':
      return p.shape === 'giantfist' ? 'fist' : p.shape && ICON[p.shape] ? p.shape : 'orb'
    case 'object':
      return p.what
    case 'blast':
      return p.elem === 'lightning' ? 'bolt' : p.elem === 'air' ? 'air' : p.elem === 'water' ? 'water' : p.elem === 'earth' ? 'earth' : 'burst'
    case 'strikes':
      return 'slash'
    default:
      return p.kind
  }
}

/** The pattern that says what a move is: an object or shot before a plain dash or buff. */
const BY_NAME: Record<string, string> = {
  PROPEL: 'burst', // not the Shift flame, so the two wheels differ
  'PHOENIX VOLLEY': 'firebird',
  'COMET DIVE': 'comet',
  REBIRTH: 'phoenix',
  'ICE LANCES': 'lances',
  'TIDAL WAVE': 'wave',
  'BOULDER TOSS': 'rock',
  'FAULT LINE': 'fault',
  'WIND BLADES': 'blades',
  'SKY PIERCER': 'drill',
  'FEATHER STEP': 'feather',
}
const DEFEND_ICON = { cloak: 'cloak', shell: 'shell', stone: 'stoneskin', mirror: 'windmirror' } as const

export function abilityIcon(ab: Ability): string {
  const named = BY_NAME[ab.name]
  if (named) return named
  for (const p of ab.do) {
    if (p.kind === 'dragon') return `dragon-${p.elem === 'lightning' ? 'air' : p.elem}`
    if (p.kind === 'defend') return DEFEND_ICON[p.what]
    if (p.kind === 'counter') return p.elem === 'water' ? 'icemirror' : 'rune'
  }
  const rank: Record<string, number> = { object: 0, beam: 1, projectile: 2, summon: 3, stretch: 4, flurry: 5, strikes: 6, transform: 7, blink: 8, blast: 9, dash: 10, buff: 11 }
  const p = [...ab.do].sort((a, b) => (rank[a.kind] ?? 12) - (rank[b.kind] ?? 12))[0]
  return p ? patternIcon(p) : 'star'
}

export function shiftIcon(hero: string): string {
  const d = heroDef(hero).shift
  if (d.kind === 'element') return d.element === 'fire' ? 'firedash' : d.element === 'water' ? 'icesurf' : d.element === 'earth' ? 'earthride' : 'airball'
  return d.kind === 'dash' ? 'dash' : d.kind === 'blink' ? 'blink' : 'flight'
}

/** Emblem icon: the element for the four original heroes, the signature move for others. */
export function heroIcon(hero: string): string {
  const d = heroDef(hero)
  if (d.shift.kind === 'element') return d.shift.element
  const a = d.kit?.e ?? d.kit?.f
  return a ? abilityIcon(a) : 'star'
}
