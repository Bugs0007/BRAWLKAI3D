import { readFileSync } from 'node:fs'
import { vi } from 'vitest'
import { CLIP_NAMES, type Clip, type Clips } from '../../src/render/char/anim'
import { BONE_NAMES } from '../../src/render/char/rig'
import { parseBodies, setBodies } from '../../src/render/char/mhbody'

export function loadClipsSync(): Clips {
  const out = {} as Clips
  for (const n of CLIP_NAMES) {
    const j = JSON.parse(readFileSync(`public/anims/${n}.json`, 'utf8')) as { loop: boolean; fps: number; bones: string[]; frames: number[][]; hip: number[]; speed?: number; legLen?: number }
    const idx = BONE_NAMES.map(b => j.bones.indexOf(b))
    const frames = j.frames.map(f => {
      const a = new Float32Array(BONE_NAMES.length * 4)
      BONE_NAMES.forEach((_, i) => {
        const k = idx[i]!
        if (k < 0) a[i * 4 + 3] = 1
        else a.set(f.slice(k * 4, k * 4 + 4), i * 4)
      })
      return a
    })
    out[n] = { name: n, loop: j.loop, fps: j.fps, frames, hip: new Float32Array(j.hip), speed: j.speed, legLen: j.legLen } as Clip
  }
  return out
}

/** buildHero draws the face on a canvas: give node a do-nothing canvas. */
export function stubCanvas(): void {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) })
}

/** Load the MakeHuman bodies from public/bodies and use them for buildHero (like the game does at start). */
export function useBodiesSync(): void {
  const manifest = JSON.parse(readFileSync('public/bodies/bodies.json', 'utf8'))
  const bins: Record<string, ArrayBuffer> = {}
  for (const n of Object.keys(manifest.bodies)) {
    const b = readFileSync(`public/bodies/${n}.bin`)
    bins[n] = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
  }
  setBodies(parseBodies(manifest, bins))
}
