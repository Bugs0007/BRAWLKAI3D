// TEST ARENA: the one map of the test build. It is the grey-box arena (open
// floor, void pit, four ramps, wall-kick corridor, wall-run wall, steps, vault
// blocks, tower, platforms) plus the 2D map hazards that port to 3D:
// crusher, floor laser, fissure, belts, low-gravity zone, water, elevator,
// swinging girder (approximated as a slider), runaway minecart, explosive props,
// and a breakable wooden building that burns. Spawns 0..7 (1v1 to 8 player ffa).
// Units: metres. 2D px to m: 0.1.
import { greybox, type Level } from '../../sim/level/greybox'
import { makeObb } from '../../sim/physics/geom'
import { yardProps, yardStructures } from './yard'
import type { Hazard, LevelLiving } from '../../sim/level/living'

export function buildTestArena(): Level {
  const lv = greybox()
  const obbs = lv.geo.obbs
  const hf = lv.geo.hf
  const labels = lv.labels
  const label = (text: string, x: number, y: number, z: number): void => void labels.push({ text, at: { x, y, z } })
  const box = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, surface: 'stone' | 'ice' | 'wood' = 'stone'): number => {
    obbs.push(makeObb(obbs.length, { x: cx, y: cy, z: cz }, { x: hx, y: hy, z: hz }, 0, 0, 0, surface))
    return obbs.length - 1
  }

  // pond: a hole in the ground, water kills (2D water tile)
  for (let j = 0; j <= hf.nz; j++)
    for (let i = 0; i <= hf.nx; i++) {
      const x = hf.ox + i * hf.cell
      const z = hf.oz + j * hf.cell
      if (x >= -36 && x <= -24 && z >= 25 && z <= 35) hf.h[j * (hf.nx + 1) + i] = -2
    }
  label('water (kills)', -30, 2, 30)
  // ice slab (slippery surface for the ice rules)
  box(-30, 0.1, 12, 6, 0.1, 5, 'ice')
  label('ice slab', -30, 1.5, 12)
  // raised platform with a ramp-free jump gap
  box(8, 2.9, 38, 3, 0.25, 3)
  label('platform', 8, 4.2, 38)

  const hazards: Hazard[] = []
  // 2D Factory crusher (kills at once): on 1.2, off 4, warn 1
  hazards.push({ kind: 'crusher', name: 'crusher', box: { x: 40, y: 3, z: 10, hx: 3, hy: 3, hz: 3 }, on: 1.2, off: 4, warn: 1, phase: 0, dmg: 999, kb: 0, up: 0 })
  label('crusher', 40, 7, 10)
  // 2D Lab floor laser: dmg 25 x0.6, on 1.5 off 3 warn 0.8
  hazards.push({ kind: 'laser', name: 'laser', box: { x: 20, y: 1.2, z: -12, hx: 0.5, hy: 1.2, hz: 4 }, on: 1.5, off: 3, warn: 0.8, phase: 0, dmg: 15, kb: 16, up: 3 })
  label('laser', 20, 3, -12)
  // 2D Alien fissure: launches up, on 1.6 off 4.5 warn 0.9
  hazards.push({ kind: 'fissure', name: 'fissure', box: { x: 36, y: 1, z: -8, hx: 2, hy: 1, hz: 2 }, on: 1.6, off: 4.5, warn: 0.9, phase: 1, dmg: 13, kb: 6, up: 14 })
  label('fissure', 36, 3, -8)
  // 2D conveyors, 45 px/s = 4.5 m/s, two lanes
  hazards.push({ kind: 'belt', name: 'belt right', box: { x: -8, y: 0.1, z: 40, hx: 6, hy: 0.3, hz: 2 }, vx: 4.5, vz: 0 })
  hazards.push({ kind: 'belt', name: 'belt left', box: { x: -8, y: 0.1, z: 36, hx: 6, hy: 0.3, hz: 2 }, vx: -4.5, vz: 0 })
  label('conveyors', -8, 2, 38)
  // 2D low gravity zone (x0.4), 8 s on 8 s off
  hazards.push({ kind: 'lowgrav', name: 'low gravity', box: { x: 22, y: 8, z: 36, hx: 8, hy: 8, hz: 6 }, mul: 0.4, on: 8, off: 8, phase: 0 })
  label('low gravity (8 s)', 22, 18, 36)
  // water pond
  hazards.push({ kind: 'water', name: 'water', box: { x: -30, y: -1.4, z: 30, hx: 6, hy: 0.6, hz: 5 } })
  // elevator (2D Casino): 45 px/s
  const elev = box(14, 0.25, 40, 1.5, 0.25, 1.5)
  hazards.push({ kind: 'mover', name: 'elevator', obb: elev, ax: 14, ay: 0.25, az: 40, bx: 14, by: 8.25, bz: 40, speed: 4.5, pause: 1.5 })
  label('elevator', 14, 10, 40)
  // girder (2D swing, approximated as a slider)
  const gird = box(-20, 5, -36, 2, 0.25, 1.5)
  hazards.push({ kind: 'mover', name: 'girder', obb: gird, ax: -26, ay: 5, az: -36, bx: -14, by: 5, bz: -36, speed: 3, pause: 0.5 })
  label('moving girder', -20, 7, -36)
  // runaway minecart (2D Mine): 150 px/s = 15 m/s, dmg 30 x0.6
  const cart = box(-40, 0.6, 43, 1.2, 0.6, 1)
  hazards.push({ kind: 'mover', name: 'minecart', obb: cart, ax: -40, ay: 0.6, az: 43, bx: -14, by: 0.6, bz: 43, speed: 15, pause: 2.5, dmg: 18, kb: 14 })
  label('minecart', -27, 2.5, 43)

  // explosive props: barrels (fire), tnt, crates
  const props: LevelLiving['props'] = [
    { x: 6, y: 0, z: 26, kind: 'barrel' },
    { x: 8, y: 0, z: 26, kind: 'barrel' },
    { x: -6, y: 0, z: 26, kind: 'tnt' },
    { x: -4, y: 0, z: 26, kind: 'crate' },
    { x: 0, y: 0, z: 24, kind: 'crate' },
    { x: 18, y: 0, z: -24, kind: 'tnt' },
  ]
  label('barrels / tnt / crates', 0, 3, 26)
  props.push(...yardProps())
  label('DESTRUCTION YARD', -35, 9, -11)

  // wooden house: wood chunks (break, burn, collapse). Back, left, right, front left, front right, roof.
  lv.structures = [
    ...yardStructures(),
    {
      name: 'wooden house',
      parts: [
        { mat: 'wood', x: -36, y: 1.5, z: -38, hx: 3, hy: 1.5, hz: 0.25 },
        { mat: 'wood', x: -39, y: 1.5, z: -35, hx: 0.25, hy: 1.5, hz: 3 },
        { mat: 'wood', x: -33, y: 1.5, z: -35, hx: 0.25, hy: 1.5, hz: 3 },
        { mat: 'wood', x: -37.8, y: 1.5, z: -32, hx: 1.2, hy: 1.5, hz: 0.25 },
        { mat: 'wood', x: -34.2, y: 1.5, z: -32, hx: 1.2, hy: 1.5, hz: 0.25 },
        { mat: 'wood', x: -36, y: 3.15, z: -35, hx: 3.3, hy: 0.15, hz: 3.3 },
      ],
    },
  ]
  const walls: LevelLiving['walls'] = []
  label('wooden house (breaks, burns)', -36, 5, -35)

  lv.living = { hazards, props, walls }
  lv.name = 'test-arena'
  return lv
}
