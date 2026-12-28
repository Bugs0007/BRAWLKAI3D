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
  | 'follow' // air launch: a = 0 the attacker flies up after src, 1 he is there
  | 'swing' // a = combo step 0..2
  | 'hit' // a = damage dealt
  | 'block'
  | 'guardbreak'
  | 'crit' // a critical hit: f is blown away. a = damage
  | 'sky' // f flies to another island. a = ticks of the flight. src: who sent him there, or -1: f leaps after his enemy
  | 'crash' // he comes down on the ground
  | 'smash' // last hit of an air combo throws f far. src = attacker
  | 'throw' // a hard hit sends f flying, a = speed. src = attacker
  | 'through' // a thrown body goes through a wall: a = its speed
  | 'grab' // a = 0 he reaches out, 1 f is caught by src
  | 'grabhit' // a blow against the held f. a = number of the blow
  | 'grabbreak' // f is out of the hands of src
  | 'finale' // a super landed, f plays a scene with src (combat/finale.ts). a = 0 it begins, 1.. a blow, 50 he meets the ground
  | 'heave' // the throw begins: a = 0 round and away, 1 over the head
  | 'breakout' // out of a combo with a shock wave. a = 0 paid with power, 1 by himself
  | 'breath' // free again after a beating: a = ticks in which nobody can hit him
  | 'lunge' // he runs to the enemy that his blow means
  | 'slip' // out of a combo with Shift: a fast step to the side
  | 'gust' // the pulse of a tornado drags at a fighter who can act: a = element
  | 'charge'
  | 'shoot' // a = charge 0..1
  | 'ko' // a = 1 ring-out
  | 'gather' // knocked out before: his element comes together at x, y, z. a = ticks until he is whole
  | 'respawn' // he is whole and dives down
  | 'orb' // a = new form layers
  | 'storm' // the storm of a battle royale hurts him, a = damage
  | 'wave' // SURVIVAL: the next wave comes, a = its number
  | 'formbreak'
  | 'cast' // a = slot 0..3
  | 'blast' // a = radius
  | 'beam' // a = length
  | 'blink'
  | 'summon'
  | 'transform'
  | 'boost' // Shift in the flight: f goes to full power
  | 'denied'
  | 'clash' // attacks stand against each other. a: 0 small, both are gone; 1 begins, 2 begins (two supers), 3 and 4 the end. f, src: the two
  | 'boom' // an explosion: a = radius, src = element
  | 'mix' // two elements meet: a = MIX (abilities/elements.ts), f = owner, src = the other fighter
  | 'dragon' // a: 0 called, 1 bite, 2 end
  | 'defend' // a defence skill starts, a = 1 cloak 2 shell 3 stone 4 mirror
  | 'warded' // a defence worked: a = 1 shot absorbed, 2 shot reflected, 3 thorns, 4 counter
  | 'break' // a: 0 wall, 1 ice, 2 prop, 3 object raised
  | 'crater'
  | 'impact' // a = energy in joules, x y z = point
  | 'splat' // a = damage: a launched fighter hit a wall
  | 'bonk' // ceiling hit
  | 'groundbounce' // heavy slam into the floor
  | 'shatter' // a chunk broke, a = material index
  | 'solid' // a column, wall or roof slab of a landmark broke: a = box index, x y z = the hit
  | 'crack' // a permanent part of a building is hurt but stands: a = box index
  | 'castgo' // a long build-up is over, the attack leaves: a = slot
  | 'ignite' // a wooden part of a building starts to burn: a = box index, x y z = where
  | 'quench' // water puts the fire out: a = box index
  | 'draw' // f takes something of his element out of the world: x y z = the place, a = how much 0..1, el = element
  | 'demolish' // a whole landmark comes down: a = landmark index
  | 'collapse' // a group of chunks fell and broke, a = chunk count
  | 'pad' // a wind pad throws a fighter: a = pad index
  | 'rail' // a fighter lands on a slide rail: a = rail index
  | 'lava' // a fighter touched lava
  | 'debris_hit' // debris hit a fighter, a = damage
  | 'hitfx' // move hit: f = target, src = attacker, a = damage, x y z = contact point
  | 'bodyhit' // two fighters collided, a = damage

export type SimEvent = { kind: EventKind; f: number; x: number; y: number; z: number; a: number; src?: number; /** force of a blow on the world, see FORCE (level/force.ts). 0: it burned through */ p?: number; /** element 0..6 */ el?: number }
