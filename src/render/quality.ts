// Quality tiers (high / medium / low) with auto-detect at load: the game starts
// on medium, measures 2 s of frames, then moves up or down once. ?quality=
// forces a tier; the choice is remembered per browser.
export type Tier = 'high' | 'medium' | 'low'

export type TierSpec = { pixelRatio: number; shadows: boolean; shadowSize: number; antialias: boolean; particles: number }

export const TIERS: Record<Tier, TierSpec> = {
  high: { pixelRatio: 2, shadows: true, shadowSize: 2048, antialias: true, particles: 4000 },
  medium: { pixelRatio: 1.25, shadows: true, shadowSize: 1024, antialias: true, particles: 1500 },
  low: { pixelRatio: 0.85, shadows: false, shadowSize: 0, antialias: false, particles: 400 },
}

const KEY = 'bk3d.quality'

function stored(): Tier | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'high' || v === 'medium' || v === 'low' ? v : null
  } catch {
    return null
  }
}

export function remember(t: Tier): void {
  try {
    localStorage.setItem(KEY, t)
  } catch {
    // private mode: not remembered
  }
}

export function initialTier(params: URLSearchParams): { tier: Tier; auto: boolean } {
  const q = params.get('quality')
  if (q === 'high' || q === 'medium' || q === 'low') return { tier: q, auto: false }
  const s = stored()
  if (s) return { tier: s, auto: false }
  return { tier: 'medium', auto: true }
}

/** Collects frame times; after 120 frames (skipping the first 30) it proposes a tier once. */
export class AutoQuality {
  private samples: number[] = []
  private skipped = 0
  done = false

  sample(frameMs: number): Tier | null {
    if (this.done) return null
    if (this.skipped < 30) {
      this.skipped++
      return null
    }
    this.samples.push(frameMs)
    if (this.samples.length < 120) return null
    this.done = true
    const s = [...this.samples].sort((a, b) => a - b)
    const median = s[Math.floor(s.length / 2)]!
    if (median < 9) return 'high'
    if (median > 22) return 'low'
    return 'medium'
  }
}
