// Solid parts. The builders make houses out of boxes, posts and curved sheets, and many of them have no back, no end and no inside:
// nobody sees that while the house stands. When it breaks, everybody sees it: thin gray sheets and empty pipes. So before a mesh is
// cut into pieces this file makes a closed body out of every part: a sheet gets a back and a rim, a pipe gets ends, and a large part is
// cut through by planes, with a rough broken face on both sides of each cut. Runs one time, when the map is built.
import * as THREE from 'three/webgpu'
import { L } from './arch-tex'

/** thickness that a sheet gets, metres, by material (functions: arch-tex.ts loads after this file) */
const thick = (): Partial<Record<number, number>> => ({ [L.STONE]: 0.16, [L.BLOCK]: 0.16, [L.BRICK]: 0.16, [L.PLASTER]: 0.12, [L.TILE]: 0.06, [L.GOLD]: 0.03, [L.GLOW]: 0.02, [L.CLOTH]: 0 })
/** the inside of painted wood is raw wood, the inside of a glazed tile is clay */
const raws = (): Partial<Record<number, readonly [number, number, number, number]>> => ({
  [L.PAINT]: [L.WOOD, 0.62, 0.36, 0.17], [L.WOOD]: [L.WOOD, 0.62, 0.38, 0.2], [L.PLANK]: [L.WOOD, 0.6, 0.38, 0.2], [L.TILE]: [L.STONE, 0.5, 0.2, 0.1], [L.GOLD]: [L.WOOD, 0.55, 0.34, 0.16],
})
const PAIR = 2 ** 26 // two corner numbers in one key
const TINY = 0.35 // smaller parts stay as they are
export type Solid = { g: THREE.BufferGeometry; part: Int32Array; parts: number }

/** cell: size of the pieces of a large part. big: is this part cut? (its longest side, its triangles) */
export function solidParts(src: THREE.BufferGeometry, cell: number, big: (size: number, tris: number) => boolean): Solid {
  const THICK = thick(), RAW = raws()
  const names = Object.keys(src.attributes)
  const sizes = names.map(k => src.getAttribute(k).itemSize)
  const data = names.map(k => Array.from(src.getAttribute(k).array as ArrayLike<number>))
  const P = data[names.indexOf('position')]!, M = data[names.indexOf('normal')]!, iUv = names.indexOf('uv'), iCol = names.indexOf('color'), iLay = names.indexOf('lay')
  const n0 = P.length / 3
  const I = src.getIndex() ? Array.from(src.getIndex()!.array) : Array.from({ length: n0 }, (_, i) => i)

  // corners at one place are one corner
  const same: number[] = new Array<number>(n0)
  {
    const at = new Map<number, number>()
    for (let i = 0; i < n0; i++) {
      const k = ((Math.round(P[i * 3]! * 500) + 65536) * 131072 + Math.round(P[i * 3 + 1]! * 500) + 65536) * 131072 + Math.round(P[i * 3 + 2]! * 500) + 65536
      let j = at.get(k)
      if (j === undefined) at.set(k, (j = i))
      same[i] = j
    }
  }
  const root = new Int32Array(n0).map((_, i) => i)
  const find = (i: number): number => {
    while (root[i] !== i) i = root[i] = root[root[i]!]!
    return i
  }
  for (let t = 0; t < I.length; t += 3) {
    const a = find(same[I[t]!]!)
    root[find(same[I[t + 1]!]!)] = a
    root[find(same[I[t + 2]!]!)] = a
  }
  const parts = new Map<number, number[]>()
  for (let t = 0; t < I.length; t += 3) {
    const r = find(same[I[t]!]!), l = parts.get(r)
    if (l) l.push(I[t]!, I[t + 1]!, I[t + 2]!)
    else parts.set(r, [I[t]!, I[t + 1]!, I[t + 2]!])
  }

  // --- new corners
  const copy = (v: number): number => {
    const j = same.length
    for (let q = 0; q < data.length; q++) for (let k = 0, m = sizes[q]!; k < m; k++) data[q]!.push(data[q]![v * m + k]!)
    same.push(same[v]!)
    return j
  }
  const place = (v: number, x: number, y: number, z: number): void => {
    P[v * 3] = x
    P[v * 3 + 1] = y
    P[v * 3 + 2] = z
  }
  const look = (v: number, x: number, y: number, z: number): void => {
    const l = Math.hypot(x, y, z) || 1
    M[v * 3] = x / l
    M[v * 3 + 1] = y / l
    M[v * 3 + 2] = z / l
  }
  /** a corner of the broken inside: raw material, flat light, own place on the texture */
  const inner = (from: number, x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    const v = copy(from)
    place(v, x, y, z)
    look(v, nx, ny, nz)
    if (iUv >= 0) {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz)
      data[iUv]![v * 2] = (ax > ay && ax > az ? z : x) * 0.5
      data[iUv]![v * 2 + 1] = (ay > ax && ay > az ? z : y) * 0.5
    }
    const raw = iLay >= 0 ? RAW[data[iLay]![v]!] : undefined
    if (raw) data[iLay]![v] = raw[0]
    if (iCol >= 0) {
      const m = sizes[iCol]!, c = data[iCol]!
      if (raw) for (let k = 0; k < 3; k++) c[v * m + k] = raw[k + 1]!
      else for (let k = 0; k < 3; k++) c[v * m + k] = Math.min(1, c[v * m + k]! * 0.82)
    }
    return v
  }
  const X = [0, 0, 0], cross = (a: number, b: number, c: number): number => {
    const ux = P[b * 3]! - P[a * 3]!, uy = P[b * 3 + 1]! - P[a * 3 + 1]!, uz = P[b * 3 + 2]! - P[a * 3 + 2]!
    const vx = P[c * 3]! - P[a * 3]!, vy = P[c * 3 + 1]! - P[a * 3 + 1]!, vz = P[c * 3 + 2]! - P[a * 3 + 2]!
    X[0] = uy * vz - uz * vy
    X[1] = uz * vx - ux * vz
    X[2] = ux * vy - uy * vx
    return Math.hypot(X[0], X[1], X[2])
  }
  const hash = (a: number, b: number): number => {
    const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
    return s - Math.floor(s)
  }

  /** Close holes: edges run around the hole in the way of the triangles next to it. The lid is a low rough hill. out: gets the triangles. */
  const lid = (edges: [number, number][], out: number[], dir?: readonly number[], bump = 0): void => {
    const next = new Map<number, [number, number][]>()
    for (const e of edges) {
      const k = same[e[0]]!, l = next.get(k)
      if (l) l.push(e)
      else next.set(k, [e])
    }
    for (const e0 of edges) {
      const l0 = next.get(same[e0[0]]!)
      if (!l0 || !l0.includes(e0)) continue
      const loop: number[] = []
      let e: [number, number] | undefined = e0
      while (e) {
        const l = next.get(same[e[0]]!)!
        l.splice(l.indexOf(e), 1)
        loop.push(e[0])
        const q: [number, number][] | undefined = next.get(same[e[1]]!)
        if (!q || q.length === 0) {
          if (same[e[1]] !== same[loop[0]!]) loop.push(e[1])
          e = undefined
        } else e = q[0]
      }
      if (loop.length < 3) continue
      let x = 0, y = 0, z = 0, long = 0, area = 0
      for (const v of loop) {
        x += P[v * 3]! / loop.length
        y += P[v * 3 + 1]! / loop.length
        z += P[v * 3 + 2]! / loop.length
      }
      const mid = inner(loop[0]!, x, y, z, 0, 1, 0)
      let nx = 0, ny = 0, nz = 0
      loop.forEach((v, i) => {
        const w = loop[(i + 1) % loop.length]!
        area += cross(w, v, mid) / 2
        nx += X[0]!
        ny += X[1]!
        nz += X[2]!
        long = Math.max(long, Math.hypot(P[v * 3]! - x, P[v * 3 + 1]! - y, P[v * 3 + 2]! - z))
      })
      if (area < 1e-4) continue
      const nl = Math.hypot(nx, ny, nz) || 1, wide = area / Math.max(0.05, long * 2)
      const h = dir ? bump * Math.min(0.16, wide * 0.55) : -Math.min(0.1, wide * 0.3), d = dir ?? [nx / nl, ny / nl, nz / nl]
      x += d[0]! * h
      y += d[1]! * h
      z += d[2]! * h
      // the light on it is uneven, like on a broken stone
      const ring = loop.map((v, i) => inner(v, P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!, d[0]! + (hash(v, i) - 0.5) * 0.9, d[1]! + (hash(i, v) - 0.5) * 0.9, d[2]! + (hash(v, i + 7) - 0.5) * 0.9))
      const top = inner(loop[0]!, x, y, z, d[0]!, d[1]!, d[2]!)
      same[top] = top
      ring.forEach((v, i) => {
        const w = ring[(i + 1) % ring.length]!
        if (cross(w, v, top) > 1e-7) out.push(w, v, top)
      })
    }
  }

  /** Edges that only one triangle uses. */
  const open = (T: readonly number[]): [number, number][] => {
    const seen = new Map<number, [number, number] | null>()
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = T[t + k]!, b = T[t + ((k + 1) % 3)]!, i = same[a]!, j = same[b]!
      if (i === j) continue
      const key = i < j ? i * PAIR + j : j * PAIR + i
      seen.set(key, seen.has(key) ? null : [a, b])
    }
    return [...seen.values()].filter((e): e is [number, number] => e !== null)
  }

  /** A sheet gets a back and a rim, everything else gets lids. */
  const close = (T: number[], size: number): number[] => {
    const rim = open(T)
    if (rim.length < 2) return T
    let sx = 0, sy = 0, sz = 0, all = 0
    const nor = new Map<number, [number, number, number]>()
    for (let t = 0; t < T.length; t += 3) {
      all += cross(T[t]!, T[t + 1]!, T[t + 2]!)
      sx += X[0]!
      sy += X[1]!
      sz += X[2]!
      for (let k = 0; k < 3; k++) {
        const w = same[T[t + k]!]!, q = nor.get(w)
        if (q) for (let c = 0; c < 3; c++) q[c]! += X[c]!
        else nor.set(w, [X[0]!, X[1]!, X[2]!])
      }
    }
    const out = T.slice()
    if (all < 1e-6) return T
    if (Math.hypot(sx, sy, sz) / all < 0.5) {
      lid(rim, out)
      return out
    }
    const deep = Math.min(size * 0.25, size < 2.4 && iLay >= 0 && data[iLay]![T[0]!] === L.TILE ? 0 : iLay >= 0 ? THICK[data[iLay]![T[0]!]!] ?? 0.05 : 0.06)
    if (deep <= 0) return T
    const back = new Map<number, number>()
    const behind = (v: number): number => {
      let j = back.get(v)
      if (j !== undefined) return j
      const q = nor.get(same[v]!)!, l = Math.hypot(q[0], q[1], q[2]) || 1
      j = copy(v)
      place(j, P[v * 3]! - (q[0] / l) * deep, P[v * 3 + 1]! - (q[1] / l) * deep, P[v * 3 + 2]! - (q[2] / l) * deep)
      look(j, -M[v * 3]!, -M[v * 3 + 1]!, -M[v * 3 + 2]!)
      const w = same[v]!, first = back.get(-1 - w)
      if (first === undefined) {
        back.set(-1 - w, j)
        same[j] = j
      } else same[j] = first
      back.set(v, j)
      return j
    }
    for (let t = 0; t < T.length; t += 3) out.push(behind(T[t]!), behind(T[t + 2]!), behind(T[t + 1]!))
    for (const [a, b] of rim) {
      const a1 = behind(a), b1 = behind(b)
      if (cross(b, a, a1) < 1e-8) continue
      const n = [X[0]!, X[1]!, X[2]!] as const
      const q = [b, a, a1, b1].map(v => inner(v, P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!, ...n))
      out.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!)
    }
    return out
  }

  /** Cut a body at a plane into two closed bodies. */
  const halve = (T: readonly number[], axis: number, at: number, seed: number): [number[], number[]] => {
    const lo: number[] = [], hi: number[] = [], el: [number, number][] = [], eh: [number, number][] = []
    const made = new Map<number, number>(), spot = new Map<number, number>()
    const meet = (a: number, b: number): number => {
      const k = a < b ? a * PAIR + b : b * PAIR + a, was = made.get(k)
      if (was !== undefined) return was
      const flip = same[a]! > same[b]!, p = flip ? b : a, q = flip ? a : b
      const u = (at - P[p * 3 + axis]!) / (P[q * 3 + axis]! - P[p * 3 + axis]!)
      const j = copy(p)
      for (let d = 0; d < data.length; d++) {
        if (d === iLay) continue
        const m = sizes[d]!, D = data[d]!
        for (let c = 0; c < m; c++) D[j * m + c] = D[p * m + c]! + (D[q * m + c]! - D[p * m + c]!) * u
      }
      P[j * 3 + axis] = at
      const s = same[p]! * PAIR + same[q]!, w = spot.get(s)
      if (w === undefined) {
        spot.set(s, j)
        same[j] = j
      } else same[j] = w
      made.set(k, j)
      return j
    }
    for (let t = 0; t < T.length; t += 3) {
      const v = [T[t]!, T[t + 1]!, T[t + 2]!], s = v.map(q => P[q * 3 + axis]! >= at)
      const up = Number(s[0]) + Number(s[1]) + Number(s[2])
      if (up === 0) lo.push(...v)
      else if (up === 3) hi.push(...v)
      else {
        // one corner stands alone
        const k = s.findIndex(q => q === (up === 1)), a = v[k]!, b = v[(k + 1) % 3]!, c = v[(k + 2) % 3]!
        const ab = meet(a, b), ac = meet(a, c)
        const one = up === 1 ? hi : lo, two = up === 1 ? lo : hi
        one.push(a, ab, ac)
        two.push(ab, b, c, ab, c, ac)
        if (same[ab] === same[ac]) continue
        ;(up === 1 ? eh : el).push([ab, ac])
        ;(up === 1 ? el : eh).push([ac, ab])
      }
    }
    // both faces of the break fit together: a hill on one side is a hollow on the other
    const d = [0, 0, 0]
    d[axis] = 1
    const bump = hash(seed, at) * 2 - 1
    lid(el, lo, d, bump)
    lid(eh, hi, [-d[0]!, -d[1]!, -d[2]!], -bump)
    return [lo, hi]
  }

  // --- all parts
  const done: number[][] = []
  let no = 0
  for (const [, T0] of parts) {
    no++
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (const v of T0) for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, P[v * 3 + k]!)
      hi[k] = Math.max(hi[k]!, P[v * 3 + k]!)
    }
    const size = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!)
    if (size < TINY) {
      done.push(T0)
      continue
    }
    const cut = big(size, T0.length / 3)
    let list = [close(T0, size)]
    // through the two long sides only: a third set of planes makes slices that nobody sees
    const ext = [hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!], thin = ext.indexOf(Math.min(...ext))
    if (cut) for (let k = 0; k < 3; k++) {
      if (k === thin && ext[k]! < cell * 2.5) continue
      const m = Math.max(1, Math.round((hi[k]! - lo[k]!) / cell))
      for (let i = 1; i < m; i++) {
        const next: number[][] = []
        for (const T of list) {
          let a = 1e9, b = -1e9
          for (const v of T) {
            const q = P[v * 3 + k]!
            if (q < a) a = q
            if (q > b) b = q
          }
          // no two breaks in one line: every piece has its own
          const at = lo[k]! + ((i + (hash(no * 3 + k, i + Math.round(P[T[0]! * 3 + ((k + 1) % 3)]! * 2)) - 0.5) * 0.45) / m) * (hi[k]! - lo[k]!)
          if (at <= a + 0.05 || at >= b - 0.05) next.push(T)
          else next.push(...halve(T, k, at, no).filter(q => q.length > 0))
        }
        list = next
      }
    }
    done.push(...list)
  }

  // --- write it down: every part has its own corners
  let count = 0
  const from: number[] = [], part: number[] = [], idx: number[] = []
  done.forEach((T, p) => {
    const map = new Map<number, number>()
    for (const v of T) {
      let j = map.get(v)
      if (j === undefined) {
        map.set(v, (j = count++))
        from.push(v)
        part.push(p)
      }
      idx.push(j)
    }
  })
  const g = new THREE.BufferGeometry()
  names.forEach((name, q) => {
    const m = sizes[q]!, d = data[q]!, o = new Float32Array(count * m)
    for (let i = 0; i < count; i++) for (let k = 0; k < m; k++) o[i * m + k] = d[from[i]! * m + k]!
    g.setAttribute(name, new THREE.BufferAttribute(o, m))
  })
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
  return { g, part: Int32Array.from(part), parts: done.length }
}
