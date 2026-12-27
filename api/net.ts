// GET /api/net: a short name for the network of the caller. All devices behind one router have the same public address, so they get the
// same name and see each other in "Games on your Wi-Fi". The address itself is not sent and not kept: only a hash with a secret of the day.
import { createHash } from 'node:crypto'

type Req = { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }
type Res = { setHeader(k: string, v: string): void; status(n: number): Res; json(o: unknown): void }

export default function handler(q: Req, r: Res): void {
  const h = q.headers['x-real-ip'] ?? q.headers['x-forwarded-for']
  let ip = (Array.isArray(h) ? h[0]! : (h ?? '')).split(',')[0]!.trim()
  // IPv6: every device has its own address, the first half belongs to the network
  if (ip.includes(':') && !ip.includes('.')) {
    const [a, b = ''] = ip.split('::'), left = a!.split(':').filter(Boolean), right = b.split(':').filter(Boolean)
    const all = ip.includes('::') ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left
    ip = all.slice(0, 4).join(':')
  }
  r.setHeader('cache-control', 'no-store')
  if (!ip) return r.status(200).json({})
  const salt = process.env['NET_SALT'] ?? process.env['VERCEL_PROJECT_ID'] ?? 'brawlkai'
  const day = new Date().toISOString().slice(0, 10)
  r.status(200).json({ net: createHash('sha256').update(`${salt}|${day}|${ip}`).digest('hex').slice(0, 24) })
}
