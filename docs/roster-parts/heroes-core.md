# Core anime heroes of Brawlkai 2D (read from source)

Source: SUPAFIGH/src/sim/data/heroes.ts, jiren.ts, vegeta.ts, rosterSpecials.ts, jirenMoves.ts, hero.ts, fighter.ts, clash.ts, teamUlt.ts, rosterSpecial.ts, constants.ts. Read only. Numbers are copied from code. Units: px (2D pixels), px/s, seconds.
Heroes in heroes.ts for this file: sasuke, naruto, luffy, goku, vegeta, jiren. (ash = Pokemon, other packs = other agents.) The 2D game has no other core anime hero.
Old GAME_DESIGN.md is out of date (it lists SSJ3, 20% clones, 340 px pistol). Code wins. DECISIONS.md D79, D83, D84, D93, D100, D104, D108, D111, D112 match the code.

## 0. Shared rules (all heroes)

### Default fighter and hero base stats
- Default fighter: 200 HP (MAX_HP = 100 x HEALTH_MULT 2), speed x1.0 (RUN_SPEED 118 px/s).
- Hero HP = stats.hp x 2. Hero speed = stats.speed x run speed.

| hero | speed | hp stat | real HP | note |
|---|---|---|---|---|
| default | 1.00 | 100 | 200 | - |
| sasuke | 1.04 | 108 | 216 | wall walk |
| naruto | 1.03 | 100 | 200 | wall walk, shadow clones |
| luffy | 1.05 | 140 | 280 | reflect guard, stretch arms |
| goku | 1.00 | 95 | 190 | always flies, form HP x1.25 |
| vegeta | 1.02 | 99 | 198 | always flies |
| jiren | 1.05 | 110 | 220 | no flight, heavy punches |

### Buttons
- ABILITY 1 = ability key (base move). ABILITY 2 = kick key (second move). Heroes use the 4th combo hit as the kick.
- SUPER (ultimate) = ability + kick together (within 0.1 s, SUPER_WINDOW). Only with a form shown or banked (level >= 1).
- CHORD = PUNCH + ABILITY (Naruto: PUNCH + KICK). Starts the "form combo" (Kirin, Clone Slingshot, Jet Bazooka, Vanish Strike) or a roster special (Vegeta, Jiren). Cooldown 6 s (FORM_COMBO.cooldown) for the form combos. Code has no level check: the form combos work in the base form too (D93 text says "form 1"; code is the truth).
- POWER-UP = BLOCK + PUNCH (second press within 0.12 s). Needs a banked level above the shown form and the charge ready (6 s after round start or after the last orb). Windup 0.8 s (immune), recover 0.25 s, jumps to the HIGHEST banked level. Aura burst radius 70 px, knock 360 / up 160, damage 0 (push only), stun 0.35. No giant spirit shows for the manual power-up.
- Air launch: 2 combo punches land on the same enemy, then the launch button (see AIR_LAUNCH below).

### Standard combo (heroCombo helper)
Punch, punch, punch, kick. Hit damage 4, 4, 5, 9. Kick: knock 280/-150, stun 0.3, knockdown. Range 9, 9, 10, 13 px (Luffy stretch: 14, 14, 16, 18). Timing 0.05/0.06/0.13 (windup/active/recover). Damage is multiplied by the form damageMul.

### Forms and orbs
- Power orb: +1 banked form level (max = number of forms) and +1 layer of form HP. Form shows when the ultimate fires or when power-up is used.
- FORM_HP layer = 30 x HEALTH_MULT = 60 HP (Goku: 60 x 1.25 = 75). Max form HP = level x layer. Damage hits form HP first. Form ends when form HP = 0. Fall, water, drain and hits >= 500 bypass form HP. Form never times out.
- Form fields: speedMul, damageMul (melee, kick, ability), knockMul, reach (extra melee px), flies, reflects, autoDodge.
- Start form: Match Setup can start a hero at form 0..4 (banked form, ultimate starts empty).
- Strength pickup also multiplies damage. Counter (UI) multiplies melee x1.3.

### Ultimate rules
- ULT_COOLDOWN 16.65 s for every hero (listed super.cooldown 6.5 to 13 is ignored). ULT_WINDUP 1.55 s (charge before release). Caster is protected (superGuard) during the whole charge.
- Bomb ultimate (Sasuke, Naruto, Goku): the projectile explodes on the first enemy touched. The blast is the whole hit. Full damage inside 0.55 x radius, falling to 0.5 x damage at the rim (SUPER_AREA). Caster and own clones never get hurt. Blast knock = 420 + 40 x (level-1); tile break radius 12 + 4 x (level-1). Enemies or a wall between body and launch point set it off at once (launchBlock).
- Lock-on: nearest enemy in front, cone 0.95 rad, clear view. Shadow clones are targets only if no real enemy. Up/Down held at start = manual aim. Sasuke form 3-4 and Naruto form 4 lock +-90 degrees. If an enemy ultimate is flying at the caster, the ultimate turns and meets it.
- Final ultimates (Sasuke form 3-4 arrow, Naruto form 4 Bijudama) fly the whole map: range 4000 (ULT_MAP_RANGE).

### Clash rules (clash.ts, CLASH, ULT_CLASH)
- Caliber = tier x 10 + form level. Tier: ultimate 2, ability projectile or beam 1, gun bullet 0 (no clash).
- Higher caliber wins and flies on. Weaker projectile or fist is destroyed. Weaker beam is cut where the winner crosses it (checked each tick).
- Equal caliber: both vanish in a blast at the meeting point. Radius = bigger blast x1.25 (CLASH.radiusMul), damage = average, knock 520, break radius 20, shake 0.9. Beam blast size = 36 + 8 x form. Credit goes to the bigger attack's caster.
- Ultimate vs ultimate (projectiles or giant fist, not beams): ALWAYS clash whatever the forms. Touch reach 34 px (also if they spawn crossed within 340 px x, 60 px y). Blast radius 320, damage 260 at centre (core 0.6, edge 0.45), knock 1150, break radius 48, shake 1.5. It breaks the superGuard.
- Beam ultimate vs projectile ultimate uses the caliber rule (beam is cut or wins).
- Team combo ultimate (teamUlt.ts, only naruto, ichigo, luffy join; max 4 heroes, gather 1.8 s, charge 0.5 to 1.55 s, volley speed 620): vs enemy ultimate blast radius 440, damage 380, knock 1500.
- Rasengan / Chidori orb clash (DASH_CLASH slack 3 px, orb counts from 50% of windup): both dashes end. Both take the AVERAGE of the two orb damages. Both are thrown by knock max(stronger orb knock, 560), lift min(.., -240), stun 0.5, knockdown. If one side is a shadow clone, only the clone is thrown (knock 460, lift -180); the real fighter only loses the dash. Vegeta's Super Dash is an orb and can clash. Jiren's Eye Force has no orb and cannot clash.
- Hit math: hit damage = base x form damageMul x strength x (UI counter 1.3). Knock = base x (form knockMul x (1 + 0.5 x (strength-1))). Block chip 15%.

### Shared flight, reflect, stamina
- Flight mode: press jump again after the double jump. Up/jump climbs, Down descends, nothing hovers. Double-tap sprint = x2 glide. HOLD_FLY speed 120, accel 1000, liftoff 70. Ends on landing or a hit that leaves normal state.
- Reflect (Luffy only): guard throws shots back (REFLECT). Base form: only in the first 0.3 s of the guard, keeps 50% damage. Forms: while guard is up. Keeps damage: G2 50%, G3 40%, G4 25%, G5 10%. Costs 50% of normal guard drain. Ultimate shots bounce off any raised rubber guard: keep at least 40%, speed x1.5. A beam that hits a guard turns into a slow ki shot (speed 520, range 420, knock 160) at the shooter.
- Stamina (Gear Fourth): max 100, refills 45/s on the ground, drain 18/s flying, 40/s in a sprint rush, no take-off below 30.

### AIR_LAUNCH (shared numbers)
2 combo punches land, then the launch button. Cooldown 4 s. Launch hit: up -400, side 230, damage 6, stun 1.6. Victim may press BLOCK within 0.4 s for an air guard: parry chance 0.85, x0.65 per reversal (0.85, 0.55, 0.36, 0.23), max 4 reversals. A parry launches the attacker.

## 1. SASUKE (Naruto)
Source: Naruto Shippuden. Lines: Sharingan, Curse Mark, Mangekyo, Rinnegan / Perfect Susanoo.
Stats: speed 1.04, HP 216, wall walk (hold toward wall + Up; Down walks back; jump kicks off). Sprint arms back in all forms. Flies in form 4 only.
Ability 1 uses 3 charges (recharge 2.8 s each, press gap 0.4 s).

| move | button | cooldown | damage | range / size | effect | form |
|---|---|---|---|---|---|---|
| UCHIHA COMBO | PUNCH x4 | - | 4,4,5,9 x form dmg | 9,9,10,13 px | 3 punches + kick knockdown, ki fx | base |
| CHIDORI | ABILITY 1 | 0.4 gap, 3 charges, 2.8 s recharge each | 18 | dash speed 720, windup 0.18, tap 0.25 s, hold to 0.85 s, recover 0.18, orb radius 6 + level | Lightning dash. Stun 1 s (victim held in place, not knocked down). Knock 300/-170. Shock arcs to up to 2 more enemies (count 1 + level, max 2) within 40 + 14 x level px, 50% damage, same stun. A guard stops the shock. Orb clash rules above. | base |
| FIRE STYLE: FIREBALL (GREAT DRAGON FIRE at form 2: name only) | ABILITY 2 | 3 | 24 + 2 x level (shot), blast 45% of that, knock 180 | speed 330, range 300, size 9 + 2.4 x level, blast radius 44 + 6 x level | Aim with Up/Down. Windup 0.18, recover 0.2. Blast ignites for 2.5 s. Leaves 3 + level fire patches. Does not hurt caster. Tier 1 caliber. | base, form 1, form 2 |
| AMATERASU | ABILITY 2 (replaces fireball) | 4.2 | 8 on hit, then burn 4.5 dps for 3 s | range 360 + 60 x (level-3), view 1.25 rad up or down, line of sight | Instant (windup 0), recover 0.18. Burns nearest 3 enemies (4 at form 4). 2 black fire patches under each victim. Burns wood tiles. | form 3, 4 |
| ULTIMATE (ability + kick) | SUPER | 16.65 | see table below | see below | Lightning spear (form 1-2), Susanoo arrow (form 3-4). Tier 2. | form 1..4 |
| KIRIN | CHORD (PUNCH + ABILITY) | 6 | 22 x form dmg, stun 1.5, no knock | windup 0.24, duration 0.7, lock range 360, radius 18 + 6 x (level-1) | Lightning from above hits the marked spot. One damage + stun event; it lands even if Sasuke is hit. | all (code: base too) |
| ALMIGHTY PUSH (air launch) | 2 punches, then CHIDORI button | shared 4 | launch 6, air hits 6 and 8, relaunch 5, final Chidori hit | push windup 0.28, relaunch -380, chidori carrier reach 16 | Push throws enemy up. Chidori carrier dash (no damage). 2-hit air combo. Second launch. Chidori follow-up hits and ends it. hang 0.9, gap 0.15. | all |
| WALL WALK | passive | - | - | - | Walk and run up walls. | all |

Ultimate per form (bomb, kind ki; damage 37 + 13 x (level-1), radius 54 + 10 x (level-1), size 4 + 1.2 x (level-1)):

| form | name | blast damage (x form dmg) | blast radius | speed | range | look |
|---|---|---|---|---|---|---|
| 1 SHARINGAN | CHIDORI SHARP SPEAR | 37 | 54 | 430 | 550 | lightning spear |
| 2 CURSE MARK | ONYX CHIDORI SPEAR | 50 | 64 | 430 | 550 | black spear |
| 3 MANGEKYO | SUSANOO ARROW | 63 | 74 | 774 (x1.8) | 4000 | Susanoo spirit with bow |
| 4 RINNEGAN / PERFECT SUSANOO | INDRA'S ARROW | 76 | 84 | 774 | 4000 | Perfect Susanoo |

Giant avatar: Susanoo (form 3) and Perfect Susanoo (form 4). They appear when the ultimate charges (first 62% of charge forms the spirit, rest draws the bow). Arrow leaves the bow, about 82-109 px above the feet and 88-107 px ahead (SUSANOO_LAUNCH, PERFECT_SUSANOO_LAUNCH ahead 107 up 109). Aim: Susanoo tilts as one body; Perfect Susanoo leans (waist, lean 0.38, max 0.36 rad) and the bow arm turns. Camera keeps spirit in view: form 3 back 100 front 115 up 175; form 4 back 231 front 135 up 205. Susanoo guard shows a rib cage. Spirit is spectral (D92).

| form | name | speedMul | damageMul | knockMul | reach | flies | form HP (layers x 60) | extra |
|---|---|---|---|---|---|---|---|---|
| 1 | SHARINGAN | 1.12 | 1.15 | 1.10 | 1 | no | 60 | Chidori spread count 2 (1+1), radius 54 |
| 2 | CURSE MARK | 1.17 | 1.30 | 1.20 | 2 | no | 120 | Great Dragon Fire name; spread max 2, radius 68 |
| 3 | MANGEKYO SHARINGAN | 1.20 | 1.35 | 1.30 | 14 | no | 180 | Amaterasu (3 targets, 360 px); Susanoo arrow ultimate |
| 4 | RINNEGAN / PERFECT SUSANOO | 1.25 | 1.50 | 1.40 | 22 | yes | 240 | Amaterasu 4 targets, 420 px; Perfect Susanoo; flight |

## 2. NARUTO (Naruto)
Source: Naruto Shippuden. Lines: Three-Tail Cloak (crimson), Four-Tail Cloak, Six-Tail form (dark), Kurama Mode (gold).
Stats: speed 1.03, HP 200, wall walk. Sprint arms back in base and form 4. Forms 1-3 use a fox stance with a whipping tail; form 4 has no tails and flies. Flies in form 4.

| move | button | cooldown | damage | range / size | effect | form |
|---|---|---|---|---|---|---|
| NINJA COMBO | PUNCH x4 | - | 4,4,5,9 x form dmg | 9,9,10,13 px | Chakra fx combo | base |
| RASENGAN | ABILITY 1 | 3.2 | 13 | windup 0.14, tap 0.3 s, HOLD up to 1.6 s, speed 330, recover 0.16, orb radius 7 + level | Dash. Hold = keeps going until it hits someone, a wall, or release. Stun 0.35, knock 330/-190, knockdown. Orb clash rules above. | base |
| SHADOW CLONES | ABILITY 2 | 6 (starts only when all clones are dead or recalled) | clone damage: base x0.4, form 1 x0.333, form 2 x0.25, form 3 x0.2, form 4 x0.5 of Rasengan | clone count: base 2, form 1 3, form 2 4, form 3 5, form 4 2 | Real fighters that only know Rasengan (no clones, no super, no orbs). Base to form 3 clones have 15% of Naruto max HP (scaled by his current HP fraction). Form 4: 2 clones with Naruto's CURRENT HP and max HP. Count for his kills. Vanish when he dies. Press ABILITY 2 again to recall, or HOLD KICK 0.55 s. Clone hits stagger instead of knock down repeatedly. | base..4 |
| ULTIMATE (ability + kick) | SUPER | 16.65 | see table | see table | Giant chakra bomb. Tier 2. | form 1..4 |
| CLONE SLINGSHOT | CHORD (PUNCH + KICK), or tap ABILITY 2 with a clone within 70 px | 6 | 22 x form dmg on contact | windup 0.6 (quick 0.16 on chain), duration 1, speed 1040, radius 30 | A clone swings Naruto at the target (or Up held = a power orb). Contact: knock 300/-140, stun 0.3. Chain: max 3 slings per air sequence (SLING.max), grace 0.7 s, rival slings bounce apart (clash radius 46, bounce 460 / up 220, clash cd 0.35) | all |
| CLONE AIR LAUNCH | 2 punches, then ABILITY 2 (kick) | shared 4 | launch 6, air hits 7, 7, 12 (kb 360/240), catch 8 | reach 18, swing 0.24, speed 780, chase 0.8 | A clone uppercuts the enemy while another swings Naruto up after. 3-hit air combo. hang 0.9, gap 0.15. | all |
| WALL WALK | passive | - | - | - | Walk and run up walls. | all |

Ultimate (bomb kind chakra; damage 27 + 13 x (level-1); radius 56 + 10 x (level-1); size 5 + 1.5 x (level-1)):

| form | name | blast damage | radius | speed | range | look |
|---|---|---|---|---|---|---|
| 1 | RASENSHURIKEN | 27 | 56 | 380 | 320 | chakra shuriken |
| 2 | TAILED BEAST BOMB | 40 | 66 | 500 | 440 | |
| 3 | TAILED BEAST BOMB | 53 | 76 | 630 | 580 | |
| 4 | KURAMA BIJUDAMA | 66 | 86 | 774 | 4000 | Kurama avatar fires from its mouth |

Giant avatar: Kurama (form 4 ultimate). Gold translucent fox with 9 tails, crouches with seal rings, opens its mouth for the Bijudama (KURAMA_LAUNCH ahead 125 up 87, FINAL_KURAMA_LAUNCH ahead 124 up 38). The head turns on a neck joint to aim (FINAL_KURAMA_NECK ahead 54 up 47). Camera box back 214 front 150 up 226. Blocking shows raised arms. Bijudama is supported only by the mouth.

| form | name | speedMul | damageMul | knockMul | reach | flies | form HP | extra |
|---|---|---|---|---|---|---|---|---|
| 1 | THREE-TAIL CLOAK | 1.10 | 1.12 | 1.10 | 2 | no | 60 | 3 clones |
| 2 | FOUR-TAIL CLOAK | 1.15 | 1.15 | 1.20 | 4 | no | 120 | 4 clones |
| 3 | SIX-TAIL FORM | 1.20 | 1.45 | 1.30 | 10 | no | 180 | 5 clones |
| 4 | KURAMA MODE | 1.28 | 1.60 | 1.40 | 18 | yes | 240 | 2 full-HP clones, Kurama avatar, flight |

## 3. LUFFY (One Piece)
Source: One Piece. Lines: Gear Second, Gear Third, Gear Fourth, Gear Fifth.
Stats: speed 1.05, HP 280 (highest). Rubber body: guard reflects shots. Stretch combo (longer punch range). Flies in forms 3 (stamina) and 4 (free).

| move | button | cooldown | damage | range / size | effect | form |
|---|---|---|---|---|---|---|
| RUBBER COMBO | PUNCH x4 | - | 4,4,5,9 x form dmg | 14,14,16,18 px | Steam fx, stretch arms | base |
| GUM-GUM PISTOL | ABILITY 1 | 0.25 gap, 3 charges, 2 s recharge each | 0 (shove only: knock 220/-120, stun 0.3) | tap 125 px, hold up to 560 px, extend 2100 px/s, retract 2800 px/s, tap window 0.16 s | Grapple. Tap snaps to nearest ladder, wall or platform on the aim line. Hold passes through ladders and platforms; release grabs the last anchor passed; full reach grabs the farthest. Wall or platform = pulled there; ladder = start climbing; ceiling = swing (pump 520, reel 60, max 4 s; jump lets go). Press ability again to cancel. Up/Down aim (-0.9 / 0.8 rad). Rocket speed 980, 1.2 s. | base |
| GUM-GUM GATLING | ABILITY 2 | 2.8 | 3.2 per hit; last punch x2 and knock 420 | reach 84 + 2 x form reach, 0.7 s, a punch every 0.06 s, rehit 0.12 s | Flurry keeps enemies close (knock 25, stun 0.18), heavy final launch (stun 0.3, knockdown). Hits several teams: base x0.5, forms x0.75. One enemy and his clones = one team (full damage). | base |
| ULTIMATE (ability + kick) | SUPER | 16.65 | see table | see table | Giant fist. Tier 2. | form 1..4 |
| JET BAZOOKA | CHORD (PUNCH + ABILITY) | 6 | 30 sling hit; 40 grab-and-kick | targetRange 480, anchorRange 180, closeRange 42, windup 0.32, duration 1, speed 900, hit radius 24 | Rubber sling flight to the target, hit knock 400/-140 stun 0.3. Under 42 px: grabs and kicks (knock 700, lift -120, stun 0.4, thrown). Chain max 3 (quick windup 0.16). | all |
| JET UPPERCUT AIR LAUNCH | 2 punches, then ABILITY 2 (kick) | shared 4 | launch 6, air hits 6, 6, 11 (kb 380/220), catch 6 | range 110, latch 0.08, speed 960, reach 18 | Uppercut, arm latches and reels him up, 3-hit air combo. | all |
| RUBBER GUARD (reflect) | BLOCK | - | keeps 50% (base, first 0.3 s only), G2 50%, G3 40%, G4 25%, G5 10% | front only | Throws shots back at the shooter, owner becomes Luffy. | all |
| FLIGHT | jump x3 | - | - | - | G4: stamina flight. G5: free flight. | G3 (stamina), G4 free |

Note: in code the flight flag is on form index 3 (GEAR FOURTH, stamina) and 4 (GEAR FIFTH).

Ultimate (giant fist; Luffy rises 0.22 s at -380, charges arm back for 1.33 s, then the fist goes out; freeze 0.6 s):
fist damage 28 + 10 x (level-1); fist radius 5 x 2^(level-1); range round(150 x 1.6^(level-1)); landing shockwave 38 + 12 x (level-1); knock 460/-200; out 0.13 s, hold 0.12 s, back 0.14 s; Up/Down aim -0.5/+0.5 rad.

| form | name | damage | fist radius | range | shockwave |
|---|---|---|---|---|---|
| 1 | JET PISTOL | 28 | 5 | 150 | 38 |
| 2 | ELEPHANT GUN | 38 | 10 | 240 | 50 |
| 3 | KING KONG GUN | 48 | 20 | 384 | 62 |
| 4 | BAJRANG GUN | 58 | 40 | 614 | 74 |

The arm hits everyone it sweeps. The shockwave hits enemies the arm missed (area falloff, cover applies). A rubber guard bounces the shot. The fist head takes part in ultimate clashes.

| form | name | speedMul | damageMul | knockMul | reach | flies | reflect keeps | form HP | extra |
|---|---|---|---|---|---|---|---|---|---|
| 1 | GEAR SECOND | 1.25 | 1.30 | 1.15 | 4 | no | 50% | 60 | reflects |
| 2 | GEAR THIRD | 1.15 | 1.40 | 1.35 | 8 | no | 40% | 120 | big fist, reflects |
| 3 | GEAR FOURTH | 1.25 | 1.75 | 1.45 | 12 | yes, stamina | 25% | 180 | balloon guard, stamina 100 (drain 18, rush 40, min start 30) |
| 4 | GEAR FIFTH | 1.30 | 1.95 | 1.60 | 16 | yes, free | 10% | 240 | rubber floor bulge guard |

## 4. GOKU (Dragon Ball)
Source: Dragon Ball Z / Super. Lines: Super Saiyan, Super Saiyan 2, Super Saiyan Blue, Ultra Instinct.
Stats: speed 1.00, HP 190, ALWAYS flies (flight mode in every form, base too). Form HP layer 75 (x1.25). Combo damage x1.35.
Ability 1 uses 3 charges (recharge 3.6 s each, gap 0.22 s). Blink chain window 1.1 s.

| move | button | cooldown | damage | range / size | effect | form |
|---|---|---|---|---|---|---|
| SAIYAN COMBO | PUNCH x4 | - | 5.4, 5.4, 6.75, 12.15 x form dmg | 9,9,10,13 px | Ki fx combo | base |
| INSTANT TRANSMISSION | ABILITY 1 | 0.22 gap, 3 charges, 3.6 s recharge | 0 (no arrival attack) | range 120, min 24, lock assist 40, recover 0.08 | Teleports in the held direction (8 directions). With an enemy on that line, lands behind his guard (by his facing) and turns to him. If every spot behind is blocked it fizzles with no cost. Invulnerable 0.26 s. Air jumps refresh. | base |
| KAMEHAMEHA | ABILITY 2 (hold) | 3.8 | 16 (min charge) to 30 (full), x form dmg | range 280, half width 5 to 8, charge 0.16 to 0.8 s, grow 0.08, hold 0.24 | Hitscan beam. Knock 180 to 360, knockdown. Fully charged (power >= 0.95) throws the enemy at 640 px/s, same in every form. Several teams: base x0.75, forms x1. Tier 1. Reflected by Luffy as a ki shot. | base |
| ULTIMATE (ability + kick) | SUPER | 16.65 | see table | see table | Spirit bomb gathered overhead then thrown. Tier 2. | form 1..4 |
| VANISH STRIKE | CHORD (PUNCH + ABILITY) | 6 | 22 x form dmg on contact + 7 arrival strike | range 360, windup 0.24, duration 0.7, contact radius 30 | Teleports behind the target at 360 px and strikes. Contact knock 300/-140, stun 0.3. (Arrival hit: knock 240/-150, stun 0.3, radius 14.) | all |
| KNEE + BLINK AIR LAUNCH | 2 punches, then ABILITY 2 (kick) | shared 4 | launch 6, air hits 6, 6, 12 (kb 70/560 smash DOWN) , catch 6 | swing 0.2, blink 0.14, arrive 0.1 (air guard window), reach 22 | Knee throws the enemy up. Instant Transmission puts Goku beside him. Last hit slams the enemy down (kbY 560 crashes through platforms). | all |
| ULTRA INSTINCT DODGE | passive | 0.45 s between rolls | - | step 30 px | While in form 4: a melee, kick, shot or blast hit rolls 62%. A dodge sidesteps 30 px away from the attacker, ignores all hits for 0.32 s, and opens a counter for 1.1 s (melee damage x1.3, one blink charge back, no blink cooldown). No dodge while in flinch, knockdown, grabbed, block, or dead. Uses the world RNG (deterministic). | form 4 |
| FLIGHT | passive | - | - | HOLD_FLY | Always flies (jump after the double jump). | all |

Ultimate (bomb kind ki; speed 260, range 520; radius 60 + 16 x (level-1); size 18 + 8 x (level-1); damage form 1 = 32, then 37 + 17.33 x (level-1)):

| form | name | blast damage | radius | size |
|---|---|---|---|---|
| 1 SSJ | SPIRIT BOMB | 32 | 60 | 18 |
| 2 SSJ2 | SUPER SPIRIT BOMB | 54.3 | 76 | 26 |
| 3 SSB | UNIVERSAL SPIRIT BOMB | 71.7 | 92 | 34 |
| 4 UI | SILVER SPIRIT BOMB | 89 | 108 | 42 |

No giant avatar for Goku. The Dragon Fist (DRAGON_FIST) exists in code but level = -1: no form has it now (SSJ3 was removed).

| form | name | speedMul | damageMul | knockMul | reach | flies | form HP (layers x 75) | extra |
|---|---|---|---|---|---|---|---|---|
| 1 | SUPER SAIYAN | 1.15 | 1.05 | 1.25 | 3 | always | 75 | |
| 2 | SUPER SAIYAN 2 | 1.20 | 1.15 | 1.35 | 5 | always | 150 | |
| 3 | SUPER SAIYAN BLUE | 1.30 | 1.50 | 1.55 | 12 | always | 225 | |
| 4 | ULTRA INSTINCT | 1.40 | 1.55 | 1.60 | 14 | always | 300 | auto dodge |

## 5. VEGETA (Dragon Ball)
Source: Dragon Ball Z / Super. Lines: Super Saiyan, Super Saiyan 2, Super Saiyan Blue, Blue Evolution.
Stats: speed 1.02, HP 198, ALWAYS flies. Own combo timings. No air launch, no wall walk. Blurb: SAIYAN PRINCE / FLIGHT / KI ARTILLERY.

| move | button | cooldown | damage | range / size | effect | form |
|---|---|---|---|---|---|---|
| ROYAL COMBINATION | PUNCH x4 | - | 6, 7, 9, 13 x form dmg | 12,13,14,16 px | Kick: knock 220/-105, stun 0.42, knockdown. Punch knock 55/65/90, stun 0.16/0.18/0.24 | base |
| SUPER DASH | ABILITY 1 | 2.4 | 14 | windup 0.14, tap 0.19 s, hold to 0.44 s, speed 310, recover 0.24, orb radius 7 + level | Armored shoulder dash. Knock 245/-80, stun 0.32, knockdown. Can clash with other orbs. | base |
| BIG BANG ATTACK | ABILITY 2 | 3.9 | 14 + 1 x level (shot); blast 45% | speed 340, range 216, size 5 + level, radius 20 + 3 x level | Fast ki sphere that bursts. Windup 0.31, recover 0.24. Aim Up/Down. No burn. Does not hurt caster. Tier 1. | base |
| ULTIMATE (ability + kick) | SUPER | 16.65 | see table | beam range 295, charge 1.55 s, grow 0.24, hold 0.40 | Heavy sweeping beam along the aim line. Breaks glass and wood tiles. Knock 320, knockdown. Tier 2. | form 1..4 |
| ROYAL KNUCKLE | CHORD (PUNCH + ABILITY) | 5.8 | hit 1: 7; hit 2: 15 (explosion) x form dmg | windup 0.17; second beat 0.36; duration 0.59; hit 1 reach 31, radius 20 at 17 px ahead; hit 2 radius 30 | Close strike (knock 32, stun 0.23). If it lands, a second ki burst goes off at the impact point (knock 220/-95, stun 0.26, knockdown). Second beat is skipped if the first missed. | all |
| FLIGHT | passive | - | - | HOLD_FLY | Always flies. | all |

Ultimate beam: damage 39 + 6 x (level-1), half width 7 + 2 x (level-1). Several teams: damage share by form level (list [1, 0.85, 0.82, 0.79, 0.76]): form 1 0.85, form 2 0.82, form 3 0.79, form 4 0.76.

| form | name | beam damage | half width |
|---|---|---|---|
| 1 | GALICK GUN | 39 | 7 |
| 2 | FINAL FLASH | 45 | 9 |
| 3 | GOD FINAL FLASH | 51 | 11 |
| 4 | FINAL FLASH EVOLUTION | 57 | 13 |

| form | name | speedMul | damageMul | knockMul | reach | flies | form HP |
|---|---|---|---|---|---|---|---|
| 1 | SUPER SAIYAN | 1.08 | 1.12 | 1.06 | 1 | always | 60 |
| 2 | SUPER SAIYAN 2 | 1.13 | 1.20 | 1.13 | 1 | always | 120 |
| 3 | SUPER SAIYAN BLUE | 1.19 | 1.28 | 1.20 | 2 | always | 180 |
| 4 | BLUE EVOLUTION | 1.24 | 1.38 | 1.29 | 3 | always | 240 |

## 6. JIREN (Dragon Ball Super)
Source: Dragon Ball Super (Pride Troopers). Lines: Meditation, Power Release, Full Power, Full Power Burst. Blurb: PRIDE TROOPER / STRAIGHT PUNCHES / EYE FORCE.
Stats: speed 1.05, HP 220. Does NOT fly (alwaysFlies false, no form flies). Heavy punches. Own poses and moves (D111). No air launch, no orb clash. D112 raised his punch and Power Impact damage; D112 says it needs Bhagath's approval and is not balance tested.

| move | button | cooldown | damage | range / size | effect | form |
|---|---|---|---|---|---|---|
| STRAIGHT PUNCH BARRAGE | PUNCH x4 | - | 22, 25, 32, 48 x form dmg | 13,14,15,17 px | Knock 70/80/105 (kb up -14/-25/-55), stun 0.17/0.19/0.25. 4th hit: knock 250/-105, stun 0.44, knockdown, drawn as one heavy straight punch (flag kick: true in data). Windup 0.08, 0.09, 0.11, 0.16. | base |
| JIREN'S EYE FORCE | ABILITY 1 | 2.6 | 18 | radius 30 px around body, windup 0.2, active 0.06, recover 0.3 | No dash. Stands still, glares, one shockwave pushes every close rival once. Knock 270/-70, stun 0.34, knockdown. Planted: brakes hard, does not turn. | base |
| POWER IMPACT | ABILITY 2 (hold) | 4.2 | 40 to 70 by charge, x form dmg | range 270, half width 6 to 10, charge 0.2 to 0.9 s, grow 0.1, hold 0.28 | Red energy sphere (hitscan beam in sim). Knock 210 to 380, knockdown. Several teams: base x0.75, forms x1. Tier 1. | base |
| FULL POWER ENERGY WAVE | SUPER (ability + kick) | 16.65 | see table | range 300, charge 1.55 s, grow 0.24, hold 0.42 | Plants the feet, one palm forward, sweeps a huge red wave. Breaks glass and wood tiles. Knock 330. Tier 2. | form 1..4 |
| PRIDE STRIKE | CHORD (PUNCH + ABILITY) | 5.2 | 13 x form dmg | reach 38, windup 0.2, duration 0.5, hit zone radius ~25 px, 18 px high, centred 18 px ahead | One heavy straight punch through a nearby rival. Knock 235/-90, stun 0.26, knockdown (heavy). | all |

Super beam: damage 43 + 6 x (level-1), half width 8 + 2 x (level-1). Several teams: form 1 0.85, form 2 0.82, form 3 0.79, form 4 0.76 (list [1, 0.85, 0.82, 0.79, 0.76] indexed by form level).

| form | name | beam damage | half width | speedMul | damageMul | knockMul | reach | form HP |
|---|---|---|---|---|---|---|---|---|
| 1 | MEDITATION (+ FULL POWER ENERGY WAVE) | 43 | 8 | 1.06 | 1.15 | 1.10 | 1 | 60 |
| 2 | POWER RELEASE (+ WAVE II) | 49 | 10 | 1.12 | 1.27 | 1.20 | 2 | 120 |
| 3 | FULL POWER (+ WAVE III) | 55 | 12 | 1.18 | 1.40 | 1.30 | 3 | 180 |
| 4 | FULL POWER BURST (+ WAVE: LIMIT BREAK) | 61 | 14 | 1.24 | 1.55 | 1.42 | 4 | 240 |

## 7. Facts for the 3D port (read from code, not guessed)
- Heroes with the chord form combo and air launch: sasuke, naruto, luffy, goku (heroHasFormCombo). Vegeta and Jiren have roster specials on the same chord instead.
- Every ultimate: same 1.55 s charge, same 16.65 s recharge, super protection while charging.
- Giant avatars exist only for Sasuke (Susanoo form 3, Perfect Susanoo form 4) and Naruto (Kurama form 4). Luffy has a giant fist only. Goku has a giant spirit bomb only.
- Item mismatches in docs vs code: GAME_DESIGN.md says clones have 20% HP (code 15%), pistol 100/340 px (code 125/560), SSJ3 exists (code: removed, Dragon Fist off).
- Needs Bhagath: D112 Jiren buff is unapproved.

HEROES: sasuke, naruto, luffy, goku, vegeta, jiren
MOVES: 42
