// Banners in the four element colours. One mesh, one painted texture, wind in the vertex shader.
import { Boom, boomNode } from './arch-boom'
import * as THREE from 'three/webgpu'
import { attribute, mix, positionLocal, sin, smoothstep, texture, time, uv, vec3 } from 'three/tsl'
import { nz } from './nature-common'
import { positionWorld, type N } from './nature-tsl'
import { marks, pushV } from './react-field'
import type { P3 } from './arch-kit'

const BG = ['#c5341f', '#1f6fb5', '#8a6a2c', '#2f9a84'] // fire, water, earth, air
const FG = ['#ffd98a', '#d6f3ff', '#ffe9bd', '#eafff4']

function paintEmblem(g: CanvasRenderingContext2D, k: number, cx: number, cy: number, r: number): void {
  g.save()
  g.translate(cx, cy)
  g.scale(r, r)
  g.fillStyle = g.strokeStyle = FG[k]!
  g.lineWidth = 0.13
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  g.arc(0, 0, 1.12, 0, 7)
  g.stroke()
  g.beginPath()
  if (k === 0) {
    g.moveTo(0, -0.85)
    g.bezierCurveTo(0.15, -0.35, 0.72, -0.1, 0.55, 0.42)
    g.bezierCurveTo(0.42, 0.86, -0.42, 0.86, -0.55, 0.42)
    g.bezierCurveTo(-0.65, 0.05, -0.35, -0.1, -0.32, -0.42)
    g.bezierCurveTo(-0.1, -0.3, -0.02, -0.55, 0, -0.85)
    g.fill()
    g.fillStyle = BG[k]!
    g.beginPath()
    g.moveTo(0.05, -0.05)
    g.bezierCurveTo(0.4, 0.3, 0.25, 0.62, 0, 0.62)
    g.bezierCurveTo(-0.28, 0.62, -0.25, 0.3, 0.05, -0.05)
    g.fill()
  } else if (k === 1) {
    for (let i = 0; i < 3; i++) {
      const y = -0.42 + i * 0.42
      g.beginPath()
      g.moveTo(-0.72, y + 0.1)
      g.bezierCurveTo(-0.45, y - 0.32, -0.2, y - 0.28, 0, y)
      g.bezierCurveTo(0.2, y + 0.28, 0.45, y + 0.26, 0.72, y - 0.1)
      g.stroke()
    }
  } else if (k === 2) {
    g.moveTo(-0.8, 0.5)
    g.lineTo(-0.2, -0.65)
    g.lineTo(0.12, -0.05)
    g.lineTo(0.32, -0.36)
    g.lineTo(0.8, 0.5)
    g.closePath()
    g.fill()
  } else {
    for (let q = 0; q < 3; q++) {
      g.rotate((Math.PI * 2) / 3)
      g.beginPath()
      for (let i = 0; i <= 20; i++) {
        const a = i * 0.16
        const rr = 0.12 + i * 0.033
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      g.stroke()
    }
  }
  g.restore()
}

function atlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const g = c.getContext('2d')!
  for (let k = 0; k < 4; k++) {
    const x = k * 256
    g.save()
    g.beginPath()
    g.rect(x, 0, 256, 1024)
    g.clip()
    g.fillStyle = BG[k]!
    g.fillRect(x, 0, 256, 1024)
    // woven light and dark folds
    for (let i = 0; i < 26; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,240,210,0.05)' : 'rgba(20,0,40,0.07)'
      g.fillRect(x + ((i * 97) % 256), 0, 14 + ((i * 31) % 26), 1024)
    }
    const sh = g.createLinearGradient(0, 0, 0, 1024)
    sh.addColorStop(0, 'rgba(20,0,30,0.38)')
    sh.addColorStop(0.16, 'rgba(20,0,30,0)')
    sh.addColorStop(1, 'rgba(255,220,160,0.14)')
    g.fillStyle = sh
    g.fillRect(x, 0, 256, 1024)
    // border and pattern bands
    g.strokeStyle = FG[k]!
    g.lineWidth = 9
    g.strokeRect(x + 17, 20, 222, 984)
    g.lineWidth = 3
    g.strokeRect(x + 30, 33, 196, 958)
    g.fillStyle = FG[k]!
    for (const y of [70, 900]) for (let i = 0; i < 6; i++) {
      g.beginPath()
      g.moveTo(x + 48 + i * 32, y + 22)
      g.lineTo(x + 64 + i * 32, y)
      g.lineTo(x + 80 + i * 32 - 2, y + 22)
      g.lineTo(x + 64 + i * 32, y + 44)
      g.fill()
    }
    paintEmblem(g, k, x + 128, 330, 68)
    // brush strokes that suggest writing, no real text
    g.lineWidth = 15
    g.lineCap = 'round'
    g.globalAlpha = 0.9
    for (let i = 0; i < 4; i++) {
      const y = 520 + i * 88
      const q = (k * 7 + i * 5) % 4
      g.beginPath()
      g.moveTo(x + 84, y)
      g.lineTo(x + 172, y - 6)
      g.moveTo(x + 128, y - 24)
      g.quadraticCurveTo(x + 126, y + 20, x + 92 - q * 4, y + 44)
      if (q > 0) {
        g.moveTo(x + 134, y + 8)
        g.quadraticCurveTo(x + 156, y + 30, x + 176, y + 42)
      }
      if (q > 1) {
        g.moveTo(x + 100, y + 22)
        g.lineTo(x + 158, y + 20)
      }
      g.stroke()
    }
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** p: middle of the top edge. dir: unit vector along the top edge (x, z). loose: how far the wind moves it. */
export type Banner = { p: P3; dir: [number, number]; w: number; h: number; kind: number; loose: number }

export function buildBanners(list: Banner[]): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [], win: number[] = [], idx: number[] = []
  const NX = 4, NY = 14
  list.forEach((b, i) => {
    const base = pos.length / 3
    for (let j = 0; j <= NY; j++) for (let k = 0; k <= NX; k++) {
      const s = k / NX - 0.5, t = j / NY
      const tail = t === 1 ? -Math.abs(s) * 0.5 * b.w : 0 // swallow tail
      pos.push(b.p[0] + b.dir[0] * s * b.w, b.p[1] - t * b.h - tail * -0.9, b.p[2] + b.dir[1] * s * b.w)
      nor.push(-b.dir[1], 0, b.dir[0])
      uvs.push((b.kind + 0.5 + s) / 4, 1 - t)
      win.push(t * b.loose, i * 1.9, -b.dir[1], b.dir[0])
    }
    for (let j = 0; j < NY; j++) for (let k = 0; k < NX; k++) {
      const a = base + j * (NX + 1) + k
      idx.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('wind', new THREE.Float32BufferAttribute(win, 4))
  g.setIndex(idx)
  const map = atlas()
  const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95 })
  const w = attribute<'vec4'>('wind', 'vec4')
  const y = uv().y
  const wave = sin(time.mul(2.1).add(w.y).add(y.mul(7))).mul(0.6).add(sin(time.mul(3.7).add(w.y.mul(2)).add(y.mul(13)).add(uv().x.mul(20))).mul(0.25)).add(0.35)
  const push = wave.mul(w.x)
  // blasts and wind throw the cloth
  const gu = pushV(positionLocal.xz)
  const k = uv().y.oneMinus().pow(1.4).mul(1.5).mul(w.x.mul(4).add(0.35).min(1))
  mat.userData.boom = Boom.current !== null
  mat.positionNode = boomNode(positionLocal.add(vec3(w.z, 0, w.w).mul(push)).add(vec3(0, w.x.mul(push).mul(0.12), 0)).add(vec3(gu.x, gu.length().mul(0.35), gu.y).mul(k)) as N)
  const c = texture(map, uv()).rgb
  const f = marks((positionWorld as N).xz)
  const n = nz((positionWorld as N).xy.add((positionWorld as N).z).mul(0.12))
  mat.colorNode = mix(mix(c.mul(wave.mul(0.22).add(0.86)), vec3(0.03, 0.02, 0.02), smoothstep(0.1, 0.5, f.x.add(n.g.sub(0.5).mul(0.5))).mul(0.9)), vec3(0.6, 0.8, 0.95), smoothstep(0.1, 0.5, f.y.add(n.g.sub(0.5).mul(0.4))).mul(0.6)).mul(smoothstep(0.1, 0.6, f.z).mul(-0.45).add(1))
  mat.emissiveNode = c.mul(0.1)
  const m = new THREE.Mesh(Boom.current ? Boom.current.cut(g, 1.6, (NX + 1) * (NY + 1)) : g, mat)
  m.castShadow = m.receiveShadow = true
  m.frustumCulled = false
  m.name = 'banners'
  return m
}
