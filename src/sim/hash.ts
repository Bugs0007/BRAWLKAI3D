// FNV-1a over a canonical walk of plain data. Keys are sorted, so object
// insertion order never changes the hash. Numbers hash by their exact bits.
const f64 = new Float64Array(1)
const u32 = new Uint32Array(f64.buffer)

function mix(h: number, x: number): number {
  return Math.imul(h ^ x, 0x01000193) >>> 0
}

function walk(h: number, v: unknown): number {
  if (v === null || v === undefined) return mix(h, 0)
  switch (typeof v) {
    case 'number':
      f64[0] = v
      return mix(mix(mix(h, 1), u32[0]!), u32[1]!)
    case 'boolean':
      return mix(mix(h, 2), v ? 1 : 0)
    case 'string': {
      h = mix(h, 3)
      for (let i = 0; i < v.length; i++) h = mix(h, v.charCodeAt(i))
      return h
    }
    case 'object': {
      if (Array.isArray(v) || ArrayBuffer.isView(v)) {
        const a = v as ArrayLike<unknown>
        h = mix(mix(h, 4), a.length)
        for (let i = 0; i < a.length; i++) h = walk(h, a[i])
        return h
      }
      const o = v as Record<string, unknown>
      const keys = Object.keys(o).sort()
      h = mix(mix(h, 5), keys.length)
      for (const k of keys) h = walk(walk(h, k), o[k])
      return h
    }
    default:
      throw new Error(`hash: cannot hash ${typeof v}`)
  }
}

export function hashState(v: unknown): string {
  return walk(0x811c9dc5, v).toString(16).padStart(8, '0')
}
