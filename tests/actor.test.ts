import { readFileSync } from 'node:fs'
import { AT, NP } from '../src/render/char/actor-rig'
import { answered, attackFor, attackPose, CASTS, castPose, reachOf, STANCE } from '../src/render/char/actor-poses'
import { heroDef } from '../src/data/heroes'
import { listMoves } from '../src/data/heroes/moves'
import { heroCombat } from '../src/sim/combat/tuning'
import { describe, expect, it } from 'vitest'
import { ACTORS, pickPlay } from '../src/render/char/actor'
import { ANIM_STATES, type AnimIn } from '../src/render/char/machine'

const json = (file: string): { animations?: { name: string }[]; nodes: { name?: string }[] } => {
  const b = readFileSync(file)
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'))
}

describe('finished hero models', () => {
  const anims = json('public/models/anims.glb')
  const clips = new Set(anims.animations!.map(a => a.name))
  const base: AnimIn = {
    move: 'ground', st: 0, grounded: true, vx: 0, vy: 0, vz: 0, facing: 0, yawRate: 0, act: 0, actT: 0.1, actDur: 0.4, combo: 0, charge: 0,
    guardHp: 10, stagger: 0, kbT: 0, landLag: 0, airJumps: 1, fly: false, crouch: false, wallMode: 0, castSlot: 0, castI: -1, castLen: 1, castKind: '', castT: 0, castWind: 0.1,
  }

  it('every animation state has a pose or a clip in the shared file', () => {
    for (const s of ANIM_STATES) {
      for (const hs of [0, 1, 5, 9, 12]) {
        for (const atkStyle of ['jab', 'hook', 'uppercut', 'thrust', 'palm', 'overhead', 'spin', 'dive', 'stomp', 'flurry']) {
          const p = pickPlay(s, 0.1, { ...base, vz: -hs, atkStyle })
          expect(p.pose !== undefined || clips.has(p.clip ?? ''), `${s} ${atkStyle} -> ${p.clip}`).toBe(true)
        }
      }
    }
  })

  it('every model has the bones the clips move', () => {
    const wanted = anims.nodes.filter(n => /^(pelvis|spine_|upperarm_|thigh_|calf_|foot_|Head)/.test(n.name ?? '')).map(n => n.name!)
    for (const url of Object.values(ACTORS)) {
      const have = new Set(json(`public${url}`).nodes.map(n => n.name))
      for (const n of wanted) expect(have.has(n), `${url} ${n}`).toBe(true)
    }
  })

  it('every blow is fully out on the tick the sim can hit, and starts out of the last pose', () => {
    for (const hero of ['ember', 'tide', 'gale', 'boulder'] as const) {
      const speed = heroCombat(hero).attack_speed
      for (const { slot, move } of listMoves(heroDef(hero).moves!)) {
        const limb = move.hits[0]!.limb ?? 'rh'
        const own = slot.startsWith('light') ? `light${Number(slot.slice(5)) - 1}` : slot
        const name = attackFor(hero, move.style, limb, own)
        const side = limb === 'lh' || limb === 'lf' ? -1 : 1
        const ticks = (move.dur / speed) * 60
        const hu = move.hits[0]!.t0 / move.dur
        const contact = Math.ceil((move.hits[0]!.t0 / speed) * 60 - 1e-4)
        const at = (n: number): Float64Array => attackPose(new Float64Array(NP), hero, name, side, n / ticks, hu, move.hits[0]!.t1 / move.dur, 1 / ticks, STANCE[hero], 0, 0)
        const start = at(0)
        for (let k = 0; k < NP; k++) expect(start[k]! - STANCE[hero][k]!, `${hero} ${slot} start ${k}`).toBeCloseTo(0, 5)
        const hit = at(contact)
        if (name !== 'shoulder' && name !== 'stomp') expect(reachOf(hit, side, limb.endsWith('f')), `${hero} ${slot} reach`).toBeGreaterThan(0.85)
        // the frozen frame of the hit stop shows the same pose, one tick later too
        const next = at(contact + 1)
        for (let k = 0; k < NP; k++) if (k < AT.R || k > AT.R + 2) expect(Math.abs(next[k]! - hit[k]!), `${hero} ${slot} held ${k}`).toBeLessThan(0.02)
      }
    }
  })

  it('every skill has its own time line that fits the data, without a jump between its parts', () => {
    for (const hero of ['ember', 'tide', 'gale', 'boulder'] as const) {
      const kit = heroDef(hero).kit!
      const skills = [kit.e, kit.f, kit.ult?.[0], kit.q, kit.a1, kit.a2, kit.d1, kit.d2]
      expect(CASTS[hero].length).toBe(8)
      skills.forEach((ab, slot) => {
        const c = CASTS[hero][slot]!
        const id = `${hero} ${ab?.name}`
        for (const part of [c.wind, c.act, c.next ?? [], c.end ?? []]) for (let k = 1; k < part.length; k++) expect(part[k]![0], id).toBeGreaterThan(part[k - 1]![0])
        expect(c.wind[c.wind.length - 1]![0], id).toBe(1)
        const stance = ab?.do.find(p => p.kind === 'counter')
        expect(c.wait, id).toBe(stance?.kind === 'counter' ? stance.time : undefined)
        if (stance?.kind === 'counter') {
          expect(answered(hero, slot, 0.3), id).toBe(true)
          expect(answered(hero, slot, stance.time + 1 / 60), id).toBe(false)
        }
        const a = castPose(new Float64Array(NP), hero, slot, 'wind', 1, STANCE[hero], 0)
        const b = castPose(new Float64Array(NP), hero, slot, 'act', 1e-6, STANCE[hero], 0)
        for (let k = 0; k < NP; k++) expect(Math.abs(a[k]! - b[k]!), `${id} ${k}`).toBeLessThan(0.05)
      })
    }
  })
})
