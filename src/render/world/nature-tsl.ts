// The TSL functions this scenery uses, typed loosely: the strict three.js types do not cover graphs built from helper functions.
import * as TSL from 'three/tsl'
import { WORLD_K } from '../../sim/level/scale'

// biome-ignore lint: see above
export type N = any
type F = (...a: N[]) => N
export const abs = TSL.abs as unknown as F
export const atan = TSL.atan as unknown as F
export const attribute = TSL.attribute as unknown as F
/** positionWorld and cameraPosition are in map units here: the scenery is drawn in a group that is scaled by WORLD_K */
export const cameraPosition = (TSL.cameraPosition as unknown as N).div(WORLD_K)
export const cameraWorldMatrix = TSL.cameraWorldMatrix as unknown as N
export const clamp = TSL.clamp as unknown as F
export const cos = TSL.cos as unknown as F
export const cross = TSL.cross as unknown as F
export const dot = TSL.dot as unknown as F
export const float = TSL.float as unknown as F
export const floor = TSL.floor as unknown as F
export const fract = TSL.fract as unknown as F
export const hash = TSL.hash as unknown as F
export const max = TSL.max as unknown as F
export const min = TSL.min as unknown as F
export const mix = TSL.mix as unknown as F
export const normalWorldGeometry = TSL.normalWorldGeometry as unknown as N
export const normalize = TSL.normalize as unknown as F
export const positionLocal = TSL.positionLocal as unknown as N
export const positionWorld = (TSL.positionWorld as unknown as N).div(WORLD_K)
export const pow = TSL.pow as unknown as F
export const reflect = TSL.reflect as unknown as F
export const sin = TSL.sin as unknown as F
export const smoothstep = TSL.smoothstep as unknown as F
export const step = TSL.step as unknown as F
export const texture = TSL.texture as unknown as F
export const transformNormalToView = TSL.transformNormalToView as unknown as F
export const uniform = TSL.uniform as unknown as F
export const uniformArray = TSL.uniformArray as unknown as F
export const varying = TSL.varying as unknown as F
export const vec2 = TSL.vec2 as unknown as F
export const vec3 = TSL.vec3 as unknown as F
export const vec4 = TSL.vec4 as unknown as F
