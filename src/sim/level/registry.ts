// Level lookup. Maps are data (src/data/maps/<id>.ts); each exports a builder.
import { greybox, type Level } from './greybox'
import { buildTestArena } from '../../data/maps/test-arena'
import { scaleLevel, WORLD_K } from './scale'
import { buildSkyTemple } from '../../data/maps/sky-temple'

export const MAP_IDS = ['sky-temple', 'test-arena', 'greybox'] as const
export function loadLevel(name?: string): Level {
  if (name === 'sky-temple') return scaleLevel(buildSkyTemple(), WORLD_K)
  if (name === 'test-arena') return buildTestArena()
  return greybox()
}
