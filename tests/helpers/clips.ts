import { readFileSync } from 'node:fs'
import { vi } from 'vitest'
import { CLIP_NAMES, type Clip, type Clips } from '../../src/render/char/anim'
import { BONE_NAMES } from '../../src/render/char/rig'

export function loadClipsSync(): Clips {
  const out = {} as Clips
  for (const n of CLIP_NAMES) {
    const j = JSON.parse(readFileSync(`public/anims/${n}.json`, 'utf8')) as { loop: boolean; fps: number; bones: string[]; frames: number[][]; hip: number[] }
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
    out[n] = { name: n, loop: j.loop, fps: j.fps, frames, hip: new Float32Array(j.hip) } as Clip
  }
  return out
}

/** buildHero draws the face on a canvas: give node a do-nothing canvas. */
export function stubCanvas(): void {
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) })
}
