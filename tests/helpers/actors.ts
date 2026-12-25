// The finished hero models in node: the loader reads public/ from the disk, pictures are left out.
import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { Actor, ACTORS } from '../../src/render/char/actor'
import type { HeroId } from '../../src/sim/movement/tuning'

const g = globalThis as Record<string, unknown>
const real = globalThis.fetch
g['self'] ??= globalThis
g['createImageBitmap'] ??= async () => ({ width: 1, height: 1, close: () => {} })
g['ProgressEvent'] ??= class { constructor(readonly type: string) {} }
globalThis.fetch = (async (q: RequestInfo | URL, o?: RequestInit) => {
  const u = typeof q === 'string' ? q : q instanceof URL ? q.href : q.url
  const m = /\/models\/[\w.-]+$/.exec(u)
  if (m) return new Response(readFileSync('public' + m[0]))
  return real(q, o)
}) as typeof fetch

THREE.DefaultLoadingManager.setURLModifier(u => (u.startsWith('/') ? 'http://game' + u : u))

export async function makeActor(h: HeroId): Promise<{ actor: Actor; root: THREE.Group }> {
  const root = new THREE.Group()
  const actor = new Actor(ACTORS[h]!, root)
  await actor.ready
  if (!actor.bone('pelvis')) throw new Error('no model')
  return { actor, root }
}
