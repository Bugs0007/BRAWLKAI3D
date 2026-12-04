// Writes docs/MOVESETS.md from the hero data. Run: npx vitest run --config tools/vitest.survey.config.ts tools/gen-movesets.survey.ts
import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { HERO_IDS, heroDef } from '../src/data/heroes'
import { frameData, listMoves } from '../src/data/heroes/moves'

it('gen movesets doc', () => {
  const L: string[] = [
    '# MOVESETS: basic moves of every hero',
    '',
    'Generated from `src/data/heroes/<id>.ts` (field `moves`) by `tools/gen-movesets.survey.ts`. Do not edit by hand.',
    '',
    'Frames are 60 per second and are the data values. The hero attack speed (stat) runs the timeline faster in play. Damage is the base value before the hero damage stat. `launch` is the launch speed in m/s (7 or more flings the target).',
    '',
    '## Controls',
    '',
    '| input | move |',
    '|---|---|',
    '| LMB on the ground | next step of the light string |',
    '| LMB while running (8 m/s or more) | dash attack |',
    '| LMB in the air | air light |',
    '| LMB right after a block (guard held) | guard counter |',
    '| RMB tap (under 7 ticks) | heavy |',
    '| RMB tap, aim up | launcher |',
    '| RMB tap in the air | down slam |',
    '| RMB hold | charged bolt (as before) |',
    '',
    'Cancels: a press during a cancel window (8 tick buffer) starts the next move. A hit opens hit cancels. Jump and dash presses cancel a move in its window. Juggle: every hit on an airborne target lowers damage and lift and raises gravity; the 7th hit knocks the target away. A hard landing knocks down (36 ticks), then 24 ticks of get-up invulnerability.',
    '',
  ]
  for (const id of HERO_IDS) {
    const d = heroDef(id)
    L.push(`## ${d.name} (${id})`, '', `attack speed ${d.stats.attack_speed}, damage x${d.stats.damage}, reach x${d.stats.reach}, knockback x${d.stats.knockback}`, '', '| slot | name | style | start | active | recover | total | damage | launch | cancels |', '|---|---|---|---|---|---|---|---|---|---|')
    for (const { slot, move } of listMoves(d.moves!)) {
      const f = frameData(move)
      const cn = (move.cancels ?? []).map(c => `${c.into.join('/')}@${Math.round(c.from * 60)}-${Math.round(c.to * 60)}${c.onHit === false ? '' : ' hit'}`).join('; ')
      L.push(`| ${slot} | ${move.name} | ${move.style} | ${f.startup} | ${f.active} | ${f.recovery} | ${f.total} | ${f.damage.toFixed(0)} | ${f.launch} | ${cn} |`)
    }
    L.push('')
  }
  writeFileSync('docs/MOVESETS.md', L.join('\n'))
})
