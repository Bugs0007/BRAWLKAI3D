// One line between the host and one guest. Text (lobby) is safe and in order. Bytes (inputs) are fast and can get lost.
import type { Mail, Note } from './mail'

export interface Link {
  readonly id: string
  text(o: Note): void
  bytes(b: Uint8Array): void
  onText: (o: Note) => void
  onBytes: (b: Uint8Array) => void
  onClose: () => void
  close(): void
  /** round trip in ms, -1 = unknown */
  ping: number
  open: boolean
}

export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('')

/** Says "are you there" once in a second and measures the way. No answer for 25 s: the line is dead (a weak phone is silent for
 * some seconds while it builds the island). */
abstract class Base implements Link {
  onText: (o: Note) => void = () => {}
  onBytes: (b: Uint8Array) => void = () => {}
  onClose: () => void = () => {}
  ping = -1
  open = false
  protected done = false
  private heard = performance.now()
  private readonly beat: number
  constructor(readonly id: string) {
    this.beat = window.setInterval(() => {
      if (!this.open) return
      if (performance.now() - this.heard > 25000) return this.close()
      this.text({ k: '?', t: performance.now() })
    }, 1000)
  }
  abstract text(o: Note): void
  abstract bytes(b: Uint8Array): void
  protected abstract shut(): void
  protected opened(): void {
    if (this.open || this.done) return
    this.open = true
    this.heard = performance.now()
  }
  protected got(raw: string | Note): void {
    this.heard = performance.now()
    let o: Note
    try {
      o = typeof raw === 'string' ? (JSON.parse(raw) as Note) : raw
    } catch {
      return
    }
    if (!o || typeof o !== 'object') return
    if (o.k === '?') return this.text({ k: '!', t: o.t })
    if (o.k === '!') {
      const ms = performance.now() - Number(o.t)
      if (ms >= 0) this.ping = this.ping < 0 ? ms : this.ping + (ms - this.ping) * 0.3
      return
    }
    if (o.k === 'gone') return this.close()
    this.onText(o)
  }
  protected gotBytes(b: Uint8Array): void {
    this.heard = performance.now()
    this.onBytes(b)
  }
  close(): void {
    if (this.done) return
    if (this.open) this.text({ k: 'gone' })
    this.done = true
    this.open = false
    window.clearInterval(this.beat)
    window.setTimeout(() => this.shut(), 60)
    this.onClose()
  }
}

const STUN: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
let extra: Promise<RTCIceServer[]> | null = null
/** STUN tells a device its address on the internet. A relay (TURN) is there only when the owner of the site set one up (api/ice.ts). */
const servers = (local: boolean): Promise<RTCIceServer[]> => {
  if (local) return Promise.resolve([]) // no server: only a device on the same network can answer
  extra ??= fetch('/api/ice').then(async r => (r.ok ? ((await r.json()) as { ice?: RTCIceServer[] }).ice ?? [] : [])).catch(() => [])
  return extra.then(e => [...STUN, ...e])
}

/** All addresses of this device, but do not wait for ever. */
const gathered = (pc: RTCPeerConnection): Promise<void> => new Promise(done => {
  if (pc.iceGatheringState === 'complete') return done()
  const end = window.setTimeout(done, 2200)
  pc.addEventListener('icegatheringstatechange', () => {
    if (pc.iceGatheringState !== 'complete') return
    window.clearTimeout(end)
    done()
  })
})

export class RtcLink extends Base {
  private readonly ctl: RTCDataChannel
  private readonly quick: RTCDataChannel
  private constructor(id: string, private readonly pc: RTCPeerConnection, private readonly ready: (l: RtcLink) => void) {
    super(id)
    // both sides make the same two channels, so nobody waits for them
    this.ctl = pc.createDataChannel('c', { negotiated: true, id: 1 })
    this.quick = pc.createDataChannel('q', { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 })
    this.quick.binaryType = 'arraybuffer'
    const up = (): void => {
      if (this.ctl.readyState !== 'open' || this.quick.readyState !== 'open' || this.open) return
      this.opened()
      this.ready(this)
    }
    this.ctl.onopen = this.quick.onopen = up
    this.ctl.onmessage = e => this.got(String(e.data))
    this.quick.onmessage = e => this.gotBytes(new Uint8Array(e.data as ArrayBuffer))
    this.ctl.onclose = () => this.close()
    pc.onconnectionstatechange = () => void (pc.connectionState === 'failed' && this.close())
  }
  text(o: Note): void {
    if (this.ctl.readyState === 'open') this.ctl.send(JSON.stringify(o))
  }
  bytes(b: Uint8Array): void {
    // a full pipe: old inputs are worth nothing, the next packet has them again
    if (this.quick.readyState === 'open' && this.quick.bufferedAmount < 16000) this.quick.send(b as Uint8Array<ArrayBuffer>)
  }
  protected shut(): void {
    this.pc.close()
  }

  static async offer(local: boolean, ready: (l: RtcLink) => void): Promise<{ link: RtcLink; sdp: string; accept: (sdp: string) => Promise<void> }> {
    const pc = new RTCPeerConnection({ iceServers: await servers(local) }), link = new RtcLink(newId(), pc, ready)
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    let once = false
    return {
      link, sdp: pc.localDescription!.sdp, accept: async sdp => {
        if (once) return
        once = true
        await pc.setRemoteDescription({ type: 'answer', sdp })
      },
    }
  }
  static async answer(id: string, sdp: string, local: boolean, ready: (l: RtcLink) => void): Promise<{ link: RtcLink; sdp: string }> {
    const pc = new RTCPeerConnection({ iceServers: await servers(local) }), link = new RtcLink(id, pc, ready)
    await pc.setRemoteDescription({ type: 'offer', sdp })
    await pc.setLocalDescription(await pc.createAnswer())
    await gathered(pc)
    return { link, sdp: pc.localDescription!.sdp }
  }
}

/** On the laptop server: the messages go through the server. It stands in the same room, so that is fast. */
export class LanLink extends Base {
  private readonly off: () => void
  /** side: 'h' = this is the host, 'g' = the guest */
  constructor(id: string, private readonly mail: Mail, private readonly side: 'h' | 'g') {
    super(id)
    this.off = mail.sub(`to:${id}:${side}`, n => {
      if (typeof n.b === 'string') this.gotBytes(Uint8Array.from(atob(n.b), c => c.charCodeAt(0)))
      else if (n.o) this.got(n.o as Note)
    })
    this.opened()
  }
  private get to(): string {
    return `to:${this.id}:${this.side === 'h' ? 'g' : 'h'}`
  }
  text(o: Note): void {
    this.mail.pub(this.to, { o })
  }
  bytes(b: Uint8Array): void {
    let s = ''
    for (const x of b) s += String.fromCharCode(x)
    this.mail.pub(this.to, { b: btoa(s) })
  }
  protected shut(): void {
    this.off()
  }
}
