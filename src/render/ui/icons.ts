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
  // supers and skills of the forms (src/data/heroes/awaken.ts)
  awaken: `<path ${F} d="M24 1l5 12 6-5 0 9 9-3-5 9 7 3-9 4 4 8-9-1-1 9-7-6-7 6-1-9-9 1 4-8-9-4 7-3-5-9 9 3 0-9 6 5z"/><path ${HI} d="M26 12L16 26h7l-2 11 11-15h-7z"/>`,
  'phoenix-dive': `<path ${F} d="M24 46l-6-9 3-3-1-5C14 35 8 32 2 22c6 1 9 0 11-1L7 14c6 1 10 3 12 8l1-6-4-14 8 9 8-9-4 14 1 6c2-5 6-7 12-8l-6 7c2 1 5 2 11 1-6 10-12 13-18 7l-1 5 3 3z"/><path ${HI} d="M24 41l-3-6 3-9 3 9z"/><path ${SH} d="M6 44l6-4M42 44l-6-4"/>`,
  'solar-flare': `<circle ${F} cx="13" cy="35" r="10"/><path ${F} d="M13 35L38 3l7 7zM2 20l5 4M3 45l4-3M23 46l-3-4"/><path ${HI} d="M13 35L40 5l3 3z"/><circle ${HI} cx="13" cy="35" r="5"/><path ${SH} d="M2 24l3 2M24 44l-2-3M10 19l1 3M29 38l-4-1"/>`,
  supernova: `<ellipse ${S} cx="24" cy="24" rx="22" ry="8" transform="rotate(-24 24 24)"/><path ${F} d="M24 1l4 13 11-8-7 12 14 4-14 5 8 12-12-7-4 15-4-15-12 7 8-12L2 22l14-4L9 6l11 8z"/><circle ${HI} cx="24" cy="23" r="6.5"/>`,
  glacier: `<path ${F} d="M2 44l8-20 5 7L25 2l8 19 5-6 8 29z"/><path ${HI} d="M25 2l-3 22 5 20H16l3-22zM38 15l-2 14 3 15h-7l2-18z" opacity=".8"/><path ${SH} d="M1 46h46"/>`,
  'deep-freeze': `<path ${S} d="M24 3v42M6 13l36 22M42 13L6 35"/><path ${SH} d="M17 6l7 6 7-6M17 42l7-6 7 6M5 21l8-3-1-8M43 27l-8 3 1 8M43 21l-8-3 1-8M5 27l8 3-1 8"/><path ${HI} d="M24 17l6 4v7l-6 4-6-4v-7z"/>`,
  'sea-goddess': `<path ${F} d="M2 45c0-9 4-14 9-15-1 4 1 6 3 6 1-8 5-12 10-12s9 4 10 12c2 0 4-2 3-6 5 1 9 6 9 15z"/><path ${S} d="M24 25V4M15 4v5c0 6 4 8 9 8s9-2 9-8V4"/><path ${HI} d="M24 1l4 7h-8zM15 1l3 6h-6zM33 1l3 6h-6z"/><path ${SH} d="M9 41h7M21 41h7M33 41h6"/>`,
  'storm-spear': `<path ${F} d="M47 1L34 7l3 3-12 9 4 2-11 8 4 2L3 45l11-18-4-2 9-9-4-2L34 8z"/><path ${HI} d="M47 1L36 8l4 4z"/><path ${SH} d="M31 30l5 1-3 5 6 1M12 8l1 5-6 1"/>`,
  'heaven-cutter': `<path ${F} d="M3 7c19-6 37 2 42 20C36 17 22 11 3 15zM5 21c15-3 27 3 32 17C29 30 19 26 5 28zM8 34c9-1 16 3 19 11-6-4-11-6-19-6z"/><path ${HI} d="M12 8c13-2 24 3 31 14C34 14 25 10 12 10z"/>`,
  'eye-storm': `<path ${S} d="M43 13C36 4 20 2 11 10S4 32 13 39s24 5 28-5M36 16c-5-6-15-7-20-1s-4 14 2 18 14 2 16-4"/><path ${HI} d="M12 24q12-11 24 0-12 11-24 0z"/><circle fill="#17121f" cx="24" cy="24" r="4.4"/><path ${SH} d="M41 5l3 4M4 41l5 2"/>`,
  'earth-ripper': `<path ${F} d="M1 45l5-15 5 15zM9 45l7-25 7 25zM19 45L28 8l9 37zM33 45l6-22 8 22z"/><path ${HI} d="M28 8l-2 37h-4zM16 20l-1 25h-4zM39 23l-1 22h-3z" opacity=".75"/><path ${SH} d="M4 21L14 9M10 22l8-10M38 14l3-7"/>`,
  eruption: `<path ${F} d="M3 45l13-23h16l13 23z"/><path ${HI} d="M17 22h14l-3 6 2 6-4-2-1 9-4-10-4 4 1-7z"/><path ${F} d="M20 19c-1-6-6-7-5-13 4 2 5 4 6 7 0-5 1-8 4-12 2 5 1 8 2 12 2-3 4-4 7-5-1 5-6 6-7 11z"/><path ${SH} d="M7 13l2 3M41 13l-2 3M39 25l3 2M6 27l3-2"/>`,
  'world-breaker': `<path ${F} d="M17 1h14l5 8-3 11-9 5-9-5-3-11z"/><path ${SH} d="M20 5v8M25 5v8M30 6v7"/><path ${F} d="M2 31l12-3 5 8-7 9H4zM46 31l-12-3-5 8 7 9h8zM20 33l4-5 4 5-2 12h-4z"/><path ${HI} d="M24 25l-3 5 6-1zM7 23l6 3M41 23l-6 3"/><path ${SH} d="M6 22l6 4M42 22l-6 4"/>`,
  flock: `<path ${F} d="M26 14c3-6 9-9 20-9-3 6-7 8-11 8 3 1 5 1 8 1-4 5-9 6-13 4-1 5-4 8-9 11 1-4 1-6 0-8-2 1-4 1-6 0 2-2 2-3 1-5C10 15 6 10 6 4c8 1 15 4 20 10z"/><path ${F} d="M15 33c2-4 5-6 12-6-2 4-5 6-9 6 0 4-2 6-6 8 1-3 0-4-1-5-4 0-7-4-7-8 5 0 9 1 11 5zM37 37c2-3 4-4 9-4-2 3-4 4-7 4 0 3-1 5-5 6 1-2 0-3 0-4-4 0-6-3-6-6 4 0 7 1 9 4z" opacity=".85"/><circle ${HI} cx="26" cy="14" r="2.4"/>`,
  'sun-dive': `<circle ${F} cx="30" cy="31" r="14"/><path ${F} d="M20 21L2 2l15 9 1-9 10 15zM16 28L3 18l3 9z"/><circle ${HI} cx="30" cy="31" r="8"/><path ${SH} d="M30 12v3M46 21l-3 2M47 38l-3-1M14 42l3-2"/>`,
  'lance-storm': `<path ${F} d="M14 1l4 22-4 24-4-24zM31 1l4 18-4 20-4-20zM42 12l3 13-3 15-3-15zM4 14l2 10-2 11-2-11zM23 14l2 13-2 14-2-14z"/><path ${HI} d="M14 1l1 22-1 24-2-24zM31 1l1 18-1 20-2-20z"/>`,
  tsunami: `<path ${F} d="M1 46C2 20 14 3 31 3c10 0 16 7 15 15-3-5-7-6-11-4-6 3-6 12 1 14 3 1 6 0 8-2-1 8 0 14 3 20z"/><path fill="none" stroke="#17121f" stroke-width="2.4" d="M9 46c1-17 7-29 18-33M18 46c0-10 3-18 8-23"/><path ${HI} d="M31 3c10 0 16 7 15 15-4-7-9-9-16-7l-4-7z"/><path ${SH} d="M29 38h10M31 43h12"/>`,
  'blade-gale': `<path ${F} d="M2 9c12-6 23-2 28 8C22 13 13 12 4 16zM20 5c12-4 22 1 26 12-8-6-16-8-26-7zM2 25c12-5 22-1 26 9-7-5-15-7-25-4zM24 22c11-3 19 3 21 13-6-6-12-8-20-8zM8 39c9-2 15 0 18 7-6-3-11-4-17-3z"/><path ${SH} d="M35 42l6 3"/>`,
  'thunder-piercer': `<path ${F} d="M47 1L34 38l-7-13L14 18z"/><path ${HI} d="M47 1L29 23l-6-2z"/><path ${F} d="M22 27L8 35l6 1-9 10 16-9-6-1z"/><path ${SH} d="M13 25c-6 0-10-2-11-6M27 37c0 5 2 8 5 9"/>`,
  barrage: `<path ${F} d="M30 2l11 1 6 9-4 10-11 3-8-8 1-10zM12 15l8 1 4 7-3 8-9 1-6-6 1-8zM29 29l9 1 4 7-4 8-9 1-6-7 2-7z"/><path ${HI} d="M30 2l11 1-6 8-10-4zM12 15l8 1-5 6-8-4zM29 29l9 1-5 6-8-3z" opacity=".75"/><path ${SH} d="M2 9l12-5M1 38l12-4M4 45l13-4"/>`,
  'magma-line': `<path ${F} d="M1 45l8-16 7 16zM12 45l11-29 10 29zM29 45l9-22 9 22z"/><path ${HI} d="M23 16l-3 11 4 3-3 15h5l2-13-3-4zM9 29l-1 16h3zM38 23l-1 22h4z"/><path ${SH} d="M12 14l3 4M33 9l-3 5M23 4v5"/>`,
  // VOLT
  ball: `<circle ${F} cx="24" cy="24" r="11"/><path ${HI} d="M26 15l-8 10h6l-3 8 9-11h-6z"/><path ${SH} d="M24 2l-3 6 5 3M46 24l-6-3-3 5M24 46l3-6-5-3M2 24l6 3 3-5"/>`,
  'chain-rush': `<path ${F} d="M46 6L28 20l7 2L12 42l11-18-7-2L30 6z"/><path ${SH} d="M2 14h12M1 23h9M3 32h8"/>`,
  'thunder-call': `<path ${F} d="M6 16a9 9 0 0 1 12-9 10 10 0 0 1 18 3 7 7 0 0 1 4 13H11a6 6 0 0 1-5-7z"/><path ${HI} d="M27 22l-9 13h6l-4 12 13-16h-7l5-9z"/>`,
  tesla: `<path ${F} d="M18 46l3-24h6l3 24z"/><circle ${HI} cx="24" cy="14" r="7"/><path ${SH} d="M31 12l6-5 1 6 8-4M17 12l-6-5-1 6-8-4M30 19l7 4-2 4 7 5M18 19l-7 4 2 4-7 5"/>`,
  'heaven-fall': `<path ${F} d="M27 1L16 22h7l-6 24 17-29h-8l7-16z"/><path ${HI} d="M10 4L4 17h4L4 31l9-17H9l4-10zM42 10l-6 12h4l-4 13 9-16h-4l4-9z"/>`,
  railgun: `<path ${F} d="M2 20h28l16 4-16 4H2z"/><path ${HI} d="M6 23h36v2H6z"/><path ${SH} d="M8 14h20M8 34h20M34 12l4 6M34 36l4-6"/>`,
  thousand: `<path ${F} d="M10 2L4 16h4L3 30l11-18h-5l5-10zM26 8l-6 14h4l-5 16 12-20h-5l5-10zM43 12l-6 14h4l-5 18 11-21h-5l5-11z"/>`,
  rod: `<path ${F} d="M22 18h4v28h-4zM16 42h16v4H16z"/><circle ${HI} cx="24" cy="15" r="4"/><path ${SH} d="M24 1v6M12 6l5 5M36 6l-5 5M8 17h7M40 17h-7"/>`,
  grounded: `<path ${F} d="M16 4h12l-3 17 11 13v6H12l2-18z"/><path ${HI} d="M23 8l-5 11h4l-2 9 7-12h-4l3-8z"/><path ${SH} d="M4 44h12M22 44h8M36 44h8"/>`,
  // UMBRA
  eclipse: `<path ${SH} d="M24 0v6M24 42v6M0 24h6M42 24h6M7 7l4 4M37 37l4 4M41 7l-4 4M11 37l-4 4"/><circle ${HI} cx="24" cy="24" r="16"/><circle cx="26" cy="23" r="13.5" fill="#160d26"/>`,
  'night-blades': `<path ${F} d="M4 30C6 14 18 5 34 4 22 10 15 17 13 31zM17 42c0-14 9-23 27-25-12 6-18 13-18 25z"/><path ${HI} d="M7 25C11 14 20 8 30 6 20 12 14 18 12 27z" opacity=".7"/>`,
  devour: `<path ${F} d="M4 12c12-8 28-8 40 0l-5 9-5-5-5 7-5-7-5 7-5-7-5 5zM4 36c12 8 28 8 40 0l-5-9-5 5-5-7-5 7-5-7-5 7-5-5z"/>`,
  reaper: `<path ${F} d="M6 8C22-2 42 6 46 26 36 14 24 12 12 18z"/><path ${SH} d="M12 12l22 34"/>`,
  grasp: `<path ${F} d="M12 46c-6-10-8-20-7-32l5 12 2-20 6 19 5-23 3 23 8-18-2 21 9-9c-1 12-5 20-11 27z"/>`,
  singular: `<circle cx="24" cy="24" r="8" fill="#160d26"/><path ${SH} d="M24 12a12 12 0 1 1-12 12M24 5a19 19 0 0 0-19 19M43 24a19 19 0 0 1-19 19M38 9l6-5M4 44l6-5"/><circle ${SH} cx="24" cy="24" r="8.5"/>`,
  moon: `<path ${F} d="M32 3a21 21 0 1 0 13 30A18 18 0 0 1 32 3z"/><path ${HI} d="M40 9l2 5 5 1-4 4 1 5-4-3-5 3 2-5-4-4 5-1z"/>`,
  raven: `<path ${F} d="M24 14l5 4C36 10 42 7 47 8c-2 8-7 13-12 16l3 5-9-1-3 13-4-13-9 1 3-5C11 21 4 16 1 8c6-1 12 2 18 10z"/>`,
  meteors: `<path ${F} d="M30 26a8 8 0 1 1 11 8 8 8 0 0 1-11-8zM10 29a6 6 0 1 1 7 9 6 6 0 0 1-7-9zM20 12a5 5 0 1 1 6 7 5 5 0 0 1-6-7z"/><path ${SH} d="M44 5l-5 12M47 12l-3 7M18 5l-7 16M24 24l-5 5M32 2l-5 7"/><circle ${HI} cx="37" cy="28" r="3"/><path ${SH} d="M4 45h12M26 45h18"/>`,
  breath: `<path ${F} d="M2 21l9-6 9 2c8-9 17-12 26-12-5 5-6 8-5 11 3 1 5 3 5 8s-2 7-5 8c-1 3 0 6 5 11-9 0-18-3-26-12l-9 2-9-6 6-3z"/><path ${HI} d="M20 21c7-3 13-4 19-3-5 2-7 4-7 6s2 4 7 6c-6 1-12 0-19-3z"/>`,
  geysers: `<path ${F} d="M7 45c-1-9-1-14-4-19 3-3 8-3 11 0-3 5-3 10-3 19zM21 45c0-15-1-24-7-32 5-9 15-9 20 0-6 8-7 17-7 32zM36 45c0-7 0-11-2-16 3-3 8-3 11 0-3 5-4 9-4 16z"/><path ${SH} d="M24 12v20M3 46h42"/><circle ${HI} cx="13" cy="6" r="2.4"/><circle ${HI} cx="36" cy="7" r="2.4"/>`,
  cutter: `<path ${F} d="M2 17c6-3 12-1 15 4l30 3-30 3c-3 5-9 7-15 4 4-2 6-4 6-7s-2-5-6-7z"/><path ${HI} d="M12 22l28 2-28 2z"/><path ${SH} d="M31 8l-4 9M40 11l-5 7M31 40l-4-9M40 37l-5-7"/>`,
  cuts: `<path ${F} d="M4 40C16 30 27 18 35 3c2 16-9 30-31 37zM14 45c12-5 22-13 31-26-1 15-12 25-31 26z"/><path ${SH} d="M5 8l18 6M3 18l11 3M12 3l12 4M36 34l9 5M31 40l7 5"/>`,
  skydrop: `<path ${F} d="M24 46L10 27h8V13h12v14h8z"/><path ${S} d="M6 14c0-13 36-13 36 0"/><path ${SH} d="M24 17v20M6 40l6 5M42 40l-6 5"/>`,
  cannon: `<circle ${F} cx="33" cy="24" r="12"/><path ${HI} d="M27 18a9 9 0 0 1 11-1c-5 0-8 2-11 1z"/><path ${S} d="M17 12C9 12 9 17 3 17M15 24H2M17 36C9 36 9 31 3 31"/>`,
  titanfist: `<path ${F} d="M12 14q1-4 5-3 1-4 6-3 1-3 6-2 1-2 5-1 4 1 4 5l2 14q0 11-10 14l-3 7-14-2 1-7C8 33 6 28 5 22q0-5 4-5 2 0 3 3z"/><path fill="none" stroke="#241a14" stroke-width="2.4" d="M18 12l2 9M25 9l1 10M31 8l1 9M14 28l12-3 8 4M22 26l-1 9"/><path ${SH} d="M43 34l4 3M41 40l3 5"/>`,
  tomb: `<path ${F} d="M14 3h20l5 9-6 10H15L9 12zM2 45l4-17 8 5-2 12zM46 45l-4-17-8 5 2 12zM17 45l2-14h10l2 14z"/><path ${HI} d="M14 3h20l-7 7-13 2z" opacity=".7"/><path ${SH} d="M24 24v5M1 46h46"/>`,
  flash: `<path ${F} d="M3 38L15 20l1 9 12-19 1 10L46 4 33 27l-1-9-12 19-1-9z"/><path ${SH} d="M8 44l6-5M26 42l6-6M40 34l5-6"/><circle ${HI} cx="16" cy="29" r="2.6"/><circle ${HI} cx="30" cy="19" r="2.6"/>`,
  thunderspear: `<path ${F} d="M46 2l-5 18-6-4-9 11 5 2-13 9 2-6L4 46l9-14-4-3 13-9-2 6 11-8-3-5z"/><path ${HI} d="M46 2l-7 9 3 4z"/>`,
  twin: `<path ${F} d="M16 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM5 45c-1-14 1-27 11-27s12 13 11 27z"/><path ${F} opacity=".5" d="M33 7a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM30 45c0-10 0-18-4-25 13-5 19 8 18 25z"/><path ${SH} d="M34 12h.1M31 12h.1M12 30c2 3 6 3 8 0"/>`,
  soulchain: `<path ${S} d="M5 8c6-4 11 1 9 5s-9 3-9-5zM17 17c6-4 11 1 9 5s-9 3-9-5z"/><path ${F} d="M27 24l19 3-10 5 6 13-13-7-4 9z"/><path ${SH} d="M13 14l5 4M25 23l5 5"/>`,
  fade: `<path ${F} d="M22 6a6 6 0 1 1 1 12c9 1 12 8 13 26H24z"/><path ${SH} d="M15 20c-3 5-4 13-4 24M8 24c-2 5-3 12-3 20"/>`,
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
      return p.elem === 'lightning' ? 'bolt' : p.elem === 'shadow' ? 'eclipse' : p.elem === 'air' ? 'air' : p.elem === 'water' ? 'water' : p.elem === 'earth' ? 'earth' : 'burst'
    case 'strikes':
      return 'slash'
    default:
      return p.kind
  }
}

/** The pattern that says what a move is: an object or shot before a plain dash or buff. */
const BY_NAME: Record<string, string> = {
  'METEOR RAIN': 'meteors',
  'STAR FALL': 'meteors',
  'DRAGON BREATH': 'breath',
  'SUN BREATH': 'breath',
  'GEYSERS': 'geysers',
  'FIVE SPRINGS': 'geysers',
  'WATER CUTTER': 'cutter',
  'ABYSS JET': 'cutter',
  'HUNDRED CUTS': 'cuts',
  'THOUSAND CUTS': 'cuts',
  'SKY DROP': 'skydrop',
  'HEAVEN DROP': 'skydrop',
  'AIR CANNON': 'cannon',
  'TITAN FISTS': 'titanfist',
  'FOUR HANDS': 'titanfist',
  'STONE TOMB': 'tomb',
  'MOUNTAIN TOMB': 'tomb',
  'FLASH STEPS': 'flash',
  'GOD SPEED': 'flash',
  'THUNDER SPEAR': 'thunderspear',
  'SPEAR OF THE STORM': 'thunderspear',
  'TWIN SHADOW': 'twin',
  'THREE SHADOWS': 'twin',
  'SOUL CHAIN': 'soulchain',
  'SOUL HARVEST': 'soulchain',
  'CHAIN RUSH': 'chain-rush',
  'THUNDER CALL': 'thunder-call',
  'TESLA FIELD': 'tesla',
  'HEAVEN FALL': 'heaven-fall',
  RAILGUN: 'railgun',
  'THOUSAND BOLTS': 'thousand',
  JUDGEMENT: 'heaven-fall',
  'BALL LIGHTNING': 'ball',
  'BALL STORM': 'ball',
  'NIGHT BLADES': 'night-blades',
  'NIGHT GARDEN': 'night-blades',
  DEVOUR: 'devour',
  'SOUL REAPER': 'reaper',
  GRASP: 'grasp',
  SINGULARITY: 'singular',
  'TOTAL ECLIPSE': 'eclipse',
  'BLACK SUN': 'eclipse',
  'CRIMSON MOON': 'moon',
  'RAVEN SWARM': 'raven',
  PROPEL: 'burst', // not the Shift flame, so the two wheels differ
  'PHOENIX VOLLEY': 'firebird',
  'COMET DIVE': 'comet',
  'ICE LANCES': 'lances',
  'TIDAL WAVE': 'wave',
  'BOULDER TOSS': 'rock',
  'FAULT LINE': 'fault',
  'WIND BLADES': 'blades',
  'SKY PIERCER': 'drill',
  AWAKEN: 'awaken',
  'PHOENIX DIVE': 'phoenix-dive',
  'SOLAR FLARE': 'solar-flare',
  SUPERNOVA: 'supernova',
  'PHOENIX FLOCK': 'flock',
  'SUN DIVE': 'sun-dive',
  GLACIER: 'glacier',
  'DEEP FREEZE': 'deep-freeze',
  'SEA GODDESS': 'sea-goddess',
  'LANCE STORM': 'lance-storm',
  TSUNAMI: 'tsunami',
  'STORM SPEAR': 'storm-spear',
  'HEAVEN CUTTER': 'heaven-cutter',
  'EYE OF THE STORM': 'eye-storm',
  'BLADE GALE': 'blade-gale',
  'THUNDER PIERCER': 'thunder-piercer',
  'EARTH RIPPER': 'earth-ripper',
  ERUPTION: 'eruption',
  'WORLD BREAKER': 'world-breaker',
  'BOULDER BARRAGE': 'barrage',
  'MAGMA LINE': 'magma-line',
}
const DEFEND_ICON = { cloak: 'cloak', shell: 'shell', stone: 'stoneskin', mirror: 'windmirror' } as const

export function abilityIcon(ab: Ability): string {
  const named = BY_NAME[ab.name]
  if (named) return named
  for (const p of ab.do) {
    if (p.kind === 'dragon') return `dragon-${p.elem === 'lightning' ? 'air' : p.elem === 'shadow' ? 'fire' : p.elem}`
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
