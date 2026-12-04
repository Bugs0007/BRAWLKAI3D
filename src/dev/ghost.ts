// Ghost arcs for ?lab=move: predicted paths of a full jump and of a jump +
// double jump from where the fighter is now, with the input held as it is.
// The sim is deterministic, so a copy run forward is the real future.
import { BTN, type Intent } from '../sim/input'
import { stepFighter } from '../sim/movement/flow'
import type { World } from '../sim/world'

function cloneFor(world: World, id: number): { w: World; f: World['fighters'][number] } {
  const f = structuredClone(world.fighters[id]!)
  f.prevButtons = 0
  const w: World = { ...world, fighters: [f], roads: structuredClone(world.roads), rng: { ...world.rng }, events: [] }
  f.id = 0
  return { w, f }
}

function arc(world: World, id: number, base: Intent, jumpAt: (t: number) => boolean, ticks: number): number[] {
  const { w, f } = cloneFor(world, id)
  const out: number[] = [f.pos.x, f.pos.y + 0.05, f.pos.z]
  for (let t = 0; t < ticks; t++) {
    const buttons = (base.buttons & ~BTN.JUMP & ~BTN.SHIFT & ~BTN.DASH) | (jumpAt(t) ? BTN.JUMP : 0)
    stepFighter(w, f, { ...base, buttons })
    w.tick++
    if (t % 2 === 1) out.push(f.pos.x, f.pos.y + 0.05, f.pos.z)
    if (t > 6 && f.grounded) break
  }
  return out
}

export function ghostArcs(world: World, id: number, intent: Intent): { single: number[]; double: number[] } {
  return {
    single: arc(world, id, intent, t => t < 14, 120),
    double: arc(world, id, intent, t => t < 10 || (t >= 22 && t < 34), 150),
  }
}

/** Short path of the Shift move if it were pressed now with the current aim. */
export function shiftPreview(world: World, id: number, intent: Intent, ticks = 30): number[] {
  const { w, f } = cloneFor(world, id)
  const out: number[] = [f.pos.x, f.pos.y + 0.1, f.pos.z]
  for (let t = 0; t < ticks; t++) {
    const buttons = (intent.buttons & ~BTN.JUMP & ~BTN.SHIFT & ~BTN.DASH & ~BTN.CROUCH) | (t === 0 ? BTN.SHIFT : 0)
    stepFighter(w, f, { ...intent, buttons })
    w.tick++
    out.push(f.pos.x, f.pos.y + 0.1, f.pos.z)
  }
  return out
}
