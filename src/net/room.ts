// A room: the host keeps the list of players and the rules, the guests get copies. It lives in the page of the lobby. The match runs in a
// frame inside that page (src/net/play.ts), so the lines between the devices stay open from one match to the next.
import { PLAYABLE } from '../data/heroes'
import { HERO_DEFS } from '../data/heroes'
import { MATCH_RULES } from '../data/match'
import { MOST_PLAYERS, newParty, partyProblem, partySetup, type Member, type Party } from '../data/party'
import { cleanName } from '../me'
import { SIM_VERSION } from '../render/cine/version'
import { CRIT } from '../sim/combat/crit'
import { combat } from '../sim/combat/tuning'
import { hashState } from '../sim/hash'
import type { WorldSetup } from '../sim/world'
import { LanLink, newId, RtcLink, type Link } from './link'
import type { Mail, Note } from './mail'
import { GuestSync, HostSync } from './sync'

/** Only devices with the same game rules can play together. */
export const GAME = `${SIM_VERSION}-${hashState({ h: JSON.parse(JSON.stringify(HERO_DEFS)), c: JSON.parse(JSON.stringify(combat)) })}`
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'
export const newCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => LETTERS[b % LETTERS.length]).join('')
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)

export type Profile = { name: string; hero: string; team: number }
export type Card = { code: string; name: string; rule: string; n: number; size: number; live: boolean }

const place = (code: string): string => `room:${GAME}:${code}`
const LIST_ALL = `open:${GAME}`, listWifi = (net: string): string => `wifi:${GAME}:${net}`

/** What the frame of the match gets. */
export type Match = {
  setup: WorldSetup
  /** seat i plays fighter seats[i] */
  seats: number[]
  /** the seat of this device */
  seat: number
  /** names by fighter, '' for a bot */
  names: string[]
  host: HostSync | null
  guest: GuestSync | null
  /** he comes back: no count, play what was missed */
  late: boolean
  /** skill of the bot that plays for a player who left */
  skill: number
  /** the picture is there */
  ready(): void
  /** count 3 2 1 now */
  onGo: () => void
  /** a short check that all devices show the same fight */
  check(tick: number, hash: string): void
  /** players that are not ready yet */
  waits(): number
  /** out of the match, stay in the room */
  back(): void
  /** out of the room */
  leave(): void
}

export abstract class Room {
  party: Party
  match: Match | null = null
  onChange: () => void = () => {}
  onMatch: () => void = () => {}
  /** the room is over: why */
  onOver: (why: string) => void = () => {}
  protected over = false
  constructor(readonly mail: Mail, readonly meId: string, party: Party, readonly me: Profile) {
    this.party = party
  }
  abstract readonly hosts: boolean
  abstract profile(p: Partial<Profile>): void
  abstract leave(): void
  protected setMatch(m: Match | null): void {
    this.match = m
    this.onMatch()
  }
  protected end(why: string): void {
    if (this.over) return
    this.over = true
    this.setMatch(null)
    this.onOver(why)
  }
}

const profileOf = (n: Note): Profile => ({ name: cleanName(n.name), hero: PLAYABLE.includes(String(n.hero)) ? String(n.hero) : 'ember', team: n.team === 2 ? 2 : 1 })

type Guest = { link: Link; member: Member | null; seat: number }

export class HostRoom extends Room {
  readonly hosts = true
  private readonly guests = new Map<string, Guest>()
  private readonly offs: (() => void)[] = []
  private readonly answers = new Map<string, Promise<string>>()
  private readonly timers: number[] = []
  private readonly hashes = new Map<number, string>()
  private readonly out: string[] = []
  private ready = new Set<number>()
  private coming = new Set<number>()
  private gone = false
  private lastCard = 0
  private readonly fixed = new Map<string, number>()

  constructor(mail: Mail, private readonly net: string | null, me: Profile, set: Partial<Party> = {}) {
    super(mail, newId(), { ...newParty(newCode()), ...set }, me)
    this.party.members = [{ id: this.meId, ...me, team: 1, ping: 0 }]
    this.offs.push(mail.sub(place(this.party.code), n => this.letter(n)))
    for (const t of this.lists(true)) this.offs.push(mail.sub(t, n => void (n.k === 'who' && this.announce(700))))
    this.timers.push(window.setInterval(() => this.announce(), 4000), window.setInterval(() => this.second(), 1000))
    this.announce()
  }

  private lists(all = false): string[] {
    const wifi = this.mail.kind === 'lan' ? listWifi('lan') : this.net ? listWifi(this.net) : null
    return [...(all || this.party.open === 'all' ? [LIST_ALL] : []), ...(wifi && (all || this.party.open !== 'code') ? [wifi] : [])]
  }
  private card(): Card {
    const p = this.party
    return { code: p.code, name: this.me.name, rule: p.rule, n: p.members.filter(m => !m.gone).length, size: MOST_PLAYERS, live: p.live }
  }
  private announce(gap = 0): void {
    const now = performance.now()
    if (now - this.lastCard < gap) return
    this.lastCard = now
    for (const t of this.lists()) this.mail.pub(t, { k: 'game', ...this.card() })
  }

  /** A device wants a line to this room. */
  private letter(n: Note): void {
    const id = typeof n.id === 'string' && /^\w{6,40}$/.test(n.id) ? n.id : null
    if (!id || this.over || this.guests.size > 24) return
    if (n.k === 'lan' && this.mail.kind === 'lan') {
      if (!this.guests.has(id)) this.welcome(new LanLink(id, this.mail, 'h'))
      return
    }
    if (n.k !== 'offer' || typeof n.sdp !== 'string' || n.sdp.length > 20000) return
    let a = this.answers.get(id)
    if (!a) {
      a = RtcLink.answer(id, n.sdp, n.local === true, l => this.welcome(l)).then(r => r.sdp)
      this.answers.set(id, a)
      a.catch(() => this.answers.delete(id))
    }
    void a.then(sdp => this.mail.pub(place(this.party.code), { k: 'answer', to: id, sdp }), () => {})
  }

  private welcome(link: Link): void {
    const g: Guest = { link, member: null, seat: -1 }
    this.guests.set(link.id, g)
    link.onText = n => this.heard(g, n)
    link.onBytes = b => void (g.seat > 0 && this.match?.host?.recv(g.seat, b))
    link.onClose = () => this.lost(g)
    link.text({ k: 'card', ...this.card() })
  }

  private heard(g: Guest, n: Note): void {
    const p = this.party
    if (n.k === 'hi' && !g.member) {
      const id = typeof n.pid === 'string' && /^\w{6,40}$/.test(n.pid) ? n.pid : g.link.id
      if (this.out.includes(id)) return void g.link.text({ k: 'no', why: 'THE HOST CLOSED THE ROOM FOR YOU' })
      const back = p.members.find(m => m.id === id && m.gone)
      if (!back && p.members.length >= MOST_PLAYERS) return void g.link.text({ k: 'no', why: 'THE ROOM IS FULL' })
      if (back) {
        back.gone = false
        g.member = back
        const seat = this.match ? this.seatOf(back.id) : -1
        if (seat > 0) this.enter(g, seat, true)
      } else {
        g.member = { id: p.members.some(m => m.id === id) ? g.link.id : id, ...profileOf(n), ping: 0 }
        // the smaller team
        g.member.team = p.members.filter(m => m.team === 1).length <= p.members.filter(m => m.team === 2).length ? 1 : 2
        p.members.push(g.member)
      }
      this.changed()
    } else if (n.k === 'set' && g.member) {
      Object.assign(g.member, profileOf({ ...g.member, ...n }))
      this.changed()
    } else if (n.k === 'ready' && g.seat > 0) {
      this.ready.add(g.seat)
      this.go()
    } else if (n.k === 'out' && g.seat > 0) {
      this.match?.host?.setAi(g.seat, true)
      this.ready.add(g.seat)
      this.coming.delete(g.seat)
      g.seat = -1
      this.go()
    } else if (n.k === 'hash' && g.seat > 0 && g.member) {
      const mine = this.hashes.get(Number(n.t))
      if (mine === undefined || mine === n.h) return
      // his device shows another fight: give him the match again from the start, two times at most
      const times = (this.fixed.get(g.member.id) ?? 0) + 1
      this.fixed.set(g.member.id, times)
      console.warn(`[net] ${g.member.name} is out of step at tick ${String(n.t)}`)
      if (times <= 2) this.enter(g, g.seat, true)
      else g.link.text({ k: 'end' })
    }
  }

  private seatOf(id: string): number {
    return this.seated.indexOf(id)
  }
  /** member ids by seat */
  private seated: string[] = []

  /** Give this guest his seat in the running match. */
  private enter(g: Guest, seat: number, late: boolean): void {
    const m = this.match
    if (!m?.host) return
    g.seat = seat
    if (late) {
      m.host.setAi(seat, true)
      m.host.restart(seat)
      this.coming.add(seat)
    }
    g.link.text({ k: 'start', setup: m.setup as unknown as Note, seats: m.seats, seat, names: m.names, late, skill: m.skill })
  }

  private lost(g: Guest): void {
    this.guests.delete(g.link.id)
    this.answers.delete(g.link.id)
    if (!g.member) return
    if (g.seat > 0 && this.match?.host) {
      this.match.host.setAi(g.seat, true)
      this.ready.add(g.seat)
      this.coming.delete(g.seat)
      g.member.gone = true
      this.go()
    } else this.party.members = this.party.members.filter(m => m !== g.member)
    this.changed()
  }

  private second(): void {
    for (const g of this.guests.values()) if (g.member) g.member.ping = Math.max(0, Math.round(g.link.ping))
    const s = this.match?.host
    // silent for five seconds (a call on the phone, a dead spot in the house): a bot plays until he is back
    if (s && s.log.length > 0) for (const g of this.guests.values()) if (g.seat > 0 && !this.coming.has(g.seat) && s.quiet(g.seat) > 300) {
      s.setAi(g.seat, true)
      this.coming.add(g.seat)
    }
    if (s) for (const seat of [...this.coming]) if (s.log.length > 0 && s.behind(seat) < 90 && s.quiet(seat) < 30) {
      s.setAi(seat, false)
      this.coming.delete(seat)
    }
    if (this.guests.size > 0) this.tell()
  }

  private tell(): void {
    for (const g of this.guests.values()) g.link.text(g.member ? { k: 'party', party: this.party as unknown as Note, you: g.member.id } : { k: 'card', ...this.card() })
  }
  private changed(): void {
    this.announce(700)
    this.tell()
    this.onChange()
  }

  rules(p: Partial<Pick<Party, 'open' | 'rule' | 'ko' | 'map' | 'teams' | 'size' | 'skill'>>): void {
    Object.assign(this.party, p)
    this.changed()
  }
  profile(p: Partial<Profile>): void {
    Object.assign(this.me, p)
    Object.assign(this.party.members[0]!, p)
    this.changed()
  }
  kick(id: string): void {
    for (const g of this.guests.values()) if (g.member?.id === id) {
      this.out.push(id)
      g.link.text({ k: 'no', why: 'THE HOST CLOSED THE ROOM FOR YOU' })
      window.setTimeout(() => g.link.close(), 200)
    }
    this.party.members = this.party.members.filter(m => m.id !== id || !m.gone)
    this.changed()
  }

  start(): void {
    const p = this.party
    p.members = p.members.filter(m => !m.gone)
    if (this.match || partyProblem(p)) return
    const { setup, seats } = partySetup(p, PLAYABLE, (Math.random() * 2 ** 31) | 0, CRIT.chance)
    this.seated = p.members.map(m => m.id)
    const names = setup.fighters.map((_, i) => p.members[seats.indexOf(i)]?.name ?? '')
    this.ready.clear()
    this.coming.clear()
    this.hashes.clear()
    this.fixed.clear()
    this.gone = false
    const bySeat = (seat: number): Guest | undefined => [...this.guests.values()].find(g => g.seat === seat)
    const host = new HostSync(seats.length, (seat, b) => bySeat(seat)?.link.bytes(b))
    p.live = true
    const m: Match = {
      setup, seats, seat: 0, names, host, guest: null, late: false, skill: Math.max(25, p.skill), onGo: () => {},
      ready: () => {
        this.ready.add(0)
        this.go()
        // somebody's device is very slow or he looks away: the others do not wait for ever
        window.setTimeout(() => this.match === m && this.go(true), 20000)
      },
      check: (t, h) => {
        this.hashes.set(t, h)
        if (this.hashes.size > 90) this.hashes.delete(this.hashes.keys().next().value!)
      },
      waits: () => seats.length - this.ready.size,
      back: () => this.stop(),
      leave: () => this.leave(),
    }
    this.match = m
    for (const g of this.guests.values()) {
      const seat = g.member ? this.seatOf(g.member.id) : -1
      if (seat > 0) this.enter(g, seat, false)
    }
    this.onMatch()
    this.changed()
  }

  private go(now = false): void {
    if (this.gone || !this.match || (!now && this.ready.size < this.match.seats.length)) return
    this.gone = true
    for (const g of this.guests.values()) if (g.seat > 0) g.link.text({ k: 'go' })
    this.match.onGo()
  }

  /** The match is over: everybody goes back to the room. */
  stop(): void {
    if (!this.match) return
    for (const g of this.guests.values()) {
      if (g.member) g.link.text({ k: 'end' })
      g.seat = -1
    }
    this.party.live = false
    this.party.members = this.party.members.filter(m => !m.gone)
    this.setMatch(null)
    this.changed()
  }

  leave(): void {
    if (this.over) return
    for (const t of this.lists(true)) this.mail.pub(t, { k: 'closed', code: this.party.code })
    for (const g of [...this.guests.values()]) {
      g.link.text({ k: 'over' })
      g.link.close()
    }
    for (const t of this.timers) window.clearInterval(t)
    for (const f of this.offs) f()
    this.end('')
  }
}

const PID = 'bk3d.pid'
/** The same page gets the same name tag after a reload: so a player can come back into his seat. */
const myPid = (): string => {
  try {
    const s = sessionStorage.getItem(PID) ?? newId()
    sessionStorage.setItem(PID, s)
    return s
  } catch {
    return newId()
  }
}

/** A line to the room with this code. local: only when both devices are on the same network. */
function reach(mail: Mail, code: string, local: boolean, ready: (l: Link) => void, failed: () => void): () => void {
  if (mail.kind === 'lan') {
    const l = new LanLink(newId(), mail, 'g')
    const knock = (): void => mail.pub(place(code), { k: 'lan', id: l.id })
    let up = false
    l.onText = () => {
      if (up) return
      up = true
      window.clearInterval(t)
      window.clearTimeout(end)
      ready(l)
    }
    const t = window.setInterval(knock, 1500), end = window.setTimeout(() => {
      if (up) return
      window.clearInterval(t)
      l.close()
      failed()
    }, 7000)
    knock()
    return () => {
      window.clearInterval(t)
      window.clearTimeout(end)
      if (!up) l.close()
    }
  }
  let stopped = false, up = false, off = (): void => {}, t = 0, end = 0, link: Link | null = null
  const stop = (): void => {
    stopped = true
    window.clearInterval(t)
    window.clearTimeout(end)
    off()
  }
  void RtcLink.offer(local, l => {
    up = true
    stop()
    ready(l)
  }).then(({ link: l, sdp, accept }) => {
    link = l
    if (stopped) return l.close()
    off = mail.sub(place(code), n => void (n.k === 'answer' && n.to === l.id && typeof n.sdp === 'string' && accept(n.sdp).catch(() => {})))
    const knock = (): void => mail.pub(place(code), { k: 'offer', id: l.id, sdp, local })
    window.setTimeout(knock, 250)
    t = window.setInterval(knock, 3500)
    end = window.setTimeout(() => {
      if (up) return
      stop()
      l.close()
      failed()
    }, local ? 15000 : 24000)
  }, failed)
  return () => {
    stop()
    if (!up) link?.close()
  }
}

export class GuestRoom extends Room {
  readonly hosts = false
  /** the host let this device in */
  inside = false
  private link: Link | null = null
  private halt: () => void = () => {}
  private tries = 0

  constructor(mail: Mail, code: string, me: Profile, line?: Link) {
    super(mail, myPid(), newParty(code), me)
    if (line?.open) this.use(line)
    else this.dial()
  }
  private dial(): void {
    this.halt = reach(this.mail, this.party.code, false, l => this.use(l), () => this.end(this.inside ? 'THE LINE TO THE HOST BROKE' : 'NO CONNECTION. IS THE CODE RIGHT? SOME NETWORKS BLOCK DIRECT LINES: TRY THE SAME WI-FI'))
  }
  private use(l: Link): void {
    this.link = l
    l.onText = n => this.heard(n)
    l.onBytes = b => this.match?.guest?.recv(b)
    l.onClose = () => {
      if (this.over) return
      // a short break: try to come back into the seat
      if (this.inside && this.tries++ < 3) {
        this.setMatch(null)
        this.inside = false
        this.onChange()
        this.dial()
      } else this.end('THE HOST LEFT')
    }
    l.text({ k: 'hi', pid: this.meId, ...this.me })
  }
  private heard(n: Note): void {
    if (n.k === 'party' && n.party) {
      const p = n.party as unknown as Party
      if (!Array.isArray(p.members)) return
      // everything that goes into the page is cleaned here
      this.party = {
        code: cleanCode(String(p.code)), open: p.open === 'wifi' || p.open === 'code' ? p.open : 'all', rule: ([...MATCH_RULES, 'waves'] as string[]).includes(p.rule) ? p.rule : 'ko', ko: Number(p.ko) || 5,
        map: String(p.map), teams: !!p.teams, size: Number(p.size) || 2, skill: Number(p.skill) || 50, live: !!p.live,
        members: p.members.slice(0, MOST_PLAYERS).map(m => ({ ...profileOf(m as unknown as Note), id: String(m.id), ping: Number(m.ping) || 0, gone: !!m.gone })),
      }
      this.inside = true
      const mine = this.party.members.find(m => m.id === n.you)
      if (mine) this.seat = mine.id
      this.onChange()
    } else if (n.k === 'start') this.begin(n)
    else if (n.k === 'go') this.match?.onGo()
    else if (n.k === 'end') this.setMatch(null)
    else if (n.k === 'no') this.end(String(n.why).replace(/[^\w .,?'-]/g, '').slice(0, 80))
    else if (n.k === 'over') this.end('THE HOST LEFT')
  }
  /** the id of this device in the list */
  seat = ''

  private begin(n: Note): void {
    const seats = n.seats as number[], setup = n.setup as WorldSetup, link = this.link!
    if (!Array.isArray(seats) || !setup || !Array.isArray(setup.fighters) || setup.fighters.length > 10 || !setup.fighters.every(f => PLAYABLE.includes(f.hero))) return
    this.setMatch(null)
    const guest = new GuestSync(seats.length, b => link.bytes(b))
    this.setMatch({
      setup, seats, seat: Number(n.seat), names: (n.names as unknown[]).map(q => (q ? cleanName(q) : '')), host: null, guest, late: n.late === true, skill: Number(n.skill) || 50, onGo: () => {},
      ready: () => link.text({ k: 'ready' }),
      check: (t, h) => link.text({ k: 'hash', t, h }),
      waits: () => 1,
      back: () => {
        link.text({ k: 'out' })
        this.setMatch(null)
      },
      leave: () => this.leave(),
    })
  }
  profile(p: Partial<Profile>): void {
    Object.assign(this.me, p)
    this.link?.text({ k: 'set', ...this.me, ...p })
  }
  leave(): void {
    this.halt()
    this.over = true
    this.link?.close()
    this.setMatch(null)
    this.onOver('')
  }
}

export type Found = Card & { wifi: boolean; link: Link | null; seen: number }

/** The list of games: on this Wi-Fi, and open for everybody. A Wi-Fi game shows up only after a direct line on this network stands. */
export class Finder {
  onChange: () => void = () => {}
  private readonly all = new Map<string, Found>()
  private readonly offs: (() => void)[] = []
  private readonly tries = new Map<string, () => void>()
  private readonly failed = new Map<string, number>()
  private readonly timer: number

  constructor(private readonly mail: Mail, private readonly net: string | null) {
    const wifi = mail.kind === 'lan' ? listWifi('lan') : net ? listWifi(net) : null
    if (mail.kind !== 'lan') this.offs.push(mail.sub(LIST_ALL, n => this.note(n, false)))
    if (wifi) this.offs.push(mail.sub(wifi, n => this.note(n, true)))
    const ask = (): void => {
      if (mail.kind !== 'lan') mail.pub(LIST_ALL, { k: 'who' })
      if (wifi) mail.pub(wifi, { k: 'who' })
    }
    let asked = 0
    this.timer = window.setInterval(() => {
      // the boards need a moment to open
      if (mail.up && asked < 3) {
        asked++
        ask()
      }
      const now = performance.now()
      for (const [c, f] of this.all) if (now - f.seen > 13000 && !f.link?.open) this.drop(c)
    }, 900)
  }

  get list(): Found[] {
    return [...this.all.values()].filter(f => !f.wifi || this.mail.kind === 'lan' || f.link?.open).sort((a, b) => Number(b.wifi) - Number(a.wifi) || Number(a.live) - Number(b.live) || b.n - a.n)
  }
  private drop(code: string): void {
    this.all.get(code)?.link?.close()
    this.all.delete(code)
    this.tries.get(code)?.()
    this.tries.delete(code)
    this.onChange()
  }
  private note(n: Note, wifi: boolean): void {
    const code = cleanCode(String(n.code ?? ''))
    if (code.length !== 4) return
    if (n.k === 'closed') return this.drop(code)
    if (n.k !== 'game') return
    const old = this.all.get(code)
    if (!old && this.all.size >= 60) return
    const f: Found = old ?? { code, name: '', rule: 'ko', n: 1, size: MOST_PLAYERS, live: false, wifi: false, link: null, seen: 0 }
    Object.assign(f, { name: cleanName(n.name), rule: ([...MATCH_RULES, 'waves'] as string[]).includes(String(n.rule)) ? String(n.rule) : 'ko', n: Math.max(1, Math.min(MOST_PLAYERS, Number(n.n) || 1)), live: !!n.live, seen: performance.now() })
    this.all.set(code, f)
    if (wifi && this.mail.kind === 'lan') f.wifi = true
    else if (wifi && !f.link && !this.tries.has(code) && performance.now() - (this.failed.get(code) ?? -1e9) > 40000) {
      this.tries.set(code, reach(this.mail, code, true, l => {
        this.tries.delete(code)
        const g = this.all.get(code)
        if (!g) return l.close()
        g.link = l
        g.wifi = true
        l.onText = c => void (c.k === 'card' && Object.assign(g, { n: Number(c.n) || 1, live: !!c.live, seen: performance.now() }) && this.onChange())
        l.onClose = () => {
          if (g.link !== l) return
          g.link = null
          g.wifi = false
          this.onChange()
        }
        this.onChange()
      }, () => {
        this.tries.delete(code)
        this.failed.set(code, performance.now())
      }))
    }
    this.onChange()
  }

  /** Give the open line of this game away: the room uses it now. */
  take(code: string): Link | undefined {
    const f = this.all.get(code), l = f?.link ?? undefined
    if (f) f.link = null
    return l
  }
  close(): void {
    window.clearInterval(this.timer)
    for (const f of this.offs) f()
    for (const s of this.tries.values()) s()
    for (const f of this.all.values()) f.link?.close()
    this.all.clear()
  }
}
