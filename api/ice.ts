// GET /api/ice: extra servers for the direct lines between players. Without settings it is an empty list, and the game uses only STUN.
// Some networks (many mobile networks) allow no direct line. A relay (TURN) helps there. Cloudflare has one with 1,000 GB free per month:
// make a TURN key in the Cloudflare dashboard and put TURN_KEY_ID and TURN_KEY_TOKEN into the Vercel project settings. No code changes.
type Res = { setHeader(k: string, v: string): void; status(n: number): Res; json(o: unknown): void }

export default async function handler(_q: unknown, r: Res): Promise<void> {
  const id = process.env['TURN_KEY_ID'], token = process.env['TURN_KEY_TOKEN']
  r.setHeader('cache-control', 'no-store')
  if (!id || !token) return r.status(200).json({ ice: [] })
  try {
    const a = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 7200 }),
    })
    const j = (await a.json()) as { iceServers?: unknown }
    r.status(200).json({ ice: Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [] })
  } catch {
    r.status(200).json({ ice: [] })
  }
}
