// Level lookup. Maps are data (src/data/maps/<id>.ts); each exports a builder.
import { greybox, type Level } from './greybox'
import { buildTestArena } from '../../data/maps/test-arena'

export const MAP_IDS = ['test-arena', 'greybox'] as const
export function loadLevel(name?: string): Level {
  if (name === 'test-arena') return buildTestArena()
  return greybox()
}
