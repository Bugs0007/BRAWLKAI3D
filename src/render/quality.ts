// Quality tiers (high / medium / low). The game starts on high and steps down only when frames are slow for some seconds
// of play: first a lower picture scale, then the next tier. It goes up again when the picture runs smooth for a while.
// ?quality= forces a tier, and so does a choice in the settings.
// (Before: the seconds of loading counted too. The first shaders are always slow, so many computers fell to the lowest
// step at once, and that was remembered for ever: a picture of 1093 x 541 on a window of 1920 x 951.)
import { isTouchDevice } from '../input/device'

export type Tier = 'high' | 'medium' | 'low'

export type TierSpec = { pixelRatio: number; shadows: boolean; shadowSize: number; antialias: boolean; particles: number }

export const TIERS: Record<Tier, TierSpec> = {
  high: { pixelRatio: 1.5, shadows: true, shadowSize: 2048, antialias: true, particles: 4000 },
  medium: { pixelRatio: 1.25, shadows: true, shadowSize: 1024, antialias: true, particles: 1500 },
  low: { pixelRatio: 1, shadows: false, shadowSize: 0, antialias: false, particles: 400 },
}

/** What the player chose himself in the settings. Missing: automatic. */
export const QUALITY_KEY = 'bk3d.quality.user'
/** What the automatic found on this computer. Only the start of the next match, and forgotten after some days. */
// (auto2: the first key kept "low" for three days on strong computers. One slow minute, a build next to the game, was enough.)
const AUTO_KEY = 'bk3d.quality.auto2'
const KEEP = 6 * 3600 * 1000

const isTier = (v: unknown): v is Tier => v === 'high' || v === 'medium' || v === 'low'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, v: string): void {
  try {
    localStorage.setItem(key, v)
  } catch {
    // private mode: not remembered
  }
}

/** The player's own choice. */
export const remember = (t: Tier): void => write(QUALITY_KEY, t)
export const rememberAuto = (t: Tier, now = Date.now()): void => write(AUTO_KEY, `${t} ${now}`)

function foundBefore(now = Date.now()): Tier | null {
  const [t, at] = (read(AUTO_KEY) ?? '').split(' ')
  if (!isTier(t) || now - Number(at) >= KEEP) return null
  // never start on the lowest step because of an old measurement: one step better, and it goes down again if it must
  return t === 'low' && !isTouchDevice() ? 'medium' : t
}

export function initialTier(params: URLSearchParams): { tier: Tier; auto: boolean } {
  const q = params.get('quality')
  if (isTier(q)) return { tier: q, auto: false }
  const own = read(QUALITY_KEY)
  if (isTier(own)) return { tier: own, auto: false }
  return { tier: foundBefore() ?? (isTouchDevice() ? phoneTier() : 'high'), auto: true }
}

/** Phones and tablets start low or medium (no high): heat and battery count too. */
function phoneTier(): Tier {
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  return mem <= 4 || navigator.hardwareConcurrency <= 4 ? 'low' : 'medium'
}

export type Step = { tier: Tier; scale: number }
const STEPS: readonly Step[] = [
  { tier: 'high', scale: 1 }, { tier: 'high', scale: 0.82 },
  { tier: 'medium', scale: 1 }, { tier: 'medium', scale: 0.8 },
  { tier: 'low', scale: 1 }, { tier: 'low', scale: 0.8 },
]
/** ms that do not count: after the start, after a new tier (its shaders are built), after a new scale or a stall */
const WAIT = { start: 8000, tier: 6000, scale: 2500 } as const
const WINDOW = 1500 // ms of frames for one look
const SLOW = 21.5 // ms, median: under 46 frames per second
const SMOOTH = 20 // ms, nine of ten frames
const UP = 30000 // ms of smooth play before it tries the better scale again, one time
const UP_TIER = 40000 // the same for a better tier. Its shaders are built then, so it waits longer
const EASY = 13.5 // ms, nine of ten frames: only a computer with much time left goes up a tier

/** Watches the frame times. Slow in three looks (two when it is very slow): one step down. Smooth for long: the scale goes up again. */
export class AutoQuality {
  private samples: number[] = []
  private sum = 0
  private wait: number = WAIT.start
  private slow = 0
  private good = 0
  private at: number
  /** how often a step was too slow in this match. Once can be another program on the computer, twice is the truth */
  private readonly bad = new Map<number, number>()
  /** a smaller picture did not help: the processor is the limit, so only a new tier can */
  private cpu = false
  private before = 0

  constructor(tier: Tier) {
    this.at = STEPS.findIndex(s => s.tier === tier)
  }

  sample(frameMs: number): Step | null {
    if (frameMs > 250) {
      // loading, or the window was hidden
      this.wait = Math.max(this.wait, WAIT.scale)
      this.clear()
      return null
    }
    if (this.wait > 0) {
      this.wait -= frameMs
      return null
    }
    this.samples.push(frameMs)
    this.sum += frameMs
    if (this.sum < WINDOW || this.samples.length < 30) return null
    const s = this.samples.sort((a, b) => a - b)
    const median = s[s.length >> 1]!, late = s[Math.floor(s.length * 0.9)]!
    const ms = this.sum
    this.clear()
    if (this.before > 0) {
      if (median > this.before * 0.93) this.cpu = true
      this.before = 0
    }
    if (median > SLOW) {
      this.good = 0
      this.slow += median > 40 ? 2 : 1
      return this.slow < 3 ? null : this.down(median)
    }
    this.slow = 0
    const up = this.at - 1, tierUp = up >= 0 && STEPS[up]!.tier !== STEPS[this.at]!.tier
    // a screen of 60 pictures per second shows 16.7 ms on every computer: there the median says it
    const easy = tierUp ? late < EASY || (median < 17.2 && late < 18.2) : late < SMOOTH
    this.good = easy ? this.good + ms : 0
    if (up < 0 || this.good < (tierUp ? UP_TIER : UP) || (this.bad.get(up) ?? 0) > (tierUp ? 0 : 1)) return null
    return this.go(up)
  }

  private down(median: number): Step | null {
    this.bad.set(this.at, (this.bad.get(this.at) ?? 0) + 1)
    let to = this.at + 1
    if (this.cpu && STEPS[to] && STEPS[to]!.scale < 1) to++
    if (!STEPS[to]) return null
    if (STEPS[to]!.tier === STEPS[this.at]!.tier) this.before = median
    return this.go(to)
  }

  private go(to: number): Step {
    this.wait = STEPS[to]!.tier === STEPS[this.at]!.tier ? WAIT.scale : WAIT.tier
    this.at = to
    this.slow = this.good = 0
    return STEPS[to]!
  }

  private clear(): void {
    this.samples = []
    this.sum = 0
  }
}
