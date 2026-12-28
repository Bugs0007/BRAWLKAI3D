// Counts: how much does it cost to make every part of the houses a closed body? npx vitest run --config tools/vitest.survey.config.ts solid
import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import * as THREE from 'three/webgpu'
const nothing: unknown = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 2048 * 2048) : nothing), apply: () => nothing, set: () => true })
;(globalThis as Record<string, unknown>).document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => nothing }), body: { classList: { contains: () => false } } }
it('solid', async () => {
  const { buildArchitecture } = await import('../src/render/world/architecture')
  const { Boom } = await import('../src/render/world/arch-boom')
  const { createWorld } = await import('../src/sim/world')
  const { rawWorld } = await import('../src/render/world/raw-view')
  const live = createWorld({ crit: 0, killLimit: 0, seed: 3, map: 'sky-temple', fighters: [{ hero: 'ember', bot: 0, team: 0, spawn: 0 }] } as never)
  const cut = Boom.prototype.cut
  const log: string[] = []
  let ms = 0, a = 0, b = 0, va = 0, vb = 0
  Boom.prototype.cut = function (g: THREE.BufferGeometry, ...r: [number?, number?]) {
    const t = performance.now(), o = cut.call(this, g, ...r)
    const d = performance.now() - t, ta = (g.getIndex()?.count ?? g.getAttribute('position').count) / 3, tb = o.getIndex()!.count / 3
    ms += d; a += ta; b += tb; va += g.getAttribute('position').count; vb += o.getAttribute('position').count
    if (ta > 3000) log.push(`${ta | 0} > ${tb | 0} ${d | 0} ms`)
    return o
  }
  buildArchitecture({ level: live.level.raw ?? live.level, world: rawWorld(live), live, atmosphere: {}, tier: 'high' } as never)
  log.push(`triangles ${a} > ${b} corners ${va} > ${vb} ms ${ms | 0} pieces ${Boom.current!.count}`)
  writeFileSync('test-results/solid.txt', log.join('\n'))
})
