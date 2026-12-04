// Materials as data (docs/specs/materials.json). Chunk HP is in joules per m3.
import spec from '../../../docs/specs/materials.json'

export type Material = { density: number; hp: number; fracture: number; leaf: number; flammable: boolean; meltable: boolean; sound: string; particle: string }
export const MATERIAL_IDS = ['stone', 'brick', 'wood', 'glass', 'ice', 'metal', 'dirt', 'concrete'] as const
export type MaterialId = (typeof MATERIAL_IDS)[number]
export const MAT: Material[] = MATERIAL_IDS.map(id => (spec as unknown as Record<string, Material>)[id]!)
export const matIndex = (id: MaterialId): number => MATERIAL_IDS.indexOf(id)

/** Gameplay mass in kg per body class. */
export const MASS = { slim: 60, normal: 75, heavy: 110 } as const
export type BodyClass = keyof typeof MASS

/** Kinetic energy normal to a surface: 1/2 m v^2 (joules). */
export const energyOf = (mass: number, vn: number): number => 0.5 * mass * vn * vn
