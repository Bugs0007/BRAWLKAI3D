// How two devices find each other before they are connected: short messages on a public board. Everybody who knows the topic reads them.
// Two boards:
//   NostrMail  free public Nostr relays (wss). No account and no own server. The text is encrypted with a key made from the topic,
//              so a relay sees only noise. Only the first handshake and the list of open games go this way, never the match.
//   LanMail    the small server of tools/lan-server.mjs, for a Wi-Fi without internet
import { schnorr } from '@noble/secp256k1'

export type Note = Record<string, unknown>
export interface Mail {
  readonly kind: 'web' | 'lan'
  /** true when at least one board answers */
  readonly up: boolean
  pub(topic: string, note: Note): void
  /** returns: stop */
  sub(topic: string, on: (note: Note) => void): () => void
  close(): void
}

const hex = (b: Uint8Array): string => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
const text = new TextEncoder(), untext = new TextDecoder()
const sha = async (s: string): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(s)))
const b64 = (b: Uint8Array): string => {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s)
}
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), c => c.charCodeAt(0))

/** Both sides must use the same boards, so the list is fixed. Many: some are down on every day
 * (checked from India on 2026-12-27: all eight answer in 0.15 to 0.35 s). ?relays=wss://a,wss://b for tests. */
const RELAYS = [
  'wss://relay.primal.net', 'wss://relay.snort.social', 'wss://yabu.me', 'wss://relay.nostr.com',
  'wss://relay.mostro.network', 'wss://nostr-01.yakihonne.com', 'wss://nostr.azzamo.net', 'wss://relay.ditto.pub',
]

type Board = { url: string; ws: WebSocket | null; wait: number; timer: number }
type Topic = { name: string; tag: string; kind: number; key: CryptoKey; on: Set<(n: Note) => void> }

export class NostrMail implements Mail {
  readonly kind = 'web'
  private readonly boards: Board[]
  private readonly topics = new Map<string, Promise<Topic>>()
  private readonly byTag = new Map<string, Topic>()
  private readonly seen = new Set<string>()
  private readonly me = schnorr.keygen()
  private closed = false

  constructor(relays: readonly string[] = RELAYS) {
    this.boards = relays.map(url => ({ url, ws: null, wait: 1000, timer: 0 }))
    for (const b of this.boards) this.open(b)
  }

  get up(): boolean {
    return this.boards.some(b => b.ws?.readyState === 1)
  }
  get count(): number {
    return this.boards.filter(b => b.ws?.readyState === 1).length
  }

  private open(b: Board): void {
    if (this.closed) return
    let ws: WebSocket
    try {
      ws = new WebSocket(b.url)
    } catch {
      return
    }
    b.ws = ws
    ws.onopen = () => {
      b.wait = 1000
      for (const t of this.byTag.values()) this.ask(ws, t)
    }
    ws.onmessage = e => void this.read(String(e.data))
    ws.onclose = () => {
      if (b.ws !== ws || this.closed) return
      b.ws = null
      b.wait = Math.min(60000, b.wait * 2)
      b.timer = window.setTimeout(() => this.open(b), b.wait)
    }
  }

  private ask(ws: WebSocket, t: Topic): void {
    ws.send(JSON.stringify(['REQ', t.tag.slice(0, 24), { kinds: [t.kind], '#x': [t.tag], since: Math.floor(Date.now() / 1000) - 60 }]))
  }

  private topic(name: string): Promise<Topic> {
    let p = this.topics.get(name)
    if (!p) {
      p = (async () => {
        const tag = hex(await sha(`bk3d-topic:${name}`)).slice(0, 40)
        const key = await crypto.subtle.importKey('raw', (await sha(`bk3d-key:${name}`)) as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['encrypt', 'decrypt'])
        // 20000 to 29999: the relays hand these on and do not keep them
        return { name, tag, kind: 20000 + (parseInt(tag.slice(0, 6), 16) % 10000), key, on: new Set() }
      })()
      this.topics.set(name, p)
    }
    return p
  }

  private async read(raw: string): Promise<void> {
    let m: unknown
    try {
      m = JSON.parse(raw)
    } catch {
      return
    }
    if (!Array.isArray(m) || m[0] !== 'EVENT') return
    const e = m[2] as { id?: string; tags?: string[][]; content?: string } | undefined
    if (!e || typeof e.id !== 'string' || typeof e.content !== 'string' || e.content.length > 60000 || this.seen.has(e.id)) return
    this.seen.add(e.id)
    if (this.seen.size > 3000) for (const id of this.seen) {
      this.seen.delete(id)
      if (this.seen.size <= 2000) break
    }
    const t = this.byTag.get(e.tags?.find(q => q[0] === 'x')?.[1] ?? '')
    if (!t) return
    try {
      const b = unb64(e.content)
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, t.key, b.subarray(12))
      const note = JSON.parse(untext.decode(plain)) as Note
      if (note && typeof note === 'object') for (const f of [...t.on]) f(note)
    } catch {
      /* not from this game */
    }
  }

  pub(name: string, note: Note): void {
    void (async () => {
      const t = await this.topic(name)
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, t.key, text.encode(JSON.stringify(note))))
      const all = new Uint8Array(12 + body.length)
      all.set(iv)
      all.set(body, 12)
      const pubkey = hex(this.me.publicKey), at = Math.floor(Date.now() / 1000), tags = [['x', t.tag]], content = b64(all)
      const id = await sha(JSON.stringify([0, pubkey, at, t.kind, tags, content]))
      this.seen.add(hex(id))
      const sig = hex(await schnorr.signAsync(id, this.me.secretKey))
      const msg = JSON.stringify(['EVENT', { id: hex(id), pubkey, created_at: at, kind: t.kind, tags, content, sig }])
      for (const b of this.boards) if (b.ws?.readyState === 1) b.ws.send(msg)
    })()
  }

  sub(name: string, on: (n: Note) => void): () => void {
    let off = false, T: Topic | null = null
    void this.topic(name).then(t => {
      if (off || this.closed) return
      T = t
      t.on.add(on)
      if (this.byTag.has(t.tag)) return
      this.byTag.set(t.tag, t)
      for (const b of this.boards) if (b.ws?.readyState === 1) this.ask(b.ws, t)
    })
    return () => {
      off = true
      const t = T
      if (!t) return
      t.on.delete(on)
      if (t.on.size > 0) return
      this.byTag.delete(t.tag)
      for (const b of this.boards) if (b.ws?.readyState === 1) b.ws.send(JSON.stringify(['CLOSE', t.tag.slice(0, 24)]))
    }
  }

  close(): void {
    this.closed = true
    for (const b of this.boards) {
      window.clearTimeout(b.timer)
      b.ws?.close()
    }
  }
}

export class LanMail implements Mail {
  readonly kind = 'lan'
  private ws: WebSocket | null = null
  private readonly on = new Map<string, Set<(n: Note) => void>>()
  private closed = false
  private readonly wait: string[] = []

  constructor(private readonly url: string) {
    this.open()
  }
  get up(): boolean {
    return this.ws?.readyState === 1
  }
  private open(): void {
    const ws = new WebSocket(this.url)
    this.ws = ws
    ws.onopen = () => {
      for (const t of this.on.keys()) ws.send(JSON.stringify({ s: t }))
      for (const m of this.wait.splice(0)) ws.send(m)
    }
    ws.onmessage = e => {
      try {
        const m = JSON.parse(String(e.data)) as { t: string; n: Note }
        for (const f of [...(this.on.get(m.t) ?? [])]) f(m.n)
      } catch {
        /* junk */
      }
    }
    ws.onclose = () => void (this.closed || window.setTimeout(() => this.open(), 800))
  }
  pub(topic: string, n: Note): void {
    const m = JSON.stringify({ t: topic, n })
    if (this.up) this.ws!.send(m)
    else if (this.wait.length < 20) this.wait.push(m)
  }
  sub(topic: string, on: (n: Note) => void): () => void {
    let set = this.on.get(topic)
    if (!set) {
      this.on.set(topic, (set = new Set()))
      if (this.up) this.ws!.send(JSON.stringify({ s: topic }))
    }
    set.add(on)
    return () => {
      set.delete(on)
      if (set.size > 0) return
      this.on.delete(topic)
      if (this.up) this.ws!.send(JSON.stringify({ u: topic }))
    }
  }
  close(): void {
    this.closed = true
    this.ws?.close()
  }
}

/** The page comes from the laptop server on this Wi-Fi? Then its board, else the public ones. */
export async function openMail(): Promise<Mail> {
  const own = new URLSearchParams(location.search).get('relays')
  if (own) return new NostrMail(own.split(',').filter(u => /^wss?:\/\//.test(u)))
  try {
    const r = await fetch('/lan.json', { cache: 'no-store' })
    if (r.ok && ((await r.json()) as { lan?: boolean }).lan) return new LanMail(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/lan`)
  } catch {
    /* the normal site */
  }
  return new NostrMail()
}

/** A short name of this network: the same for all devices behind one router (api/net.ts). null: unknown */
export async function netName(): Promise<string | null> {
  try {
    const r = await fetch('/api/net', { cache: 'no-store' })
    const j = r.ok ? ((await r.json()) as { net?: string }) : {}
    return typeof j.net === 'string' && /^[\w-]{4,64}$/.test(j.net) ? j.net : null
  } catch {
    return null
  }
}
