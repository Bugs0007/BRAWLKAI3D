// A small MP4 writer: one video track, one sound track, everything in memory. It writes what a player on a phone or a PC needs and
// no more: ftyp, mdat with the frames in the order of time, moov with the tables. Own code after ISO/IEC 14496-12 and -14.
export type Sample = { data: Uint8Array; /** time and length in units of the track */ dur: number; key: boolean }
export type VideoTrack = { kind: 'avc1' | 'vp09'; width: number; height: number; scale: number; config: Uint8Array; samples: Sample[] }
export type AudioTrack = { kind: 'mp4a' | 'Opus'; rate: number; channels: number; config: Uint8Array; samples: Sample[]; bitrate: number }

const cat = (...list: (Uint8Array | number[])[]): Uint8Array => {
  const out = new Uint8Array(list.reduce((n, a) => n + a.length, 0))
  let o = 0
  for (const a of list) {
    out.set(a, o)
    o += a.length
  }
  return out
}
const u8 = (...v: number[]): number[] => v
const u16 = (v: number): number[] => [(v >> 8) & 255, v & 255]
const u32 = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]
const u64 = (v: number): number[] => [...u32(Math.floor(v / 2 ** 32)), ...u32(v % 2 ** 32)]
const str = (s: string): number[] => [...s].map(c => c.charCodeAt(0))
const box = (type: string, ...body: (Uint8Array | number[])[]): Uint8Array => {
  const b = cat(...body)
  return cat(u32(b.length + 8), str(type), b)
}
const full = (type: string, version: number, flags: number, ...body: (Uint8Array | number[])[]): Uint8Array => box(type, u8(version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...body)
const MATRIX = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)]

function sampleEntry(t: VideoTrack | AudioTrack): Uint8Array {
  if ('width' in t) {
    const name = 'BRAWLKAI 3D'
    const head = [...new Array<number>(6).fill(0), ...u16(1), ...new Array<number>(16).fill(0), ...u16(t.width), ...u16(t.height), ...u32(0x480000), ...u32(0x480000), ...u32(0), ...u16(1), name.length, ...str(name), ...new Array<number>(31 - name.length).fill(0), ...u16(24), ...u16(0xffff)]
    const colour = box('colr', str('nclx'), u16(1), u16(1), u16(1), u8(0))
    return box(t.kind, head, t.kind === 'avc1' ? box('avcC', t.config) : full('vpcC', 1, 0, t.config), colour)
  }
  const head = [...new Array<number>(6).fill(0), ...u16(1), ...u32(0), ...u32(0), ...u16(t.channels), ...u16(16), ...u32(0), ...u32(t.rate * 65536)]
  if (t.kind === 'Opus') return box('Opus', head, box('dOps', t.config))
  const part = (tag: number, body: Uint8Array): Uint8Array => cat(u8(tag, 0x80, 0x80, 0x80, body.length), body)
  const dec = part(4, cat(u8(0x40, 0x15, 0, 0, 0), u32(t.bitrate), u32(t.bitrate), part(5, t.config)))
  return box('mp4a', head, full('esds', 0, 0, part(3, cat(u16(1), u8(0), dec, part(6, new Uint8Array([2]))))))
}

/** runs of equal numbers: [how many, value] */
function runs(v: number[]): [number, number][] {
  const out: [number, number][] = []
  for (const x of v) {
    const l = out[out.length - 1]
    if (l && l[1] === x) l[0]++
    else out.push([1, x])
  }
  return out
}

/** The whole file as parts for a Blob. */
export function writeMp4(video: VideoTrack, audio: AudioTrack | null): Uint8Array[] {
  const tracks: (VideoTrack | AudioTrack)[] = audio ? [video, audio] : [video]
  const scaleOf = (t: VideoTrack | AudioTrack): number => ('scale' in t ? t.scale : t.rate)
  // the data: half a second of pictures, half a second of sound, and so on. Each piece is one chunk
  type Chunk = { at: number; n: number }
  const chunks: Chunk[][] = tracks.map(() => [])
  const parts: Uint8Array[] = []
  const ftyp = box('ftyp', str('isom'), u32(0x200), str('isom'), str('iso2'), str(video.kind === 'avc1' ? 'avc1' : 'vp09'), str('mp41'))
  let size = 0
  const next = tracks.map(() => ({ i: 0, t: 0 }))
  const start = ftyp.length + 16
  for (let until = 0.5; next.some((q, k) => q.i < tracks[k]!.samples.length); until += 0.5) {
    tracks.forEach((t, k) => {
      const q = next[k]!, at = start + size
      let n = 0
      while (q.i < t.samples.length && q.t / scaleOf(t) < until) {
        const s = t.samples[q.i++]!
        parts.push(s.data)
        size += s.data.length
        q.t += s.dur
        n++
      }
      if (n) chunks[k]!.push({ at, n })
    })
  }
  const seconds = Math.max(...tracks.map(t => t.samples.reduce((a, s) => a + s.dur, 0) / scaleOf(t)))
  const ms = Math.round(seconds * 1000)
  const trak = (t: VideoTrack | AudioTrack, k: number): Uint8Array => {
    const v = 'width' in t, len = t.samples.reduce((a, s) => a + s.dur, 0)
    const stts = runs(t.samples.map(s => s.dur)), stsc: number[] = []
    let rows = 0
    chunks[k]!.forEach((c, i) => {
      if (i === 0 || chunks[k]![i - 1]!.n !== c.n) {
        stsc.push(...u32(i + 1), ...u32(c.n), ...u32(1))
        rows++
      }
    })
    const keys = t.samples.flatMap((s, i) => (s.key ? [i + 1] : []))
    const table = [
      full('stsd', 0, 0, u32(1), sampleEntry(t)),
      full('stts', 0, 0, u32(stts.length), stts.flatMap(([n, d]) => [...u32(n), ...u32(d)])),
      ...(v ? [full('stss', 0, 0, u32(keys.length), keys.flatMap(u32))] : []),
      full('stsc', 0, 0, u32(rows), stsc),
      full('stsz', 0, 0, u32(0), u32(t.samples.length), cat(...t.samples.map(s => u32(s.data.length)))),
      full('co64', 0, 0, u32(chunks[k]!.length), chunks[k]!.flatMap(c => u64(c.at))),
    ]
    return box('trak',
      full('tkhd', 0, 3, u32(0), u32(0), u32(k + 1), u32(0), u32(Math.round((len / scaleOf(t)) * 1000)), u32(0), u32(0), u16(0), u16(0), u16(v ? 0 : 0x100), u16(0), MATRIX, u32(v ? t.width * 65536 : 0), u32(v ? t.height * 65536 : 0)),
      box('mdia',
        full('mdhd', 0, 0, u32(0), u32(0), u32(scaleOf(t)), u32(len), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), str(v ? 'vide' : 'soun'), u32(0), u32(0), u32(0), str(v ? 'video' : 'sound'), u8(0)),
        box('minf', v ? full('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)) : full('smhd', 0, 0, u16(0), u16(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), box('stbl', ...table))))
  }
  const moov = box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), MATRIX, new Array<number>(24).fill(0), u32(tracks.length + 1)), ...tracks.map(trak))
  // a long size field, so films over 4 GB would work too
  return [ftyp, cat(u32(1), str('mdat'), u64(size + 16)), ...parts, moov]
}
