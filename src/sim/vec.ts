// Small 3D vector helpers on plain objects. Sim-only, deterministic.
export type V3 = { x: number; y: number; z: number }

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z })
export const copy = (a: V3): V3 => ({ x: a.x, y: a.y, z: a.z })
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
export const scale = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s })
export const madd = (a: V3, b: V3, s: number): V3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s })
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z
export const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})
export const lenSq = (a: V3): number => a.x * a.x + a.y * a.y + a.z * a.z
export const len = (a: V3): number => Math.sqrt(lenSq(a))
export function norm(a: V3): V3 {
  const l = len(a)
  return l > 1e-12 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 0 }
}
export const hlen = (a: V3): number => Math.sqrt(a.x * a.x + a.z * a.z)
export function set(a: V3, x: number, y: number, z: number): void {
  a.x = x
  a.y = y
  a.z = z
}
