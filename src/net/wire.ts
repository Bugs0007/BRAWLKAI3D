// What travels between the players in a match: only the inputs, one small packet per tick. Every device runs the same fight
// (src/sim is deterministic), so the inputs of all players are enough. Packets can get lost: each one repeats all that the other side
// has not confirmed yet.
//   host  -> guest: 1, ack of the guest's inputs, first tick, count, then per tick: who changed, who is played by a bot, 8 bytes each
//   guest -> host:  2, next tick that he needs, first number, count, then 8 bytes per input
import { NO_INPUT, type Intent } from '../sim/input'

/** One tick of the match: the input of every player, and a bit for each player whose fighter a bot plays now. */
export type Frame = { in: Intent[]; ai: number }

const SIZE = 8
/** most bytes in a packet: more would be cut into pieces on the way */
const ROOM = 1100

export const sameIntent = (a: Intent, b: Intent): boolean => a.buttons === b.buttons && a.mx === b.mx && a.mz === b.mz && a.yaw === b.yaw && a.pitch === b.pitch

function put(v: DataView, at: number, i: Intent): void {
  v.setUint16(at, i.buttons & 0xffff)
  v.setInt8(at + 2, i.mx)
  v.setInt8(at + 3, i.mz)
  v.setUint16(at + 4, i.yaw & 0xffff)
  v.setInt16(at + 6, i.pitch)
}
const get = (v: DataView, at: number): Intent => ({ buttons: v.getUint16(at), mx: v.getInt8(at + 2), mz: v.getInt8(at + 3), yaw: v.getUint16(at + 4), pitch: v.getInt16(at + 6) })

/** Ticks `from`.. of the log, as many as fit. */
export function packFrames(log: readonly Frame[], from: number, ack: number, humans: number): Uint8Array {
  const buf = new Uint8Array(ROOM + 2 + humans * SIZE), v = new DataView(buf.buffer)
  buf[0] = 1
  v.setUint32(1, ack)
  v.setUint32(5, from)
  let at = 10, n = 0
  let prev: Intent[] = Array.from({ length: humans }, () => NO_INPUT)
  for (let t = from; t < log.length && n < 255 && at < ROOM; t++, n++) {
    const f = log[t]!, head = at
    let mask = 0
    at += 2
    for (let h = 0; h < humans; h++) if (!sameIntent(f.in[h]!, prev[h]!)) {
      mask |= 1 << h
      put(v, at, f.in[h]!)
      at += SIZE
    }
    buf[head] = mask
    buf[head + 1] = f.ai
    prev = f.in
  }
  buf[9] = n
  return buf.subarray(0, at)
}

export function readFrames(b: Uint8Array, humans: number): { ack: number; from: number; frames: Frame[] } | null {
  if (b.length < 10 || b[0] !== 1) return null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), frames: Frame[] = []
  let at = 10, prev: Intent[] = Array.from({ length: humans }, () => NO_INPUT)
  for (let k = 0; k < b[9]!; k++) {
    if (at + 2 > b.length) return null
    const mask = b[at]!, ai = b[at + 1]!
    at += 2
    const now = prev.slice()
    for (let h = 0; h < humans; h++) if (mask & (1 << h)) {
      if (at + SIZE > b.length) return null
      now[h] = get(v, at)
      at += SIZE
    }
    frames.push({ in: now, ai })
    prev = now
  }
  return { ack: v.getUint32(1), from: v.getUint32(5), frames }
}

export function packInputs(list: readonly Intent[], from: number, need: number): Uint8Array {
  const n = Math.min(list.length, 120), buf = new Uint8Array(10 + n * SIZE), v = new DataView(buf.buffer)
  buf[0] = 2
  v.setUint32(1, need)
  v.setUint32(5, from)
  buf[9] = n
  for (let k = 0; k < n; k++) put(v, 10 + k * SIZE, list[k]!)
  return buf
}

export function readInputs(b: Uint8Array): { need: number; from: number; list: Intent[] } | null {
  if (b.length < 10 || b[0] !== 2 || b.length < 10 + b[9]! * SIZE) return null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), list: Intent[] = []
  for (let k = 0; k < b[9]!; k++) list.push(get(v, 10 + k * SIZE))
  return { need: v.getUint32(1), from: v.getUint32(5), list }
}
