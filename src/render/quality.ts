// Quality tiers (high / medium / low). The game starts on high and steps down only when
// frames are really slow: first a lower picture scale, then the next tier. ?quality=
// forces a tier. The result is remembered per browser.
// (Before: start on medium and go up only under 9 ms. A 60 Hz screen never shows 9 ms, so nobody got high.)
import { isTouchDevice } from '../input/device'

export type Tier = 'high' | 'medium' | 'low'

export type TierSpec = { pixelRatio: number; shadows: boolean; shadowSize: number; antialias: boolean; particles: number }

export const TIERS: Record<Tier, TierSpec> = {
  high: { pixelRatio: 1.5, shadows: true, shadowSize: 2048, antialias: true, particles: 4000 },
  medium: { pixelRatio: 1.25, shadows: true, shadowSize: 1024, antialias: true, particles: 1500 },
  low: { pixelRatio: 0.85, shadows: false, shadowSize: 0, antialias: false, particles: 400 },
}

export const QUALITY_KEY = 'bk3d.quality.v2'
const KEY = QUALITY_KEY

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
  if (s) return { tier: s, auto: true }
  return { tier: isTouchDevice() ? phoneTier() : 'high', auto: true }
}

/** Phones and tablets start low or medium (no high): heat and battery count too. */
function phoneTier(): Tier {
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  return mem <= 4 || navigator.hardwareConcurrency <= 4 ? 'low' : 'medium'
}

export type Step = { tier: Tier; scale: number }
const NEXT: Record<Tier, Tier | null> = { high: 'medium', medium: 'low', low: null }

/** Watches frame times in windows of 45 frames. Slow twice in a row, or very slow once: step down (picture scale first, then the tier). */
export class AutoQuality {
  private samples: number[] = []
  private skip = 40
  private slow = 0
  private scale = 1

  constructor(private tier: Tier) {}

  sample(frameMs: number): Step | null {
    if (frameMs > 250) return null // tab switch or loading
    if (this.skip > 0) {
      this.skip--
      return null
    }
    this.samples.push(frameMs)
    if (this.samples.length < 45) return null
    const s = this.samples.sort((a, b) => a - b)
    const median = s[22]!
    this.samples = []
    this.slow = median > 21 ? this.slow + 1 : 0
    if (this.slow < 2 && median < 38) return null
    this.slow = 0
    this.skip = 25
    if (this.scale > 0.7) this.scale = 0.67
    else {
      const n = NEXT[this.tier]
      if (!n) return null
      this.tier = n
      this.scale = 1
    }
    return { tier: this.tier, scale: this.scale }
  }
}
