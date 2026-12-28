// Entry point. URL flags:
//   ?hero=<hero id>                 player hero (default ember; any id in src/data/heroes)
//   ?lab=move|terrain|fx|chars|anim dev labs (chars: character creator, anim: animation lab)
//   ?bot=0..1                       add one wander bot with this skill (default page: the level in the menu; labs: none)
//   ?mode=train|1v1|2v2|3v3|ffa     match mode (train = training room with panel)
//   ?map=test-arena|greybox         map (default test-arena; labs use greybox)
//   ?foe=<id>                       training dummy hero, or the second fighter in watch mode
//   ?mode=watch&hero=a&foe=b&ko=3   watch two bots fight, with a film camera (src/render/director.ts)
//      &cam=play|eyes|orbit|a|b start camera, &side=b the second fighter (play, eyes)
//   ?mode=match&s=...&ko=5          MATCH SETUP: any number of fighters, bots and teams (src/data/match.ts). Without you: WATCH
//      &rule=ko|death|royale|hill  its rules (src/sim/rules.ts)
//   ?mode=royale|death|hill|waves   you against bots with these rules
//   ?mode=1v1|2v2|3v3|ffa           match mode (default 1v1; ffa uses ?n=3..8 fighters, default 4)
//   ?mode=replay&id=x               the film of a finished duel (src/render/cine); &cut=best one minute, &make=1 write the
//                                   video file; without id: &hero=a&foe=b&seed=n films a new bot fight
//   ?room, ?room=ABCD               play with friends: the lobby (src/render/ui/rooms.ts), the match runs in a frame with ?mode=net
//   ?mode=tutorial                  the basics: short lessons with a sparring partner (src/render/tutorial.ts)
//   ?mode=learn&hero=ember          the course of one fighter: every skill, two combos, dragon, super (src/render/lessons.ts)
//   ?quality=high|medium|low        force a tier (else auto-detect, remembered)
//   ?webgl                          force the WebGL2 backend
//   ?capture                        manual clock: window.__brawlkai.advance(n, intent)
//   ?script=golden                  drive all fighters with the golden input script
//   ?golden                         also compute the golden hash into __brawlkai.golden
//   ?body=code                      old code-built bodies instead of the MakeHuman bodies
import { botLevel } from './data/bots'
import { ME, NAMES } from './me'
import { roomMatch } from './net/play'
import { CRIT } from './sim/combat/crit'
import { startApp, type Probe } from './render/app'
import { showMenu } from './render/menu'
import { initialTier } from './render/quality'
import { PLAYABLE } from './data/heroes'
import { matchRule, parseMatch, placeMatch, QUICK } from './data/match'
import type { RuleKind } from './sim/rules'
import { parseTeams, placeTeams } from './data/teams'
import { HERO_IDS, type HeroId } from './sim/movement/tuning'
import { GOLDEN_SETUP, GOLDEN_TICKS, goldenIntent, goldenPre } from './sim/script'
import { NO_INPUT } from './sim/input'
import { createWorld, snapshotHash, step, type WorldSetup } from './sim/world'

const params = new URLSearchParams(location.search)

const probe: Probe = {
  ready: false,
  backend: 'none',
  frames: 0,
  tick: 0,
  quality: 'medium',
  hash: () => '',
  viewColor: () => '',
  fighter: () => ({ state: 'none', x: 0, y: 0, z: 0, speed: 0, grounded: false }),
  advance: () => {},
}
;(window as unknown as { __brawlkai: Probe }).__brawlkai = probe

function goldenHash(): string {
  const w = createWorld(GOLDEN_SETUP)
  for (let t = 0; t < GOLDEN_TICKS; t++) {
    goldenPre(w)
    const intents = w.fighters.map((_, i) => goldenIntent(w.tick, i))
    step(w, intents)
  }
  return snapshotHash(w)
}

/** ?crit=0..1: dev */
const critChance = params.has('crit') ? Number(params.get('crit')) : CRIT.chance

function setup(): WorldSetup {
  if (params.get('script') === 'golden') return GOLDEN_SETUP
  const h = params.get('hero')
  const open = params.has('allheroes') ? HERO_IDS : PLAYABLE
  const hero: HeroId = open.includes(h as HeroId) ? (h as HeroId) : 'ember'
  const labRaw = params.get('lab')
  const botParam = params.get('bot')
  const skill = botParam !== null ? Number(botParam) : labRaw ? 0 : botLevel(false).skill / 100
  const fighters: WorldSetup['fighters'] = [{ hero, team: 0, spawn: 0 }]
  const bot = Math.round(Math.min(1, Math.max(0.05, skill || 0.5)) * 100)
  // bots play the heroes that have a finished model (the first four)
  const pool = PLAYABLE
  const pick = (k: number): HeroId => pool[(Math.max(0, pool.indexOf(hero)) + k) % pool.length]!
  const mode = params.get('mode')
  const spots = mode === 'match' ? parseMatch(params.get('s'), open) : null
  if (spots) {
    const seed = params.has('seed') ? Number(params.get('seed')) | 0 : (Math.random() * 2 ** 31) | 0
    return {
      killLimit: Math.min(50, Math.max(1, Number(params.get('ko') ?? 5) | 0)), crit: critChance, seed, map: params.get('map') ?? 'sky-temple',
      rule: { kind: matchRule(params.get('rule')) },
      fighters: placeMatch(spots, open, seed).map(q => ({ ...q, hero: q.hero as HeroId })),
    }
  }
  const roster = mode === 'watch' ? parseTeams(params.get('teams'), open) : null
  if (roster) {
    const level = botParam !== null ? bot : botLevel(true).skill
    return {
      killLimit: Math.min(20, Math.max(1, Number(params.get('ko') ?? 5) | 0)), crit: critChance,
      seed: params.has('seed') ? Number(params.get('seed')) | 0 : (Math.random() * 2 ** 31) | 0, map: params.get('map') ?? 'sky-temple',
      fighters: placeTeams(roster, 8).map(q => ({ hero: q.hero as HeroId, bot: level, team: q.team, spawn: q.spawn })),
    }
  }
  if (mode === 'watch') {
    const foe = params.get('foe')
    const second: HeroId = open.includes(foe as HeroId) ? (foe as HeroId) : pick(1)
    const level = botParam !== null ? bot : botLevel(true).skill
    return {
      killLimit: Math.min(10, Math.max(1, Number(params.get('ko') ?? 3) | 0)),
      // every fight is a new one; ?seed=n repeats one
      crit: critChance,
      seed: params.has('seed') ? Number(params.get('seed')) | 0 : (Math.random() * 2 ** 31) | 0,
      map: params.get('map') ?? 'sky-temple',
      fighters: [{ hero, bot: level, team: 0, spawn: 0 }, { hero: second, bot: level, team: 1, spawn: 4 }],
    }
  }
  const many = QUICK[mode as RuleKind]
  if (many !== undefined) {
    // BATTLE ROYALE, DEATHMATCH, KING OF THE HILL, SURVIVAL: you against bots
    const seed = params.has('seed') ? Number(params.get('seed')) | 0 : (Math.random() * 2 ** 31) | 0
    for (let k = 1; k <= many; k++) fighters.push({ hero: pick(k), bot, team: mode === 'waves' ? 1 : k, spawn: k })
    return { crit: critChance, killLimit: 0, rule: { kind: mode as RuleKind }, seed, map: params.get('map') ?? 'sky-temple', fighters }
  }
  if (mode === '2v2' || mode === '3v3') {
    const per = mode === '2v2' ? 2 : 3
    for (let k = 1; k < per; k++) fighters.push({ hero: pick(k), bot, team: 0, spawn: k })
    for (let k = 0; k < per; k++) fighters.push({ hero: pick(k + 1), bot, team: 1, spawn: 4 + k })
  } else if (mode === 'ffa') {
    const n = Math.min(8, Math.max(3, Number(params.get('n') ?? 4) | 0))
    for (let k = 1; k < n; k++) fighters.push({ hero: pick(k), bot, team: k, spawn: k })
  } else if (mode === 'tutorial' || mode === 'learn') {
    fighters.push({ hero: hero === 'tide' ? 'boulder' : 'tide', bot: 0, team: 1, spawn: 4 })
  } else if (mode === 'train') {
    const foe = params.get('foe')
    fighters.push({ hero: open.includes(foe as HeroId) ? (foe as HeroId) : pick(1), bot: 0, team: 1, spawn: 4 })
  } else if (skill > 0) fighters.push({ hero: pick(1), bot, team: 1, spawn: 4 })
  return { crit: labRaw || mode === 'tutorial' || mode === 'learn' ? 0 : critChance, killLimit: labRaw || mode === 'train' || mode === 'tutorial' || mode === 'learn' ? 0 : fighters.length === 2 ? 5 : 10, // 1v1: health is 3.5 times, so five knock-outs are a full match
     seed: Number(params.get('seed') ?? 1) | 0, map: params.get('map') ?? (labRaw ? 'greybox' : 'sky-temple'), fighters }
}

/** ?mode=replay&id=...: the film of a fight from the shelf. &cut=best: a minute of it. &make=1: write the video file. */
async function replay(): Promise<void> {
  const [{ playTape, shelf, SIM_VERSION, unpackIntents }, { writeScript }, { Cine }, { waiting }] = await Promise.all([import('./render/cine/tape'), import('./render/cine/script'), import('./render/cine/cine'), import('./render/cine/waiting')])
  let r = shelf().find(q => q.id === params.get('id'))
  // ?mode=replay&hero=a&foe=b&seed=n: the film of a fight that nobody has watched yet
  if (!r && params.has('seed')) {
    const p = new URLSearchParams(location.search)
    const hero = p.get('hero') as HeroId, foe = p.get('foe') as HeroId
    r = { id: 'seed', v: SIM_VERSION, when: Date.now(), ticks: 5 * 3600, hash: '', kills: [0, 0], win: -1, setup: { killLimit: Math.max(1, Number(p.get('ko') ?? 3)), seed: Number(p.get('seed')) | 0, crit: critChance, map: 'sky-temple', fighters: [{ hero, bot: botLevel(true).skill, team: 0, spawn: 0 }, { hero: foe, bot: botLevel(true).skill, team: 1, spawn: 4 }] } }
  }
  if (!r) {
    location.href = location.pathname
    return
  }
  const wait = waiting(document.body)
  const tape = await playTape(r, k => wait.at(k * 0.9))
  if (r.id === 'seed') tape.same = true
  const best = params.get('cut') === 'best'
  const script = writeScript(tape, best ? 'best' : 'full')
  const make = params.has('make')
  if (params.has('at')) script.skips.unshift([20, Number(params.get('at'))]) // dev: begin here
  const keys = r.keys ? unpackIntents(r.keys) : null
  // the file is always made with the best picture
  const { tier, auto } = make && !params.has('quality') ? { tier: 'high' as const, auto: false } : initialTier(params)
  const size = params.get('size')?.split('x').map(Number) as [number, number] | undefined
  const day = new Date(r.when), two = (n: number): string => String(n).padStart(2, '0')
  const name = `brawlkai3d-${r.setup.fighters.map(f => f.hero).join('-vs-')}${best ? '-best' : ''}-${day.getFullYear()}${two(day.getMonth() + 1)}${two(day.getDate())}-${two(day.getHours())}${two(day.getMinutes())}.mp4`
  await startApp(
    {
      world: createWorld(r.setup), lab: 'none', tier, autoTier: auto && !make, forceWebGL: params.has('webgl'), capture: false,
      cine: { crew: new Cine(tape, script), make, name, size },
      script: keys ? (tick, i) => (i === 0 ? keys[tick] ?? NO_INPUT : NO_INPUT) : undefined,
    },
    probe,
  )
  wait.done()
}

/** dev: ?trailer films the takes that wait (src/dev/trailer). */
async function trailer(): Promise<void> {
  const { Crew, nextJob, shoot, record, drive } = await import('./dev/trailer/crew')
  const job = nextJob()
  if (!job) return
  if (params.has('hud')) {
    // only the screen of the player, tick by tick (tools/trailer): the picture itself is made on another run
    const take = job.take, world = createWorld(take.setup)
    ME.id = take.me ?? 0
    Object.assign(window, { __world: world })
    return startApp({ world, lab: 'none', tier: 'low', autoTier: false, forceWebGL: true, capture: true, script: (_t, i) => (i === 0 ? (keysNow = drive(take, world)) : keysNow)[i] ?? NO_INPUT }, probe)
  }
  const [w, h] = job.size, crew = new Crew(job.take, record(job.take), h > w), world = createWorld(job.take.setup)
  await startApp({ world, lab: 'none', tier: 'high', autoTier: false, forceWebGL: params.has('webgl'), capture: false, cine: { crew, make: true, name: job.take.name, size: job.size, shoot: (frame, picture) => shoot(job, crew, frame, picture) }, script: (_t, i) => (i === 0 ? (keysNow = drive(job.take, world)) : keysNow)[i] ?? NO_INPUT }, probe)
}
let keysNow: ReturnType<typeof goldenIntent>[] = []

async function main(): Promise<void> {
  if (params.has('golden')) probe.golden = goldenHash()
  // MakeHuman bodies (render only). ?body=code keeps the old code-built bodies, for comparison.
  if (params.get('body') !== 'code') {
    const { loadBodies } = await import('./render/char/mhbody')
    await loadBodies().catch(e => console.warn('[brawlkai] MakeHuman bodies did not load; using the code-built bodies.', e))
  }
  if (params.get('lab') === 'chars') {
    const { startCharsLab } = await import('./dev/chars-lab')
    return startCharsLab(probe, params.has('webgl'))
  }
  if (params.get('lab') === 'anim') {
    const { startAnimLab } = await import('./dev/anim-lab')
    return startAnimLab(probe, params.has('webgl'))
  }
  if (params.get('lab') === 'forms') {
    const { startFormLab } = await import('./dev/form-lab')
    return startFormLab(probe, params.has('webgl'))
  }
  if (params.get('mode') === 'replay') return replay()
  if (params.has('trailer') && import.meta.env.DEV) return trailer()
  if (params.has('room')) {
    const { showRooms } = await import('./render/ui/rooms')
    return showRooms(document.body, probe)
  }
  // the match of a room: this page is a frame inside the page of the room
  const net = params.get('mode') === 'net' ? roomMatch() : null
  if (params.get('mode') === 'net' && !net) {
    location.search = '?room'
    return
  }
  const labRaw = params.get('lab')
  const lab = labRaw === 'move' || labRaw === 'terrain' || labRaw === 'fx' ? labRaw : 'none'
  const { tier, auto } = initialTier(params)
  if (location.search === '') showMenu(document.body)
  if (net) {
    ME.id = net.seats[net.seat]!
    NAMES.push(...net.names)
  }
  const start = net ? net.setup : setup()
  await startApp(
    {
      world: createWorld(start),
      setup: net ? undefined : start,
      net: net ?? undefined,
      lab,
      tier,
      autoTier: auto,
      forceWebGL: params.has('webgl'),
      capture: params.has('capture'),
      train: params.get('mode') === 'train',
      watch: params.get('mode') === 'watch' || (params.get('mode') === 'match' && start.fighters.every(f => f.bot)),
      tutorial: params.get('mode') === 'tutorial' || params.get('mode') === 'learn',
      learn: params.get('mode') === 'learn' ? start.fighters[0]!.hero : undefined,
      script: params.get('script') === 'golden' ? goldenIntent : undefined,
    },
    probe,
  )
}

main().catch(err => {
  probe.error = String(err)
  console.error(err)
})
