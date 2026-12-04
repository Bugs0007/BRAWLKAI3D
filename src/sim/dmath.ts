// Deterministic math for the sim. Same bits in V8, SpiderMonkey, JavaScriptCore
// and Node: only + - * /, Math.sqrt (IEEE-exact) and exact integer helpers
// (floor, round, abs, min, max). Each IEEE operation is correctly rounded and
// JS never fuses a*b+c, so a fixed sequence of them gives the same result on
// every engine. Polynomials are evaluated in one fixed order.
//
// Accuracy (checked in tests/dmath.test.ts): sin/cos < 1e-11, atan/atan2
// < 1e-14, exp relative < 1e-14 for |x| < 50. Enough for movement and aim.

export const PI = 3.141592653589793
export const TWO_PI = 6.283185307179586
export const HALF_PI = 1.5707963267948966
const LN2 = 0.6931471805599453
const SQRT3 = 1.7320508075688772
const TAN_PI_12 = 0.2679491924311227
const PI_6 = 0.5235987755982988

// 1/n! for the odd terms of sin, as literals (no division at load)
const S3 = -0.16666666666666666
const S5 = 0.008333333333333333
const S7 = -0.0001984126984126984
const S9 = 0.0000027557319223985893
const S11 = -2.505210838544172e-8
const S13 = 1.6059043836821613e-10
const S15 = -7.647163731819816e-13

function sinPoly(r: number): number {
  const r2 = r * r
  return r * (1 + r2 * (S3 + r2 * (S5 + r2 * (S7 + r2 * (S9 + r2 * (S11 + r2 * (S13 + r2 * S15)))))))
}

/** Reduce to [-PI, PI]. Exact for game-size angles (|x| < 1e6). */
export function wrapAngle(x: number): number {
  const k = Math.round(x / TWO_PI)
  return x - k * TWO_PI
}

export function sin(x: number): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN
  let r = wrapAngle(x)
  if (r > HALF_PI) r = PI - r
  else if (r < -HALF_PI) r = -PI - r
  return sinPoly(r)
}

export function cos(x: number): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN
  const r = wrapAngle(x)
  return sinPoly(HALF_PI - Math.abs(r))
}

// atan on [-tan(pi/12), tan(pi/12)]: odd series, 12 terms (error < 1e-16)
function atanSmall(x: number): number {
  const x2 = x * x
  let p = -1 / 23
  p = 1 / 21 + x2 * p
  p = -1 / 19 + x2 * p
  p = 1 / 17 + x2 * p
  p = -1 / 15 + x2 * p
  p = 1 / 13 + x2 * p
  p = -1 / 11 + x2 * p
  p = 1 / 9 + x2 * p
  p = -1 / 7 + x2 * p
  p = 1 / 5 + x2 * p
  p = -1 / 3 + x2 * p
  return x + x * x2 * p
}

export function atan(x: number): number {
  if (x !== x) return NaN
  let sign = 1
  if (x < 0) {
    sign = -1
    x = -x
  }
  let inv = false
  if (x > 1) {
    x = 1 / x
    inv = true
  }
  let off = 0
  if (x > TAN_PI_12) {
    x = (x * SQRT3 - 1) / (x + SQRT3)
    off = PI_6
  }
  let r = off + atanSmall(x)
  if (inv) r = HALF_PI - r
  return sign * r
}

export function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN
  if (x > 0) return atan(y / x)
  if (x < 0) return y >= 0 ? atan(y / x) + PI : atan(y / x) - PI
  if (y > 0) return HALF_PI
  if (y < 0) return -HALF_PI
  return 0
}

/** 2^k for integer k, by exact multiplications. */
function pow2(k: number): number {
  let r = 1
  let b = k >= 0 ? 2 : 0.5
  let n = k >= 0 ? k : -k
  while (n > 0) {
    if (n & 1) r *= b
    b *= b
    n = n >>> 1
  }
  return r
}

export function exp(x: number): number {
  if (x !== x) return NaN
  if (x > 709) return Infinity
  if (x < -745) return 0
  const k = Math.round(x / LN2)
  const r = x - k * LN2 // |r| <= 0.347
  // Taylor to r^14, Horner, fixed order
  let p = 1 / 87178291200
  p = 1 / 6227020800 + r * p
  p = 1 / 479001600 + r * p
  p = 1 / 39916800 + r * p
  p = 1 / 3628800 + r * p
  p = 1 / 362880 + r * p
  p = 1 / 40320 + r * p
  p = 1 / 5040 + r * p
  p = 1 / 720 + r * p
  p = 1 / 120 + r * p
  p = 1 / 24 + r * p
  p = 1 / 6 + r * p
  p = 0.5 + r * p
  p = 1 + r * p
  p = 1 + r * p
  // split the scale so huge or tiny k does not overflow too early
  const h = k >> 1
  return p * pow2(h) * pow2(k - h)
}

/** x^n for integer n, by repeated multiplication. */
export function powi(x: number, n: number): number {
  let r = 1
  let b = n >= 0 ? x : 1 / x
  let e = n >= 0 ? n : -n
  while (e > 0) {
    if (e & 1) r *= b
    b *= b
    e = e >>> 1
  }
  return r
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Move x toward target by at most step. */
export function approach(x: number, target: number, step: number): number {
  if (x < target) return x + step > target ? target : x + step
  return x - step < target ? target : x - step
}

/** Shortest signed difference b - a between two angles, in [-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  return wrapAngle(b - a)
}

/** Turn angle a toward b by at most step radians. */
export function turnToward(a: number, b: number, step: number): number {
  const d = angleDiff(a, b)
  if (d > step) return wrapAngle(a + step)
  if (d < -step) return wrapAngle(a - step)
  return b
}

export const DEG = PI / 180
