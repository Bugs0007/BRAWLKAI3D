// The replay as a video file. The film is made picture by picture: a picture may take as long as it needs, the file still runs at 60
// a second. The sound is computed at the same time in an offline audio context that waits at every picture. The browser's own
// encoders pack both (H.264 and AAC where it has them, else VP9 and Opus); mp4.ts writes the file.
import { sound } from '../../audio/sound'
import { loadSong, nextSong } from '../../audio/tracks'
import { voicesReady } from '../../audio/voice'
import { writeMp4, type AudioTrack, type Sample, type VideoTrack } from './mp4'

export const FPS = 60
const W = 1920, H = 1080, RATE = 48000

export const canSave = (): boolean => typeof VideoEncoder !== 'undefined' && typeof OfflineAudioContext !== 'undefined'

/** Let the page breathe without the slow timers of a page in the background. */
const breathe = (): Promise<void> => new Promise(r => {
  const c = new MessageChannel()
  c.port1.onmessage = () => {
    c.port1.close()
    r()
  }
  c.port2.postMessage(0)
})

async function pickVideo(w: number, h: number, rate = 18e6): Promise<VideoEncoderConfig | null> {
  for (const codec of ['avc1.64002a', 'avc1.640033', 'avc1.640034', 'avc1.4d002a', 'avc1.42002a', 'vp09.00.41.08']) {
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
      const c: VideoEncoderConfig = { codec, width: w, height: h, bitrate: Math.round(rate * ((w * h) / (W * H))), framerate: FPS, latencyMode: 'quality', hardwareAcceleration, ...(codec.startsWith('avc1') ? { avc: { format: 'avc' as const } } : {}) }
      try {
        if ((await VideoEncoder.isConfigSupported(c)).supported) return c
      } catch {
        /* next one */
      }
    }
  }
  return null
}

export type Making = {
  /** renders one picture: dt seconds after the last. False: the film is over */
  frame: (dt: number) => boolean
  /** the picture that was just made, with the bars and titles */
  compose: (g: CanvasRenderingContext2D, w: number, h: number) => void
  /** length in seconds, about */
  seconds: number
  progress: (k: number, left: number) => void
  stopped: () => boolean
  size?: [number, number]
  /** bits a second at 1080p */
  rate?: number
}

/** Makes the file. Null: it was stopped. */
export async function saveFilm(m: Making): Promise<Blob | null> {
  const [w, h] = m.size ?? [W, H]
  const cfg = await pickVideo(w, h, m.rate)
  if (!cfg) throw new Error('This browser has no video encoder for this. Use Chrome, Edge or Brave.')
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { alpha: false })!
  const video: VideoTrack = { kind: cfg.codec.startsWith('avc1') ? 'avc1' : 'vp09', width: w, height: h, scale: FPS, config: new Uint8Array([0, 41, 0x82, 1, 1, 1, 0, 0]), samples: [] }
  let broken: unknown = null
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength)
      chunk.copyTo(d)
      video.samples.push({ data: d, dur: 1, key: chunk.type === 'key' })
      const desc = meta?.decoderConfig?.description
      if (desc && video.kind === 'avc1') video.config = new Uint8Array(ArrayBuffer.isView(desc) ? desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength) : (desc as ArrayBuffer).slice(0))
    },
    error: e => (broken = e),
  })
  enc.configure(cfg)

  // more room than the film needs: the end is cut off
  const room = m.seconds * 1.45 + 40
  await voicesReady()
  const ctx = new OfflineAudioContext(2, Math.ceil(room * RATE), RATE)
  // the song of the film is loaded before the first picture
  const c = sound.settings.track, key = c === 'mix' ? nextSong(null) : c
  const song = key === 'war' ? null : await loadSong(ctx, key).then(stems => ({ key, stems }), () => null)
  sound.record(ctx, song)
  const began = performance.now()
  let n = 0, over = false, stop = false
  const step = async (): Promise<void> => {
    if (m.stopped()) {
      stop = true
      return
    }
    over = !m.frame(1 / FPS)
    sound.pulse(1 / FPS)
    m.compose(g, w, h)
    const pic = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
    enc.encode(pic, { keyFrame: n % (FPS * 2) === 0 })
    pic.close()
    n++
    while (enc.encodeQueueSize > 6 && !broken) await new Promise(r => setTimeout(r, 2))
    if (n % 3 === 0) await breathe()
    if (n % 15 === 0) {
      const k = Math.min(0.99, n / FPS / m.seconds)
      m.progress(k, ((performance.now() - began) / 1000 / Math.max(0.01, k)) * (1 - k))
    }
  }
  // the sound waits for each picture
  const last = Math.floor((room - 0.1) * FPS)
  const hold = (i: number): void => {
    void ctx.suspend(i / FPS).then(async () => {
      if (!over && !stop && !broken) {
        try {
          await step()
        } catch (e) {
          broken = e
        }
      }
      if (!over && !stop && !broken && i + 1 < last) hold(i + 1)
      void ctx.resume()
    })
  }
  hold(0)
  const pcm = await ctx.startRendering()
  if (broken) throw broken
  if (stop) {
    enc.close()
    return null
  }
  await enc.flush()
  enc.close()
  if (broken) throw broken
  const audio = await packSound(pcm, n / FPS).catch(() => null)
  m.progress(1, 0)
  return new Blob(writeMp4(video, audio) as BlobPart[], { type: 'video/mp4' })
}

async function packSound(pcm: AudioBuffer, seconds: number): Promise<AudioTrack | null> {
  if (typeof AudioEncoder === 'undefined') return null
  const base = { sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 }
  let codec = ''
  for (const c of ['mp4a.40.2', 'opus']) if (!codec && (await AudioEncoder.isConfigSupported({ ...base, codec: c }).catch(() => null))?.supported) codec = c
  if (!codec) return null
  const samples: Sample[] = []
  let config = new Uint8Array([0x11, 0x90])
  let broken: unknown = null
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength)
      chunk.copyTo(d)
      samples.push({ data: d, dur: Math.round(((chunk.duration ?? 0) * RATE) / 1e6) || (codec === 'opus' ? 960 : 1024), key: true })
      const desc = meta?.decoderConfig?.description
      if (desc && codec !== 'opus') config = new Uint8Array(ArrayBuffer.isView(desc) ? desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength) : (desc as ArrayBuffer).slice(0)) as Uint8Array<ArrayBuffer>
    },
    error: e => (broken = e),
  })
  enc.configure({ ...base, codec })
  const L = pcm.getChannelData(0), R = pcm.getChannelData(1), total = Math.min(L.length, Math.floor(seconds * RATE)), block = 9600
  for (let o = 0; o < total && !broken; o += block) {
    const k = Math.min(block, total - o), data = new Float32Array(k * 2)
    data.set(L.subarray(o, o + k), 0)
    data.set(R.subarray(o, o + k), k)
    // the last tenth of a second goes out softly
    for (let i = Math.max(0, total - 4800 - o); i < k; i++) {
      const v = (total - o - i) / 4800
      data[i]! *= v
      data[k + i]! *= v
    }
    const a = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round((o * 1e6) / RATE), data })
    enc.encode(a)
    a.close()
    if (enc.encodeQueueSize > 40) await breathe()
  }
  await enc.flush()
  enc.close()
  if (broken) return null
  if (codec === 'opus') config = new Uint8Array([0, 2, 1, 56, 0, 0, 0xbb, 0x80, 0, 0, 0]) as Uint8Array<ArrayBuffer>
  return { kind: codec === 'opus' ? 'Opus' : 'mp4a', rate: RATE, channels: 2, config, samples, bitrate: base.bitrate }
}

export function download(b: Blob, name: string): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(b)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
