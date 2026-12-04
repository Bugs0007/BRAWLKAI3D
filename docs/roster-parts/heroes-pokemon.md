# 2D game roster part: Pokemon hero (Ash Ketchum)

Source: SUPAFIGH/src/sim (pokemon.ts, pokemonAttacks.ts, data/pokemon.ts, data/pokemonAttacks.ts, data/heroes.ts entry `ash`, world.ts, fighter.ts). Read only. Numbers come from code.
Units: px, px/s, seconds. HP shown is final in-game HP (`hp * HEALTH_MULT(2) * 0.5` = listed value). Game uses a 2D side view; pixel sizes are body size (w x h).

## 1. How Ash works

- Hero id `ash`, anime `pokemon`, name ASH KETCHUM. Hero data blurb: "Throw a Poke Ball. Command your partner and evolve it with power orbs."
- Ash is a **trainer**. He has weak own stats: speed x1.06, HP 24 (`TRAINER_HP = 12 * 2`). His own melee is "TRAINER JABS": the shared 4-hit ki combo with every hit damage x0.88 (4, 4, 5, 9 base, so 3.5, 3.5, 4.4, 7.9).
- His real power is his **Pokemon**. Slots 5+ of his inventory hold one Poke Ball per team member. Cycle (weapon-cycle key) to pick a ball.
- **Team**: 1 default partner (charmander) plus unique reserves picked in match setup (`pokemonTeam`). 8 species exist. Every team member keeps its own stage, cooldowns and KO timer.
- **Release**: select a ball, press Attack. The Pokemon appears next to Ash (release 0.36 s, 0.48 s invulnerable).
- **Protection**: while a Pokemon is out (alive, or still fainting/returning), Ash is protected. Enemy attacks and bot targeting use the Pokemon as the hurtbox. Ash takes damage only when no partner is deployed.
- **Recall**: hold Attack 0.42 s (recall anim 0.28 s). Hurt partner keeps its HP when recalled at the same stage. Re-releasing at a new stage gives full HP.
- **Faint**: at 0 HP the partner faints (0.3 s) and returns to the ball. That member is locked for 18 s. A fainted member stays out while any teammate is alive. The 18 s timers only count down when the whole team is down. If Ash dies, the partner is knocked out.
- **Follow/guard**: partner follows Ash. Holding Block makes the partner run back to Ash and guard (guard speed 410). A small partner (h < 18.7, w < 17) perches on Ash when he climbs. An unreachable partner (stuck 1 s) returns to its ball.
- **Mount**: partners that are `rideable` (stage >= 2 and bigger than Ash, only charmander, squirtle, bulbasaur, gible lines) carry Ash. Hold Block 0.7 s to mount. Fly speed 216 horizontal, 174 climb, 210 dive. Ground ride run 150. Charmander (stage 2+) and gible (stage 2+) fly. Gadget key dismounts.
- **Evolution**: ONLY by **power orb**. A power orb picked up by Ash or by the partner (with Attack/orb collect) calls `evolvePartner`: the active (or selected) member goes up 1 stage, all its cooldowns reset to 0, HP resets to full of the new stage. Evolve animation 0.78 s; ascending into the final form (Mega/Bond) 1.18 s (invulnerable for the duration). A stored (fainted/recalled) partner evolves in its ball. Max 1 stage per orb. No form time limit, no revert. Heroes' normal "forms" (3 listed in hero data: FIRST EVOLUTION, SECOND EVOLUTION, MAJOR FORM) have all multipliers x1 and do nothing for Ash. The `stage` is the form.
- **Final stage ("ascended")**: the last stage of each line is the Mega form (or "Ash-Greninja" Bond form for froakie). It uses damage tier 3 (strongest), see tables. Ordinary final evolution (stage 2) is tier 2 (unless the line ends at stage 2: pikachu, riolu).
- Damage tier: stage index, but the last stage always counts as tier 3. Pikachu stage 2 and Riolu stage 2 are tier 3. Pikachu/Raichu stage 1 and Lucario stage 1 are tier 1.
- **Partner mechanic (the controls)** (`stepTrainer`):
  - Attack (tap): partner **punch** (needs a visible enemy; 3-hit combo; 3rd hit is a finisher x1.3).
  - Ability: partner **ranged move** ("PARTNER RANGED MOVE"), cooldown **0.85 s**.
  - Kick: partner **heavy strike** (melee kick "PARTNER HEAVY STRIKE"), cooldown **1.2 s**. Up + Kick: partner dashes to a **power orb** within 350 px (speed 340, no damage, takes the orb, so it evolves). Fails if no orb is in range and in line of sight.
  - Ability + Kick together: **partner ultimate** ("PARTNER ULTIMATE"), cooldown **16.65 s** per partner (`ULT_COOLDOWN`; the hero data text says 5.5 base, times the shared ultimate multiplier). Starts at full cooldown each round (empty bar).
  - The partner acts only when it is "ready" (following, guarding, carrying, or in an unfired punch). Hits cannot be thrown while it is flinched, knocked down or grabbed.
  - Ranged shot and ultimate: range cap is per attack. Auto-target the nearest visible enemy within 440 px (prefers non-trainers, then trainers); no target means aim straight ahead 130 px.
  - A move is a fixed cast clock: windup, then pulses at `interval`, then recovery. Damage is a budget for the whole cast, split across pulses (see tables).
  - `Block` (hold) on the partner: guard, cannot cast. Partners have the normal guard meter.
- Bots, clash rules (projectile calibers) follow the shared engine; Pokemon projectiles are tier 1 (shots) / tier 2 (ultimates) with form = stage.

## 2. Pokemon species (8) and stage stats

Lines: charmander, squirtle, bulbasaur, pikachu, froakie, treecko, riolu, gible. `Fly` = flies freely (only on ride/mount or when it needs height). `Ride` = Ash can mount.

| Species | Stage | Name | HP | Size (w x h) | Element | Tier | Flies | Ride | Shot (name) | Dash/Heavy (name, cosmetic) | Ultimate (name) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| charmander | 0 | CHARMANDER | 39 | 9x14 | fire | 0 | no | no | EMBER | SCRATCH | FIRE SPIN |
| charmander | 1 | CHARMELEON | 60 | 13x25 | fire | 1 | no | no | FLAMETHROWER | FLAME CHARGE | FIRE SPIN |
| charmander | 2 | CHARIZARD | 106 | 22x40 | fire | 2 | yes | yes | FLAMETHROWER | FLAME CHARGE | SEISMIC TOSS |
| charmander | 3 | MEGA CHARIZARD X | 146 | 24x44 | fire | 3 | yes | yes | BLUE FLAMETHROWER | DRAGON CLAW | BLAST BURN |
| squirtle | 0 | SQUIRTLE | 44 | 11x12 | water | 0 | no | no | WATER GUN | TACKLE | WATER PULSE |
| squirtle | 1 | WARTORTLE | 69 | 15x22 | water | 1 | no | no | WATER PULSE | AQUA JET | AQUA TAIL |
| squirtle | 2 | BLASTOISE | 114 | 26x39 | water | 2 | no | yes | HYDRO PUMP | AQUA JET | HYDRO CANNON |
| squirtle | 3 | MEGA BLASTOISE | 152 | 28x43 | water | 3 | no | yes | WATER PULSE | AQUA TAIL | HYDRO CANNON |
| bulbasaur | 0 | BULBASAUR | 46 | 14x14 | grass | 0 | no | no | RAZOR LEAF | TACKLE | SEED BOMB |
| bulbasaur | 1 | IVYSAUR | 72 | 19x22 | grass | 1 | no | no | RAZOR LEAF | VINE WHIP | SEED BOMB |
| bulbasaur | 2 | VENUSAUR | 119 | 34x38 | grass | 2 | no | yes | PETAL BLIZZARD | POWER WHIP | SOLAR BEAM |
| bulbasaur | 3 | MEGA VENUSAUR | 155 | 37x44 | grass | 3 | no | yes | PETAL BLIZZARD | POWER WHIP | SOLAR BEAM |
| pikachu | 0 | PIKACHU | 34 | 9x10 | electric | 0 | no | no | THUNDER SHOCK | QUICK ATTACK | THUNDER |
| pikachu | 1 | RAICHU | 66 | 13x18 | electric | 1 | no | no | THUNDERBOLT | VOLT TACKLE | THUNDER |
| pikachu | 2 | MEGA RAICHU X | 130 | 17x25 | electric | 3 | no | no | THUNDERBOLT | VOLT TACKLE | THUNDER |
| froakie | 0 | FROAKIE | 35 | 9x10 | water | 0 | no | no | BUBBLE | QUICK ATTACK | WATER PULSE |
| froakie | 1 | FROGADIER | 58 | 12x16 | water | 1 | no | no | WATER PULSE | QUICK ATTACK | SURF |
| froakie | 2 | GRENINJA | 98 | 16x29 | water | 2 | no | no | WATER SHURIKEN | AERIAL ACE | GIANT WATER SHURIKEN |
| froakie | 3 | ASH-GRENINJA (Bond) | 140 | 17x31 | water | 3 | no | no | WATER SHURIKEN | NIGHT SLASH | GIANT WATER SHURIKEN |
| treecko | 0 | TREECKO | 38 | 10x12 | grass | 0 | no | no | BULLET SEED | QUICK ATTACK | MEGA DRAIN |
| treecko | 1 | GROVYLE | 61 | 13x21 | grass | 1 | no | no | BULLET SEED | LEAF BLADE | LEAF STORM |
| treecko | 2 | SCEPTILE | 102 | 22x32 | grass | 2 | no | no | ENERGY BALL | LEAF BLADE | FRENZY PLANT |
| treecko | 3 | MEGA SCEPTILE | 142 | 23x36 | grass | 3 | no | no | DRAGON PULSE | LEAF BLADE | FRENZY PLANT |
| riolu | 0 | RIOLU | 42 | 10x15 | aura | 0 | no | no | VACUUM WAVE | QUICK ATTACK | FORCE PALM |
| riolu | 1 | LUCARIO | 86 | 14x23 | aura | 1 | no | no | AURA SPHERE | EXTREME SPEED | FOCUS BLAST |
| riolu | 2 | MEGA LUCARIO | 138 | 16x28 | aura | 3 | no | no | AURA SPHERE | CLOSE COMBAT | FOCUS BLAST |
| gible | 0 | GIBLE | 46 | 13x14 | dragon | 0 | no | no | DRAGON BREATH | TACKLE | DRACO METEOR |
| gible | 1 | GABITE | 73 | 16x26 | dragon | 1 | no | no | DRAGON BREATH | DRAGON CLAW | DRACO METEOR |
| gible | 2 | GARCHOMP | 119 | 24x40 | dragon | 2 | yes | yes | DRAGON PULSE | DRAGON RUSH | DRACO METEOR |
| gible | 3 | MEGA GARCHOMP | 155 | 28x45 | dragon | 3 | yes | yes | DRAGON PULSE | DRAGON CLAW | DRACO METEOR |

Note: the "Dash/Heavy" name is only art. Kick uses one shared melee rule (section 3). Ride rule in code: stage >= 2, species is charmander/squirtle/bulbasaur/gible, and the body is bigger than Ash. Mega forms of those four lines also ride.

## 3. Shared partner commands (all species)

Damage numbers per tier (index 0-3):

| Command | Button | Cooldown | Damage by tier 0/1/2/3 | Range/reach | Effect | Pattern |
|---|---|---|---|---|---|---|
| Partner punch (combo hit 1,2) | Attack | none (combo timer 0.9 s) | 8 / 11 / 15 / 21 | reach = max(9, 0.25 x body width); bulbasaur stage>0: 24+8s; treecko stage>0: 15+2s | kb 38 x, -20 y; stun 0.10 s; windup 0.10 s (pikachu 0.07, treecko stage>0 0.09, bulbasaur stage>0 0.16); recovery 0.20 s. Partner walks to enemy at 285 px/s first | other: partner melee (approach and strike) |
| Partner punch (hit 3, finisher) | Attack | - | same x1.3 | same | kb 145 x, -105 y; stun 0.24; knockdown; heavy timing (windup 0.13, recovery 0.26). Riolu stage>0 = 3 hits (interval 0.085, damage/3); froakie stage>1 heavy = 2 hits | other: melee combo finisher |
| Partner heavy strike | Kick | 1.2 s | 12 / 18 / 25 / 35 | reach as above; approach speed 340 | kb 125 x (squirtle 165), -48 y (gible -85); stun 0.16; knockdown when stage>0; windup 0.13; recovery 0.26 | dash strike (run in, hit) |
| Orb dash | Up + Kick | 1.2 s (shares Kick) | 0 | orb within 350 px, speed 340 | partner flies/walks to the nearest power orb and takes it (evolves 1 stage) | dash strike (utility) |
| Partner ranged move | Ability | 0.85 s | see section 4 (budget tier 0-3: 10 / 14 / 21 / 32) | per move | per move | per move |
| Partner ultimate | Ability + Kick | 16.65 s (starts at full) | see section 5 (budget: 29 / 37 / 49 / 65; Seismic Toss 46) | per move | per move | per move |
| Release | Attack (ball selected) | partner KO lock 18 s | - | - | releases selected partner; 0.36 s | summon |
| Recall | hold Attack 0.42 s | - | - | - | returns partner (0.28 s) | other: recall |
| Mount | hold Block 0.7 s (rideable partner) | - | - | - | Ash rides; flying lines fly | other: ride/transport |
| Evolve | pick up power orb | - | - | - | +1 stage, full HP, cooldowns reset | transform |

## 4. Ranged moves (Ability button, cooldown 0.85 s)

All use the profile fields: windup (w), active (a), pulses (n), range, speed, size/width/radius. Total damage budget B by tier: 10 / 14 / 21 / 32 (tier 0,1,2,3). Cast time = windup + max(active, (n-1) x interval) + recovery. Default range 360, speed 340, recovery 0.22 when the table says "-". Hitscan kinds (stream, beam, palm) hit along the aim line; each pulse deals B/n. Knock per hit 58 x scale (scale = 1/sqrt(n) for hitscan), -16 y, stun min(0.13, interval or 0.10). Projectile kinds spawn real projectiles (tier 1 for clash).

| Species | Stage | Move | Kind (pattern) | w | n | range | Detail | Total dmg | Extra |
|---|---|---|---|---|---|---|---|---|---|
| charmander | 0 | EMBER | bolt (projectile) | 0.10 | 1 | 330 | speed 360, size 3 | 10 | ignite 0.3 s |
| charmander | 1 | FLAMETHROWER | stream (beam) | 0.15 | 6 | 260 | active 0.30, width 7, rec 0.16 | 14 | ignite 0.4 s |
| charmander | 2 | FLAMETHROWER | stream (beam) | 0.20 | 7 | 320 | active 0.36, width 10, rec 0.18 | 21 | ignite 0.5 s |
| charmander | 3 | BLUE FLAMETHROWER | stream (beam) | 0.22 | 8 | 355 | active 0.42, width 13, rec 0.18 | 32 | ignite 0.6 s |
| squirtle | 0 | WATER GUN | stream (beam) | 0.10 | 4 | 245 | active 0.21, width 4, rec 0.18 | 10 | - |
| squirtle | 1 | WATER PULSE | bolt (area blast on impact) | 0.16 | 1 | 360 | speed 300, size 6, blast radius 14 | 14 | - |
| squirtle | 2 | HYDRO PUMP | stream (beam) | 0.20 | 5 | 350 | active 0.28, width 7, rec 0.18 | 21 | - |
| squirtle | 3 | WATER PULSE | bolt (area blast on impact) | 0.24 | 1 | 420 | speed 320, size 9, radius 20, rec 0.30 | 32 | - |
| bulbasaur | 0 | RAZOR LEAF | fan (projectile spread) | 0.12 | 1 | 360 | 3 leaves, spread 0.24 rad, speed 330, size 3 | 10 (split in 3) | - |
| bulbasaur | 1 | RAZOR LEAF | fan | 0.145 | 1 | 375 | 5 leaves, spread 0.37 rad, size 3.5 | 14 (split in 5) | - |
| bulbasaur | 2 | PETAL BLIZZARD | fan | 0.17 | 1 | 390 | 7 petals, spread 0.50 rad, size 4, pierce 1 | 21 (split in 7) | pierces 1 |
| bulbasaur | 3 | PETAL BLIZZARD | fan | 0.195 | 1 | 405 | 9 petals, spread 0.63 rad, size 4.5, pierce 1 | 32 (split in 9) | pierces 1 |
| pikachu | 0 | THUNDER SHOCK | chain (instant arc) | 0.10 | 1 | 170 | size 4, chain 0 (no jumps), rec 0.20 | 10 | - |
| pikachu | 1 | THUNDERBOLT | chain | 0.15 | 1 | 220 | 1 jump, jump range 100; jump damage x0.55 | 14 (+7.7 jump) | arcs |
| pikachu | 2 | THUNDERBOLT | chain | 0.20 | 1 | 270 | 2 jumps, jump range 120; x0.55 each jump | 32 (+17.6, +9.7) | arcs |
| froakie | 0 | BUBBLE | burst (3 arcing bubbles) | 0.10 | 3 | 280 | active 0.14, interval 0.07, speed 200, size 4, gravity -20, aim +-0.08 rad | 10 (split in 3) | - |
| froakie | 1 | WATER PULSE | bolt (area blast) | 0.14 | 1 | 360 | speed 330, size 6, radius 12, rec 0.23 | 14 | - |
| froakie | 2 | WATER SHURIKEN | shuriken (projectile volley) | 0.14 | 3 | 380 | active 0.11, interval 0.055, speed 410, size 5, pierce 1 | 21 (split in 3) | pierce 1 |
| froakie | 3 | WATER SHURIKEN | shuriken | 0.18 | 5 | 420 | active 0.22, interval 0.055, speed 440, size 6, pierce 1 | 32 (split in 5) | pierce 1 |
| treecko | 0 | BULLET SEED | burst | 0.09 | 3 | 330 | active 0.11, interval 0.055, speed 430, size 3, rec 0.15 | 10 (split in 3) | - |
| treecko | 1 | BULLET SEED | burst | 0.12 | 5 | 360 | active 0.18, interval 0.045, speed 450, size 3, rec 0.15 | 14 (split in 5) | - |
| treecko | 2 | ENERGY BALL | bolt (area blast) | 0.23 | 1 | 420 | speed 270, size 8, radius 20, rec 0.26 | 21 | - |
| treecko | 3 | DRAGON PULSE | bolt (area blast) | 0.26 | 1 | 450 | speed 390, size 11, radius 24, rec 0.27 | 32 | - |
| riolu | 0 | VACUUM WAVE | palm (short ray) | 0.10 | 1 | 105 | width 12, active 0.04, rec 0.18 | 10 | - |
| riolu | 1 | AURA SPHERE | homing (projectile) | 0.22 | 1 | 430 | speed 250, size 7, radius 12, homing 1.7, rec 0.30 | 14 | homes on target |
| riolu | 2 | AURA SPHERE | homing | 0.27 | 1 | 480 | speed 275, size 10, radius 18, homing 2.0, rec 0.30 | 32 | homes on target |
| gible | 0 | DRAGON BREATH | stream | 0.12 | 5 | 180 | active 0.24, width 8, rec 0.20 | 10 | - |
| gible | 1 | DRAGON BREATH | stream | 0.16 | 6 | 230 | active 0.30, width 10, rec 0.20 | 14 | - |
| gible | 2 | DRAGON PULSE | bolt (area blast) | 0.22 | 1 | 430 | speed 380, size 9, radius 18, rec 0.30 | 21 | - |
| gible | 3 | DRAGON PULSE | bolt (area blast) | 0.28 | 1 | 460 | speed 400, size 12, radius 24, rec 0.30 | 32 | - |

Note on pikachu chain: first hit prefers the locked target; later arcs pick the nearest visible enemy not yet hit. Chain stun 0.14 s. Blast bolts (radius > 0): bolt damage 0, the area blast deals the budget (knock 65, blast-only, core 0.65 / edge 0.3).

## 5. Ultimates (Ability + Kick, cooldown 16.65 s)

Budget U by tier: 29 / 37 / 49 / 65. Knock 135 x, -60 y per hit (x scale); a one-pulse hit with scale >= 0.9 knocks down.

| Species | Stage | Move | Kind (pattern) | w | n | range | Detail | Total dmg | Extra |
|---|---|---|---|---|---|---|---|---|---|
| charmander | 0 | FIRE SPIN | spiral (projectile, area blast) | 0.32 | 1 | 400 | speed 280, size 8, radius 24, rec 0.28 | 29 | ignite 0.5 s |
| charmander | 1 | FIRE SPIN | spiral | 0.38 | 1 | 420 | speed 300, size 10, radius 30, rec 0.28 | 37 | ignite 0.5 s |
| charmander | 2 | SEISMIC TOSS | other: grab, carry up, slam | 0.60 (grab until 0.60 s), total 0.85 | 1 | grab reach 75 + 9 px, travels at 380 px/s | Charizard grabs the target, flies up (vy -190 for 0.38 s) then dives (vy 275). Grab fails vs block, invulnerable, already grabbed. Release hit: damage 46, kb 148 x, 125 y, stun 0.35, knockdown | 46 | - |
| charmander | 3 | BLAST BURN | ground (fire eruption line) | 0.55 | 5 | 300 | active 0.36, interval 0.09, radius 27, ground height 18 | 65 (each enemy hit once) | ignite 0.6 s |
| squirtle | 0 | WATER PULSE | bolt (area blast) | 0.30 | 1 | 400 | speed 310, size 10, radius 28, rec 0.30 | 29 | - |
| squirtle | 1 | AQUA TAIL | palm (short ray, melee) | 0.14 | 1 | 85 | width 23, rec 0.28 | 37 | - |
| squirtle | 2 | HYDRO CANNON | beam | 0.55 | 4 | 440 | active 0.24, interval 0.08, width 11, rec 0.30 | 49 (split in 4) | beam event |
| squirtle | 3 | HYDRO CANNON | beam | 0.62 | 5 | 490 | active 0.32, interval 0.08, width 15, rec 0.30 | 65 (split in 5) | beam event |
| bulbasaur | 0 | SEED BOMB | bolt (lobbed, area blast) | 0.35 | 1 | 360 | speed 280, gravity 130, size 9, radius 28, rec 0.30 | 29 | arc compensates gravity |
| bulbasaur | 1 | SEED BOMB | bolt (lobbed) | 0.42 | 1 | 360 | speed 300, gravity 130, size 11, radius 34 | 37 | - |
| bulbasaur | 2 | SOLAR BEAM | beam | 0.55 | 5 | 480 | active 0.24, interval 0.06, width 9 | 49 (split in 5) | - |
| bulbasaur | 3 | SOLAR BEAM | beam | 0.65 | 5 | 520 | active 0.32, interval 0.08, width 13 | 65 (split in 5) | - |
| pikachu | 0 | THUNDER | thunder (marked sky strike) | 0.42 | 1 | 440 | active 0.04, radius 20, size 8 | 29 | needs clear line to the mark; a roof shelters |
| pikachu | 1 | THUNDER | thunder | 0.51 | 2 | 440 | active 0.16, interval 0.12, radius 28, size 11 | 37 (full to each enemy caught, once) | - |
| pikachu | 2 | THUNDER | thunder | 0.60 | 3 | 440 | active 0.28, interval 0.12, radius 36, size 14 | 65 (once per enemy) | - |
| froakie | 0 | WATER PULSE | bolt (area blast) | 0.28 | 1 | 400 | speed 290, size 10, radius 26 | 29 | - |
| froakie | 1 | SURF | ground (water front) | 0.40 | 4 | 240 | active 0.30, interval 0.10, radius 30, ground height 25, rec 0.28 | 37 (once per enemy) | - |
| froakie | 2 | GIANT WATER SHURIKEN | shuriken (big projectile) | 0.45 | 1 | 460 | speed 330, size 13, pierce 2 | 49 | pierce 2 |
| froakie | 3 | GIANT WATER SHURIKEN | shuriken | 0.55 | 3 | 480 | active 0.18, interval 0.09, speed 360, size 14, pierce 2 | 65 (split in 3) | pierce 2 |
| treecko | 0 | MEGA DRAIN | palm (3 short ray pulses) | 0.16 | 3 | 95 | active 0.16, interval 0.08, width 14, rec 0.24 | 29 (split in 3) | heals Treecko 30% of damage dealt |
| treecko | 1 | LEAF STORM | fan (3 volleys of 3) | 0.35 | 3 | 420 | count 3, spread 0.55 rad, active 0.20, interval 0.10, speed 370, size 5, pierce 1 | 37 (split in 9) | pierce 1 |
| treecko | 2 | FRENZY PLANT | ground (root eruptions) | 0.48 | 4 | 260 | active 0.27, interval 0.09, radius 22, ground height 21 | 49 (once per enemy) | - |
| treecko | 3 | FRENZY PLANT | ground | 0.55 | 5 | 310 | active 0.36, interval 0.09, radius 28, ground height 25 | 65 (once per enemy) | - |
| riolu | 0 | FORCE PALM | palm (short ray) | 0.12 | 1 | 68 | active 0.06, width 19, rec 0.34 | 29 | - |
| riolu | 1 | FOCUS BLAST | homing (area blast) | 0.45 | 1 | 480 | speed 285, size 14, radius 28, homing 1.1 | 37 | homes on target |
| riolu | 2 | FOCUS BLAST | homing | 0.55 | 1 | 500 | speed 300, size 17, radius 34, homing 1.3 | 65 | homes on target |
| gible | 0 | DRACO METEOR | meteor (sky projectiles to marker) | 0.45 | 3 | 440 (fall range 220) | active 0.18, interval 0.09, speed 400, size 7, radius 28, spread 80 px | 29 (split in 3) | - |
| gible | 1 | DRACO METEOR | meteor | 0.505 | 4 | 440 | active 0.27, size 8, radius 31, spread 100 | 37 (split in 4) | - |
| gible | 2 | DRACO METEOR | meteor | 0.56 | 5 | 440 | active 0.36, size 9, radius 34, spread 120 | 49 (split in 5) | - |
| gible | 3 | DRACO METEOR | meteor | 0.615 | 6 | 440 | active 0.45, size 10, radius 37, spread 140 | 65 (split in 6) | - |

Notes:
- Thunder and ground ultimates hit each enemy only once per cast (`swingHit`). Their pulses are successive chances, not repeated hits.
- Ultimate and shot projectiles interact with the shared clash rules (tier 2 ultimate, tier 1 shot, form = stage).
- Eligibility: an enemy partner in recall/KO, a perched partner, a teammate (unless friendly fire) and the protected trainer behind a deployed partner are skipped.

## 6. Open points / what is unclear

- Ash's own Poke Ball throw (hero blurb "THROW A POKE BALL") is not a separate damaging move in these files. Releasing a partner is the throw.
- The "FIRST/SECOND EVOLUTION, MAJOR FORM" forms in hero data are empty (all x1). Real evolution lives in `data/pokemon.ts`.
- Cooldown for the ultimate: hero data says 5.5; code uses `ULT_COOLDOWN` = 16.65 (the shared multiplier). Use 16.65.

HEROES: ash
POKEMON: 8 species, 30 stage forms
MOVES: 60 stage attacks (30 ranged, 30 ultimate) plus 6 shared commands (punch, heavy strike, orb dash, release, recall, mount)
