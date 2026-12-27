// A game server for one Wi-Fi, also without internet:  npm run lan
// It gives the built game (dist/) to all phones and computers on the network, and carries the messages between them.
// The laptop can also make the network itself (mobile hotspot). First start on Windows: allow Node in the firewall window (private networks).
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)), PORT = Number(process.env.PORT ?? 8080)
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' }

const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url ?? '/', 'http://x').pathname)
  if (path === '/lan.json') {
    r.setHeader('content-type', 'application/json')
    return r.end('{"lan":true}')
  }
  const file = normalize(join(DIST, path === '/' ? 'index.html' : path))
  if (!file.startsWith(DIST + sep)) return r.writeHead(403).end()
  try {
    if (!(await stat(file)).isFile()) throw 0
    r.setHeader('content-type', TYPE[extname(file)] ?? 'application/octet-stream')
    if (path.startsWith('/assets/')) r.setHeader('cache-control', 'public, max-age=31536000, immutable')
    r.end(await readFile(file))
  } catch {
    r.writeHead(404).end()
  }
})

/** topic -> who listens */
const topics = new Map()
const wss = new WebSocketServer({ server, path: '/lan', maxPayload: 200_000 })
wss.on('connection', ws => {
  const mine = new Set()
  const drop = t => {
    mine.delete(t)
    topics.get(t)?.delete(ws)
    if (topics.get(t)?.size === 0) topics.delete(t)
  }
  ws._socket?.setNoDelay(true)
  ws.on('message', raw => {
    let m
    try {
      m = JSON.parse(String(raw))
    } catch {
      return
    }
    if (typeof m.s === 'string' && mine.size < 100) {
      mine.add(m.s)
      if (!topics.has(m.s)) topics.set(m.s, new Set())
      topics.get(m.s).add(ws)
    } else if (typeof m.u === 'string') drop(m.u)
    else if (typeof m.t === 'string') for (const o of topics.get(m.t) ?? []) if (o !== ws && o.readyState === 1) o.send(String(raw))
  })
  ws.on('close', () => [...mine].forEach(drop))
  ws.on('error', () => {})
})

server.listen(PORT, '0.0.0.0', () => {
  const at = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address)
  console.log('\n  BRAWLKAI 3D on this Wi-Fi. Open one of these addresses on every phone and computer:\n')
  for (const a of at) console.log(`    http://${a}:${PORT}/?room`)
  console.log(`\n  On this computer: http://localhost:${PORT}/?room\n  Stop: Ctrl+C\n`)
})
