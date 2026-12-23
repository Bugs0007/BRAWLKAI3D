// Textures for the effects, all made in code at load: one tiling noise texture and one decal atlas.
import * as THREE from 'three/webgpu'

/** Small seeded random (render only, so every load looks the same). */
export function rand(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

const N = 256

let noise: THREE.DataTexture | null = null
/**
 * Tiling noise, 256 x 256.
 * R: soft cloud noise. G: round cells (1 in the middle of a cell). B: fine ridges. A: cell borders (0 on a crack line).
 */
export function noiseTex(): THREE.DataTexture {
  if (noise) return noise
  const r = rand(7)
  const grid = (n: number): Float32Array => {
    const g = new Float32Array(n * n * 2)
    for (let i = 0; i < n * n; i++) {
      const a = r() * Math.PI * 2
      g[i * 2] = Math.cos(a)
      g[i * 2 + 1] = Math.sin(a)
    }
    return g
  }
  const perlin = (g: Float32Array, n: number, x: number, y: number): number => {
    const X = x * n, Y = y * n
    const i = Math.floor(X), j = Math.floor(Y)
    const fx = X - i, fy = Y - j
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
    const i1 = (i + 1) % n, j1 = (j + 1) % n
    const d = (a: number, b: number, dx: number, dy: number): number => g[(b * n + a) * 2]! * dx + g[(b * n + a) * 2 + 1]! * dy
    const p = d(i, j, fx, fy), q = d(i1, j, fx - 1, fy), s = d(i, j1, fx, fy - 1), t = d(i1, j1, fx - 1, fy - 1)
    return p + (q - p) * u + (s - p + (p - q - s + t) * u) * v
  }
  const cells = (n: number): Float32Array => Float32Array.from({ length: n * n * 2 }, () => r())
  const worley = (c: Float32Array, n: number, x: number, y: number): [number, number] => {
    const X = x * n, Y = y * n
    const i = Math.floor(X), j = Math.floor(Y)
    let a = 9, b = 9
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const k = (((j + dj + n) % n) * n + ((i + di + n) % n)) * 2
      const d = Math.hypot(i + di + c[k]! - X, j + dj + c[k + 1]! - Y)
      if (d < a) {
        b = a
        a = d
      } else if (d < b) b = d
    }
    return [a, b]
  }
  const g4 = grid(4), g8 = grid(8), g16 = grid(16), g32 = grid(32)
  const c6 = cells(6), c5 = cells(5)
  const out = new Uint8Array(N * N * 4)
  const u8 = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, k = (j * N + i) * 4
    const p4 = perlin(g4, 4, x, y), p8 = perlin(g8, 8, x, y), p16 = perlin(g16, 16, x, y), p32 = perlin(g32, 32, x, y)
    const w = worley(c6, 6, x, y)
    const v = worley(c5, 5, x, y)
    out[k] = u8(0.5 + (p4 + p8 * 0.55 + p16 * 0.3) * 0.72)
    out[k + 1] = u8(1 - w[0] * 1.15)
    out[k + 2] = u8(1 - Math.abs(p8 + p16 * 0.6 + p32 * 0.35) * 2.6)
    out[k + 3] = u8((v[1] - v[0]) * 1.8)
  }
  noise = new THREE.DataTexture(out, N, N)
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping
  noise.magFilter = THREE.LinearFilter
  noise.minFilter = THREE.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  return noise
}

export const TILE = { SCORCH: 0, CRACK: 1, FROST: 2, WET: 3, DUST: 4, RUNE: 5 } as const
const T = 384

let atlas: THREE.CanvasTexture | null = null
/** Ground marks, 3 x 2 tiles. Red: how much the mark covers. Green: where it can glow. */
export function decalAtlas(): THREE.CanvasTexture {
  if (atlas) return atlas
  const c = document.createElement('canvas')
  c.width = T * 3
  c.height = T * 2
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'lighter'
  g.lineCap = g.lineJoin = 'round'
  const r = rand(21)
  const at = (tile: number, draw: () => void): void => {
    g.save()
    g.translate((tile % 3) * T, Math.floor(tile / 3) * T)
    g.beginPath()
    g.rect(2, 2, T - 4, T - 4)
    g.clip()
    g.translate(T / 2, T / 2)
    draw()
    g.restore()
  }
  /** a round shape with a rough edge */
  const splat = (rad: number, rough: number, n = 40): void => {
    g.beginPath()
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const d = rad * (1 - rough * r() + (k % 3 === 0 ? rough * 0.9 * r() : 0))
      if (k === 0) g.moveTo(Math.cos(a) * d, Math.sin(a) * d)
      else g.lineTo(Math.cos(a) * d, Math.sin(a) * d)
    }
    g.closePath()
    g.fill()
  }
  /** a jagged line that gets thinner and branches */
  const crack = (x: number, y: number, a: number, len: number, w: number, color: string, depth = 0): void => {
    let px = x, py = y
    const n = Math.max(2, Math.round(len / 16))
    for (let k = 0; k < n; k++) {
      const u = k / n
      a += (r() - 0.5) * 0.75
      const nx = px + Math.cos(a) * (len / n), ny = py + Math.sin(a) * (len / n)
      g.strokeStyle = color
      g.lineWidth = Math.max(0.8, w * (1 - u) * (0.75 + r() * 0.5))
      g.beginPath()
      g.moveTo(px, py)
      g.lineTo(nx, ny)
      g.stroke()
      if (depth < 2 && r() < 0.34) crack(nx, ny, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * (1 - u) * 0.5, w * (1 - u) * 0.6, color, depth + 1)
      px = nx
      py = ny
    }
  }
  at(TILE.SCORCH, () => {
    for (let k = 0; k < 9; k++) {
      g.fillStyle = 'rgba(255,0,0,0.13)'
      splat(T * (0.46 - k * 0.032), 0.32, 46)
    }
    for (let k = 0; k < 26; k++) {
      const a = r() * 6.283, d0 = T * (0.2 + r() * 0.1), d1 = T * (0.36 + r() * 0.12)
      g.strokeStyle = 'rgba(255,0,0,0.3)'
      g.lineWidth = 3 + r() * 8
      g.beginPath()
      g.moveTo(Math.cos(a) * d0, Math.sin(a) * d0)
      g.lineTo(Math.cos(a) * d1, Math.sin(a) * d1)
      g.stroke()
    }
    for (let k = 0; k < 24; k++) {
      const a = r() * 6.283, d = T * 0.3 * Math.sqrt(r())
      crack(Math.cos(a) * d, Math.sin(a) * d, r() * 6.283, 26 + r() * 36, 4, 'rgba(0,255,0,0.8)', 1)
    }
  })
  at(TILE.CRACK, () => {
    g.fillStyle = 'rgba(255,0,0,0.35)'
    splat(T * 0.13, 0.4, 14)
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * 6.283 + r() * 0.4
      const len = T * (0.3 + r() * 0.17)
      const seed = r
      void seed
      crack(Math.cos(a) * 12, Math.sin(a) * 12, a, len, 13, 'rgb(255,140,0)')
    }
    // broken ring: plates that lifted
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283 + r() * 0.3, d = T * (0.17 + r() * 0.07)
      crack(Math.cos(a) * d, Math.sin(a) * d, a + 1.57, T * 0.13, 6, 'rgb(230,90,0)', 1)
    }
  })
  at(TILE.FROST, () => {
    for (let k = 0; k < 6; k++) {
      g.fillStyle = 'rgba(255,0,0,0.12)'
      splat(T * (0.47 - k * 0.03), 0.14, 60)
    }
    // feather crystals that grow outward
    const feather = (x: number, y: number, a: number, len: number, w: number): void => {
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len
      g.strokeStyle = 'rgba(120,255,0,0.75)'
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(ex, ey)
      g.stroke()
      if (len < 16) return
      for (let i = 1; i < 6; i++) {
        const u = i / 6, l = len * 0.38 * (1 - u * 0.7)
        for (const s of [-1, 1]) feather(x + (ex - x) * u, y + (ey - y) * u, a + s * 1.05, l, w * 0.6)
      }
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * 6.283 + r() * 0.2
      feather(Math.cos(a) * T * 0.05, Math.sin(a) * T * 0.05, a, T * (0.34 + r() * 0.08), 4)
    }
  })
  at(TILE.WET, () => {
    g.fillStyle = 'rgb(200,0,0)'
    splat(T * 0.3, 0.25, 30)
    for (let k = 0; k < 40; k++) {
      const a = r() * 6.283, d = T * (0.26 + r() * 0.2), s = 3 + r() * 14 * (1 - d / (T * 0.5))
      g.beginPath()
      g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * 1.9, s, a, 0, 6.283)
      g.fill()
    }
  })
  at(TILE.DUST, () => {
    for (let k = 0; k < 90; k++) {
      const a = r() * 6.283, d0 = T * (0.1 + r() * 0.15), d1 = T * (0.3 + r() * 0.17)
      g.strokeStyle = 'rgba(255,0,0,0.22)'
      g.lineWidth = 2 + r() * 10
      g.beginPath()
      g.moveTo(Math.cos(a) * d0, Math.sin(a) * d0)
      g.lineTo(Math.cos(a) * d1, Math.sin(a) * d1)
      g.stroke()
    }
  })
  at(TILE.RUNE, () => {
    const ring = (d: number, w: number): void => {
      g.strokeStyle = 'rgb(120,255,0)'
      g.lineWidth = w
      g.beginPath()
      g.arc(0, 0, d * T, 0, 6.283)
      g.stroke()
    }
    ring(0.46, 7)
    ring(0.425, 2.5)
    ring(0.3, 4)
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * 6.283
      g.lineWidth = k % 4 === 0 ? 5 : 2
      g.beginPath()
      g.moveTo(Math.cos(a) * T * 0.425, Math.sin(a) * T * 0.425)
      g.lineTo(Math.cos(a) * T * (k % 4 === 0 ? 0.39 : 0.405), Math.sin(a) * T * (k % 4 === 0 ? 0.39 : 0.405))
      g.stroke()
    }
    // eight wedges between the rings
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(Math.cos(a) * T * 0.31, Math.sin(a) * T * 0.31)
      g.lineTo(Math.cos(a + 0.2) * T * 0.375, Math.sin(a + 0.2) * T * 0.375)
      g.lineTo(Math.cos(a + 0.4) * T * 0.31, Math.sin(a + 0.4) * T * 0.31)
      g.stroke()
    }
  })
  atlas = new THREE.CanvasTexture(c)
  atlas.flipY = false
  atlas.anisotropy = 4
  return atlas
}
