// DESTRUCTION YARD: test structures for the chunk physics (docs/PHYSICS.md).
// Corner (-46..-24, -24..2) of the test arena. All sizes in metres.
import type { StructDef } from '../../sim/level/greybox'
import type { LevelLiving } from '../../sim/level/living'

export const YARD = { cx: -35, cz: -11 }

export function yardStructures(): StructDef[] {
  const S: StructDef[] = []
  // brick wall, 6 x 3 x 0.5
  S.push({ name: 'yard brick wall', parts: [{ mat: 'brick', x: -41, y: 1.5, z: -21, hx: 3, hy: 1.5, hz: 0.25 }] })
  // stone pillars, 0.6 x 4 x 0.6
  S.push({ name: 'yard pillar A', parts: [{ mat: 'stone', x: -43, y: 2, z: -6, hx: 0.3, hy: 2, hz: 0.3 }] })
  S.push({ name: 'yard pillar B', parts: [{ mat: 'stone', x: -41, y: 2, z: -6, hx: 0.3, hy: 2, hz: 0.3 }] })
  // thin concrete wall, metal wall, ice wall: same size, 6 x 3 x 0.3
  S.push({ name: 'yard concrete wall', parts: [{ mat: 'concrete', x: -43, y: 1.5, z: -1, hx: 3, hy: 1.5, hz: 0.15 }] })
  S.push({ name: 'yard metal wall', parts: [{ mat: 'metal', x: -35, y: 1.5, z: -1, hx: 3, hy: 1.5, hz: 0.15 }] })
  S.push({ name: 'yard ice wall', parts: [{ mat: 'ice', x: -27, y: 1.5, z: -1, hx: 3, hy: 1.5, hz: 0.25 }] })
  // wooden fence: posts and two rails, 8 m long
  const fence: StructDef['parts'] = []
  for (let i = 0; i < 5; i++) fence.push({ mat: 'wood', x: -30 + i * 2, y: 0.7, z: -21, hx: 0.1, hy: 0.7, hz: 0.1 })
  fence.push({ mat: 'wood', x: -26, y: 0.5, z: -21, hx: 4, hy: 0.08, hz: 0.05 })
  fence.push({ mat: 'wood', x: -26, y: 1.1, z: -21, hx: 4, hy: 0.08, hz: 0.05 })
  S.push({ name: 'yard fence', parts: fence })
  // two-story building, 6 x 6 footprint at (-35, -12): corner columns, slabs, brick walls, glass windows
  const bx = -35
  const bz = -12
  const b: StructDef['parts'] = []
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.push({ mat: 'concrete', x: bx + sx * 2.7, y: 1.5, z: bz + sz * 2.7, hx: 0.3, hy: 1.5, hz: 0.3 })
      b.push({ mat: 'concrete', x: bx + sx * 2.7, y: 4.7, z: bz + sz * 2.7, hx: 0.3, hy: 1.5, hz: 0.3 })
    }
  b.push({ mat: 'concrete', x: bx, y: 3.2, z: bz, hx: 3, hy: 0.2, hz: 3 }) // first floor slab
  b.push({ mat: 'concrete', x: bx, y: 6.4, z: bz, hx: 3, hy: 0.2, hz: 3 }) // roof
  b.push({ mat: 'brick', x: bx, y: 1.5, z: bz - 2.7, hx: 2.4, hy: 1.5, hz: 0.2 }) // ground floor back wall
  b.push({ mat: 'brick', x: bx - 2.7, y: 1.5, z: bz, hx: 0.2, hy: 1.5, hz: 2.4 })
  b.push({ mat: 'brick', x: bx + 2.7, y: 1.5, z: bz, hx: 0.2, hy: 1.5, hz: 2.4 })
  b.push({ mat: 'glass', x: bx - 1.2, y: 1.6, z: bz + 2.7, hx: 1.0, hy: 0.7, hz: 0.04 }) // front windows
  b.push({ mat: 'glass', x: bx + 1.2, y: 1.6, z: bz + 2.7, hx: 1.0, hy: 0.7, hz: 0.04 })
  b.push({ mat: 'brick', x: bx, y: 4.7, z: bz - 2.7, hx: 2.4, hy: 1.5, hz: 0.2 }) // upper floor back wall
  b.push({ mat: 'glass', x: bx, y: 4.8, z: bz + 2.7, hx: 2.4, hy: 0.7, hz: 0.04 })
  S.push({ name: 'yard building', parts: b })
  return S
}

/** Props: a stack of crates and a row of barrels (dynamic bodies). */
export function yardProps(): LevelLiving['props'] {
  return [
    { x: -28, y: 0, z: -10, kind: 'crate' },
    { x: -27.1, y: 0, z: -10, kind: 'crate' },
    { x: -27.55, y: 0.89, z: -10, kind: 'crate' },
    { x: -28, y: 0, z: -7, kind: 'barrel' },
    { x: -26.8, y: 0, z: -7, kind: 'barrel' },
    { x: -25.6, y: 0, z: -7, kind: 'barrel' },
  ]
}
