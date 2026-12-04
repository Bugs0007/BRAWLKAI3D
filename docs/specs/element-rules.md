# Element rules (starting table, tune in play)

Tags: FIRE, WATER (incl. ICE), EARTH, AIR, LIGHTNING, ENERGY (neutral beams), NONE.

## Projectile clash (sim/elements/clash.ts)
1. Bigger size class wins (S < M < L < XL). The winner goes on with its damage reduced by the loser's size.
2. Same size: Fire > Air > Earth > Water > Fire. Fire = Earth (tie). Water = Air (tie). Tie: both die, small burst.
3. LIGHTNING beats nothing in size, but cancels a CHARGING move it hits (Small Magic rule).
4. ENERGY vs element: size only.

## Element x terrain / object (sim/elements/rules.ts)
| Cause | Target | Result |
|---|---|---|
| FIRE any hit | ICE, ICE_WALL, ice road | break at once -> WATER_POOL (shallow) + steam puff |
| FIRE | GRASS, WOOD | ignite; spreads to neighbours each 0.4 s with chance 0.35 (seeded); burns out to SCORCH |
| FIRE | WATER_POOL | steam cloud 1 s (blocks view, no damage) |
| WATER | fire patch, burning structure, burning fighter | put out |
| WATER | DIRT | MUD for 8 s |
| WATER freeze | WATER_POOL | ICE for 6 s |
| WATER | fighter | WET 4 s (lightning x1.3 damage, fire burn time /2) |
| EARTH heavy | ICE_WALL | shatter in 1 hit |
| EARTH light | ICE | grind: 1 hp per hit |
| EARTH | DIRT, GRASS | can raise STONE / STONE_PILLAR from it |
| AIR | ICE_WALL | no effect (cannot chip) |
| AIR | fire patch | fire grows and drifts 2 m with the wind |
| AIR | fighter within 2 m of a ledge | knockback x1.4 toward the ledge |
| AIR | debris, small props | push |
| LIGHTNING | WATER_POOL with fighters in it | shock all fighters in the pool |
| LIGHTNING | METAL, STEEL | arc 3 m along the metal |
| any explosion | DIRT, BRICK, GRASS | CRATER (radius by size), floor relaid, debris thrown |
| any explosion | STONE | break to debris |
| fighter > 2 s on ICE_WALL edge | fighter | FROZEN 0.8 s (break free faster by mashing) |

## Object life times
ice patch 6 s, ice wall 8 s, ice road 3 s, stone wall 10 s, stone pillar 6 s, mud 8 s, water pool 10 s, scorch 12 s (cosmetic), craters stay for the round.

## Caps (performance and fairness)
Max element objects per fighter: 12. Max debris: 40. Fire spread max 60 burning grass cells per map.
