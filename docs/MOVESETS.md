# MOVESETS: basic moves of every hero

Generated from `src/data/heroes/<id>.ts` (field `moves`) by `tools/gen-movesets.survey.ts`. Do not edit by hand.

Frames are 60 per second and are the data values. The hero attack speed (stat) runs the timeline faster in play. Damage is the base value before the hero damage stat. `launch` is the launch speed in m/s (7 or more flings the target).

## Controls

| input | move |
|---|---|
| LMB on the ground | next step of the light string |
| LMB while running (8 m/s or more) | dash attack |
| LMB in the air | air light |
| LMB right after a block (guard held) | guard counter |
| RMB tap (under 7 ticks) | heavy |
| RMB tap, aim up | launcher |
| RMB tap in the air | down slam |
| RMB hold | charged bolt (as before) |

Cancels: a press during a cancel window (8 tick buffer) starts the next move. A hit opens hit cancels. Jump and dash presses cancel a move in its window. Juggle: every hit on an airborne target lowers damage and lift and raises gravity; the 7th hit knocks the target away. A hard landing knocks down (36 ticks), then 24 ticks of get-up invulnerability.

## EMBER (ember)

attack speed 1.2, damage x3.95, reach x1.08, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | FIRE JAB | jab | 6 | 4 | 13 | 23 | 9 | 3 | light/launcher/heavy@10-23 |
| light2 | FIRE CROSS | jab | 6 | 4 | 13 | 23 | 9 | 3.5 | light/launcher/heavy@10-23 |
| light3 | EMBER HOOK KICK | kickRound | 7 | 5 | 14 | 26 | 11 | 4.5 | light/launcher/heavy@11-26 |
| light4 | RIB BURNER | jab | 6 | 4 | 13 | 23 | 4 | 3.5 | light/launcher/heavy@10-23 |
| light5 | FLARE ELBOW | jab | 6 | 5 | 14 | 25 | 5 | 3.5 | light/launcher/heavy@10-25 |
| light6 | FLAME AXE KICK | kickAxe | 14 | 6 | 16 | 36 | 17 | 9 |  |
| heavy | BLAZING FIST | hook | 24 | 7 | 20 | 51 | 26 | 10 |  |
| airLight | FIRE FLURRY | flurry | 6 | 6 | 11 | 23 | 9 | 3.5 | airLight/slam@11-23 hit |
| dashAtk | COMET FIST | jab | 6 | 8 | 19 | 33 | 13 | 8 |  |
| launcher | RISING FLAME KICK | uppercut | 11 | 6 | 18 | 35 | 12 | 2.5 | airLight@17-31 hit |
| slam | METEOR HEEL | kickAxe | 11 | 8 | 17 | 36 | 16 | 5.5 |  |
| counter | FIRE BURST FIST | uppercut | 10 | 7 | 23 | 40 | 17 | 10 |  |

## TIDE (tide)

attack speed 1.15, damage x4.95, reach x1.3, knockback x1.1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | WATER WHIP | hook | 8 | 7 | 18 | 33 | 10 | 3.5 | light/launcher/heavy@12-33 |
| light2 | TIDAL LASH | hook | 8 | 7 | 18 | 33 | 10 | 4 | light/launcher/heavy@12-33 |
| light3 | FLOW SWEEP | kickSweep | 8 | 9 | 17 | 34 | 11 | 4.5 | light/launcher/heavy@13-34 |
| light4 | RIPTIDE | hook | 8 | 7 | 18 | 33 | 4 | 3.5 | light/launcher/heavy@12-33 |
| light5 | WHIRLPOOL | spin | 8 | 9 | 17 | 34 | 5 | 4 | light/launcher/heavy@13-34 |
| light6 | CRASHING WAVE | overhead | 18 | 8 | 19 | 45 | 19 | 9.5 |  |
| heavy | TSUNAMI ARM | overhead | 29 | 10 | 22 | 61 | 23 | 11 |  |
| airLight | DRIFT WHIP | hook | 8 | 8 | 13 | 29 | 8 | 3.5 | airLight/slam@14-29 hit |
| dashAtk | RIPTIDE LASH | hook | 7 | 12 | 21 | 40 | 12 | 8 |  |
| launcher | GEYSER RISE | uppercut | 15 | 8 | 19 | 42 | 11 | 3 | airLight@23-38 hit |
| slam | WATERFALL DROP | overhead | 14 | 10 | 17 | 41 | 14 | 6 |  |
| counter | RETURNING TIDE | spin | 13 | 11 | 25 | 49 | 15 | 10 |  |

## BOULDER (boulder)

attack speed 0.9, damage x4.5, reach x1.1, knockback x1.1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | STONE FIST | hook | 11 | 7 | 22 | 40 | 23 | 5 | light/launcher/heavy@16-40 |
| light2 | GRANITE HOOK | hook | 10 | 7 | 21 | 38 | 10 | 4.5 | light/launcher/heavy@15-38 |
| light3 | QUARRY SHOULDER | dive | 11 | 7 | 20 | 38 | 10 | 4.5 | light/launcher/heavy@16-38 |
| light4 | QUAKE SMASH | overhead | 22 | 8 | 22 | 52 | 39 | 11 |  |
| heavy | MOUNTAIN CRUSH | overhead | 34 | 10 | 22 | 66 | 51 | 13 |  |
| airLight | BOULDER DROP | hook | 11 | 7 | 15 | 33 | 18 | 4 | airLight/slam@17-33 hit |
| dashAtk | AVALANCHE SHOULDER | dive | 8 | 12 | 24 | 44 | 24 | 10 |  |
| launcher | ROCK UPPERCUT | uppercut | 15 | 9 | 23 | 47 | 22 | 4 | airLight@24-41 hit |
| slam | METEOR FIST | overhead | 14 | 10 | 22 | 46 | 29 | 7 |  |
| counter | STONE SKIN SMASH | hook | 14 | 9 | 28 | 51 | 30 | 12 |  |

## GALE (gale)

attack speed 1.2, damage x5.9, reach x1.1, knockback x1.4

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | WIND PALM | palm | 6 | 4 | 13 | 23 | 8 | 3.5 | light/launcher/heavy@10-23 |
| light2 | GUST PALM | palm | 6 | 4 | 13 | 23 | 8 | 3.5 | light/launcher/heavy@9-23 |
| light3 | BREEZE SPIN KICK | kickRound | 7 | 6 | 12 | 25 | 9 | 4.5 | light/launcher/heavy@11-25 |
| light4 | ZEPHYR PALM | palm | 6 | 4 | 13 | 23 | 8 | 4 | light/launcher/heavy@10-23 |
| light5 | BACK DRAFT KICK | kickRound | 7 | 6 | 12 | 25 | 4 | 4 | light/launcher/heavy@11-25 |
| light6 | CRANE RISE | uppercut | 6 | 5 | 14 | 25 | 4 | 3.5 | light/launcher/heavy@10-25 |
| light7 | CYCLONE KICK | spin | 14 | 9 | 13 | 36 | 13 | 11 |  |
| heavy | HURRICANE PALM | kiBlast | 25 | 9 | 20 | 54 | 20 | 14 |  |
| airLight | AIR PALM | palm | 6 | 6 | 11 | 23 | 8 | 4 | airLight/slam@11-23 hit |
| dashAtk | SLIPSTREAM KICK | dive | 5 | 8 | 21 | 34 | 10 | 9 |  |
| launcher | UPDRAFT KICK | uppercut | 11 | 6 | 20 | 37 | 10 | 2 | airLight@17-31 hit |
| slam | DOWNBURST | stomp | 12 | 8 | 19 | 39 | 12 | 5 |  |
| counter | WIND SHELL BLAST | kiBlast | 10 | 7 | 24 | 41 | 13 | 12 |  |

## VOLT (volt)

attack speed 1.25, damage x4.65, reach x1.05, knockback x1.1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | SPARK JAB | jab | 5 | 5 | 12 | 22 | 8 | 3 | light/launcher/heavy@9-22 |
| light2 | SPARK CROSS | jab | 5 | 5 | 12 | 22 | 8 | 3 | light/launcher/heavy@9-22 |
| light3 | SHORT CIRCUIT | kickFront | 6 | 5 | 12 | 23 | 9 | 3 | light/launcher/heavy@10-23 |
| light4 | STATIC HOOK | hook | 5 | 5 | 12 | 22 | 8 | 3.5 | light/launcher/heavy@9-22 |
| light5 | LIVE WIRE KICK | kickRound | 7 | 5 | 13 | 25 | 5 | 4 | light/launcher/heavy@11-25 |
| light6 | RISING AMP | uppercut | 6 | 5 | 14 | 25 | 4 | 3.5 | light/launcher/heavy@10-25 |
| light7 | OVERCHARGE | jab | 13 | 7 | 16 | 36 | 13 | 11 |  |
| heavy | THUNDERCLAP | hook | 24 | 8 | 20 | 52 | 20 | 14 |  |
| airLight | ARC FIST | jab | 6 | 5 | 11 | 22 | 8 | 4 | airLight/slam@10-22 hit |
| dashAtk | BOLT TACKLE | dive | 5 | 8 | 20 | 33 | 10 | 9 |  |
| launcher | GROUND FAULT | uppercut | 10 | 6 | 19 | 35 | 10 | 2 | airLight@16-31 hit |
| slam | STRIKE DOWN | kickAxe | 12 | 8 | 18 | 38 | 12 | 5 |  |
| counter | KICKBACK | jab | 10 | 7 | 23 | 40 | 13 | 12 |  |

## UMBRA (umbra)

attack speed 1.05, damage x4.95, reach x1.2, knockback x1.1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | NIGHT CLAW | palm | 7 | 4 | 15 | 26 | 9 | 3 | light/launcher/heavy@11-26 |
| light2 | BACK CLAW | palm | 7 | 4 | 15 | 26 | 9 | 3 | light/launcher/heavy@11-26 |
| light3 | CRESCENT HEEL | kickRound | 7 | 6 | 14 | 27 | 10 | 4 | light/launcher/heavy@13-27 |
| light4 | VEIL TURN | spin | 7 | 6 | 14 | 27 | 6 | 3.5 | light/launcher/heavy@13-27 |
| light5 | GRAVE LIFT | uppercut | 7 | 6 | 14 | 27 | 5 | 3 | light/launcher/heavy@12-27 |
| light6 | TWIN MOONS | palm | 15 | 8 | 16 | 39 | 15 | 11 |  |
| heavy | ECLIPSE PALM | kiBlast | 26 | 9 | 22 | 57 | 22 | 13 |  |
| airLight | RAVEN CLAW | palm | 7 | 5 | 13 | 25 | 9 | 4 | airLight/slam@12-25 hit |
| dashAtk | NIGHTFALL KICK | dive | 6 | 8 | 21 | 35 | 11 | 9 |  |
| launcher | MOONRISE | uppercut | 11 | 6 | 21 | 38 | 11 | 2 | airLight@17-32 hit |
| slam | NEW MOON | kickAxe | 13 | 7 | 20 | 40 | 13 | 5 |  |
| counter | SHADE ANSWER | kiBlast | 11 | 7 | 24 | 42 | 14 | 12 |  |

## ASH KETCHUM (ash)

attack speed 1.2, damage x2.34, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | SCRATCH | hook | 5 | 5 | 12 | 22 | 8 | 3.5 | light/launcher/heavy@10-22 |
| light2 | DRAGON CLAW | jab | 6 | 5 | 11 | 22 | 8 | 4 | light/launcher/heavy@10-22 |
| light3 | TAIL WHIP | kickSweep | 10 | 6 | 15 | 31 | 12 | 9 |  |
| heavy | EMBER BURST | kiBlast | 18 | 8 | 22 | 48 | 17 | 10 |  |
| airLight | AIR SCRATCH | hook | 5 | 5 | 10 | 20 | 6 | 4 | airLight/slam@9-20 hit |
| dashAtk | QUICK ATTACK CLAW | jab | 5 | 8 | 18 | 31 | 10 | 8 |  |
| launcher | TAIL FLICK | uppercut | 8 | 8 | 18 | 34 | 9 | 3 | airLight@16-26 hit |
| slam | METAL CLAW SMASH | overhead | 9 | 8 | 17 | 34 | 11 | 6 |  |
| counter | TAIL SWEEP | spin | 9 | 9 | 22 | 40 | 13 | 10.5 |  |

## ASTA (asta)

attack speed 1.2, damage x2.15, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | WILD SWING | slashH | 13 | 9 | 14 | 36 | 17 | 4.5 | light/launcher/heavy@18-36 |
| light2 | BLACK SLASH | slashV | 18 | 8 | 17 | 43 | 24 | 11 |  |
| heavy | DEMON SLAYER CHOP | overhead | 27 | 9 | 21 | 57 | 36 | 14 |  |
| airLight | AIR HACK | slashH | 8 | 8 | 12 | 28 | 12 | 4.5 | airLight/slam@14-28 hit |
| dashAtk | FIVE LEAF CHARGE | thrust | 7 | 11 | 21 | 39 | 17 | 10 |  |
| launcher | UPWARD HEAVE | slashUp | 13 | 9 | 20 | 42 | 16 | 3.5 | airLight@22-35 hit |
| slam | ANTI-MAGIC SMASH | overhead | 12 | 9 | 19 | 40 | 20 | 7 |  |
| counter | BLACK GUARD BREAK | slashH | 12 | 10 | 24 | 46 | 23 | 12 |  |

## BYAKUYA (byakuya)

attack speed 1.2, damage x1.76, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | PRECISE SLASH | slashH | 6 | 4 | 12 | 22 | 7 | 3 | light/launcher/heavy@10-22 |
| light2 | RETURN SLASH | slashH | 5 | 5 | 10 | 20 | 7 | 3.5 | light/launcher/heavy@10-20 |
| light3 | RISING PETAL | slashUp | 6 | 4 | 12 | 22 | 8 | 4 | light/launcher/heavy@10-22 |
| light4 | SENKEI THRUST | thrust | 10 | 6 | 14 | 30 | 10 | 9 |  |
| heavy | SENBONZAKURA SWEEP | slashH | 17 | 7 | 18 | 42 | 18 | 10 |  |
| airLight | AIR PETAL | slashH | 5 | 5 | 10 | 20 | 6 | 4 | airLight/slam@10-20 hit |
| dashAtk | SHUNPO STRIKE | thrust | 4 | 8 | 18 | 30 | 10 | 8 |  |
| launcher | RISING SCATTER | slashUp | 8 | 7 | 18 | 33 | 8 | 2.5 | airLight@15-27 hit |
| slam | PETAL DROP | slashV | 8 | 8 | 14 | 30 | 11 | 5 |  |
| counter | KIDO REPRISAL | slashH | 8 | 8 | 20 | 36 | 13 | 10 |  |

## GOKU (goku)

attack speed 1.2, damage x2.26, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | DOUBLE JAB | jab | 6 | 4 | 12 | 22 | 6 | 3.5 | light/launcher/heavy@10-22 |
| light2 | LEFT HOOK | hook | 7 | 4 | 11 | 22 | 6 | 4 | light/launcher/heavy@11-22 |
| light3 | ROUND KICK | kickRound | 7 | 6 | 12 | 25 | 8 | 4.5 | light/launcher/heavy@12-25 |
| light4 | KAMEHAMEHA PALM | palm | 12 | 6 | 19 | 37 | 12 | 10 |  |
| heavy | KAIOKEN STRIKE | kiBlast | 18 | 7 | 22 | 47 | 19 | 11 |  |
| airLight | AIR FLURRY | flurry | 5 | 7 | 8 | 20 | 7 | 4 | airLight/slam@10-20 hit |
| dashAtk | DRAGON FIST DASH | jab | 5 | 9 | 19 | 33 | 11 | 8.5 |  |
| launcher | RISING KICK | uppercut | 9 | 7 | 19 | 35 | 9 | 3 | airLight@16-29 hit |
| slam | DOUBLE HAMMER | overhead | 9 | 8 | 16 | 33 | 12 | 6 |  |
| counter | INSTANT COUNTER | kiBlast | 10 | 7 | 23 | 40 | 14 | 10.5 |  |

## ICHIGO (ichigo)

attack speed 1.2, damage x1.9, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | ZANGETSU CLEAVE | slashH | 10 | 6 | 14 | 30 | 10 | 4 | light/launcher/heavy@14-30 |
| light2 | BACK CLEAVE | slashH | 10 | 7 | 14 | 31 | 11 | 4.5 | light/launcher/heavy@15-31 |
| light3 | GETSUGA TENSHO | slashV | 16 | 7 | 20 | 43 | 16 | 10 |  |
| heavy | BANKAI SMASH | overhead | 24 | 8 | 23 | 55 | 24 | 13 |  |
| airLight | AIR CLEAVE | slashH | 7 | 6 | 12 | 25 | 8 | 4 | airLight/slam@12-25 hit |
| dashAtk | SHUNPO CUT | slashH | 6 | 10 | 21 | 37 | 12 | 9 |  |
| launcher | RISING CUT | slashUp | 11 | 7 | 20 | 38 | 10 | 3 | airLight@18-31 hit |
| slam | FALLING CLEAVE | overhead | 11 | 8 | 18 | 37 | 13 | 6 |  |
| counter | GETSUGA GUARD BREAK | slashH | 11 | 8 | 24 | 43 | 15 | 11 |  |

## JIREN (jiren)

attack speed 1.2, damage x4.53, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | CRUSHING PUNCH | jab | 14 | 6 | 16 | 36 | 12 | 5 | light/launcher/heavy@20-36 |
| light2 | POWER IMPACT | palm | 17 | 6 | 16 | 39 | 16 | 10 |  |
| heavy | MEDITATION SMASH | overhead | 28 | 8 | 23 | 59 | 25 | 13.5 |  |
| airLight | AIR STRIKE | hook | 10 | 6 | 12 | 28 | 9 | 4 | airLight/slam@14-28 hit |
| dashAtk | CHARGING PUNCH | jab | 8 | 10 | 19 | 37 | 13 | 10 |  |
| launcher | RISING FIST | uppercut | 13 | 7 | 22 | 42 | 11 | 3 | airLight@20-35 hit |
| slam | METEOR DROP | stomp | 12 | 10 | 18 | 40 | 15 | 7 |  |
| counter | IRON GUARD BREAK | palm | 13 | 9 | 26 | 48 | 16 | 12 |  |

## TRAFALGAR LAW (law)

attack speed 1.2, damage x2.1, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | KIKOKU CUT | slashH | 5 | 5 | 10 | 20 | 7 | 3 | light/launcher/heavy@10-20 |
| light2 | BACK CUT | slashH | 7 | 4 | 11 | 22 | 7 | 3.5 | light/launcher/heavy@11-22 |
| light3 | DIAGONAL CUT | slashV | 6 | 4 | 11 | 21 | 7 | 4 | light/launcher/heavy@10-21 |
| light4 | SHAMBLES SLICE | slashH | 11 | 7 | 15 | 33 | 11 | 9.5 |  |
| heavy | GAMMA KNIFE THRUST | thrust | 19 | 7 | 23 | 49 | 20 | 12 |  |
| airLight | AIR SLICE | slashH | 5 | 5 | 10 | 20 | 7 | 4 | airLight/slam@10-20 hit |
| dashAtk | SHAMBLES STEP | slashH | 5 | 8 | 18 | 31 | 10 | 8 |  |
| launcher | ROOM LIFT | slashUp | 9 | 7 | 18 | 34 | 9 | 3 | airLight@16-28 hit |
| slam | COUNTER SHOCK | slashV | 9 | 8 | 15 | 32 | 12 | 6 |  |
| counter | COUNTER SHOCK GUARD | slashH | 9 | 8 | 21 | 38 | 14 | 10.5 |  |

## LUFFY (luffy)

attack speed 1.2, damage x1.11, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | GUM-GUM PISTOL | jab | 8 | 8 | 14 | 30 | 9 | 4 | light/launcher/heavy@13-30 |
| light2 | GUM-GUM SCREW | hook | 9 | 7 | 14 | 30 | 10 | 4.5 | light/launcher/heavy@13-30 |
| light3 | GUM-GUM BULLET | jab | 13 | 9 | 18 | 40 | 13 | 9.5 |  |
| heavy | GUM-GUM BAZOOKA | kiBlast | 20 | 9 | 25 | 54 | 21 | 12 |  |
| airLight | GUM-GUM RAIN | flurry | 6 | 6 | 11 | 23 | 7 | 4 | airLight/slam@11-23 hit |
| dashAtk | GUM-GUM JET PISTOL | jab | 6 | 8 | 22 | 36 | 11 | 8.5 |  |
| launcher | GUM-GUM JET UPPERCUT | uppercut | 10 | 7 | 20 | 37 | 9 | 3 | airLight@17-30 hit |
| slam | GUM-GUM AXE | kickAxe | 10 | 8 | 18 | 36 | 12 | 6 |  |
| counter | GUM-GUM WHIP | kickRound | 10 | 8 | 24 | 42 | 14 | 11 |  |

## NARUTO (naruto)

attack speed 1.2, damage x1.75, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | PALM STRIKE | palm | 8 | 6 | 14 | 28 | 12 | 4 | light/launcher/heavy@12-28 |
| light2 | LEFT PALM THRUST | palm | 7 | 6 | 15 | 28 | 12 | 4 | light/launcher/heavy@12-28 |
| light3 | SPINNING HEEL | kickRound | 9 | 7 | 14 | 30 | 14 | 4.5 | light/launcher/heavy@14-30 |
| light4 | UZUMAKI BARRAGE | uppercut | 13 | 7 | 21 | 41 | 19 | 9 |  |
| heavy | RASENGAN | palm | 20 | 9 | 22 | 51 | 33 | 13 |  |
| airLight | AIR PALM | palm | 6 | 6 | 11 | 23 | 11 | 4 | airLight/slam@11-23 hit |
| dashAtk | SHADOW STEP STRIKE | kickFront | 6 | 8 | 21 | 35 | 15 | 8 |  |
| launcher | UZUMAKI RISING KICK | kickFront | 10 | 7 | 20 | 37 | 14 | 3 | airLight@17-30 hit |
| slam | NARUTO AXE KICK | kickAxe | 10 | 8 | 18 | 36 | 16 | 6 |  |
| counter | SHADOW CLONE SUBSTITUTE STRIKE | palm | 10 | 8 | 24 | 42 | 19 | 10.5 |  |

## RUKIA (rukia)

attack speed 1.2, damage x2.01, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | FIRST DANCE | slashH | 7 | 4 | 12 | 23 | 7 | 3 | light/launcher/heavy@11-23 |
| light2 | SECOND DANCE | slashUp | 6 | 4 | 12 | 22 | 7 | 3.5 | light/launcher/heavy@10-22 |
| light3 | THIRD DANCE | slashH | 7 | 4 | 12 | 23 | 7 | 3.5 | light/launcher/heavy@11-23 |
| light4 | FOURTH DANCE | spin | 7 | 5 | 12 | 24 | 8 | 4 | light/launcher/heavy@11-24 |
| light5 | WHITE RIPPLE | thrust | 12 | 6 | 15 | 33 | 11 | 9 |  |
| heavy | TSUKISHIRO | overhead | 20 | 8 | 20 | 48 | 19 | 11 |  |
| airLight | AIR SWIRL | slashH | 6 | 5 | 11 | 22 | 7 | 4 | airLight/slam@10-22 hit |
| dashAtk | GLIDING CUT | slashH | 5 | 9 | 19 | 33 | 10 | 8 |  |
| launcher | SNOW LIFT | slashUp | 9 | 7 | 19 | 35 | 8 | 2.5 | airLight@16-29 hit |
| slam | FROST DROP | slashV | 9 | 8 | 16 | 33 | 11 | 5 |  |
| counter | ICE GUARD DANCE | spin | 9 | 8 | 23 | 40 | 13 | 10 |  |

## SANJI (sanji)

attack speed 1.2, damage x2.37, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | COLLIER | kickFront | 5 | 5 | 10 | 20 | 6 | 3 | light/launcher/heavy@9-20 |
| light2 | RIGHT-LEFT KICK | kickRound | 6 | 5 | 9 | 20 | 6 | 3 | light/launcher/heavy@9-20 |
| light3 | SHOOTING KICK | kickFront | 6 | 5 | 11 | 22 | 7 | 3.5 | light/launcher/heavy@10-22 |
| light4 | MOUTON SHOT | kickRound | 7 | 5 | 12 | 24 | 8 | 4 | light/launcher/heavy@11-24 |
| light5 | DIABLE JAMBE KICK | kickRound | 11 | 6 | 17 | 34 | 11 | 9 |  |
| heavy | SKYWALK STOMP KICK | kickFront | 17 | 7 | 21 | 45 | 18 | 12 |  |
| airLight | AIR KICK | kickRound | 5 | 5 | 10 | 20 | 6 | 4 | airLight/slam@9-20 hit |
| dashAtk | COLLIER STRIKE RUSH | kickFront | 5 | 8 | 20 | 33 | 10 | 8 |  |
| launcher | RISING KICK | kickFront | 8 | 8 | 19 | 35 | 9 | 3 | airLight@16-28 hit |
| slam | CONCASSE HEEL DROP | kickAxe | 9 | 8 | 17 | 34 | 11 | 6 |  |
| counter | PARTY TABLE KICK | spin | 9 | 9 | 22 | 40 | 13 | 10.5 |  |

## SASUKE (sasuke)

attack speed 1.2, damage x1.41, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | KUSANAGI SLASH | slashH | 6 | 5 | 12 | 23 | 8 | 3.5 | light/launcher/heavy@10-23 |
| light2 | BACK SLASH | slashH | 6 | 5 | 12 | 23 | 8 | 3.5 | light/launcher/heavy@10-23 |
| light3 | SWORD THRUST | thrust | 7 | 6 | 12 | 25 | 8 | 4 | light/launcher/heavy@11-25 |
| light4 | LIONS BARRAGE KICK | kickRound | 11 | 6 | 19 | 36 | 12 | 9 |  |
| heavy | FIRE STYLE SWORD CUT | slashV | 18 | 7 | 23 | 48 | 19 | 12 |  |
| airLight | AIR SLASH | slashH | 5 | 6 | 9 | 20 | 6 | 4 | airLight/slam@10-20 hit |
| dashAtk | CHIDORI | palm | 6 | 8 | 21 | 35 | 12 | 9 |  |
| launcher | RISING BLADE | slashUp | 9 | 7 | 20 | 36 | 9 | 3 | airLight@16-29 hit |
| slam | FALLING BLADE | slashV | 9 | 8 | 17 | 34 | 12 | 6 |  |
| counter | LIGHTNING GUARD BREAK | spin | 10 | 8 | 23 | 41 | 13 | 10.5 |  |

## VEGETA (vegeta)

attack speed 1.2, damage x2.65, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | PRECISE JAB | jab | 8 | 5 | 12 | 25 | 8 | 4 | light/launcher/heavy@13-25 |
| light2 | KNEE STRIKE | kickFront | 9 | 5 | 14 | 28 | 9 | 4.5 | light/launcher/heavy@14-28 |
| light3 | GALICK BLAST | kiBlast | 14 | 6 | 20 | 40 | 13 | 9 |  |
| heavy | BIG BANG PUNCH | jab | 20 | 8 | 22 | 50 | 21 | 12 |  |
| airLight | AIR STRIKE | hook | 6 | 6 | 10 | 22 | 8 | 4 | airLight/slam@11-22 hit |
| dashAtk | SHOULDER RUSH | dive | 6 | 10 | 19 | 35 | 12 | 9 |  |
| launcher | RISING KNEE | uppercut | 10 | 7 | 19 | 36 | 10 | 3 | airLight@17-30 hit |
| slam | ELBOW DROP | overhead | 10 | 9 | 16 | 35 | 13 | 6 |  |
| counter | FINAL FLASH POINT | kiBlast | 11 | 7 | 25 | 43 | 15 | 11 |  |

## YAMI SUKEHIRO (yami)

attack speed 1.2, damage x1.87, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | WIDE SLASH | slashH | 10 | 6 | 14 | 30 | 11 | 4 | light/launcher/heavy@16-30 |
| light2 | BACK SLASH | slashH | 10 | 6 | 14 | 30 | 12 | 4.5 | light/launcher/heavy@16-30 |
| light3 | DIMENSION SLASH | slashV | 14 | 7 | 19 | 40 | 17 | 10 |  |
| heavy | DARK CLEAVE | slashV | 22 | 8 | 23 | 53 | 26 | 12 |  |
| airLight | AIR SLASH | slashH | 7 | 6 | 12 | 25 | 9 | 4 | airLight/slam@12-25 hit |
| dashAtk | BULL CHARGE | thrust | 7 | 9 | 20 | 36 | 14 | 9 |  |
| launcher | RISING SLASH | slashUp | 10 | 7 | 21 | 38 | 12 | 3 | airLight@17-31 hit |
| slam | DOWN SLASH | overhead | 10 | 9 | 17 | 36 | 16 | 6 |  |
| counter | BLACK GUARD BREAK | spin | 11 | 8 | 25 | 44 | 18 | 11 |  |

## YUNO (yuno)

attack speed 1.2, damage x1.69, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | WIND BLADE | slashH | 5 | 5 | 10 | 20 | 8 | 3 | light/launcher/heavy@10-20 |
| light2 | WIND BLADE II | slashH | 6 | 4 | 11 | 21 | 8 | 3.5 | light/launcher/heavy@10-21 |
| light3 | GALE KICK | kickFront | 7 | 4 | 11 | 22 | 9 | 4 | light/launcher/heavy@11-22 |
| light4 | WIND PALM | palm | 12 | 6 | 16 | 34 | 14 | 9.5 |  |
| heavy | SPIRIT STORM | kiBlast | 18 | 7 | 18 | 43 | 22 | 10 |  |
| airLight | FLOATING BLADE | slashH | 5 | 6 | 9 | 20 | 9 | 4 | airLight/slam@9-20 hit |
| dashAtk | WIND RUSH | dive | 5 | 8 | 18 | 31 | 13 | 8 |  |
| launcher | UPDRAFT | palm | 8 | 7 | 19 | 34 | 11 | 2.5 | airLight@15-28 hit |
| slam | WIND HAMMER | overhead | 8 | 8 | 15 | 31 | 14 | 5.5 |  |
| counter | WIND SHIELD BURST | kiBlast | 9 | 7 | 21 | 37 | 17 | 9.5 |  |

## RORONOA ZORO (zoro)

attack speed 1.2, damage x2.65, reach x1, knockback x1

| slot | name | style | start | active | recover | total | damage | launch | cancels |
|---|---|---|---|---|---|---|---|---|---|
| light1 | TATSU MAKI | slashH | 8 | 5 | 15 | 28 | 8 | 4 | light/launcher/heavy@12-28 |
| light2 | REVERSE ARC | slashH | 7 | 6 | 13 | 26 | 8 | 4.5 | light/launcher/heavy@11-26 |
| light3 | ONI SLASH | slashV | 12 | 6 | 19 | 37 | 13 | 9 |  |
| heavy | SANBYAKU PDF | thrust | 18 | 7 | 23 | 48 | 20 | 12 |  |
| airLight | AIR CUT | slashH | 6 | 6 | 12 | 24 | 7 | 4 | airLight/slam@11-24 hit |
| dashAtk | ONI CHARGE CUT | slashH | 6 | 10 | 20 | 36 | 11 | 9 |  |
| launcher | RISING TIGER | slashUp | 10 | 7 | 20 | 37 | 9 | 3 | airLight@17-30 hit |
| slam | DOWN CUT | overhead | 10 | 8 | 18 | 36 | 12 | 6 |  |
| counter | THREE SWORD GUARD BREAK | spin | 10 | 8 | 24 | 42 | 14 | 11 |  |
