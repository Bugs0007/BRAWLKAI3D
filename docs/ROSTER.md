# ROSTER: heroes and mechanics of Brawlkai 2D in Brawlkai 3D

Source: Desktop\SUPAFIGH (read only). Raw 2D numbers per hero: docs/roster-parts/heroes-*.md. Mechanics source: docs/roster-parts/mechanics.md.
Status words: **ported** = works in 3D with the 2D numbers (scaled, see D-P5-1, D-P5-2). **approximated** = works, but a part differs. **todo** = not built.
Units: 1 px = 0.1 m. Damage = 2D damage x 0.6. Seconds stay seconds. Keys: E move 1, F move 2, R super (needs form 1+), V chord special, LMB light, RMB heavy, X guard, Shift element move.

## Summary

- New in 3D only (25 Dec 2026): VOLT (lightning, tempo) and UMBRA (shadow, trickster). They are not in the 2D game. Their moves: docs/MOVESETS.md and src/data/heroes/volt.ts, umbra.ts.
- Heroes from the 2D game: 20 (ported 4, approximated 16, todo 0). A hero is "ported" when every 2D move has a 3D move. Ash is a Charmander-line approximation.
- Mechanics M1-M88: ported 24, approximated 19, todo 45.
- Map hazards H1-H47: ported 22, approximated 5, todo 20. Only one map is built (Test Arena).

## Table 1: heroes

### EMBER (ember) | original | status: ported
Stats: hp 100, speed 1, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: fire. Form names: none.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | PROPEL | 4 | 6 | dash strike (back) invuln + self blast r3 burn — Jet backwards with a burst of fire. | ported |
| F | FIRE RING | 7 | 9 | fire-ring + self blast r4.5 burn — A ring of fire on the ground. It burns and spreads. | ported |
| R (form 1+) | LAST SUNRISE | 16.7 | scene | rush, 31 m/s for 0.55 s. If it lands: a scene, uppercut into the sky, seven blows out of the fire, a sun that grows over his hands and buries the enemy. | new in 3D |

### TIDE (tide) | original | status: ported
Stats: hp 100, speed 1, damage x1.12, reach x1.3, knockback x1.1, poise 0, attack speed 1.15. Shift element: water. Form names: none.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | ICE WALL | 6 | 0 | ice-wall — Raises an ice wall. Fire melts it, heavy earth shatters it. | approximated |
| F | FROST POOL | 8 | 0 | frost-pool — A pool that slows everyone inside and puts out fire. | ported |
| R (form 1+) | LEVIATHAN | 16.7 | scene | rush, 31 m/s for 0.55 s. If it lands: a scene, a ball of the sea carries the enemy up, the leviathan goes through him three times, all of it freezes, she snaps her fingers. | new in 3D |

### BOULDER (boulder) | original | status: ported
Stats: hp 100, speed 1, damage x1.2, reach x1, knockback x1.1, poise 10, attack speed 0.9. Shift element: earth. Form names: none.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | STONE PILLAR | 5 | 0 | pillar — A pillar rises under the target and lifts it. | ported |
| F | WALL OF STONE | 7 | 0 | stone-wall — A wide stone wall in front of you. | ported |
| R (form 1+) | WORLD FIST | 16.7 | scene | rush, 31 m/s for 0.55 s. If it lands: a scene, a pillar throws the enemy into the sky, two hands of stone close on him, a planet of rocks, a giant fist sends it home. | new in 3D |

### GALE (gale) | original | status: ported
Stats: hp 100, speed 1, damage x1.18, reach x1.1, knockback x1.4, poise 0, attack speed 1.2. Shift element: air. Form names: none.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | WIND GUARD | 6 | 0 | ward — A wind shell that catches shots and throws them back. | ported |
| F | TORNADO | 8 | 32 | aim blast r3.5 x8 pull — A tornado at the aim point. It pulls and lifts. | approximated |
| R (form 1+) | SKY CUT | 16.7 | scene | rush, 31 m/s for 0.55 s. If it lands: a scene, a tornado up, eight cuts that nobody sees, a breath, all of them open at once, a sword of wind cuts the sky in two. | new in 3D |

### ASH KETCHUM (ash) | Pokemon | status: approximated
Stats: hp 90, speed 1.06, damage x0.88, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: fire. Form names: CHARMELEON > CHARIZARD > MEGA CHARIZARD X.
Note: NOT ported: the 7 other species (squirtle, bulbasaur, pikachu, froakie, treecko, riolu, gible), ball cycling and Poke Ball release, mounting a partner, partner HP and the damage shield it gives Ash, recall, the 18 s faint lock, evolution by orb (here a form level stands for the stage), orb dash, and the stage 0 Charmander. Ash is a trainer with weak punches; his moves are the Charmander line partner moves as library patterns.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | EMBER / FLAMETHROWER | 0.9 | 8.4 | beam 26 m — Partner ranged move: Flamethrower stream. Grows with form (Ember bolt of stage 0 and the Blue Flamethrower colour are not separate). | approximated |
| F | FLAME CHARGE / DRAGON CLAW | 1.2 | 10.8 | 1 strikes — Partner heavy strike. Runs in and hits. Damage tier 1 (18); tiers 2 and 3 (25, 35) come from the form damage multiplier only. | approximated |
| R (form 1) | FIRE SPIN | 16.7 | 22.2 | orb shot explodes burn (needs form 1) — Charmeleon Fire Spin spiral. Budget 37. | approximated |
| R (form 2) | SEISMIC TOSS | 16.7 | 27.6 | 1 strikes (needs form 1) — Charizard grab, lift and slam. The library has no grab: this is a heavy hit that lifts and slams down. | approximated |
| R (form 3) | BLAST BURN | 16.7 | 195 | aim blast r2.7 x5 burn (needs form 1) — Mega Charizard X eruption line. 2D hits each foe once for 65 over 5 pulses; here the 65 is split over pulses. | approximated |
| V (chord) | PARTNER PUNCH | 2.4 | 21.6 | 3 strikes — Stands in for the 3-hit partner punch combo. Not the real Poke Ball release or recall. | approximated |

Kit note: Approximation of the partner system. See hero note.

### ASTA (asta) | Black Clover | status: approximated
Stats: hp 106, speed 1.01, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: earth. Form names: ANTI-MAGIC AWAKENING > BLACK ASTA > DEVIL UNION > TRUE DEVIL UNION.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | DEMON-SLAYER RUSH | 3.1 | 10.2 | dash strike — Sword rush. Hold to go further. | ported |
| F | BLACK SLASH | 3.6 | 9 | crescent shot pierce — Anti-magic crescent. Passes through 3 targets. | ported |
| R (form 1) | BLACK DIVIDER | 16.7 | 20.4 | self blast r5.3 (needs form 1) — Instant cleave around Asta with the huge sword. | ported |
| R (form 2) | BLACK DIVIDER | 16.7 | 25.2 | self blast r6.3 (needs form 1) — Instant cleave around Asta with the huge sword. | ported |
| R (form 3) | UNION: BLACK DIVIDER | 16.7 | 30 | self blast r7.3 (needs form 1) — Instant cleave around Asta with the huge sword. | ported |
| R (form 4) | TRUE UNION: BLACK DIVIDER | 16.7 | 34.8 | self blast r8.3 (needs form 1) — Instant cleave around Asta with the huge sword. | ported |
| V (chord) | CAUSALITY BREAK | 5.6 | 9.6 | 1 strikes — Cut forward. Removes energy shots near him. 2D also clears his own burning (not ported). | approximated |

### BYAKUYA (byakuya) | Bleach | status: approximated
Stats: hp 102, speed 1.04, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: air. Form names: SENBONZAKURA > SENBONZAKURA KAGEYOSHI > SENKEI > SHUKEI HAKUTEIKEN.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | SHUNPO | 3.5 (2 charges) | 0 | blink behind foe — 2 charges, 3.5 s refill. Min range 18 px not ported. Snaps behind the nearest foe (2D assist 37 px). | approximated |
| F | SCATTER, SENBONZAKURA | 3.1 | 9 | leaf shot pierce — Petal stream, pierces 2 (3 foes). No aim up and down. | ported |
| R (form 1) | PETAL WAVE | 16.7 | 17.4 | leaf shot explodes (needs form 1) — Petal blades burst on the first foe. | ported |
| R (form 2) | SENBONZAKURA KAGEYOSHI | 16.7 | 22.2 | leaf shot explodes (needs form 1) — Petal blades burst on the first foe. | ported |
| R (form 3) | SENKEI | 16.7 | 27 | leaf shot explodes (needs form 1) — Petal blades burst on the first foe. | ported |
| R (form 4) | SHUKEI HAKUTEIKEN | 16.7 | 31.8 | leaf shot explodes (needs form 1) — Petal blades burst on the first foe. | ported |
| V (chord) | SAKURASHIGURE | 6.2 | 12.6 | foe blast r3.9 x3 — Three petal waves over the marked area (5 / 5 / 9 in 2D, here 7 each: total 21 vs 19). The last wave does not slam down. The mark is not locked at cast. | approximated |

Kit note: Element air is a stand-in for the Shift move.

### GOKU (goku) | Dragon Ball | status: approximated
Stats: hp 95, speed 1, damage x1.35, reach x1, knockback x1, poise 0, attack speed 1.2, always flies. Shift element: air. Form names: SUPER SAIYAN > SUPER SAIYAN 2 > SUPER SAIYAN BLUE > ULTRA INSTINCT.
Note: Always flies. Air launch (knee + blink + smash) not in the library. Ultra Instinct counter window (blink charge back, damage x1.3) not in the library: only the dodge chance.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | INSTANT TRANSMISSION | 3.6 (3 charges) | 0 | blink behind foe — Teleport in the aim direction. With a foe on the line he lands behind the foe. 2D: 8 directions, min range 24 px, jump refresh. 2D charge gap 0.22 s. | approximated |
| F | KAMEHAMEHA | 3.8 | 18 | beam 28 m (chargeable) — Charge 0.16 to 0.8 s. Full charge throws the foe at 640 px/s in 2D (knockbackMax is a near value). | ported |
| R (form 1) | SPIRIT BOMB | 16.7 | 19.2 | orb shot explodes (needs form 1) — Gather overhead then throw. The 2D bomb bursts on the first foe touched and the blast is the whole hit. The gather phase (the bomb grows over his head) is only the windup here. | approximated |
| R (form 2) | SUPER SPIRIT BOMB | 16.7 | 32.6 | orb shot explodes (needs form 1) — Gather overhead then throw. The 2D bomb bursts on the first foe touched and the blast is the whole hit. The gather phase (the bomb grows over his head) is only the windup here. | approximated |
| R (form 3) | UNIVERSAL SPIRIT BOMB | 16.7 | 43 | orb shot explodes (needs form 1) — Gather overhead then throw. The 2D bomb bursts on the first foe touched and the blast is the whole hit. The gather phase (the bomb grows over his head) is only the windup here. | approximated |
| R (form 4) | SILVER SPIRIT BOMB | 16.7 | 53.4 | orb shot explodes (needs form 1) — Gather overhead then throw. The 2D bomb bursts on the first foe touched and the blast is the whole hit. The gather phase (the bomb grows over his head) is only the windup here. | approximated |
| V (chord) | VANISH STRIKE | 6 | 17.4 | blink behind foe + 2 strikes — Teleport behind the target at 360 px, an arrival strike (7) then the contact hit (22). | approximated |

### ICHIGO (ichigo) | Bleach | status: approximated
Stats: hp 106, speed 1.02, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: air. Form names: TENSA ZANGETSU > HOLLOW MASK > FULL HOLLOW > HORN OF SALVATION.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | SHUNPO | 3.4 (3 charges) | 0 | blink behind foe — 3 charges, 3.4 s refill. Min range 22 px and the 1.1 s chain rule are not ported. Snaps behind the nearest foe (2D assist 38 px). | approximated |
| F | GETSUGA TENSHO | 2.8 | 13.2 | crescent shot — Aimed crescent wave, no pierce. Turns black in high forms in 2D (not done). | ported |
| R (form 1) | BLACK GETSUGA | 16.7 | 16.8 | crescent shot explodes (needs form 1) — Aimed spirit blast that bursts on the first foe. | ported |
| R (form 2) | HOLLOW GETSUGA | 16.7 | 21.6 | crescent shot explodes (needs form 1) — Aimed spirit blast that bursts on the first foe. | ported |
| R (form 3) | HOLLOW CERO | 16.7 | 26.4 | orb shot explodes (needs form 1) — Aimed spirit blast that bursts on the first foe. | ported |
| R (form 4) | GETSUGA JUJISHO | 16.7 | 31.2 | crescent shot explodes (needs form 1) — Final form is a golden cross in 2D: shown as one big golden wave. | approximated |
| V (chord) | SYZYGY | 5.3 | 12.6 | 2 strikes — Low cut, then a second cut that launches the foe. 2D knockdown is approximated with a lift. | approximated |

Kit note: TODO, not implemented (no key, no library pattern): ZANGETSU RUSH (2D chord PUNCH + KICK, cd 2.5, dash 455 px/s, tap .23 s / hold .56 s, 15 dmg, knock 300, stun .36; a dash pattern exists but the slot is free) and AIR LAUNCH (combo follow-up: launch 6, Shunpo to foe, 3 hits 7/7/13, crash down, air-guard parry). Element air is a stand-in.

### JIREN (jiren) | Dragon Ball Super | status: approximated
Stats: hp 110, speed 1.05, damage x2.2, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: earth. Form names: MEDITATION > POWER RELEASE > FULL POWER > FULL POWER BURST.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | JIREN'S EYE FORCE | 2.6 | 10.8 | self blast r3 — Stands still, one shockwave pushes close rivals once. 2D brake and no turn not ported. | approximated |
| F | POWER IMPACT | 4.2 | 42 | beam 27 m (chargeable) — Hold to charge 0.2 to 0.9 s. Red sphere as a hitscan beam, damage 40 to 70. | ported |
| R (form 1) | FULL POWER ENERGY WAVE | 16.7 | 25.8 | beam 30 m (needs form 1) — Huge red wave, one palm forward. 2D grow 0.24 s plus hold 0.42 s. Glass and wood breaking not ported. | approximated |
| R (form 2) | FULL POWER ENERGY WAVE II | 16.7 | 29.4 | beam 30 m (needs form 1) — Huge red wave, one palm forward. 2D grow 0.24 s plus hold 0.42 s. Glass and wood breaking not ported. | approximated |
| R (form 3) | FULL POWER ENERGY WAVE III | 16.7 | 33 | beam 30 m (needs form 1) — Huge red wave, one palm forward. 2D grow 0.24 s plus hold 0.42 s. Glass and wood breaking not ported. | approximated |
| R (form 4) | FULL POWER ENERGY WAVE: LIMIT BREAK | 16.7 | 36.6 | beam 30 m (needs form 1) — Huge red wave, one palm forward. 2D grow 0.24 s plus hold 0.42 s. Glass and wood breaking not ported. | approximated |
| V (chord) | PRIDE STRIKE | 5.2 | 7.8 | 1 strikes — One heavy straight punch. | ported |

### TRAFALGAR LAW (law) | One Piece | status: approximated
Stats: hp 98, speed 1, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: air. Form names: SURGEON'S FOCUS > EXPANDED ROOM > K-ROOM > OPE OPE AWAKENING.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | SHAMBLES | 5.1 (2 charges) | 0 | blink behind foe — 2D: swap place inside the ROOM, 2 charges, 5.1 s refill, no attack. Min range 26 px not ported. Snaps behind the nearest foe (2D assist 22 px). | approximated |
| F | ROOM: AMPUTATE | 4.8 | 15.6 | beam 20.5 m (chargeable) — Hold to widen, release to slice. Charge .27 to .87 s. Does not break wood and glass tiles; no multi-team damage share. | approximated |
| R (form 1) | COUNTER SHOCK | 16.7 | 14.4 | beam 25 m (needs form 1) — Kikoku thrust shockwave through all foes in the path. No crowd damage share. | ported |
| R (form 2) | GAMMA KNIFE | 16.7 | 18 | beam 25 m (needs form 1) — Kikoku thrust shockwave through all foes in the path. No crowd damage share. | ported |
| R (form 3) | SHOCK WILLE | 16.7 | 21.6 | beam 25 m (needs form 1) — Kikoku thrust shockwave through all foes in the path. No crowd damage share. | ported |
| R (form 4) | PUNCTURE WILLE | 16.7 | 25.2 | beam 25 m (needs form 1) — Kikoku thrust shockwave through all foes in the path. No crowd damage share. | ported |
| V (chord) | TAKT | 6.8 | 12 | 2 strikes (marked) — Marks the nearest foe, lifts it, then slams it down. Slam only hits a foe that stays in the radius. | approximated |

Kit note: Element air is a stand-in for the Shift move (Law has no element in 2D). The ROOM dome is not built; moves fire without it.

### LUFFY (luffy) | One Piece | status: approximated
Stats: hp 140, speed 1.05, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: earth. Form names: GEAR SECOND > GEAR THIRD > GEAR FOURTH > GEAR FIFTH.
Note: Rubber guard reflect: forms[].reflect (base form 2D: first 0.3 s of the guard, keeps 50%). Stretch combo reach is a combo matter. Air launch (Jet Uppercut) not in the library.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | GUM-GUM PISTOL | 2 (3 charges) | 0 | stretch self — Arm grapple that pulls him to the target. 2D: tap 125 px, hold up to 560 px, ceiling swing, ladder climb. The library has only a plain stretch pull: no tap or hold range, no swing. 2D charge gap 0.25 s. | approximated |
| F | GUM-GUM GATLING | 2.8 | 26.9 | flurry — Fast punches that keep the foe close, a heavy last punch. 2D reach grows by 2 px per form reach (not scaled here). | ported |
| R (form 1) | JET PISTOL | 16.7 | 16.8 | giantfist shot explodes pierce (needs form 1) — Giant fist hits all it sweeps; a shockwave blast at the end. The wave damage (38 + 12 per form) is not split from the fist damage and a rubber guard bounce is not in the library. The explode radius is a guess (the 2D data gives only the wave damage). | approximated |
| R (form 2) | ELEPHANT GUN | 16.7 | 22.8 | giantfist shot explodes pierce (needs form 1) — Giant fist hits all it sweeps; a shockwave blast at the end. The wave damage (38 + 12 per form) is not split from the fist damage and a rubber guard bounce is not in the library. The explode radius is a guess (the 2D data gives only the wave damage). | approximated |
| R (form 3) | KING KONG GUN | 16.7 | 28.8 | giantfist shot explodes pierce (needs form 1) — Giant fist hits all it sweeps; a shockwave blast at the end. The wave damage (38 + 12 per form) is not split from the fist damage and a rubber guard bounce is not in the library. The explode radius is a guess (the 2D data gives only the wave damage). | approximated |
| R (form 4) | BAJRANG GUN | 16.7 | 34.8 | giantfist shot explodes pierce (needs form 1) — Giant fist hits all it sweeps; a shockwave blast at the end. The wave damage (38 + 12 per form) is not split from the fist damage and a rubber guard bounce is not in the library. The explode radius is a guess (the 2D data gives only the wave damage). | approximated |
| V (chord) | JET BAZOOKA | 6 | 18 | dash strike — Rubber sling flight into the target. 2D: under 42 px he grabs and kicks for 40 damage and throws; chain of 3. Only the dash hit is here. | approximated |

### NARUTO (naruto) | Naruto | status: approximated
Stats: hp 100, speed 1.03, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: air. Form names: THREE-TAIL CLOAK > FOUR-TAIL CLOAK > SIX-TAIL FORM > KURAMA MODE.
Note: Wall walk is a movement matter, not in this data. Air launch with a clone is not in the library.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | RASENGAN | 3.2 | 7.8 | dash strike — Dash with a chakra orb. Hold up to 1.6 s. Stun 0.35. The orb clash rule of 2D is not in the library. | approximated |
| F | SHADOW CLONES | 6 | 0 | summon 2 — Clones with 15% of his hp that only know Rasengan. 2D count: base 2, form 1 3, form 2 4, form 3 5. Form 4: 2 clones with his full hp, damage 0.5 (the library has no per-form override: cpf gives 6 in form 4). The 2D clone damage falls with form (0.333, 0.25, 0.2). Recall and cooldown start after all clones die: not in the library. | approximated |
| R (form 1) | RASENSHURIKEN | 16.7 | 16.2 | shuriken shot explodes (needs form 1) — Chakra shuriken that bursts. | ported |
| R (form 2) | TAILED BEAST BOMB | 16.7 | 24 | orb shot explodes (needs form 1) — Tailed beast bomb that bursts. | ported |
| R (form 3) | TAILED BEAST BOMB | 16.7 | 31.8 | orb shot explodes (needs form 1) — Tailed beast bomb that bursts. | ported |
| R (form 4) | KURAMA BIJUDAMA | 16.7 | 39.6 | orb shot explodes (needs form 1) — Kurama Bijudama. Flies the whole map (range 4000). The Kurama giant (form.giant) fires it from its mouth. The lock-on of 90 degrees is not in the library. | approximated |
| V (chord) | CLONE SLINGSHOT | 6 | 13.2 | dash strike — A clone swings him at the target. 2D: chain of 3 slings, clone must be near, Up held = power orb. Only the contact fast dash is here. | approximated |

### RUKIA (rukia) | Bleach | status: approximated
Stats: hp 96, speed 1.05, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: water. Form names: SODE NO SHIRAYUKI > WHITE HAZE > ABSOLUTE ZERO > HAKKA NO TOGAME.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | SHIRAFUNE | 3.3 (2 charges) | 6 | dash strike — Short ice lunge. Tap .16 s, hold .31 s. Long stun .54 s. 2 charges, 3.25 s refill. | ported |
| F | TSUGI NO MAI, HAKUREN | 3.4 | 14.4 | beam 20.5 m (chargeable) — Narrow frost stream, hold for a wide wave. No aim up and down; no multi-team share. | approximated |
| R (form 1) | SOME NO MAI, TSUKISHIRO | 16.7 | 18 | self blast r4.5 (needs form 1) — Ice erupts at once around Rukia. Fires after .1 s (2D: same tick) and she is guarded. | ported |
| R (form 2) | WHITE HAZE | 16.7 | 22.8 | self blast r5.4 (needs form 1) — Ice erupts at once around Rukia. Fires after .1 s (2D: same tick) and she is guarded. | ported |
| R (form 3) | ABSOLUTE ZERO | 16.7 | 27.6 | self blast r6.3 (needs form 1) — Ice erupts at once around Rukia. Fires after .1 s (2D: same tick) and she is guarded. | ported |
| R (form 4) | HAKKA NO TOGAME | 16.7 | 32.4 | self blast r7.2 (needs form 1) — Ice erupts at once around Rukia. Fires after .1 s (2D: same tick) and she is guarded. | ported |
| V (chord) | WHITE RIBBON SNARE | 6.1 | 12 | 2 strikes (marked) — Bind, then an ice column. The 85% slow of the bind is not ported; the column lifts the foe. | approximated |

### SANJI (sanji) | One Piece | status: approximated
Stats: hp 96, speed 1.08, damage x1.25, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: fire. Form names: DIABLE JAMBE > HELL MEMORIES > AWAKENED EXOSKELETON > IFRIT JAMBE.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | COLLIER STRIKE | 2.5 | 10.2 | dash strike — Kick dash. Tap 0.155 s, hold to 0.34 s. 8 directions come from the movement keys. | ported |
| F | CONCASSE BARRAGE | 3.7 | 12.8 | flurry — Close kick chain, last hit x2 and knocks down. 2D multi-target x0.78 damage not ported. | approximated |
| R (form 1) | FLAMBAGE SHOT | 16.7 | 19.8 | self blast r3.8 (needs form 1) — Instant heel sweep (2D: centered, no charge). Burn is added for flame forms; 2D has no burn. Guarded for 0.1 s. | approximated |
| R (form 2) | HELL MEMORIES | 16.7 | 24.6 | self blast r4.7 burn (needs form 1) — Instant heel sweep (2D: centered, no charge). Burn is added for flame forms; 2D has no burn. Guarded for 0.1 s. | approximated |
| R (form 3) | BOEUF BURST | 16.7 | 29.4 | self blast r5.6 burn (needs form 1) — Instant heel sweep (2D: centered, no charge). Burn is added for flame forms; 2D has no burn. Guarded for 0.1 s. | approximated |
| R (form 4) | IFRIT JAMBE: BOEUF BURST | 16.7 | 34.2 | self blast r6.5 burn (needs form 1) — Instant heel sweep (2D: centered, no charge). Burn is added for flame forms; 2D has no burn. Guarded for 0.1 s. | approximated |
| V (chord) | PARTY TABLE KICK COURSE | 5.7 | 11.4 | 3 strikes — Three kicks while moving forward. Final kick throws the foe up. | approximated |

Kit note: Flight has no stamina meter here (2D has one).

### SASUKE (sasuke) | Naruto | status: approximated
Stats: hp 108, speed 1.04, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: air. Form names: SHARINGAN > CURSE MARK > MANGEKYO SHARINGAN > RINNEGAN / PERFECT SUSANOO.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | CHIDORI | 2.8 (3 charges) | 10.8 | dash strike + shock arcs — Lightning dash. Hold to keep going. Stuns. Arcs to 2 more foes. | approximated |
| F | FIRE STYLE: FIREBALL | 3 | 14.4 | orb shot explodes burn — Fireball that bursts and ignites. | approximated |
| F (form 3+) | AMATERASU | 4.2 | 4.8 | foe blast r1.4 burn — Black flames on the nearest foe. Burns for 3 s. | approximated |
| R (form 1) | CHIDORI SHARP SPEAR | 16.7 | 22.2 | spear shot explodes (needs form 1) — Lightning spear that bursts. | ported |
| R (form 2) | ONYX CHIDORI SPEAR | 16.7 | 30 | spear shot explodes (needs form 1) — Lightning spear that bursts. | ported |
| R (form 3) | SUSANOO ARROW | 16.7 | 37.8 | arrow shot explodes (needs form 1) — Giant Susanoo shoots an arrow across the map. | approximated |
| R (form 4) | INDRA'S ARROW | 16.7 | 45.6 | arrow shot explodes (needs form 1) — Giant Susanoo shoots an arrow across the map. | approximated |
| V (chord) | KIRIN | 6 | 13.2 | foe blast r1.8 — Lightning from above on the marked spot. Stuns 1.5 s. | ported |

### VEGETA (vegeta) | Dragon Ball | status: approximated
Stats: hp 99, speed 1.02, damage x1.5, reach x1, knockback x1, poise 0, attack speed 1.2, always flies. Shift element: air. Form names: SUPER SAIYAN > SUPER SAIYAN 2 > SUPER SAIYAN BLUE > BLUE EVOLUTION.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | SUPER DASH | 2.4 | 8.4 | dash strike — Shoulder dash. Tap 0.19 s, hold to 0.44 s. Stun 0.32 s. 2D orb clash and armour not ported. | approximated |
| F | BIG BANG ATTACK | 3.9 | 8.4 | orb shot explodes — Fast ki sphere that bursts. Blast radius 40 px is a guess (2D says 45% blast). Does not burn. | approximated |
| R (form 1) | GALICK GUN | 16.7 | 23.4 | beam 29.5 m (needs form 1) — Heavy beam on the aim line. 2D grow 0.24 s plus hold 0.40 s. Glass and wood breaking not ported. | approximated |
| R (form 2) | FINAL FLASH | 16.7 | 27 | beam 29.5 m (needs form 1) — Heavy beam on the aim line. 2D grow 0.24 s plus hold 0.40 s. Glass and wood breaking not ported. | approximated |
| R (form 3) | GOD FINAL FLASH | 16.7 | 30.6 | beam 29.5 m (needs form 1) — Heavy beam on the aim line. 2D grow 0.24 s plus hold 0.40 s. Glass and wood breaking not ported. | approximated |
| R (form 4) | FINAL FLASH EVOLUTION | 16.7 | 34.2 | beam 29.5 m (needs form 1) — Heavy beam on the aim line. 2D grow 0.24 s plus hold 0.40 s. Glass and wood breaking not ported. | approximated |
| V (chord) | ROYAL KNUCKLE | 5.8 | 13.2 | 2 strikes — Close strike, then a ki burst at the impact. 2D skips the burst if the strike missed: here it fires anyway. | approximated |

Kit note: Hair colour does not change with the form: the look data has one hair colour. Aura tints only.

### YAMI SUKEHIRO (yami) | Black Clover | status: approximated
Stats: hp 110, speed 0.98, damage x1.1, reach x1, knockback x1, poise 6, attack speed 1.2. Shift element: earth. Form names: DARK CLOAK > MANA ZONE > BLACK MOON > SURPASS YOUR LIMITS.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | DARK CLOAKED IAI SLASH | 3.4 | 10.8 | dash strike — Katana draw dash. Hold to go further. | ported |
| F | DARK CLOAKED DEATH THRUST | 3.9 | 15 | beam 12.2 m (chargeable) — Hold to compress, release to thrust. Short range. | approximated |
| R (form 1) | DIMENSION SLASH | 16.7 | 19.8 | crescent shot explodes (needs form 1) — Long dark crescent. Bursts on impact. | ported |
| R (form 2) | DIMENSION SLASH | 16.7 | 24.6 | crescent shot explodes (needs form 1) — Long dark crescent. Bursts on impact. | ported |
| R (form 3) | DIMENSION SLASH: EQUINOX | 16.7 | 29.4 | crescent shot explodes (needs form 1) — Long dark crescent. Bursts on impact. | ported |
| R (form 4) | EQUINOX | 16.7 | 34.2 | crescent shot explodes (needs form 1) — Long dark crescent. Bursts on impact. | ported |
| V (chord) | BLACK MOON | 6.2 | 12.6 | 1 strikes — Dark field deletes shots, then a slash. 2D deletes all shot kinds for 0.27 s; absorb here follows the library rule. | approximated |

### YUNO (yuno) | Black Clover | status: approximated
Stats: hp 96, speed 1.06, damage x1.1, reach x1, knockback x1, poise 0, attack speed 1.2, always flies. Shift element: air. Form names: SPIRIT DIVE > SPIRIT OF ZEPHYR > SPIRIT OF BOREAS > STAR MAGIC.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | GALE STEP | 3.2 (2 charges) | 4.8 | dash strike — Air dash. 2 charges. | ported |
| F | TORNADO FANG | 3 | 7.8 | crescent shot pierce — Wind vortex. Passes through 4 targets. | ported |
| R (form 1) | SPIRIT STORM | 16.7 | 16.2 | beam 27 m (needs form 1) — Long wind lance. | ported |
| R (form 2) | SPIRIT STORM | 16.7 | 19.8 | beam 27 m (needs form 1) — Long wind lance. | ported |
| R (form 3) | BOREAS: SPIRIT STORM | 16.7 | 23.4 | beam 27 m (needs form 1) — Long wind lance. | ported |
| R (form 4) | STAR MAGIC: SPIRIT STORM | 16.7 | 27 | beam 27 m (needs form 1) — Long wind lance. | ported |
| V (chord) | GALE VORTEX | 6.7 | 11.4 | foe blast r4.2 x2 pull + foe blast r3.4 — Two pulls, then a launch on a marked spot. 2D locks the mark at cast; here it follows the nearest foe. | approximated |

### RORONOA ZORO (zoro) | One Piece | status: approximated
Stats: hp 104, speed 0.98, damage x1.5, reach x1, knockback x1, poise 0, attack speed 1.2. Shift element: air. Form names: ARMAMENT HAKI > ENMA UNLEASHED > KING OF HELL > NINE SWORD STYLE: ASURA.

| button | move | cd (s) | damage | effect | status |
|---|---|---|---|---|---|
| LMB / RMB | light string / charged heavy | - | shared | shared melee set (3D combat core) | ported |
| E | ONI GIRI | 2.7 | 13.8 | dash strike — Dash cut through the foe. Tap 0.17 s, hold to 0.32 s. | ported |
| F | 108 POUND PHOENIX | 3.9 | 10.2 | crescent shot pierce — Crescent slash, pierces 2 extra foes. Size 4 + 0.6 per level in 2D: hit radius is a guess. | approximated |
| R (form 1) | DRAGON TWISTER | 16.7 | 22.8 | self blast r5.1 (needs form 1) — Instant cut around Zoro (2D: centered, no charge). Guarded for 0.1 s. | ported |
| R (form 2) | BLACK ROPE DRAGON TWISTER | 16.7 | 27.6 | self blast r6.3 (needs form 1) — Instant cut around Zoro (2D: centered, no charge). Guarded for 0.1 s. | ported |
| R (form 3) | KING OF HELL: DRAGON DAMNATION | 16.7 | 32.4 | self blast r7.5 (needs form 1) — Instant cut around Zoro (2D: centered, no charge). Guarded for 0.1 s. | ported |
| R (form 4) | ASURA: DEAD MAN'S GAME | 16.7 | 37.2 | self blast r8.7 (needs form 1) — Instant cut around Zoro (2D: centered, no charge). Guarded for 0.1 s. | ported |
| V (chord) | LION'S SONG | 5.7 | 12.6 | dash strike — Sheathe, then a fast draw dash. 2D hits every foe on the line: the dash stops at the first foe here. | approximated |

## Table 2: mechanics

| # | Mechanic | 2D behaviour (short) | 3D status | 3D note |
|---|---|---|---|---|
| M1 | HP | `MAX_HP` 200. Hero `stats.hp` values listed: naruto 100, sasuke 108, luffy 140, goku 95 (scaling vs MAX_HP not checked). Trainer (Ash) 24 HP | ported | maxHp per hero, 2D hp stat used as 3D hp |
| M2 | Damage formula | `base x (1 + (falloff-1) x distFrac) x mult`. Mods: glassJaw x3 (not drain), underdog (M45), vampires. Blocked hits: see M9. | approximated | damage x0.6 (D-P5-2); blast falloff 0.5 at rim; no glass-jaw/underdog |
| M3 | Hit pipeline | `applyHit`: skip if gone/untouchable; super-guard blocks all (unless `breakSuperGuard`); corpses get shoved (kb x0.7, spin); `invuln` blocks | approximated | 3D deal(): guard, dodge, form layers, hit stop; no super-guard exceptions |
| M4 | Knockback and launch | `v.vx += kbX x knockMul`, `v.vy += kbY x knockMul`. Knockdown only if `hit.knockdown` and `knockMul >= 0.6` (or explosion). Juggernaut knock | ported | knockback, launch, up-force in 3D |
| M5 | Stun / flinch | `flinch` state for `hit.stun` s (a later shorter stun never shortens it). Knockdown min 0.45 s (`KNOCKDOWN_TIME`), stands when speed < 30, t | ported | stagger + stun fields on moves |
| M6 | Melee combo | Fists: punch 4, punch 4, punch 5, kick 9 (knockdown). Attack pressed after 50% of windup queues next hit. Combo timer 0.3 s. Weapons have 1- | approximated | 3-hit light string and heavy bolt (3D combat core); no weapon combos |
| M7 | Kick | Own button. dmg 9, kb 270/-150, stun 0.3, knockdown, windup 0.08, active 0.09, recover 0.24, range 13, cooldown 0.55. Can cancel a swing aft | approximated | kick clip in the light string; no separate kick key |
| M8 | Air kick | Kick while airborne: dmg 11, kb 290/-120, active 0.42, windup 0.05. Forward speed min 170. | todo | no air kick |
| M9 | Guard / block | Hold BLOCK. Frontal melee/kick/bullet/explosion only. Chip 15% (30% heavy: hero moves, supers, explosions). Pushback 25% horizontal. Blockst | ported | X guard, meter, break |
| M10 | Perfect block (parry) | First 0.12 s of a guard press; only 50% of those parry. Parry costs nothing and staggers a melee attacker within 40 px for 0.45 s. | todo | no perfect block |
| M11 | Roll | Down while running. 200 px/s for 0.4 s (slows 35%), i-frames 0.3 s, body 12 high. Jump out of roll after 0.15 s. Rolling puts out fire (burn | approximated | 3D roll from flow movement (own numbers) |
| M12 | Dodge (hero) | Ultra Instinct auto dodge: 62% chance per incoming hit, cooldown 0.45, sidestep 30 px, 0.32 s untouchable, then 1.1 s counter window (melee  | ported | Ultra Instinct dodge chance (Jiren/Goku forms) |
| M13 | Dive | Down in air while moving. vx 230 (or faster), vy -130, max 1.2 s, lands into a roll. Body 12 high. | todo | no dive |
| M14 | Wall slide | Press into wall while falling: max fall speed 150. | approximated | 3D wall run / slide from flow movement |
| M15 | Wall jump | vx 190 away, vy 320 up, 0.16 s air-control lock. Not twice off the same wall side before landing. Refills the air jump. | approximated | 3D wall kick |
| M16 | Double jump | 1 extra air jump, vy 300; keeps horizontal speed. Refresh on land and on wall jump. | ported | double jump |
| M17 | Jump / run / physics | Run 118, crawl 45, jump 335 (cut x0.45 on early release), coyote 0.09 s, jump buffer 0.11 s, gravity 1000, max fall 540, climb 82. Ground ac | approximated | 3D flow movement replaces 2D physics |
| M18 | Sprint | Double-tap a direction within 0.25 s. x1.45 speed, 0.18 s ramp, 0.35 s cooldown after. Ends when direction released. Flying: double-tap Up/D | ported | sprint |
| M19 | Drop-through | Double-tap Down: first tap released within 0.25 s, second within 0.3 s. One-way platforms. | todo | no one-way platforms to drop through |
| M20 | Ladder climb | Up/Down at a ladder tile. | todo | no ladders |
| M21 | Ledge grab | Walk into a ledge while falling (hand reaches 2 px past body, +-4..9 px of head height). Needs free space above. Climb 0.18 s. | todo | no ledge grab |
| M22 | Crouch / crawl | Body 14 high, crawl 45 px/s. Crawl spaces on the test map. | ported | crouch (C) |
| M23 | Grab and throw | Interact near enemy (range 14 px + half width, same height +-10, in front). Not on rolling, diving, invuln, super-guard fighters. Hold max 1 | todo | no grab and throw (Seismic Toss, Ichigo/Law grabs need it) |
| M24 | Splat / fall damage | Thrown body hits wall faster than 210: `(v-210) x 0.07 + 3`. Lands faster than 470: `(v-470) x 0.08 + 4`. | todo | no splat damage |
| M25 | Crash-through platforms | Flinched/knocked fighter lands on a one-way platform with vy >= 400: breaks 3 tiles (half-width 1), keeps 55% speed, takes 6 dmg, `crash` ev | todo | no crash-through platforms |
| M26 | Power orb | Hero pickup (rare). Spawn: first at 9-15 s, then every 13-19 s, max 2 on ground, at map `P` spots (else weapon spawns). Each orb = +1 form l | ported | power orbs, spawn spots, per-hero layers |
| M27 | Forms | Each hero has 4 forms (Ash 3 evolutions). Per form: speedMul, damageMul, knockMul, reach. No timer. Start form option per slot (D80). | ported | form ladder 0..4 with per-hero stat and name lists |
| M28 | Form health | Layer = 30 x HEALTH_MULT = 60 HP x hero `formHpMul`. Damage drains layers first; form ends when all are gone. Fall, water, drain skip the la | ported | form health layers drain before HP |
| M29 | Power-up chord | BLOCK + PUNCH within 0.12 s. Ready 6 s after round start or last orb. 0.8 s windup (cannot be hit), jump to HIGHEST banked level, burst radi | todo | no power-up chord; forms come from orbs (training panel can lock a form) |
| M30 | Super / ultimate | ABILITY + KICK within 0.1 s; needs a transformed hero. ONE recharge for all heroes: `ULT_COOLDOWN` 16.65 s. ONE wind-up: `ULT_WINDUP` 1.55 s | approximated | supers per form: guarded windup, cd 16.65 s; the per-form variants share one pattern list per hero |
| M31 | Hero ability 1 / 2 | Ability 1 = ABILITY key. Ability 2 = KICK key (heroes only). Per hero (see roster parts): Goku blink / Kamehameha, Naruto Rasengan / clones, | ported | E and F with charges, cooldowns, windups |
| M32 | Roster special | Each non-legacy hero and the scrapper has one extra special with its own timing (scrapper SHOULDER CHECK reach 32, cooldown 4.4; vegeta, jir | approximated | V key chord special; heroes with no pattern are todo in their notes |
| M33 | Air launch combo | Two combo punches in a row on the same enemy, then launch button. Cooldown 4 s. Lift vy -400, drift 230, dmg 6, stun 1.6. Follow: slingshot  | todo | no air launch combo |
| M34 | Ranged clash | Hero ranged attack caliber = tier x 10 + form (super = 2, ability = 1; plain bullets = 0, never clash). Higher caliber flies on; a beam is c | ported | shots clash by caliber, reflect, homing |
| M35 | Ultimate clash | Two tier-2 shots always clash: radius 320, dmg 260, knock 1150, hits even super-guarded. Reach 34 px, also if they spawn crossed (<= 340 px) | todo | no ultimate clash (beam vs beam) |
| M36 | Orb clash | Rasengan / Chidori orbs meet: both thrown back 560 px/s, lift -240, stun 0.5. Clone vs real: only the clone flies (460 / -180). | todo | no orb clash (Rasengan) |
| M37 | Giant avatars | Susanoo (Sasuke form 3 and 4: arrow ultimate; form 4 = Perfect Susanoo, "Indra's Arrow") and Kurama (Naruto form 4 Bijudama, Kurama mode). I | approximated | giant = scale + aura only; Kurama and Susanoo are NOT real avatars |
| M38 | Flight | Goku: hold Up in every form. Others: final forms only (`flies`). Jump after the double jump to take off. Speed 120, accel 1000, liftoff 70,  | ported | flight mode (Goku, Vegeta, forms, buff) |
| M39 | Stamina | Metered flight only (Luffy Gear Fourth): max 100, drain 18/s (40/s rush), min start 30, regen 45/s on ground. No general stamina in the game | todo | no stamina (Gear) |
| M40 | Reflect | Guard in Luffy forms throws shots back. Damage kept 0.1 default, form values 0.5 / 0.4 / 0.25. Base Luffy: 0.3 s timed window, keeps 0.5. Re | ported | reflect guard (Luffy, Gale ward) |
| M41 | Shadow clones / partners | Naruto clones are real fighters in reserved slots after the players (`master` id). They never guard, never hurt master, damage scaled, credi | approximated | summons are real fighters with HP and expiry; no sling chain, no partners |
| M42 | Team combo ultimate | Naruto with ULT ready presses ULT + BLOCK: allies with ULT ready fly in (<= 1.8 s), stack (max 4), charge 0.5-1.55 s, one merged tier-2 voll | todo | no team ultimate |
| M43 | Wall walk | Naruto and Sasuke only: toward wall + Up. | todo | no wall walk (Sasuke, Naruto) |
| M44 | Teams | Team 0 = solo (key 100 + id). Teams 1+ share a key. Friendly fire off by default (lobby option). Juggernaut and Gun Game force solo. Co-op:  | ported | teams, no friendly fire |
| M45 | Underdog rule | Smaller team deals x(1 + 0.45 x extra), takes damage / (1 + 0.7 x extra). `extra` = biggest rival team size minus own. Melee, kick, bullet,  | todo | no underdog rule |
| M46 | Round (Brawl) | 3 s frozen countdown (3, 2, 1; FIGHT flash 0.6 s). Round ends 0.9 s after only one team lives. Banner 2.6 s. Match end screen 9 s then auto  | todo | no Brawl rounds |
| M47 | Brawl scoring | Placement points: last place 0, each place above +1. Teams count once. Same-tick deaths share the lower place. Lobby default `roundsToWin` 5 | todo | no Brawl scoring |
| M48 | Sudden death (Brawl) | Default 75 s into a round (0 = never). Level 1: everyone revealed to bots. Level 2 (+15 s): 2 HP/s drain on all, ignores invuln. | todo | no sudden death |
| M49 | Mode: Brawl | Rounds, last team standing, ghosts, instant replay of the final kill. Map "random" rotates a seeded shuffle, each map once. | todo | no Brawl mode |
| M50 | Mode: Deathmatch | Timed (default 180 s). Respawn 2.5 s. +1 per kill, -1 per suicide. Bounty kill +1 extra. Time up: leader wins; tie = overtime, next lead win | approximated | ffa mode with KO count approximates Deathmatch |
| M51 | Mode: King of the Hill | Hill 80 x 48 px rect at the spawn/weapon point nearest map centre. Team alone inside scores 1 point per second (whole seconds). Contested =  | todo | no King of the Hill |
| M52 | Mode: Juggernaut | Random start (seeded). Juggernaut: 400 HP, knockMul 0.35, minigun 400 ammo. +1 for juggernaut kill; killing him makes you juggernaut, +1. Ta | todo | no Juggernaut |
| M53 | Mode: Gun Game | Ladder of 12: pistol, uzi, revolver, shotgun, smg, rifle, flaregun, sniper, minigun, bazooka, grenade, knife. Kill = next level. Melee kill  | todo | no Gun Game |
| M54 | Mode: Co-op Survival | Humans vs bot waves. Lives 3 + 1 per human, shared. Respawn 4 s. Revive: hold Interact within 18 px for 1.5 s, returns at 50 HP and refunds  | todo | no Co-op Survival |
| M55 | Respawn | Fresh fighter at the spawn farthest from living enemies (+ random 0-40). Protection `RESPAWN_PROTECTION` 1.5 s. Round-start spawn protection | ported | 3 s respawn, 1.5 s invuln |
| M56 | Fall death | Kill plane = map height + `killMargin` (24-48 px; default 48). Also x < -160 or beyond width + 160. Default: fall death on. Off (`fallDeath` | ported | ring-out / fall kill |
| M57 | Water kill | Water tile = instant kill (`water` cause), puts out fire. Bypasses form layers. | ported | pond kills (Test Arena) |
| M58 | Kill credit | Direct attacker gets the kill. Env death within `LAST_HIT_CREDIT` 6 s of the last hit credits that attacker (`env` flag). No credit = suicid | ported | ring-out credit 4 s |
| M59 | Bounty | Single leader (Brawl: points x100 + kills; DM: kills - suicides; Juggernaut: the juggernaut) wears a crown. Ties = none. Kill him: `bounty`  | todo | no bounty |
| M60 | Multi-kill / slow-mo | 2+ kills by one fighter within 90 ticks (1.5 s): event + 0.9 s at 20% speed. Final kill: 1.5 s at 20%. Optional impact slow-mo (cfg): hit dm | todo | no multi-kill slow-mo |
| M61 | Chaos modifiers | CHAOS on: one card per round, seeded by cfg.seed + round, never the same twice in a row. Plus an always-on list. 10 cards (M62). | todo | no chaos modifiers |
| M62 | Modifier cards | LOW GRAVITY (gravity x0.5). BIG HEADS (render only). GLASS JAW (all damage x3 but drain). NO GUNS (gun weapons removed from spawns). EXPLOSI | todo | no cards |
| M63 | Ghosts (Brawl) | Dead rise as ghosts after 1.2 s (default on, lobby option). Fly 110 px/s anywhere. Poltergeist on Attack/Kick/Interact, cooldown 8 s (first  | todo | no ghosts |
| M64 | Corpses | Death: ragdoll tumble, body 10 high, all weapons drop (not in Gun Game), corpses can be shoved by hits. | todo | no corpses |
| M65 | Awards | End of match, max 5, one per fighter, priority order: MVP (kills x3 + roundsWon x2 + dmg/50), DEMOLITION EXPERT (explosive kills), PYROMANIA | todo | no awards |
| M66 | Stats | Per fighter: kills, deaths, suicides, damage, roundsWon, explosiveKills, fireKills, meleeKills, envKills, bounties. Chip and throw-in damage | approximated | scoreboard only |
| M67 | Burning | Ignite: touch fire patch +2.5 s, max 6 s, 7 dmg/s (applied in 0.25 s chunks, kind `fire`, ignores invuln). Roll or grounded knockdown: decay | ported | burn timer and damage |
| M68 | Fire patches | Spawn from molotov, flamer, blasts, burning tiles. Fall, then burn 3.5-6.5 s. Max 140 at once. Damage props, light wood below. Water kills t | ported | fire patches spread, cap 60 |
| M69 | Burning tiles | Wood and wood-platform tiles burn 3.2 s (x0.8-1.2), spread 0.55/s to each of 4 neighbours, then collapse (60% leave a fire patch). | approximated | wooden house walls burn and collapse (Test Arena) |
| M70 | Explosions | Radius, dmg, knock, breakRadius, fire patches, shake. Fighter damage share `0.2 + 0.8 x k` (k = 1 - dist/r, 6 px pad); wall cover x0.35. Kno | ported | barrel / TNT blasts with chain |
| M71 | Props | Dynamic bodies: standable (one-way top), pushable, carryable, shootable. crate 14x14 hp 40, drops weapon 45%, burn 6/s. barrel 12x16 hp 30,  | ported | barrel, TNT, crate props |
| M72 | Carry prop | Interact next to a prop lifts it (speed x0.8). Attack/Interact/Kick throws: 320 / -150. A thrown prop faster than 160 hits for 14 (kb 260/-1 | todo | no carry |
| M73 | Weapon spawns | 80% of map weapon spawn points stocked at start. New drop every 5-9 s (divided by rate), max 22 items, weighted by `spawnWeight`. Rate setti | todo | no weapon spawns |
| M74 | Inventory | 5 slots: MELEE, SIDEARM, HEAVY, THROWABLE, GADGET. Start with fists. Auto pickup on empty slot or ammo merge. Interact swaps (drops old, 0.6 | todo | no inventory |
| M75 | Guns | Hold Attack to aim; auto fires while held, semi on release, tap = hip shot. Aim sweep 2.7 rad/s max, limit 1.45 rad, memory 0.45 s. No reloa | todo | no guns |
| M76 | Weapon class: melee | knife (9/9/15, spawn weight 6), machete (13/13/20), bat (12, 17 knockdown), pipe (11/11/16), katana (16/16/24, reach 17-19), chair (22, 4 us | todo | no weapons |
| M77 | Weapon class: sidearm | pistol 15 dmg, 4.5/s, 14 ammo. revolver 32, 1.8/s, 6. uzi 7, 13/s, 40. flaregun 10, 1.2/s, 3 (ignites, burns wood). | todo | no weapons |
| M78 | Weapon class: heavy | shotgun 8 x 8 pellets, 1.25/s, 6. smg 9, 10/s, 45. rifle 13, 8/s, 36. sniper 75, 0.9/s, 5, laser, pierce 2. minigun 7, 18/s, 160, spin-up, m | todo | no weapons |
| M79 | Weapon class: throwable | grenade (3, cook fuse, blast r48 dmg 75). molotov (2, impact, 10 fire patches). C4 (2, sticks, Attack again detonates, r60 dmg 90). mine (2, | todo | no throwables |
| M80 | Weapon class: gadget | medkit +50 HP, cures fire, own key V. jetpack 3.5 s fuel, hold jump, vy toward -175. | todo | no gadgets |
| M81 | Powerups | speed 10 s x1.45. strength 12 s x1.7 melee dmg (knock x1.35). bullettime 5 s: world x0.4 speed, owner acts twice per tick. Applied on touch, | todo | no powerups |
| M82 | Tossed weapon | A thrown weapon item hits for 9 (kb 140/-70, stun 0.25) while speed >= 140. | todo | no tossed weapons |
| M83 | Status effects (all) | burning (M67), flinch/stun (M5), knockdown, blockstun, guard break, grabbed, super-guard, invuln, speed boost, strength boost, bullet time,  | approximated | burn, slow, stun, invuln only |
| M84 | Map gimmick engine | Movers (elevator, hook, girder, platform, cart; one-way top, carries riders), hazards (crusher, laser, tunnel, fissure: off, warn, on cycle) | approximated | hazards derived from the tick (crusher, laser, fissure, belt, mover, low-gravity) |
| M85 | Tile materials | concrete, metal (ricochet), brick, wood (bullet pass, flammable), glass (breaks), one-way wood/metal platform, ladder, dirt, water (kill), s | approximated | element rules: fire melts ice, earth shatters ice, water puts out fire, air feeds fire (docs/specs/element-rules.md) |
| M86 | Replay | Brawl round = intents per tick; final kill re-simulated deterministically. | todo | no replay |
| M87 | Bots | Bots press the same `Intent`. Difficulty easy / normal / hard / expert. Nav graph from simulated maneuvers. | approximated | wander bot uses E/F/V/R at random; no per-hero tactics |
| M88 | Netplay | Authoritative server, snapshots, client prediction. | todo | no netplay (Phase 9 in PLAN.md) |

## Table 3: map hazards

| # | Map | Hazard | 2D behaviour (short) | 3D status | 3D note |
|---|---|---|---|---|---|
| H1 | Test Arena (test) | Practice features | Ladders, one-way platforms, ledge block, crawl space, glass wall, thin wood wall, metal ricochet block, props  | approximated | Test Arena has ramps, tall walls, pit, platform, building; no ladders, ledge, glass |
| H2 | Neon Rooftops (rooftops) | Heli supply drops | Crate falls every 14-22 s at x tiles 8, 24, 39, 52, 68; loot from minigun, bazooka, sniper, rifle, flamer, bul | todo | needs weapons |
| H3 | Night Train (train) | Tunnel | Rect 2 x 0.44 tiles sweeps 100 tiles right over 1.6 s, every 14.6 s (off 13), warn 2 s, first at phase 3. Dmg  | todo | tunnel sweep not built |
| H4 | Factory (factory) | Conveyors | 31 left + 31 right belt tiles, push 45 px/s on bodies, items, props. | ported | conveyor belts on Test Arena |
| H5 | Factory | Crusher A | 6 x 6 tiles at (32,26). On 1.2, off 4, warn 1. Dmg 999 (instant kill). Props destroyed. | ported | crusher with warn / on / off cycle, instant kill |
| H6 | Factory | Crushers B and C | 2 x 4 tiles at (27,28) phase 2 and (40,28) phase 0.5. On 0.8, off 3.5, warn 0.8. Dmg 999. | ported | crusher with warn / on / off cycle, instant kill |
| H7 | Factory | Crane hook | Mover 3 x 6 at (10,6). Path 46 tiles right, 45 px/s, pause 1.5 s. One-way top, carries riders. | ported | elevator / slider movers carry riders |
| H8 | Construction Site (construction) | Swinging girder 1 | Mover 4 wide at (29,2), pendulum length 150 px, amp 0.55 rad, period 4.2 s. Rideable. | todo | only straight movers; no pendulum |
| H9 | Construction Site | Swinging girder 2 | (44,2), length 120, amp 0.6, period 3.6 s. | todo | only straight movers; no pendulum |
| H10 | Construction Site | Flammable scaffold | 12 wood tiles burn and collapse (M69). Kill margin 40 (bottomless foundation pit). | approximated | wooden house burns and collapses; no full wooden tile map |
| H11 | Casino (casino) | Chandeliers | 3 `l` props, hp 8, hang until shot or poltergeist-shaken, then fall: crush 70 dmg. Also 18 wood tiles, 10 glas | todo | no chandeliers |
| H12 | Casino | Elevator | Mover 2 x 6 at (19,32), stops at y-10 and y-24 tiles, 45 px/s, pause 1.5 s. | ported | elevator / slider movers carry riders |
| H13 | Harbor Docks (docks) | Deadly water | 108 water tiles: instant kill, put out fire. Kill margin 24. | ported | pond kills and puts out fire |
| H14 | Harbor Docks | Crane hook | Mover 4 x 8 at (16,12), path 38 tiles right, 40 px/s, pause 2 s. | ported | elevator / slider movers carry riders |
| H15 | Harbor Docks | Wood decks | 36 wood tiles (flammable, bullets pass). | approximated | wooden house burns and collapses; no full wooden tile map |
| H16 | Office Tower (office) | Elevator | Mover 4 x 6 at (33,38), stops at -9, -18, -27 tiles, 55 px/s, pause 1.2 s. | ported | elevator / slider movers carry riders |
| H17 | Office Tower | Shatterable windows | 80 glass tiles: break by shot, blast, or thrown body. Kill margin 40. | todo | no glass tiles |
| H18 | Office Tower | Server-room fire | 59 wood tiles burn and spread fire (M69). No timed hazard. | approximated | wooden house burns and collapses; no full wooden tile map |
| H19 | Secret Lab (lab) | Low-gravity switch | Zone 22 x 25 tiles at (25,7), gravity x0.4, on 8 s / off 8 s. | ported | low-gravity zone with 8 s cycle |
| H20 | Secret Lab | Floor lasers | 2 lasers 1 x 3 at (24,29) and (47,29, phase 2.5). On 2, off 3, warn 0.8. Dmg 25, kb x160. | ported | laser cycle with warn, damage, knockback |
| H21 | Secret Lab | Wall lasers | 2 lasers 1 x 8 at (15,14, phase 1) and (56,14, phase 3). On 1.5, off 4, warn 0.8. Dmg 20. | ported | laser cycle with warn, damage, knockback |
| H22 | Abandoned Mine (mine) | Runaway minecarts | 2 carts 2 x 12: (2,31.25) right, (71,31.25) left, path 28 tiles, 150 px/s, pause 2.5 / 3.5, first departure 5  | ported | minecart mover that hits for 18 |
| H23 | Abandoned Mine | TNT | 5 `t` props (blast r52 dmg 75, chain). | ported | TNT props chain |
| H24 | Abandoned Mine | Lake | 18 water tiles kill. | ported | pond kills and puts out fire |
| H25 | Leaf Forest (leaf) | Swinging canopy platform | Mover 3 wide at (38,1), length 80, amp 0.6, period 5 s. | todo | only straight movers; no pendulum |
| H26 | Leaf Forest | Wall-jump trees | Giant tree walls (wall jump, wall-walk heroes). 32 wood tiles flammable, 2 TNT, 2 `l` props, 1 orb spot. | approximated | wooden house burns and collapses; no full wooden tile map |
| H27 | Grand Line Ship (ship) | Waves | Every 6-11 s: loose props +-70 px/s, items x0.8, grounded standing fighters x0.35 nudge. Random direction. | todo | no waves |
| H28 | Grand Line Ship | Cannons x2 | At (7,14) facing right and (72,13) facing left. Interact at the breech fires. Cooldown 5 s. Ball speed 320, gr | todo | no cannon |
| H29 | Grand Line Ship | Swinging platforms x2 | (24,9) and (52,9), 3 wide, length 64, amp 0.5, period 4.5 s. | todo | only straight movers; no pendulum |
| H30 | Grand Line Ship | Sea | 330 water tiles kill. Kill margin 40. | ported | pond kills and puts out fire |
| H31 | Alien Planet (alien) | Low-gravity fields | Two zones 21 x 29 tiles: (16,3) gravity x0.5 and (39,3) gravity x0.42. | ported | low-gravity zone with 8 s cycle |
| H32 | Alien Planet | Energy fissures x2 | 2 x 4 tiles at (26,28) and (48,28, phase 3). On 1.6, off 4.5, warn 0.9. Dmg 22, kb 60/-420 (launches up). | ported | fissure launches up |
| H33 | Valley of the End (valley) | Waterfall lip | One-way lip platform (row 18, cols 23-56) is the high floor. Crash-through breaks it; regen 4 s (fast row) ins | todo | no crash-through |
| H34 | Sky Citadel (citadel) | Map gravity | `gravityScale` 0.9 for the whole map. | todo | no map gravity scale |
| H35 | Sky Citadel | Stone lift | Elevator 4 wide at (22,29), rises 14 tiles, 48 px/s, pause 0.8 s. | ported | elevator / slider movers carry riders |
| H36 | Sky Citadel | Swinging garden | (40,13), 4 wide, length 64, amp 0.5, period 5.8 s. | todo | only straight movers; no pendulum |
| H37 | Sky Citadel | Low-gravity lane | Zone 10 x 27 at (27,4), x0.58. | ported | low-gravity zone with 8 s cycle |
| H38 | Neon Crossing (neon) | Central laser | 2 x 4 at (31,28). Off 5.5, on 1.1, warn 1. Dmg 16, kb y -180. | ported | laser cycle with warn, damage, knockback |
| H39 | Neon Crossing | Moving girder | 4 wide at (22,27), path 16 tiles right, 65 px/s, pause 0.5 s. | ported | elevator / slider movers carry riders |
| H40 | Neon Crossing | Supply drops | Every 16-23 s at x tiles 14, 32, 49. Pool: shotgun, rifle, grenade. | todo | needs weapons |
| H41 | Neon Crossing | Conveyor lanes | 6 left + 6 right belt tiles on row 32 (45 px/s). | ported | conveyor belts on Test Arena |
| H42 | Tournament Hall (dojo) | Open floor | No gimmick. 2 chandeliers (`l`), 2 orb spots. Long clear lines for ultimates. | todo | map not built; one test map only |
| H43 | Museum Atrium (museum) | Open hall | No gimmick. Glass roof, marble, 2 chandeliers, 2 orb spots, long gallery bridge. | todo | map not built; one test map only |
| H44 | Celestial Colosseum (celestial) | Floating slabs | No gimmick. One-way marble slabs (crash-through applies). Ordered spawns: P1 left tower, P2 right tower, P3 sk | todo | map not built; one test map only |
| H45 | Void Arena (void) | Ring-out | One flat slab, no walls, hovering one-way chunks. Fall = gone. | todo | map not built; one test map only |
| H46 | The Seam (seam) | Rope bridges | Five floating islands. One-way bridges sag toward the middle. Ladder from the undercroft. Void below. | todo | map not built; one test map only |
| H47 | Door Hall (doorhall) | Tiered climb | Tall hall, tier gaps with ledges 4 rows below each tier, 2 ladders, sealed door is art. Walls both sides: no f | todo | map not built; one test map only |
