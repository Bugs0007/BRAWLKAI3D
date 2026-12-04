// Fixed input script for the golden-hash test (Node and every browser engine
// must reach the same hash) and for ?script=golden in the browser.
// It drives all four heroes through runs, turns, jumps, double jumps, wall
// contact, slides, air dashes, pounds and Shift moves.
import { BTN, type Intent } from './input'
import type { WorldSetup } from './world'

export const GOLDEN_SETUP: WorldSetup = {
  seed: 20261203,
  fighters: [{ hero: 'ember' }, { hero: 'tide' }, { hero: 'boulder' }, { hero: 'gale' }, { hero: 'ember', bot: 70 }],
}
export const GOLDEN_TICKS = 600

export function goldenIntent(tick: number, id: number): Intent {
  const t = tick + id * 37
  let buttons = 0
  const j = t % 53
  if (j < 6) buttons |= BTN.JUMP // jump
  if (j >= 16 && j < 19) buttons |= BTN.JUMP // double jump / wall kick
  if (t % 151 === 70 || t % 151 === 71) buttons |= BTN.SHIFT
  if (t % 97 === 30) buttons |= BTN.DASH
  if (t % 131 >= 100 && t % 131 < 104) buttons |= BTN.CROUCH
  const yaw = (t * 211 + id * 9000) % 65536
  const mx = t % 240 < 120 ? 0 : t % 240 < 180 ? 90 : -90
  const mz = t % 400 < 360 ? 127 : -60
  const pitch = ((t * 37) % 8000) - 4000
  return { buttons, mx, mz, yaw, pitch }
}
