# 2D heroes: One Piece, Bleach, Black Clover (read from source)

Source: SUPAFIGH/src/sim (data/onePieceHeroes.ts, bleachHeroes.ts, blackCloverHeroes.ts, rosterSpecials.ts, rosterSpecial.ts, teamUlt.ts, data/heroes.ts, fighter.ts, hero.ts).
Luffy is in data/heroes.ts (not in these files). Not covered here.
DECISIONS.md and GAME_DESIGN.md have no rules for these 9 heroes (only generic hero rules). PROGRESS.md (2026-11-20) has the Ichigo kit notes; used below.

## Shared rules (all 9 heroes)
- Default fighter: HP 200 (MAX_HP = 100 x HEALTH_MULT 2), speed x1.0. Hero HP = `stats.hp` x 2. `stats.speed` multiplies run speed.
- Buttons: ability 1 = ABILITY. Ability 2 = KICK button (these heroes use the 4th combo hit as their kick). Super = ABILITY + KICK within 0.1 s (SUPER_WINDOW). Combo = PUNCH x4 (3 hits + heavy finisher with knockdown). Roster special = PUNCH + ABILITY (no KICK). Power-up = BLOCK + PUNCH.
- Forms: 4 levels per hero. Level L = `forms[L-1]`. Level 0 = base. Each power orb = +1 level and +60 form HP layer (FORM_HP 30 x 2). Form layers take damage first; form ends when empty. Start form can be set (0-4).
- Form numbers: speedMul, damageMul (melee, kick, ability, special), knockMul, reach (extra melee px). `flies`: hold Up after double jump to fly (HOLD_FLY speed 120, sprint x2).
- Ability 1 and ability 2: always available (level 0). Their damage = (base + perLevel x L) x damageMul for projectiles. Beams (ability 2) and dashes do not grow per level: only x damageMul.
- Super: needs level >= 1 (transformed or banked). Listed `cooldown` is ignored. Every ultimate recharges in ULT_COOLDOWN = 16.65 s. Charged supers wind up ULT_WINDUP = 1.55 s. `centered` supers fire on the input tick (no windup).
- Super blast: damage = (base + perLevel x (L-1)) x damageMul. Radius = r + rPL x (L-1). Knock 420 + 40(L-1). Falloff: full inside 0.55 x radius, 0.5 x damage at the rim. Caster never hit. Break radius 12 + 4(L-1).
- Super beam (Law, Yuno): half-width = w0 + widthPerLevel x (L-1); damage = d0 + damagePerLevel x (L-1); knock = second knock value (full charge).
- Roster special: cooldown starts at cast (`formComboCd`, shared with form combo). Damage x damageMul, knock x knockMul. Available at level 0.
- FORM_COMBO (Naruto/Luffy/Goku/Sasuke only, `heroHasFormCombo`): NOT used by these 9 heroes. They use the roster special on the same chord.
- SLING (max 3, quickWindup 0.16, grace 0.7): Naruto/Luffy only. Not used here.
- Reflect (`reflects: true`): guard (BLOCK) throws shots back. Keeps `reflectDamage` (default 0.1 = REFLECT.damageMul) of damage. Guard cost x0.5. Also bounces ultimates (tier 2).
- Blink base (Law, Ichigo, Byakuya): teleport 8 directions, `iframes` s invulnerable, assist = snap behind nearest enemy in aim direction within range + assist. `charges`: max uses, one refills `recharge` s after the first use. Code (`startBlink`) never strikes: blink `damage/knock/stun/radius` fields are unused data (Ichigo 8, others 0).
- Dash base (`rasengan` kind): gravity-free dash. Tap = `time` s. Hold ABILITY = up to `maxTime` s, ends on hit, wall or release. Distance = speed x time (tap / hold max shown as px).

## Stat table
| id | name | anime | speed | HP (x2) | combo name |
|---|---|---|---|---|---|
| zoro | RORONOA ZORO | One Piece | 0.98 | 104 (208) | THREE SWORD STYLE |
| sanji | SANJI | One Piece | 1.08 | 96 (192) | BLACK LEG STYLE |
| law | TRAFALGAR LAW | One Piece | 1.00 | 98 (196) | KIKOKU |
| ichigo | ICHIGO | Bleach | 1.02 | 106 (212) | ZANGETSU COMBO |
| rukia | RUKIA | Bleach | 1.05 | 96 (192) | SNOWBLADE COMBO |
| byakuya | BYAKUYA | Bleach | 1.04 | 102 (204) | SENBONZAKURA COMBO |
| asta | ASTA | Black Clover | 1.01 | 106 (212) | DEMON-SLAYER COMBO |
| yuno | YUNO | Black Clover | 1.06 | 96 (192) | WIND COMBO |
| yami | YAMI SUKEHIRO | Black Clover | 0.98 | 110 (220) | DARK CLOAKED COMBO |

Column order in move tables: name | button | cooldown | damage | range/size | effect | unlocks (form level) | pattern.
Damage numbers are before the form damageMul unless said.

---
## ZORO (one-piece) 
Blurb: THREE BLADES / HEAVY CUTS / PIERCING SLASH.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Three Sword Style | combo (PUNCH x4) | - | 6 / 7 / 8 / 12 | range 12/14/13/17; windup .074/.080/.10/.135 | 4 cuts. Lunge 42/45/37/60. Hit 3 knockY -145. Hit 4 kick: knock 395/-120, stun .37, knockdown. | 0 | other: melee combo |
| ONI GIRI | ability 1 | 2.65 | 23 | dash 660 px/s: tap .17 s (112 px), hold max .32 s (211 px); radius 12 | Windup .19, recover .21. Knock 380/-85, stun .3. Hold extends dash. | 0 | dash strike |
| 108 POUND PHOENIX | ability 2 | 3.9 | 17 +2/L | speed 450, range 290, size 4 +0.6/L | Crescent projectile, pierce 2 (3 targets). Windup .29, recover .24. No blast. | 0 | projectile |
| DRAGON TWISTER / BLACK ROPE DRAGON TWISTER / KING OF HELL: DRAGON DAMNATION / ASURA: DEAD MAN'S GAME | super | 16.65 (listed 10) | 38 +8/(L-1): 38/46/54/62 | centered blast radius 51 +12/(L-1): 51/63/75/87 | Instant cut around Zoro. Name = level 1..4. | 1 | area blast |
| LION'S SONG | roster special (PUNCH+ABILITY) | 5.7 | 21 | reach 86; windup .22, total .52 | Sheathe, draw. Dashes toward the mark up to 680 px/s for .16 s (stops at wall). Hits all on the line: knock 85 fwd/-30, stun .34. | 0 | dash strike |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | ARMAMENT HAKI | 1.035 | 1.10 | 1.12 | 2 | - |
| 2 | ENMA UNLEASHED | 1.07 | 1.20 | 1.21 | 4 | - |
| 3 | KING OF HELL | 1.105 | 1.30 | 1.32 | 6 | - |
| 4 | NINE SWORD STYLE: ASURA | 1.15 | 1.40 | 1.44 | 8 | - |
Weapon ids: zoro:oni-giri (base), zoro:second, zoro:super, zoro:special, zoro:combo.

## SANJI (one-piece)
Blurb: AERIAL RUSHDOWN / FAST KICKS / FLAMING SWEEP.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Black Leg Style | combo | - | 5 / 6 / 7 / 11 | range 10/12/12/16; windup .052/.062/.072/.110 | Lunge 53/50/47/65. Hit 3 knockY -100. Hit 4 kick: knock 385/-132, stun .34, knockdown. Fastest combo. | 0 | other: melee combo |
| COLLIER STRIKE | ability 1 | 2.45 | 17 | dash 590 px/s: tap .155 s (91 px), hold .34 s (200 px); radius 10 | Kick dash, 8 directions. Windup .115. Knock 275/-140, stun .32. | 0 | dash strike |
| CONCASSE BARRAGE | ability 2 | 3.65 | 3 per hit, final x2 = 6 | range 28 (+reach); flurry .55 s, hit every .09 s, rehit .125 s | Close kick chain. Final hit knock 420/-160, stun .3, knockdown. Others knock 84, stun .18. Multi-target damage x0.78. | 0 | other: melee flurry (gatling) |
| FLAMBAGE SHOT / HELL MEMORIES / BOEUF BURST / IFRIT JAMBE: BOEUF BURST | super | 16.65 (listed 9.4) | 33 +8/(L-1): 33/41/49/57 | centered radius 38 +9/(L-1): 38/47/56/65 | Instant heel sweep. Ifrit leaves a blue wake (art). | 1 | area blast |
| PARTY TABLE KICK COURSE | roster special | 5.7 | 5 + 5 + 9 = 19 | reach 52; beats .13 / .25 / .39; total .64; zone r 27 | Moves forward 124 px/s from .13 to .43 s. Hits 1-2: knock 20, stun .16. Final: knock 110/-270, stun .30, knockdown. | 0 | other: multi-hit rush |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | DIABLE JAMBE | 1.05 | 1.09 | 1.07 | 1 | - |
| 2 | HELL MEMORIES | 1.105 | 1.19 | 1.17 | 3 | flies; stamina drain 42, rush 76, min start 22 |
| 3 | AWAKENED EXOSKELETON | 1.15 | 1.28 | 1.26 | 4 | flies; drain 34, rush 62, min 18 |
| 4 | IFRIT JAMBE | 1.20 | 1.36 | 1.36 | 6 | flies; drain 23, rush 43, min 15 |
Flight is on a stamina meter (max 100, regen 45/s on ground).

## LAW (one-piece)
Blurb: SHAMBLES / ROOM / PRECISE RANGED CUTS.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Kikoku | combo | - | 5 / 6 / 7 / 12 | range 12/13/14/18; windup .077/.080/.096/.137 | Lunge 38/42/45/54. Hit 3 knockY -123. Hit 4 kick: knock 370/-115, stun .34, knockdown. | 0 | other: melee combo |
| SHAMBLES | ability 1 | .31 gap | 0 | range 116, min 26, assist 22 | Teleport. 2 charges, 5.1 s refill. Invulnerable .14 s, recover .11 s. No attack. | 0 | other: blink / teleport (utility) |
| ROOM: AMPUTATE | ability 2 | 4.8 | 12 to 26 by charge | beam range 205, half-width 4 to 8; charge .27 to .87 s; grow .10, hold .16 | Hold to widen, release to slice. Knock 160 to 330. Breaks wood and glass tiles. Multi-team damage share .77/.77/.79/.81/.83 by level. | 0 | beam |
| COUNTER SHOCK / GAMMA KNIFE / SHOCK WILLE / PUNCTURE WILLE | super | 16.65 (listed 11.5) | 24 +6/(L-1): 24/30/36/42 | beam range 250, half-width 6 +1.75/(L-1): 6/7.75/9.5/11.25; windup 1.55; grow .14 hold .22 | Kikoku thrust shockwave through all in path. Knock 410. Crowd share .73/.73/.75/.77/.79. | 1 | beam |
| TAKT | roster special | 6.8 | 5 + 15 = 20 | reach 143 (mark locked at cast on nearest enemy in front); beats .26 / .47; total .68 | Lifts mark (5 dmg, vy -188, stun .24, only if within 24 px of mark), then slams (15 dmg, down speed 385, knockdown, stun .32; only if still within 52 px). | 0 | other: lift and slam (grab-like, two stage) |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | SURGEON'S FOCUS | 1.035 | 1.085 | 1.08 | 2 | - |
| 2 | EXPANDED ROOM | 1.075 | 1.17 | 1.17 | 4 | - |
| 3 | K-ROOM | 1.11 | 1.26 | 1.27 | 6 | - |
| 4 | OPE OPE AWAKENING | 1.15 | 1.36 | 1.37 | 8 | - |
Law has no flight and no reflect.

## ICHIGO (bleach)
Blurb: HEAVY SWORD SWINGS AND AIMED CRESCENT WAVES.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Zangetsu Combo | combo | - | 5.2 / 5.2 / 6.2 / 9.2 | range 13/13/15/16; windup .06/.06/.08/.09; arcs | 4 sword arcs. Knock 48, stun .23, lunge 35/42/35/35. Hit 4 heavy kick: knock 260/-140, stun .34, knockdown. | 0 | other: melee combo |
| SHUNPO | ability 1 | .24 gap | 0 | range 112, min 22, assist 38 | Teleport. 3 charges, 3.4 s refill. Invulnerable .22 s, recover .08 s. Chains within 1.1 s count (BLINK_CHAIN). | 0 | other: blink / teleport |
| ZANGETSU RUSH | combo chord PUNCH + KICK | 2.5 (`rushCd`) | 15 | dash 455 px/s: tap .23 s (105 px), hold .56 s (255 px); radius 7 | Old base lunge. Windup .16, recover .18. Knock 300/-130, stun .36. Hold KICK to extend. | 0 | dash strike |
| GETSUGA TENSHO | ability 2 | 2.8 | 22 +3.5/L: 22 / 25.5 / 29 / 32.5 / 36 | speed 540, range 380, size 8 +1.5/L | Aimed crescent, no pierce. Windup .23, recover .2. Turns black in high forms (art). | 0 | projectile |
| BLACK GETSUGA / HOLLOW GETSUGA / HOLLOW CERO / GETSUGA JUJISHO | super | 16.65 (listed 8.8) | 28 +8/(L-1): 28/36/44/52 | projectile kind ki, speed 520/490/460/590, range 490, size 9 +2.3/(L-1); blast radius 44 +8/(L-1) | Aimed spirit blast, windup 1.55 s, bursts on first enemy. Final form is a golden cross. | 1 | projectile (blast on impact) |
| AIR LAUNCH (from AIR_LAUNCH.ichigo) | combo follow-up: 2 combo hits land on same enemy, then KICK | 4 (airCd) | launch 6; then 7 / 7 / 13; catch 7 | pick range 60; swing .16, blink .10, arrive .10, hang .9 | Rising slash lifts (vy -400, drift 230, stun 1.6). Shunpo to enemy. 3 sword hits. Last hit knock 70/560 down (crashes through platforms). Victim may air-guard: parry 85%, x0.65 per reversal, max 4 reversals. | 0 | other: launcher + air combo (blink follow) |
| SYZYGY | roster special | 5.3 | 8 + 13 = 21 | reach 37; beats .15 / .29; total .53; zone r 24 x 17 then r 30 x 29 | Low cut (knock 35/-150, stun .25), then second cut: knock 115, lift 260, knockdown. | 0 | other: two-stage launcher |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | TENSA ZANGETSU | 1.13 | 1.11 | 1.10 | 2 | - |
| 2 | HOLLOW MASK | 1.16 | 1.23 | 1.19 | 4 | - |
| 3 | FULL HOLLOW | 1.20 | 1.34 | 1.28 | 6 | flies |
| 4 | HORN OF SALVATION | 1.24 | 1.48 | 1.40 | 10 | flies |
Team ult: Ichigo is second in stack, join speed 1300.

## RUKIA (bleach)
Blurb: QUICK FROST CUTS, AN ICE LINE AND A CLOSE-RANGE BANKAI.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Snowblade Combo | combo | - | 4.5 / 4.5 / 5.5 / 8.5 | range 11/11/13/14; windup .047/.047/.067/.09 | 4 sword arcs, knock 48, stun .23. Hit 4 heavy kick knock 260/-140, knockdown. | 0 | other: melee combo |
| SHIRAFUNE | ability 1 | .38 gap | 10 | dash 430 px/s: tap .16 s (69 px), hold .31 s (133 px); radius 5 | Short ice lunge. 2 charges, 3.25 s refill. Windup .12, recover .16. Knock 180/-75, stun .54 (long). | 0 | dash strike |
| TSUGI NO MAI, HAKUREN | ability 2 | 3.35 | 13 to 24 by charge | beam range 205, half-width 2 to 8; charge .2 to .76 s; grow .12, hold .26 | Narrow frost stream, hold for wide wave. Aim up/down. Knock 140 to 260. Multi-team share .8/.83/.86 (levels 0-2). | 0 | beam |
| SOME NO MAI, TSUKISHIRO / WHITE HAZE / ABSOLUTE ZERO / HAKKA NO TOGAME | super | 16.65 (listed 8.2) | 30 +8/(L-1): 30/38/46/54 | centered radius 45 +9/(L-1): 45/54/63/72 | Ice erupts at once around Rukia. | 1 | area blast |
| WHITE RIBBON SNARE | roster special | 6.1 | 4 + 16 = 20 | reach 126 (mark locked at cast); beats .37 / .53; total .75; zone r 26 | Bind (4 dmg, stun .23, kills 85% of x speed), then ice column (16 dmg, lift 242, knockdown, stun .28). Telegraphed. | 0 | other: ground-mark snare + eruption |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | SODE NO SHIRAYUKI | 1.12 | 1.10 | 1.09 | 2 | - |
| 2 | WHITE HAZE | 1.16 | 1.21 | 1.17 | 4 | - |
| 3 | ABSOLUTE ZERO | 1.19 | 1.32 | 1.25 | 6 | - |
| 4 | HAKKA NO TOGAME | 1.23 | 1.46 | 1.37 | 8 | flies |

## BYAKUYA (bleach)
Blurb: FLASH STEP BEHIND ENEMIES AND CONTROL SPACE WITH PETAL BLADES.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Senbonzakura Combo | combo | - | 4.8 / 4.8 / 5.8 / 8.8 | range 12/12/14/15; windup .053/.053/.073/.09 | 4 sword arcs, knock 48, stun .23. Hit 4 heavy kick knock 260/-140, knockdown. | 0 | other: melee combo |
| SHUNPO | ability 1 | .3 gap | 0 | range 106, min 18, assist 37 | Teleport. 2 charges, 3.5 s refill. Invulnerable .19 s, recover .1 s. No attack. | 0 | other: blink / teleport |
| SCATTER, SENBONZAKURA | ability 2 | 3.1 | 15 +1.8/L: 15 / 16.8 / 18.6 / 20.4 / 22.2 | speed 365, range 274, size 5 +1.25/L | Petal stream, pierce 2 (3 targets). Windup .19, recover .2. Aim up/down. | 0 | projectile (piercing) |
| PETAL WAVE / SENBONZAKURA KAGEYOSHI / SENKEI / SHUKEI HAKUTEIKEN | super | 16.65 (listed 8.6) | 29 +8/(L-1): 29/37/45/53 | kind ki; speed 390/360/455/500; range 410/445/360/410; size 10 +2.3/(L-1); blast radius 49 +9/(L-1) | Petal blades burst on impact. Windup 1.55 s. Senkei = focused fast; Hakuteiken = fast white edge. | 1 | projectile (blast on impact) |
| SAKURASHIGURE | roster special | 6.2 | 5 + 5 + 9 = 19 | reach 148 (mark locked at cast); beats .25 / .40 / .56; total .77; zone r 39 x 34 | Three petal waves over a marked area. Knock 38 fwd, stun .19; waves 1-2 push down 12, final pushes down 138. | 0 | area blast (delayed, marked zone, 3 pulses) |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | SENBONZAKURA | 1.11 | 1.11 | 1.09 | 2 | - |
| 2 | SENBONZAKURA KAGEYOSHI | 1.15 | 1.22 | 1.18 | 4 | - |
| 3 | SENKEI | 1.19 | 1.33 | 1.27 | 6 | - |
| 4 | SHUKEI HAKUTEIKEN | 1.24 | 1.47 | 1.40 | 10 | flies |

## ASTA (black-clover)
Blurb: ANTI-MAGIC SWORDSMAN WITH HEAVY CUTS AND REFLECTING GUARDS.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Demon-Slayer Combo | combo | - | 4 / 4 / 5 / 8 | range 11/11/13/12; windup .055/.055/.08/.10 | Lunge 44/52/44/40. Knock 62, stun .2. Hit 4 heavy kick: knock 270/-140, stun .3, knockdown. fx chakra. | 0 | other: melee combo |
| DEMON-SLAYER RUSH | ability 1 | 3.1 | 17 | dash 460 px/s: tap .2 s (92 px), hold .58 s (267 px); radius 8 | Windup .19, recover .21. Knock 310/-124, stun .34. | 0 | dash strike |
| BLACK SLASH | ability 2 | 3.6 | 15 +1.5/L: 15 / 16.5 / 18 / 19.5 / 21 | speed 390, range 240, size 6 +0.9/L | Anti-magic crescent, pierce 2 (3 targets). Windup .2, recover .23. Aim up/down. | 0 | projectile (piercing) |
| BLACK DIVIDER / BLACK DIVIDER / UNION: BLACK DIVIDER / TRUE UNION: BLACK DIVIDER | super | 16.65 (listed 8.6) | 34 +8/(L-1): 34/42/50/58 | centered radius 53 +10/(L-1): 53/63/73/83 | Instant cleave with huge sword. | 1 | area blast |
| CAUSALITY BREAK | roster special | 5.6 | 16 | reach 43; beat .16; total .43; hit zone r 23 x 22; absorb r 38 | Cut forward (knock 150/-40, stun .29). Removes energy shots (ki/chakra) in radius. Clears own burning. | 0 | other: counter / dispel + strike |
Forms (all reflect while BLOCK):
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | ANTI-MAGIC AWAKENING | 1.08 | 1.13 | 1.12 | 2 | reflects (keeps 10%) |
| 2 | BLACK ASTA | 1.15 | 1.23 | 1.18 | 4 | flies; reflects |
| 3 | DEVIL UNION | 1.19 | 1.32 | 1.27 | 6 | flies; reflects, keeps 15% |
| 4 | TRUE DEVIL UNION | 1.23 | 1.44 | 1.36 | 9 | flies; reflects, keeps 20% |

## YUNO (black-clover)
Blurb: WIND MAGE WHO USES AIR DASHES, SPIRIT FLIGHT AND RANGED SPELLS.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Wind Combo | combo | - | 4 / 4 / 5 / 8 | range 10/10/12/11; windup .042/.042/.067/.087 | Lunge 44/52/44/40. Knock 62. Hit 4 heavy kick knock 270/-140, knockdown. fx steam. | 0 | other: melee combo |
| GALE STEP | ability 1 | .44 gap | 8 | dash 560 px/s: tap .16 s (90 px), hold .3 s (168 px); radius 6 | 2 charges, 3.2 s refill. Windup .085, recover .14. Knock 185/-112, stun .22. | 0 | dash strike |
| TORNADO FANG | ability 2 | 3.0 | 13 +1.4/L: 13 / 14.4 / 15.8 / 17.2 / 18.6 | speed 430, range 290, size 5 +0.8/L | Vortex, pierce 3 (4 targets). Windup .17, recover .18. | 0 | projectile (piercing) |
| SPIRIT STORM / SPIRIT STORM / BOREAS: SPIRIT STORM / STAR MAGIC: SPIRIT STORM | super | 16.65 (listed 8.2) | 27 +6/(L-1): 27/33/39/45 | beam range 270, half-width 8 +2/(L-1): 8/10/12/14; windup 1.55; grow .18, hold .34 | Long wind lance. Knock 470. No crowd-share table. | 1 | beam |
| GALE VORTEX | roster special | 6.7 | 4 + 4 + 11 = 19 | reach 133 (mark locked at cast); beats .22 / .39 / .58; total .81; zone r 42, 34, 34 | Two pulls (4 dmg, pull to center, stun .18), then launch (11 dmg, lift 295, knockdown, stun .32). | 0 | other: pull + launch (marked zone) |
Forms (all fly):
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | SPIRIT DIVE | 1.10 | 1.10 | 1.06 | 2 | flies |
| 2 | SPIRIT OF ZEPHYR | 1.15 | 1.19 | 1.13 | 4 | flies |
| 3 | SPIRIT OF BOREAS | 1.20 | 1.28 | 1.19 | 6 | flies |
| 4 | STAR MAGIC | 1.24 | 1.39 | 1.26 | 8 | flies |

## YAMI (black-clover)
Blurb: BLACK BULLS CAPTAIN WITH A DARK KATANA AND HEAVY GUARD.
| move | button | cd | damage | range/size | effect | unlock | pattern |
|---|---|---|---|---|---|---|---|
| Dark Cloaked Combo | combo | - | 4 / 4 / 5 / 8 | range 12/12/14/13; windup .064/.064/.089/.109 | Slowest, longest reach. Lunge 44/52/44/40. Hit 4 heavy kick knock 270/-140, knockdown. fx ki. | 0 | other: melee combo |
| DARK CLOAKED IAI SLASH | ability 1 | 3.4 | 18 | dash 460 px/s: tap .15 s (69 px), hold .33 s (152 px); radius 8 | Windup .15, recover .24. Knock 295/-95, stun .38. | 0 | dash strike |
| DARK CLOAKED DEATH THRUST | ability 2 | 3.9 | 17 to 25 by charge | beam range 122, half-width 3 to 7; charge .22 to .62 s; grow .12, hold .16 | Hold to compress, release to thrust. Knock 255 to 460. Short range. | 0 | beam (short thrust) |
| DIMENSION SLASH / DIMENSION SLASH / DIMENSION SLASH: EQUINOX / EQUINOX | super | 16.65 (listed 8.9) | 33 +8/(L-1): 33/41/49/57 | kind ki; speed 550, range 460, size 8 +2.5/(L-1); blast radius 29 +7/(L-1): 29/36/43/50 | Long dark crescent, bursts on impact. Windup 1.55 s. | 1 | projectile (blast on impact) |
| BLACK MOON | roster special | 6.2 | 21 | reach 48; beats .15 / .42; total .64; absorb r 34 (all shots) from .15 to .42; hit zone r 34 x 22 | Opens dark field that deletes any shot (all kinds), then slash: knock 170/-55, stun .32. First beat does no damage. | 0 | other: counter field + strike |
Forms:
| L | name | speed | dmg | knock | reach | other |
|---|---|---|---|---|---|---|
| 1 | DARK CLOAK | 1.06 | 1.14 | 1.10 | 2 | - |
| 2 | MANA ZONE | 1.11 | 1.24 | 1.20 | 4 | - |
| 3 | BLACK MOON | 1.14 | 1.34 | 1.28 | 7 | reflects, keeps 15% |
| 4 | SURPASS YOUR LIMITS | 1.18 | 1.46 | 1.38 | 11 | reflects, keeps 20% |
Yami never flies.

---
## Team ultimate (teamUlt.ts)
Name: team combo ("Naruto calls his teammates"). Only Naruto can lead. Not a move of these 9 heroes, but some join it.
- Start: leader Naruto has ultimate ready; press ABILITY + KICK + BLOCK (no ally calls already). At least one ally needed.
- Allies who answer: alive, same team, ultimate ready (level >= 1, off cooldown), not knocked down or flinching, not carried, and super is a NON-centered bomb or a fist. So from these 9: Ichigo, Byakuya, Yami can join. Zoro, Sanji, Rukia, Asta (centered bombs) cannot. Law, Yuno (beam supers) cannot.
- Stack order, bottom up: Naruto, Ichigo, Luffy, then others by id. Max 4 heroes. 30 px between heroes.
- Gather: up to 1.8 s. Allies fly in (Ichigo 1300 px/s, Luffy 1100, others 900). Late ones are left out.
- Charge: min 0.5 s after gather, auto release at 1.55 s (ULT_WINDUP). Leader lets go to fire.
- Volley: one projectile (kind chakra, tier 2), speed 620, size 12 + 5 per extra member + 6 x charge fraction. Range 4000.
- Blast: damage = sum of every member's super blast x 0.75 x (1 + 0.25 x charge fraction). Radius = max member radius x 1.2 + 14 per extra member. Knock = max x 1.15. Shake 0.9 + 0.2 x members.
- Costs: every member's ultimate goes on full cooldown (16.65 s). A failed call costs nothing.
- Clash: tier-2 like any ultimate. Meets enemy ultimate: big blast radius 440, damage 380, knock 1500, break radius 64.
- Pattern: other: multi-hero combined projectile (summon-like team call).

## Roster specials summary (rosterSpecials.ts + rosterSpecial.ts)
Chord: PUNCH + ABILITY (KICK not held). Also exists for default fighter (SHOULDER CHECK, cd 4.4), Vegeta (ROYAL KNUCKLE) and Jiren (PRIDE STRIKE); not these 9.
Marked specials (law, rukia, byakuya, yuno) lock the target point at cast so rivals can step out. Others anchor in front at reach x 0.55.
Cooldown (s): zoro 5.7, sanji 5.7, law 6.8, ichigo 5.3, rukia 6.1, byakuya 6.2, asta 5.6, yuno 6.7, yami 6.2. All start at cast. Details in each hero table.

## Pattern index
- projectile: Phoenix (zoro), Getsuga (ichigo), Senbonzakura (byakuya), Black Slash (asta), Tornado Fang (yuno); supers of Ichigo, Byakuya, Yami (blast on impact).
- dash strike: Oni Giri, Collier, Zangetsu Rush, Shirafune, Demon-Slayer Rush, Gale Step, Iai Slash; Lion's Song.
- area blast: supers of Zoro, Sanji, Rukia, Asta (centered, instant).
- beam: Room (law), Hakuren (rukia), Death Thrust (yami); supers of Law, Yuno.
- blink: Shambles (law), Shunpo (ichigo, byakuya).
- buff / summon / transform: none as a move. Transform = form ladder via power orb (stat multipliers + form HP layer).
- other: melee combos, Concasse Barrage (flurry), Air Launch (ichigo), Takt, Syzygy, White Ribbon Snare, Sakurashigure, Gale Vortex, Causality Break, Black Moon, team combo.

HEROES: zoro, sanji, law, ichigo, rukia, byakuya, asta, yuno, yami
MOVES: 48 (47 hero rows = 9 combos + 9 ability 1 + 9 ability 2 + 9 supers + 9 roster specials + Ichigo Zangetsu Rush + Ichigo Air Launch; plus 1 team ultimate)
