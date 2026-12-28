// The course of one fighter (?mode=learn&hero=...): what he is good at, every skill once for real, two combos, dragon, form and
// super, and a small fight at the end. A skill lesson is done when the skill has HIT, not when the key was pressed. "SHOW ME" lets
// the game do it once. The texts: what it does, and when to use it.
import { heroDef } from '../data/heroes'
import type { HeroId } from '../sim/movement/tuning'
import { ACT } from '../sim/fighter'
import { BTN } from '../sim/input'
import { SLOT_KEYS } from '../sim/abilities/engine'
import { kbd } from './ui/prompts'
import { add, cast, got, mine, near, refill, type Ctx, type Lesson } from './tutorial'

type Slot = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7
const KEY: Record<Slot, string> = { 0: 'E', 1: 'F', 2: 'R', 3: 'V', 4: '1', 5: '2', 6: '3', 7: '4' }
/** [skill, metres to the enemy, when to use it, how many hits] */
type Skill = [Slot, number, string, number?]
/** one part of a combo: a skill, light hits, or the heavy key */
type Part = Slot | 'L' | 'LL' | 'LLL' | 'H'
type Course = { win: string; shift: string; skills: Skill[]; combos: [string, Part[], number, string][]; sup: string }

export const COURSE: Record<string, Course> = {
  ember: {
    win: 'Ember is <b>pressure</b>. Go in and stay in. Your skills come out fast, and everything you do burns him.',
    shift: 'You shoot forward as fire. Use it to reach him, and to get out of the way.',
    skills: [
      [4, 11, 'He is <b>far away</b>: the birds find him alone. Run in behind them, he is busy.'],
      [6, 12, 'He <b>stands and shoots</b>: rocks fall on the place where he is. He has to stop and move.'],
      [0, 7, 'Your way <b>in and out</b>. Look at him and press: you fly through him, and nothing can hit you on the way.'],
      [1, 2.5, 'He is <b>right beside you</b>, or two enemies are. The fire throws all of them up. Hold the key and the ring grows.'],
      [7, 8, 'Keep the <b>mouse on him</b>: the fire follows your view for one second. Best after a hit, when he cannot run.'],
      [5, 9, 'You jump and come down <b>on top of him</b>, also over a wall or over his shots.'],
    ],
    combos: [
      ['FIRE STORM', [6, 0, 'LL'], 11, 'Rocks from above, fly in while they fall, then your fists.'],
      ['BURNING FISTS', ['LL', 1], 3, 'Two blows, and the ring of fire before he can go away.'],
    ],
    sup: '<b>LAST SUNRISE</b>: you shoot at him. If the first blow <b>lands</b>, the great attack begins. If he rolls away in time, it is gone. Use it right after his attack, when he cannot roll.',
  },
  tide: {
    win: 'Tide is <b>control</b>. Her arms are long. Make him slow, keep him two steps away, and hit from there.',
    shift: 'You surf on ice that grows under your feet. Good to circle around him.',
    skills: [
      [4, 11, 'He is <b>far away</b>: each lance that hits makes him slow. Then he cannot reach you.'],
      [6, 9, 'He <b>stands still</b>: three springs break open under his feet and throw him up.'],
      [7, 12, 'A <b>long, thin jet</b>. Keep the mouse on him. It also cuts stone walls.'],
      [1, 6, 'He <b>comes near</b>: the floor freezes, and he can hardly walk on it. Hold the key for a bigger pool.'],
      [0, 4, 'The wall breaks out <b>under him</b> and throws him up. It also stops shots.'],
      [5, 8, 'A wave <b>pushes everybody away</b>. Use it when they are all on you, or near an edge.'],
    ],
    combos: [
      ['COLD FEET', [1, 6], 6, 'Freeze the floor. He cannot leave the springs now.'],
      ['LONG ARMS', ['LL', 7], 3, 'Two blows of the whip, then the water jet while he flies back.'],
    ],
    sup: '<b>LEVIATHAN</b>: you shoot at him. If the first blow <b>lands</b>, the great attack begins. If he rolls away in time, it is gone. Freeze the floor first: then he is too slow to get away.',
  },
  boulder: {
    win: 'Boulder is <b>power</b>. Light blows do not stop him while he hits. Walk in, take one, and give back three.',
    shift: 'You ride on a wave of earth. It carries you up a slope and over walls.',
    skills: [
      [4, 11, 'He is <b>far away</b>: a rock flies at him. It goes through walls and houses.'],
      [6, 10, 'Two big fists that <b>follow him</b>. Good when he runs.'],
      [7, 9, 'The ground <b>holds him</b>, then the rock falls. Your strongest normal skill.'],
      [5, 8, 'Spikes run along the <b>ground</b> and throw him up. He can jump over them, so use it when he has just landed.'],
      [0, 6, 'Two pillars: one lifts you, one throws <b>him</b> up. Then hit the pillar with your fist: it flies at him.', 1],
      [1, 5, 'The wall stops shots. Then <b>punch it</b> with the left button: all its stones fly at him.'],
    ],
    combos: [
      ['STONE GRAVE', [7, 4], 9, 'The ground holds him. The next rock cannot miss.'],
      ['QUARRY', ['LL', 5], 3, 'Two blows, and the spikes throw him into the air.'],
    ],
    sup: '<b>WORLD FIST</b>: you shoot at him. If the first blow <b>lands</b>, the great attack begins. If he rolls away in time, it is gone. Hold him with the ground first, then he cannot get away.',
  },
  gale: {
    win: 'Gale is <b>speed</b>. Hit, go away, come back from the other side. He is at his best in the air.',
    shift: 'You ride on a ball of air. You are the fastest one here.',
    skills: [
      [0, 9, 'A quick ball of air, <b>two shots</b>. It throws him far, best over an edge or into a house.'],
      [5, 9, 'You fly <b>through him</b> like a drill and throw him up. Your best way in.'],
      [6, 11, 'You are <b>behind him</b> at once and cut from all sides. Good against somebody who shoots.'],
      [7, 9, 'The wind throws him <b>into the sky</b>, and you wait there already.'],
      [4, 7, 'Three blades cut <b>everybody in front</b> of you.'],
      [1, 7, 'A storm that <b>pulls him in and lifts him</b>. Put it where he wants to go. Hold the key to make it bigger.'],
    ],
    combos: [
      ['SKY HUNT', [5, 'LL'], 8, 'Drill him up, then fists in the air.'],
      ['EYE OF THE WIND', [1, 4], 7, 'The storm holds him, the blades find him.'],
    ],
    sup: '<b>SKY CUT</b>: you shoot at him. If the first blow <b>lands</b>, the great attack begins. If he rolls away in time, it is gone. You are fast: use it when he has just used a skill.',
  },
  volt: {
    win: 'Volt is <b>tempo</b>. He has the fastest hands. Stun him for a moment, and use that moment.',
    shift: 'One step and you are somewhere else. Short, and very quick.',
    skills: [
      [4, 11, 'Three balls that <b>bend towards him</b>. Good to start a fight.'],
      [0, 10, 'You point, and a bolt falls <b>on him</b>. Walls in between do not help him.'],
      [7, 13, 'The <b>fastest shot</b> of the game. Use it when he builds something up.'],
      [5, 7, 'You run <b>through him</b>, and the bolt jumps to everybody near him.'],
      [6, 9, 'Three steps and three blows from <b>three sides</b>. He does not know where to block.'],
      [1, 6, 'In this field he <b>can hardly move</b>. Put it under him and go in.'],
    ],
    combos: [
      ['CAGE', [1, 6], 6, 'The field holds him, then the three steps.'],
      ['SHORT CIRCUIT', ['LLL', 0], 3, 'Three quick blows, and the bolt from above.'],
    ],
    sup: '<b>ZERO SECOND</b>: you shoot at him. If the first blow <b>lands</b>, the great attack begins. If he rolls away in time, it is gone. Stun him first, then he cannot get away.',
  },
  umbra: {
    win: 'Umbra is <b>tricks</b>. Pull him to you, hold him, and let your shadow fight with you.',
    shift: 'You are gone, and you come out of the dark at another place.',
    skills: [
      [4, 11, 'Four blades that <b>look for him</b> and make him slow.'],
      [7, 13, 'He is <b>too far away</b>? The chain takes him and pulls him to you.'],
      [0, 8, 'Hands come out of the ground and <b>hold him</b>. Then go in.'],
      [5, 7, 'You go <b>through him</b> as a shadow. Nothing is left where he wanted to hit.'],
      [1, 7, 'A black hole <b>pulls everything together</b>. Best against two or more. Hold the key to make it bigger.'],
      [6, 6, 'Your shadow stands up and <b>fights for 8 seconds</b>. Call it at the start of a fight.'],
    ],
    combos: [
      ['COME HERE', [7, 'LLL'], 12, 'The chain brings him to you. Your claws wait.'],
      ['NO WAY OUT', [0, 1], 7, 'The hands hold him, the black hole takes him.'],
    ],
    sup: '<b>RED MOON</b>: you shoot at him. If the first blow <b>lands</b>, the great attack begins. If he rolls away in time, it is gone. Hold him with the hands first, then he cannot get away.',
  },
}

/** the last hit on the enemy is of the player or of his shadow */
const hits = (c: Ctx): boolean => c.events.some(e => e.kind === 'hit' && e.f === 1 && e.a > 0) && (c.foe.lastHitBy === 0 || c.w.fighters[c.foe.lastHitBy]?.owner === 0)

/** No waiting in a lesson: the skill is ready again soon, and there is always mana. */
function ready(c: Ctx, slots: readonly number[]): void {
  c.me.mana = Math.max(c.me.mana, 70)
  for (const s of slots) if (c.me.ch[s]! <= 0 && c.me.act !== ACT.CAST) {
    c.n['w' + s] = (c.n['w' + s] ?? 0) + 1
    if (c.n['w' + s]! < 40) continue
    c.n['w' + s] = 0
    c.me.ch[s] = 1
    c.me.chT[s] = c.me.cd[s] = 0
  }
}

function skillLesson(hero: HeroId, [slot, dist, text, need = 2]: Skill): Lesson {
  const kit = heroDef(hero).kit!, ab = [kit.e, kit.f, kit.ult?.[0], kit.q, kit.a1, kit.a2, kit.a3, kit.a4][slot]!
  return {
    name: ab.name,
    key: KEY[slot],
    text: `Press ${kbd(KEY[slot])}. ${text}`,
    demo: { slot, dist },
    goal: need === 1 ? 'Hit him with it' : `Hit him with it ${need} times`,
    start: c => {
      refill(c)
      near(c, dist)
      c.me.ch[slot] = Math.max(1, c.me.ch[slot]!)
    },
    each: c => {
      ready(c, [slot])
      if (c.n.open) c.n.open -= 1
      if (cast(c, slot)) c.n.open = 300
      // one skill counts once
      if (got(c, 'open') > 0 && hits(c)) {
        add(c, 'hit')
        c.n.open = 0
      }
    },
    done: c => got(c, 'hit') / need,
  }
}

const label = (p: Part): string => (typeof p === 'number' ? kbd(KEY[p]) : p === 'H' ? kbd('RMB') : Array.from(p, () => kbd('LMB')).join(''))

function comboLesson([name, parts, dist, text]: Course['combos'][number]): Lesson {
  // fists count as single hits, a skill counts when it hits
  const steps = parts.flatMap((p): ('L' | 'H' | Slot)[] => (typeof p === 'string' && p !== 'H' ? Array.from(p, () => 'L' as const) : [p as 'H' | Slot]))
  const slots = parts.filter((p): p is Slot => typeof p === 'number')
  return {
    name: 'COMBO: ' + name,
    text: `${parts.map(label).join(' <i>then</i> ')}<br>${text}`,
    goal: 'Do it in one go',
    steps: steps.map(s => (s === 'L' ? kbd('LMB') : s === 'H' ? kbd('RMB') : kbd(KEY[s]))),
    demo: { dist, parts: steps.map(s => (s === 'L' ? BTN.LIGHT : s === 'H' ? BTN.HEAVY : SLOT_KEYS[s]!)) },
    start: c => {
      refill(c)
      near(c, dist)
      for (const s of slots) c.me.ch[s] = Math.max(1, c.me.ch[s]!)
    },
    each: c => {
      ready(c, slots)
      const at = got(c, 'at'), want = steps[at]
      c.n.gap = got(c, 'gap') + 1
      if (at > 0 && at < steps.length && got(c, 'gap') > 270) c.n.at = c.n.gap = 0 // too slow: from the start
      if (want === undefined) return
      const ok = want === 'L' ? c.events.some(e => e.kind === 'hitfx' && e.f === 1 && e.src === 0) : want === 'H' ? mine(c, 'throw') || mine(c, 'heave') : cast(c, want)
      if (!ok) return
      c.n.at = at + 1
      c.n.gap = 0
    },
    done: c => got(c, 'at') / steps.length,
  }
}

export function heroLessons(hero: HeroId): Lesson[] {
  const d = heroDef(hero), k = COURSE[hero] ?? COURSE.ember!, ms = d.moves!
  const dragon = d.kit!.q!
  return [
    {
      name: `THIS IS ${d.name}`, text: `${k.win}<br>Hold ${kbd('SHIFT')} with ${kbd('WASD')}: ${k.shift}`, goal: 'Use your Shift move 2 times',
      each: c => { if (['firedash', 'earthride', 'icesurf', 'airball', 'rush', 'blinkstep', 'skyflight'].some(q => mine(c, q))) add(c, 's') }, done: c => got(c, 's') / 2,
    },
    {
      name: 'YOUR FISTS', text: `Look at him and press ${kbd('LMB')} again and again. You run to him by yourself, also from far away. ${ms.light.length} blows, and the last one throws him.`, goal: 'Hit him 6 times',
      start: c => near(c, 7), each: c => mine(c, 'hitfx') && add(c, 'h'), done: c => got(c, 'h') / 6,
    },
    {
      name: ms.heavy.name, text: `Click ${kbd('RMB')}: one heavy blow that throws him through walls. After two light hits it throws him <b>up</b>, and you fly after him. Hold ${kbd('RMB')} for a shot.`, goal: 'Throw him 2 times', key: 'RMB',
      start: c => near(c, 5), each: c => { if (mine(c, 'throw') || mine(c, 'follow')) add(c, 't') }, done: c => got(c, 't') / 2,
    },
    ...k.skills.map(s => skillLesson(hero, s)),
    ...k.combos.map(comboLesson),
    {
      name: dragon.name, key: 'V', text: `Press ${kbd('V')}: your dragon comes for some seconds. You <b>hit</b>, and it bites. You <b>block</b>, and it curls around you. You use a <b>skill</b>, and it breathes. Fight while it is here.`, goal: 'Call it, and hit him 3 times',
      start: c => { refill(c); near(c, 5); c.me.ch[3] = 1; c.me.chT[3] = c.me.cd[3] = 0 },
      each: c => { ready(c, [4, 5, 6, 7]); if (cast(c, 3)) c.n.v = 1; if (got(c, 'v') && hits(c)) add(c, 'h') }, done: c => (got(c, 'v') + Math.min(3, got(c, 'h'))) / 4,
    },
    {
      name: 'FORM AND SUPER', key: 'T', text: `The <b>gold bar</b> is full: press ${kbd('T')}. You are stronger now for the whole match. Then press ${kbd('R')}, your super. ${k.sup}`, goal: 'Transform, then use the super',
      start: c => { refill(c); near(c, 8) },
      each: c => { if (!got(c, 't')) c.me.power = 100; if (mine(c, 'transform')) c.n.t = 1; if (got(c, 't')) ready(c, [2]); if (cast(c, 2)) c.n.r = 1 }, done: c => (got(c, 't') + got(c, 'r')) / 2,
    },
    {
      name: 'NOW FOR REAL', text: 'He fights back now, slowly. When he hits you, you get a <b>safe moment</b> after it: a shield shines around you. Hit back then. Knock him out once.', goal: 'Knock him out', real: true,
      start: c => { near(c, 9); c.foe.bot = 25; c.foe.hp = c.foe.maxHp * 0.6; c.me.hp = c.me.maxHp; refill(c) },
      each: c => { if (c.events.some(e => e.kind === 'ko' && e.f === 1)) c.n.k = 1 }, done: c => (got(c, 'k') ? 1 : Math.min(0.95, 1 - c.foe.hp / (c.foe.maxHp * 0.6))),
    },
  ]
}
