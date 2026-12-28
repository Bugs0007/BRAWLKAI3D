// The engine of the broken things, in its own thread.
import RAPIER from '@dimforge/rapier3d-simd-compat'
import { Solver, type Cmd } from './solver'

const post = (m: unknown, t: Transferable[] = []): void => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t)
let s: Solver | null = null
const early: { dt: number; cmds: Cmd[] }[] = []
const run = (m: { dt: number; cmds: Cmd[] }): void => {
  for (const c of m.cmds) s!.do(c)
  const r = s!.step(m.dt)
  post(r, [r.rows.buffer, r.hits.buffer])
}
self.onmessage = (e: MessageEvent<{ dt: number; cmds: Cmd[] }>) => {
  if (s) run(e.data)
  else early.push(e.data)
}
void RAPIER.init().then(() => {
  s = new Solver(RAPIER)
  post('ready')
  for (const m of early.splice(0)) run(m)
})
