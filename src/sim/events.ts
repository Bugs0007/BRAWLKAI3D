// Things that happened this tick, for render, sound and tests. Not hashed:
// they are derived from state changes.
export type EventKind =
  | 'jump'
  | 'jump2'
  | 'leap'
  | 'sideflip'
  | 'wallkick'
  | 'wallrun'
  | 'land'
  | 'roll'
  | 'slide'
  | 'slidejump'
  | 'vault'
  | 'ledge'
  | 'airdash'
  | 'pound'
  | 'firedash'
  | 'firedash_end'
  | 'earthride'
  | 'icesurf'
  | 'airball'
  | 'rush'
  | 'rush_hit'
  | 'blinkstep'
  | 'skyflight'
  | 'victory' // f = winning fighter (or first of the winning team)
  | 'bounce'
  | 'shift_end'
  | 'shift_denied'
  | 'fall'
  | 'swing' // a = combo step 0..2
  | 'hit' // a = damage dealt
  | 'block'
  | 'guardbreak'
  | 'charge'
  | 'shoot' // a = charge 0..1
  | 'ko' // a = 1 ring-out
  | 'respawn'
  | 'orb' // a = new form layers
  | 'formbreak'
  | 'cast' // a = slot 0..3
  | 'blast' // a = radius
  | 'beam' // a = length
  | 'blink'
  | 'summon'
  | 'transform'
  | 'denied'
  | 'clash'
  | 'break' // a: 0 wall, 1 ice, 2 prop, 3 object raised
  | 'crater'
  | 'impact' // a = energy in joules, x y z = point
  | 'splat' // a = damage: a launched fighter hit a wall
  | 'bonk' // ceiling hit
  | 'groundbounce' // heavy slam into the floor
  | 'shatter' // a chunk broke, a = material index
  | 'collapse' // a group of chunks fell and broke, a = chunk count
  | 'debris_hit' // debris hit a fighter, a = damage
  | 'hitfx' // move hit: f = target, src = attacker, a = damage, x y z = contact point
  | 'bodyhit' // two fighters collided, a = damage

export type SimEvent = { kind: EventKind; f: number; x: number; y: number; z: number; a: number; src?: number }
