// A bigger world for the same fighters. The map data (src/data/maps) keeps its own units; the sim gets a copy that is
// k times larger in every direction. Fighters, moves and speeds do not change. The scenery (src/render/world) draws in map
// units inside a group that is scaled by k.
import type { Obb } from '../physics/geom'
import type { Level } from './greybox'
import type { Hazard } from './living'

/** SKY TEMPLE: one storey of a house is 5.4 m high, a fighter is 1.8 m. */
export const WORLD_K = 1.5

type P3 = { x: number; y: number; z: number }
const v = (p: P3, k: number): P3 => ({ x: p.x * k, y: p.y * k, z: p.z * k })

function hazard(h: Hazard, k: number): Hazard {
  if (h.kind === 'lava') return { ...h, spots: h.spots.map(s => [s[0] * k, s[1] * k, s[2] * k, s[3] * k]) }
  if (h.kind === 'mover') return { ...h, ax: h.ax * k, ay: h.ay * k, az: h.az * k, bx: h.bx * k, by: h.by * k, bz: h.bz * k, speed: h.speed * k }
  if (h.kind === 'cannon') return { ...h, x: h.x * k, y: h.y * k, z: h.z * k }
  const b = h.box
  return { ...h, box: { x: b.x * k, y: b.y * k, z: b.z * k, hx: b.hx * k, hy: b.hy * k, hz: b.hz * k } }
}

export function scaleLevel(lv: Level, k: number): Level {
  const hf = lv.geo.hf
  const obbs = lv.geo.obbs.map((b): Obb => ({ ...b, c: v(b.c, k), half: v(b.half, k), ax: { ...b.ax }, ay: { ...b.ay }, az: { ...b.az }, min: v(b.min, k), max: v(b.max, k) }))
  return {
    ...lv,
    k,
    raw: lv,
    geo: { hf: { ...hf, ox: hf.ox * k, oz: hf.oz * k, cell: hf.cell * k, h: hf.h.map(q => q * k) }, obbs },
    spawns: lv.spawns.map(p => v(p, k)),
    labels: lv.labels.map(l => ({ ...l, at: v(l.at, k) })),
    living: { ...lv.living, hazards: lv.living.hazards.map(h => hazard(h, k)), props: lv.living.props.map(p => ({ ...p, ...v(p, k) })), ...(lv.living.wells ? { wells: lv.living.wells.map(q => ({ ...q, ...v(q, k), r: q.r * k })) } : {}) },
    ...(lv.structures ? { structures: lv.structures.map(s => ({ ...s, parts: s.parts.map(p => ({ ...p, x: p.x * k, y: p.y * k, z: p.z * k, hx: p.hx * k, hy: p.hy * k, hz: p.hz * k })) })) } : {}),
    ...(lv.pads ? { pads: lv.pads.map(p => ({ ...p, x: p.x * k, y: p.y * k, z: p.z * k, r: p.r * k, tx: p.tx * k, ty: p.ty * k, tz: p.tz * k })) } : {}),
    ...(lv.rails ? { rails: lv.rails.map(r => ({ ...r, speed: r.speed * 1.25, pts: r.pts.map((p): [number, number, number] => [p[0] * k, p[1] * k, p[2] * k]) })) } : {}),
    ...(lv.nav ? { nav: { isles: lv.nav.isles.map(i => ({ ...i, x: i.x * k, z: i.z * k, r: i.r * k, way: i.way.map((p): [number, number] => [p[0] * k, p[1] * k]) })) } } : {}),
    ...(lv.orbs ? { orbs: lv.orbs.map((p): [number, number] => [p[0] * k, p[1] * k]) } : {}),
  }
}
