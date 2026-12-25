// Entry point. URL flags:
//   ?hero=<hero id>                 player hero (default ember; any id in src/data/heroes)
//   ?lab=move|terrain|fx|chars|anim dev labs (chars: character creator, anim: animation lab)
//   ?bot=0..1                       add one wander bot with this skill (default page: 0.7; labs: none)
//   ?mode=train|1v1|2v2|3v3|ffa     match mode (train = training room with panel)
//   ?map=test-arena|greybox         map (default test-arena; labs use greybox)
//   ?foe=<id>                       training dummy hero, or the second fighter in watch mode
//   ?mode=watch&hero=a&foe=b&ko=3   watch two bots fight, with a film camera (src/render/director.ts)
//      &cam=play|eyes|orbit|a|b start camera, &side=b the second fighter (play, eyes)
//   ?mode=1v1|2v2|3v3|ffa           match mode (default 1v1; ffa uses ?n=3..8 fighters, default 4)
//   ?mode=tutorial                  17 short lessons with a sparring partner (src/render/tutorial.ts)
//   ?quality=high|medium|low        force a tier (else auto-detect, remembered)
//   ?webgl                          force the WebGL2 backend
//   ?capture                        manual clock: window.__brawlkai.advance(n, intent)
//   ?script=golden                  drive all fighters with the golden input script
//   ?golden                         also compute the golden hash into __brawlkai.golden
//   ?body=code                      old code-built bodies instead of the MakeHuman bodies
import { startApp, type Probe } from './render/app'
import { showMenu } from './render/menu'
import { initialTier } from './render/quality'
import { HERO_IDS, type HeroId } from './sim/movement/tuning'
import { GOLDEN_SETUP, GOLDEN_TICKS, goldenIntent, goldenPre } from './sim/script'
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

function setup(): WorldSetup {
  if (params.get('script') === 'golden') return GOLDEN_SETUP
  const h = params.get('hero')
  const hero: HeroId = HERO_IDS.includes(h as HeroId) ? (h as HeroId) : 'ember'
  const labRaw = params.get('lab')
  const botParam = params.get('bot')
  const skill = botParam !== null ? Number(botParam) : labRaw ? 0 : 0.7
  const fighters: WorldSetup['fighters'] = [{ hero, team: 0, spawn: 0 }]
  const bot = Math.round(Math.min(1, Math.max(0.05, skill || 0.7)) * 100)
  // bots play the heroes that have a finished model (the first four)
  const pool = HERO_IDS.slice(0, 4)
  const pick = (k: number): HeroId => pool[(Math.max(0, pool.indexOf(hero)) + k) % pool.length]!
  const mode = params.get('mode')
  if (mode === 'watch') {
    const foe = params.get('foe')
    const second: HeroId = HERO_IDS.includes(foe as HeroId) ? (foe as HeroId) : pick(1)
    const level = botParam !== null ? bot : 90
    return {
      killLimit: Math.min(10, Math.max(1, Number(params.get('ko') ?? 3) | 0)),
      // every fight is a new one; ?seed=n repeats one
      seed: params.has('seed') ? Number(params.get('seed')) | 0 : (Math.random() * 2 ** 31) | 0,
      map: params.get('map') ?? 'sky-temple',
      fighters: [{ hero, bot: level, team: 0, spawn: 0 }, { hero: second, bot: level, team: 1, spawn: 4 }],
    }
  }
  if (mode === '2v2' || mode === '3v3') {
    const per = mode === '2v2' ? 2 : 3
    for (let k = 1; k < per; k++) fighters.push({ hero: pick(k), bot, team: 0, spawn: k })
    for (let k = 0; k < per; k++) fighters.push({ hero: pick(k + 1), bot, team: 1, spawn: 4 + k })
  } else if (mode === 'ffa') {
    const n = Math.min(8, Math.max(3, Number(params.get('n') ?? 4) | 0))
    for (let k = 1; k < n; k++) fighters.push({ hero: pick(k), bot, team: k, spawn: k })
  } else if (mode === 'tutorial') {
    fighters.push({ hero: 'tide', bot: 0, team: 1, spawn: 4 })
  } else if (mode === 'train') {
    const foe = params.get('foe')
    fighters.push({ hero: HERO_IDS.includes(foe as HeroId) ? (foe as HeroId) : pick(1), bot: 0, team: 1, spawn: 4 })
  } else if (skill > 0) fighters.push({ hero: pick(1), bot, team: 1, spawn: 4 })
  return { killLimit: labRaw || mode === 'train' || mode === 'tutorial' ? 0 : fighters.length === 2 ? 5 : 10, // 1v1: health is 3.5 times, so five knock-outs are a full match
     seed: Number(params.get('seed') ?? 1) | 0, map: params.get('map') ?? (labRaw ? 'greybox' : 'sky-temple'), fighters }
}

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
  const labRaw = params.get('lab')
  const lab = labRaw === 'move' || labRaw === 'terrain' || labRaw === 'fx' ? labRaw : 'none'
  const { tier, auto } = initialTier(params)
  if (location.search === '') showMenu(document.body)
  await startApp(
    {
      world: createWorld(setup()),
      lab,
      tier,
      autoTier: auto,
      forceWebGL: params.has('webgl'),
      capture: params.has('capture'),
      train: params.get('mode') === 'train',
      watch: params.get('mode') === 'watch',
      tutorial: params.get('mode') === 'tutorial',
      script: params.get('script') === 'golden' ? goldenIntent : undefined,
    },
    probe,
  )
}

main().catch(err => {
  probe.error = String(err)
  console.error(err)
})
