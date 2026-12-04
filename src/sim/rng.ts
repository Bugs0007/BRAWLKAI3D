// Seeded RNG for the sim (mulberry32). The sim must never use Math.random.
export type Rng = { state: number }

export function makeRng(seed: number): Rng {
  return { state: seed >>> 0 }
}

/** Next float in [0, 1). Advances the state. */
export function next(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0
  let t = rng.state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function range(rng: Rng, lo: number, hi: number): number {
  return lo + (hi - lo) * next(rng)
}
