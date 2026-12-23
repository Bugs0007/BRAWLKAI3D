// Grey-box arena meshes, built from the sim's level geometry. One-metre grid
// texture in world space on every surface, so distances read at a glance.
import * as THREE from 'three/webgpu'
import type { Level } from '../sim/level/greybox'
import { solidMaterial } from './world/arch-tex'

function gridTexture(): THREE.CanvasTexture {
  const s = 256
  const c = document.createElement('canvas')
  c.width = s
  c.height = s
  const g = c.getContext('2d')!
  g.fillStyle = '#c9ccd2'
  g.fillRect(0, 0, s, s)
  g.fillStyle = '#b9bcc3'
  g.fillRect(0, 0, s / 2, s / 2)
  g.fillRect(s / 2, s / 2, s / 2, s / 2)
  g.strokeStyle = '#8d929b'
  g.lineWidth = 4
  g.strokeRect(0, 0, s, s)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** World-space UVs: 1 unit = 1 m, picked by the dominant normal axis. */
function worldUVs(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position')
  const nor = geo.getAttribute('normal')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i))
    let u: number, v: number
    if (ay >= ax && ay >= az) {
      u = x
      v = z
    } else if (ax >= az) {
      u = z
      v = y
    } else {
      u = x
      v = y
    }
    uv[i * 2] = u * 0.5
    uv[i * 2 + 1] = v * 0.5
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export type ArenaView = { group: THREE.Group; collidables: THREE.Object3D[]; edges: THREE.Group; obbMeshes: THREE.Mesh[]; terrainGeo: THREE.BufferGeometry; boxMat: THREE.Material; /** finished maps: the scenery redraws its own ground after a crater */ onTerrain?: () => void }

/** Material of a solid by surface (wood houses, ice walls). */
const surfaceMats = new Map<string, THREE.Material>()
export function surfaceMat(surface: string, base: THREE.Material): THREE.Material {
  // the grey-box maps keep their grid; finished maps get carved stone
  if (surface !== 'wood' && surface !== 'ice' && (base as THREE.MeshStandardMaterial).map) return base
  // one material per surface: a new one per wall was a shader build (a hitch) at the first raise
  let m = surfaceMats.get(surface)
  if (!m) {
    m = solidMaterial(surface === 'wood' || surface === 'ice' ? surface : 'stone')
    surfaceMats.set(surface, m)
  }
  return m
}

export function buildArena(level: Level): ArenaView {
  const group = new THREE.Group()
  group.name = 'arena'
  const tex = gridTexture()
  const ground = new THREE.MeshStandardMaterial({ map: tex, color: 0x8f969f, roughness: 0.95 })
  const boxMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xd8dbe0, roughness: 0.85 })
  const collidables: THREE.Object3D[] = []

  // heightfield, split along the same diagonal as the sim
  const hf = level.geo.hf
  const w = hf.nx + 1
  const positions = new Float32Array(w * (hf.nz + 1) * 3)
  for (let j = 0; j <= hf.nz; j++)
    for (let i = 0; i <= hf.nx; i++) {
      const k = (j * w + i) * 3
      positions[k] = hf.ox + i * hf.cell
      positions[k + 1] = hf.h[j * w + i]!
      positions[k + 2] = hf.oz + j * hf.cell
    }
  const index: number[] = []
  for (let j = 0; j < hf.nz; j++)
    for (let i = 0; i < hf.nx; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1
      index.push(a, c, b, d, b, c)
    }
  const hgeo = new THREE.BufferGeometry()
  hgeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  hgeo.setIndex(index)
  hgeo.computeVertexNormals()
  worldUVs(hgeo)
  const terrain = new THREE.Mesh(hgeo, ground)
  terrain.receiveShadow = true
  terrain.name = 'terrain'
  group.add(terrain)
  collidables.push(terrain)

  const edges = new THREE.Group()
  edges.visible = false
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xff7a00 })
  const m = new THREE.Matrix4()
  const obbMeshes: THREE.Mesh[] = []
  for (const b of level.geo.obbs) {
    if (b.chunk) {
      obbMeshes.push(undefined as unknown as THREE.Mesh) // drawn by ChunkView
      continue
    }
    const g = new THREE.BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2)
    const ox = b.c.x, oy = b.c.y, oz = b.c.z
    m.makeBasis(
      new THREE.Vector3(b.ax.x, b.ax.y, b.ax.z),
      new THREE.Vector3(b.ay.x, b.ay.y, b.ay.z),
      new THREE.Vector3(b.az.x, b.az.y, b.az.z),
    )
    m.setPosition(0, 0, 0)
    g.applyMatrix4(m)
    worldUVs(g)
    const mesh = new THREE.Mesh(g, surfaceMat(b.surface, boxMat))
    mesh.position.set(ox, oy, oz)
    obbMeshes.push(mesh)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    collidables.push(mesh)
    const ls = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat)
    ls.position.set(ox, oy, oz)
    edges.add(ls)
  }
  group.add(edges)

  for (const l of level.labels) group.add(label(l.text, l.at.x, l.at.y, l.at.z))
  return { group, collidables, edges, obbMeshes, terrainGeo: hgeo, boxMat }
}

function label(text: string, x: number, y: number, z: number): THREE.Sprite {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = 'rgba(20,24,30,0.72)'
  g.fillRect(0, 0, 512, 96)
  g.fillStyle = '#ffffff'
  g.font = 'bold 44px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 256, 50)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }))
  s.position.set(x, y, z)
  s.scale.set(3.2, 0.6, 1)
  return s
}
