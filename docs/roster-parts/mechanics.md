# Brawlkai 2D: mechanics survey (read from source)

Source: `C:\Users\Bhagath\OneDrive\Desktop\SUPAFIGH` (read only). Numbers copied from `src/sim/*`. Units: px, s, px/s. Tile = 16 px. Sim = 60 Hz, `DT` = 1/60.
Conversion hint for 3D: 16 px = 1 tile. Fighter body = 10 x 22 px (crouch 14, roll 12). Pick one metre scale in 3D and convert every px value with it.

Notes on source quality:
- `GAME_DESIGN.md` is old. It lists grapple, riot shield, smoke, sticky bomb and teleport pads. These do NOT exist in `data/weapons.ts`. It also has no BLOCK button. Code wins.
- `HEALTH_MULT = 2`. `MAX_HP` = 200, not 100. Weapon damage numbers below are raw and are not scaled by HEALTH_MULT.
- Train map: the code has the tunnel hazard only. The "moving roofs" of GAME_DESIGN are not in the map file.
- `powerBias` in map data is unused (CLAUDE.md says so).

## 1. Mechanics table

Column "3D sim": yes = needs sim code, no = not needed, visual = render only.

| # | Mechanic | How it works (numbers) | File | 3D sim |
|---|---|---|---|---|
| M1 | HP | `MAX_HP` 200. Hero `stats.hp` values listed: naruto 100, sasuke 108, luffy 140, goku 95 (scaling vs MAX_HP not checked). Trainer (Ash) 24 HP. Damage rounded to 0.1. | constants.ts, data/heroes.ts | yes |
| M2 | Damage formula | `base x (1 + (falloff-1) x distFrac) x mult`. Mods: glassJaw x3 (not drain), underdog (M45), vampires. Blocked hits: see M9. | combat.ts | yes |
| M3 | Hit pipeline | `applyHit`: skip if gone/untouchable; super-guard blocks all (unless `breakSuperGuard`); corpses get shoved (kb x0.7, spin); `invuln` blocks unless `ignoreInvuln`; friendly fire check; Ultra Instinct dodge; block check; form layers absorb; emit `hit`; kill or knockback + stun. | combat.ts | yes |
| M4 | Knockback and launch | `v.vx += kbX x knockMul`, `v.vy += kbY x knockMul`. Knockdown only if `hit.knockdown` and `knockMul >= 0.6` (or explosion). Juggernaut knockMul 0.35. Blasts push at an angle biased up (-0.6). | combat.ts, explosion.ts | yes |
| M5 | Stun / flinch | `flinch` state for `hit.stun` s (a later shorter stun never shortens it). Knockdown min 0.45 s (`KNOCKDOWN_TIME`), stands when speed < 30, then 0.25 s invuln. Fist stun 0.2-0.3. Chidori stun 1.0. Kirin 1.5. Air launch 1.6. Guard break 1.2. Parry stagger 0.45. | combat.ts, fighter.ts | yes |
| M6 | Melee combo | Fists: punch 4, punch 4, punch 5, kick 9 (knockdown). Attack pressed after 50% of windup queues next hit. Combo timer 0.3 s. Weapons have 1-3 hit combos with durability (knife 40, machete 30, bat 25, pipe 35, katana 40, chair 4, sledge 15). | data/weapons.ts, fighter.ts | yes |
| M7 | Kick | Own button. dmg 9, kb 270/-150, stun 0.3, knockdown, windup 0.08, active 0.09, recover 0.24, range 13, cooldown 0.55. Can cancel a swing after its active frames. | data/weapons.ts (KICK) | yes |
| M8 | Air kick | Kick while airborne: dmg 11, kb 290/-120, active 0.42, windup 0.05. Forward speed min 170. | data/weapons.ts, fighter.ts | yes |
| M9 | Guard / block | Hold BLOCK. Frontal melee/kick/bullet/explosion only. Chip 15% (30% heavy: hero moves, supers, explosions). Pushback 25% horizontal. Blockstun 0.12 + 0.006 x dmg, max 0.35. Guard meter 100: cost 1 x dmg (1.8 heavy, 2 kick). Regen 25/s after 1 s idle. Break: meter 0 gives 1.2 s stun, meter refills to 50. Fire, drain, hazards, falls, splat, bodyslam, throw go through. No walking while guarding. Clones never guard. | constants.ts (BLOCK), combat.ts | yes |
| M10 | Perfect block (parry) | First 0.12 s of a guard press; only 50% of those parry. Parry costs nothing and staggers a melee attacker within 40 px for 0.45 s. | constants.ts, combat.ts | yes |
| M11 | Roll | Down while running. 200 px/s for 0.4 s (slows 35%), i-frames 0.3 s, body 12 high. Jump out of roll after 0.15 s. Rolling puts out fire (burn decays x3.5). | fighter.ts | yes |
| M12 | Dodge (hero) | Ultra Instinct auto dodge: 62% chance per incoming hit, cooldown 0.45, sidestep 30 px, 0.32 s untouchable, then 1.1 s counter window (melee x1.3, blink charge back). Air guard: see M33. | data/heroes.ts (UI_DODGE) | yes |
| M13 | Dive | Down in air while moving. vx 230 (or faster), vy -130, max 1.2 s, lands into a roll. Body 12 high. | fighter.ts, constants.ts | yes |
| M14 | Wall slide | Press into wall while falling: max fall speed 150. | constants.ts | yes |
| M15 | Wall jump | vx 190 away, vy 320 up, 0.16 s air-control lock. Not twice off the same wall side before landing. Refills the air jump. | fighter.ts (airJump) | yes |
| M16 | Double jump | 1 extra air jump, vy 300; keeps horizontal speed. Refresh on land and on wall jump. | constants.ts | yes |
| M17 | Jump / run / physics | Run 118, crawl 45, jump 335 (cut x0.45 on early release), coyote 0.09 s, jump buffer 0.11 s, gravity 1000, max fall 540, climb 82. Ground accel 1500 / decel 1900, air 950 / 300. | constants.ts | yes |
| M18 | Sprint | Double-tap a direction within 0.25 s. x1.45 speed, 0.18 s ramp, 0.35 s cooldown after. Ends when direction released. Flying: double-tap Up/Down = vertical rush. | constants.ts, fighter.ts | yes |
| M19 | Drop-through | Double-tap Down: first tap released within 0.25 s, second within 0.3 s. One-way platforms. | constants.ts | yes |
| M20 | Ladder climb | Up/Down at a ladder tile. | fighter.ts | yes |
| M21 | Ledge grab | Walk into a ledge while falling (hand reaches 2 px past body, +-4..9 px of head height). Needs free space above. Climb 0.18 s. | fighter.ts | yes |
| M22 | Crouch / crawl | Body 14 high, crawl 45 px/s. Crawl spaces on the test map. | fighter.ts | yes |
| M23 | Grab and throw | Interact near enemy (range 14 px + half width, same height +-10, in front). Not on rolling, diving, invuln, super-guard fighters. Hold max 1.6 s. Attack/Interact = throw (330 px/s, vy -170; Up = lob vy -360 at x0.55; Down = vy 160). Kick = knee 5 dmg, 3 knees then auto throw. Throw dmg 4. Thrown body hits others: 9 dmg (bodyslam, kb 200/-140). Victim mashes any button: 7 presses = escape. | data/weapons.ts (GRAB), fighter.ts | yes |
| M24 | Splat / fall damage | Thrown body hits wall faster than 210: `(v-210) x 0.07 + 3`. Lands faster than 470: `(v-470) x 0.08 + 4`. | fighter.ts | yes |
| M25 | Crash-through platforms | Flinched/knocked fighter lands on a one-way platform with vy >= 400: breaks 3 tiles (half-width 1), keeps 55% speed, takes 6 dmg, `crash` event. Platforms return after 10 s (4 s on map `fastRegenRows`). Normal moves never break them. | constants.ts (CRASH), world.ts | yes |
| M26 | Power orb | Hero pickup (rare). Spawn: first at 9-15 s, then every 13-19 s, max 2 on ground, at map `P` spots (else weapon spawns). Each orb = +1 form level and +1 form-health layer. Non-hero: 12 s boost (speed x1.12, dmg x1.2, knock x1.15). Needs `heroPowers` on (lobby default on). | world.ts, data/heroes.ts | yes |
| M27 | Forms | Each hero has 4 forms (Ash 3 evolutions). Per form: speedMul, damageMul, knockMul, reach. No timer. Start form option per slot (D80). | data/heroes.ts | yes |
| M28 | Form health | Layer = 30 x HEALTH_MULT = 60 HP x hero `formHpMul`. Damage drains layers first; form ends when all are gone. Fall, water, drain skip the layers. Chip damage on guard also drains layers. | data/heroes.ts, combat.ts | yes |
| M29 | Power-up chord | BLOCK + PUNCH within 0.12 s. Ready 6 s after round start or last orb. 0.8 s windup (cannot be hit), jump to HIGHEST banked level, burst radius 70, knock 360 / up 160, no damage. | data/heroes.ts (POWER_UP) | yes |
| M30 | Super / ultimate | ABILITY + KICK within 0.1 s; needs a transformed hero. ONE recharge for all heroes: `ULT_COOLDOWN` 16.65 s. ONE wind-up: `ULT_WINDUP` 1.55 s (centered blasts: none). A hero who starts transformed starts with the ultimate empty. During charge: super-guard (no damage, stun, knockback, burn) except the ult-vs-ult blast. Blast area: full damage inside 55% radius, easing to 50% at the rim. | data/heroes.ts, constants.ts, hero.ts | yes |
| M31 | Hero ability 1 / 2 | Ability 1 = ABILITY key. Ability 2 = KICK key (heroes only). Per hero (see roster parts): Goku blink / Kamehameha, Naruto Rasengan / clones, Luffy Pistol / Gatling, Sasuke Chidori / Fireball (+ Amaterasu form 3+), Ash partner orders. Charges, cooldowns in `data/heroes.ts`. | data/heroes.ts, fighter.ts | yes |
| M32 | Roster special | Each non-legacy hero and the scrapper has one extra special with its own timing (scrapper SHOULDER CHECK reach 32, cooldown 4.4; vegeta, jiren, zoro, sanji, law, ichigo, rukia, byakuya, asta, yuno, yami). 12 entries. | data/rosterSpecials.ts, rosterSpecial.ts | yes |
| M33 | Air launch combo | Two combo punches in a row on the same enemy, then launch button. Cooldown 4 s. Lift vy -400, drift 230, dmg 6, stun 1.6. Follow: slingshot (Naruto), pull (Luffy), blink (Goku, Ichigo). Victim can air guard (BLOCK within 0.4 s): parry chance 0.85, x0.65 per reversal, max 4 reversals. | data/heroes.ts (AIR_LAUNCH), fighter.ts | yes |
| M34 | Ranged clash | Hero ranged attack caliber = tier x 10 + form (super = 2, ability = 1; plain bullets = 0, never clash). Higher caliber flies on; a beam is cut. Equal: both die, blast radius = max(radii) x 1.25, dmg = average, knock 520. | clash.ts, data/heroes.ts (CLASH) | yes |
| M35 | Ultimate clash | Two tier-2 shots always clash: radius 320, dmg 260, knock 1150, hits even super-guarded. Reach 34 px, also if they spawn crossed (<= 340 px). Combo volley clash: radius 440, dmg 380, knock 1500. Credit to the bigger attack. | clash.ts, data/heroes.ts (ULT_CLASH) | yes |
| M36 | Orb clash | Rasengan / Chidori orbs meet: both thrown back 560 px/s, lift -240, stun 0.5. Clone vs real: only the clone flies (460 / -180). | data/heroes.ts (ORB_CLASH) | yes |
| M37 | Giant avatars | Susanoo (Sasuke form 3 and 4: arrow ultimate; form 4 = Perfect Susanoo, "Indra's Arrow") and Kurama (Naruto form 4 Bijudama, Kurama mode). In sim: only launch/pivot offsets, shot speed (arrow x1.8) and range 4000 px (whole map). Camera uses `spiritBounds`. Aim lean is computed for the sprite. Body is art, not a hitbox (no avatar hit code found). | data/heroes.ts, hero.ts | visual (+ aim / launch point) |
| M38 | Flight | Goku: hold Up in every form. Others: final forms only (`flies`). Jump after the double jump to take off. Speed 120, accel 1000, liftoff 70, sprint x2. Up climbs, Down descends, lands to end. Block ends flight. | data/heroes.ts (HOLD_FLY), fighter.ts | yes |
| M39 | Stamina | Metered flight only (Luffy Gear Fourth): max 100, drain 18/s (40/s rush), min start 30, regen 45/s on ground. No general stamina in the game. | data/heroes.ts (STAMINA) | yes |
| M40 | Reflect | Guard in Luffy forms throws shots back. Damage kept 0.1 default, form values 0.5 / 0.4 / 0.25. Base Luffy: 0.3 s timed window, keeps 0.5. Reflected ultimates keep >= 0.4 and fly x1.5 faster. Reflect costs 50% guard drain. | data/heroes.ts (REFLECT), projectile.ts | yes |
| M41 | Shadow clones / partners | Naruto clones are real fighters in reserved slots after the players (`master` id). They never guard, never hurt master, damage scaled, credit goes to master, vanish when master dies. Ash partners: 8 species (charmander, squirtle, bulbasaur, pikachu, froakie, treecko, riolu, gible), evolve with orbs, mount / ride, recall to ball. | world.ts, hero.ts, pokemon.ts | yes |
| M42 | Team combo ultimate | Naruto with ULT ready presses ULT + BLOCK: allies with ULT ready fly in (<= 1.8 s), stack (max 4), charge 0.5-1.55 s, one merged tier-2 volley: speed 620, dmg x0.75 (+ charge). Each ally spends its ult. | teamUlt.ts | yes |
| M43 | Wall walk | Naruto and Sasuke only: toward wall + Up. | data/heroes.ts, fighter.ts | yes |
| M44 | Teams | Team 0 = solo (key 100 + id). Teams 1+ share a key. Friendly fire off by default (lobby option). Juggernaut and Gun Game force solo. Co-op: humans team 1, bots team 2. | combat.ts, match.ts | yes |
| M45 | Underdog rule | Smaller team deals x(1 + 0.45 x extra), takes damage / (1 + 0.7 x extra). `extra` = biggest rival team size minus own. Melee, kick, bullet, explosion only. Clones do not count. | constants.ts (UNDERDOG), combat.ts | yes |
| M46 | Round (Brawl) | 3 s frozen countdown (3, 2, 1; FIGHT flash 0.6 s). Round ends 0.9 s after only one team lives. Banner 2.6 s. Match end screen 9 s then auto reset. Last two teams down within 0.25 s draw. If all die, last two to fall draw. | match.ts | yes |
| M47 | Brawl scoring | Placement points: last place 0, each place above +1. Teams count once. Same-tick deaths share the lower place. Lobby default `roundsToWin` 5 (0 = no end). After the last round the highest points win; tie = extra rounds (overtime). | constants.ts, data/brawl.ts, match.ts | yes |
| M48 | Sudden death (Brawl) | Default 75 s into a round (0 = never). Level 1: everyone revealed to bots. Level 2 (+15 s): 2 HP/s drain on all, ignores invuln. | match.ts, world.ts | yes |
| M49 | Mode: Brawl | Rounds, last team standing, ghosts, instant replay of the final kill. Map "random" rotates a seeded shuffle, each map once. | match.ts | yes |
| M50 | Mode: Deathmatch | Timed (default 180 s). Respawn 2.5 s. +1 per kill, -1 per suicide. Bounty kill +1 extra. Time up: leader wins; tie = overtime, next lead wins. | match.ts | yes |
| M51 | Mode: King of the Hill | Hill 80 x 48 px rect at the spawn/weapon point nearest map centre. Team alone inside scores 1 point per second (whole seconds). Contested = no score. Target 60 (cfg). Respawn 3 s. | match.ts | yes |
| M52 | Mode: Juggernaut | Random start (seeded). Juggernaut: 400 HP, knockMul 0.35, minigun 400 ammo. +1 for juggernaut kill; killing him makes you juggernaut, +1. Target 10. If he dies to env, a random living fighter takes it. Solo only. | match.ts | yes |
| M53 | Mode: Gun Game | Ladder of 12: pistol, uzi, revolver, shotgun, smg, rifle, flaregun, sniper, minigun, bazooka, grenade, knife. Kill = next level. Melee kill drops victim one level. Kill with the last weapon (knife) wins. No pickups, no weapon spawns, auto re-arm when empty. Respawn 2.5 s. | match.ts | yes |
| M54 | Mode: Co-op Survival | Humans vs bot waves. Lives 3 + 1 per human, shared. Respawn 4 s. Revive: hold Interact within 18 px for 1.5 s, returns at 50 HP and refunds the life. Wave n: min(bots, 1+n) bots, HP 100 + 8n, weapons from wave 2. Boss every 5: HP 250 + 40n, knockMul 0.35, minigun (bazooka from wave 10). Break 4 s, medkit drops after each wave. Win at wave 15. Lose when all humans are down and no respawn is queued. | match.ts | yes |
| M55 | Respawn | Fresh fighter at the spawn farthest from living enemies (+ random 0-40). Protection `RESPAWN_PROTECTION` 1.5 s. Round-start spawn protection 0.6 s. Brawl: no respawn (ghost instead). | world.ts, constants.ts | yes |
| M56 | Fall death | Kill plane = map height + `killMargin` (24-48 px; default 48). Also x < -160 or beyond width + 160. Default: fall death on. Off (`fallDeath` false): thrown back in over a safe column, 10 HP (never below 1), 1 s invuln, 0.3 s stun, vy 140. Clones always poof. Co-op bots still die. | fall.ts, constants.ts | yes |
| M57 | Water kill | Water tile = instant kill (`water` cause), puts out fire. Bypasses form layers. | fighter.ts | yes |
| M58 | Kill credit | Direct attacker gets the kill. Env death within `LAST_HIT_CREDIT` 6 s of the last hit credits that attacker (`env` flag). No credit = suicide. Clone and partner kills credit master. | combat.ts | yes |
| M59 | Bounty | Single leader (Brawl: points x100 + kills; DM: kills - suicides; Juggernaut: the juggernaut) wears a crown. Ties = none. Kill him: `bounty` event, stat, +1 point in Deathmatch. | match.ts | yes (rule); crown visual |
| M60 | Multi-kill / slow-mo | 2+ kills by one fighter within 90 ticks (1.5 s): event + 0.9 s at 20% speed. Final kill: 1.5 s at 20%. Optional impact slow-mo (cfg): hit dmg >= 28 (or kb >= 650 and dmg >= 10) 0.45 s at 35%; any kill 0.8 s at 25%; crash speed >= 550; cooldown 90 ticks. Only timeScale changes; sim stays exact. | match.ts | no (pace only; keep deterministic) |
| M61 | Chaos modifiers | CHAOS on: one card per round, seeded by cfg.seed + round, never the same twice in a row. Plus an always-on list. 10 cards (M62). | match.ts, data/modifiers.ts | yes |
| M62 | Modifier cards | LOW GRAVITY (gravity x0.5). BIG HEADS (render only). GLASS JAW (all damage x3 but drain). NO GUNS (gun weapons removed from spawns). EXPLOSIVE PROPS (crates spawn as barrels). TURBO (infinite speed boost, x1.45). ARMORY (weapon rate x3). VAMPIRES (attacker heals 50% of damage dealt). BOUNCY BULLETS (4 bounces, not flame/rocket). FIRESTORM (fire falls every 0.6-1.6 s at random x, vx +-30, vy 80). | data/modifiers.ts, world.ts, combat.ts, projectile.ts | yes (BIG HEADS visual) |
| M63 | Ghosts (Brawl) | Dead rise as ghosts after 1.2 s (default on, lobby option). Fly 110 px/s anywhere. Poltergeist on Attack/Kick/Interact, cooldown 8 s (first 2 s): within 52 px shoves props 240, items 220, fighters 140 (corpses 220), shakes chandeliers loose. No direct damage. Last-attacker credit applies. | fighter.ts, constants.ts | yes |
| M64 | Corpses | Death: ragdoll tumble, body 10 high, all weapons drop (not in Gun Game), corpses can be shoved by hits. | combat.ts, fighter.ts | yes (physics) |
| M65 | Awards | End of match, max 5, one per fighter, priority order: MVP (kills x3 + roundsWon x2 + dmg/50), DEMOLITION EXPERT (explosive kills), PYROMANIAC (fire kills), BARE KNUCKLES (>1 melee kills), LANDSCAPER (env kills), DAMAGE DEALER (>50 dmg), BUTTERFINGERS (suicides), SURVIVOR (0 deaths), PACIFIST (<20 dmg), PUNCHING BAG (most deaths). | awards.ts | yes (pure) |
| M66 | Stats | Per fighter: kills, deaths, suicides, damage, roundsWon, explosiveKills, fireKills, meleeKills, envKills, bounties. Chip and throw-in damage count. | match.ts | yes |
| M67 | Burning | Ignite: touch fire patch +2.5 s, max 6 s, 7 dmg/s (applied in 0.25 s chunks, kind `fire`, ignores invuln). Roll or grounded knockdown: decay x3.5. Water or medkit removes. Spreads by touch (1.5/s chance, 2 s). Black flames (Amaterasu) use hero dps and do not spread. Super-guard blocks ignite. | fire.ts, data/weapons.ts (FIRE) | yes |
| M68 | Fire patches | Spawn from molotov, flamer, blasts, burning tiles. Fall, then burn 3.5-6.5 s. Max 140 at once. Damage props, light wood below. Water kills them. | fire.ts | yes |
| M69 | Burning tiles | Wood and wood-platform tiles burn 3.2 s (x0.8-1.2), spread 0.55/s to each of 4 neighbours, then collapse (60% leave a fire patch). | fire.ts | yes |
| M70 | Explosions | Radius, dmg, knock, breakRadius, fire patches, shake. Fighter damage share `0.2 + 0.8 x k` (k = 1 - dist/r, 6 px pad); wall cover x0.35. Knock `knock x (0.35 + 0.65 x k)`. Always stun 0.3, knockdown if push > 0.2, ignores invuln. Items shoved; live bombs chain after 0.08-0.2 s; props pushed and damaged `dmg x (0.3 + 0.9k)`; glass and wood inside breakRadius break. Area blasts (supers): core/edge rule. | explosion.ts | yes |
| M71 | Props | Dynamic bodies: standable (one-way top), pushable, carryable, shootable. crate 14x14 hp 40, drops weapon 45%, burn 6/s. barrel 12x16 hp 30, fuse 0.12, blast r58 dmg 80 knock 460 fire 4. gas 8x13 hp 14, fuse 0.75, flies like a rocket, blast r38 dmg 45 fire 8. tnt 12x12 hp 20, blast r52 dmg 75. chandelier 28x12 hp 8, hangs; when shot loose it falls, crush 70, cannot be carried. Crushers destroy props (999). | data/props.ts, prop.ts | yes |
| M72 | Carry prop | Interact next to a prop lifts it (speed x0.8). Attack/Interact/Kick throws: 320 / -150. A thrown prop faster than 160 hits for 14 (kb 260/-160). Prop takes 8 on hit. States that can carry: normal, crouch, aim, flinch. | data/weapons.ts (CARRY), prop.ts | yes |
| M73 | Weapon spawns | 80% of map weapon spawn points stocked at start. New drop every 5-9 s (divided by rate), max 22 items, weighted by `spawnWeight`. Rate setting 0 / 1 / 2 (ARMORY x3). Drop falls from 36 px above. | world.ts | yes |
| M74 | Inventory | 5 slots: MELEE, SIDEARM, HEAVY, THROWABLE, GADGET. Start with fists. Auto pickup on empty slot or ammo merge. Interact swaps (drops old, 0.6 s no-repick). Cycle key rotates slot. Range 12 px. Empty guns toss and vanish after 5 s. All drop on death. | world.ts, item.ts, fighter.ts | yes |
| M75 | Guns | Hold Attack to aim; auto fires while held, semi on release, tap = hip shot. Aim sweep 2.7 rad/s max, limit 1.45 rad, memory 0.45 s. No reload (scavenge). Recoil pushes shooter. Bullets are swept rays each tick (D8), ricochet off metal/steel/conveyor (80% per bounce, 2 bounces), pass thin wood (x0.75 dmg) and glass (breaks, x0.85). | data/weapons.ts, projectile.ts | yes |
| M76 | Weapon class: melee | knife (9/9/15, spawn weight 6), machete (13/13/20), bat (12, 17 knockdown), pipe (11/11/16), katana (16/16/24, reach 17-19), chair (22, 4 uses), sledge (34, move x0.85). | data/weapons.ts | yes |
| M77 | Weapon class: sidearm | pistol 15 dmg, 4.5/s, 14 ammo. revolver 32, 1.8/s, 6. uzi 7, 13/s, 40. flaregun 10, 1.2/s, 3 (ignites, burns wood). | data/weapons.ts | yes |
| M78 | Weapon class: heavy | shotgun 8 x 8 pellets, 1.25/s, 6. smg 9, 10/s, 45. rifle 13, 8/s, 36. sniper 75, 0.9/s, 5, laser, pierce 2. minigun 7, 18/s, 160, spin-up, move x0.55. flamer 2, 22/s, 140, pierce 4, ignites. bazooka 20 + blast r52 dmg 70, 0.8/s, 3, move x0.85. | data/weapons.ts | yes |
| M79 | Weapon class: throwable | grenade (3, cook fuse, blast r48 dmg 75). molotov (2, impact, 10 fire patches). C4 (2, sticks, Attack again detonates, r60 dmg 90). mine (2, arms 0.9 s, trigger 0.22 s fuse, r40 dmg 70). Hold Attack to aim and cook; power 0.55 to 1 over 0.45 s. A cooked grenade drops at the feet if held too long. | data/weapons.ts, item.ts | yes |
| M80 | Weapon class: gadget | medkit +50 HP, cures fire, own key V. jetpack 3.5 s fuel, hold jump, vy toward -175. | data/weapons.ts, fighter.ts | yes |
| M81 | Powerups | speed 10 s x1.45. strength 12 s x1.7 melee dmg (knock x1.35). bullettime 5 s: world x0.4 speed, owner acts twice per tick. Applied on touch, no slot. | data/weapons.ts, world.ts | yes |
| M82 | Tossed weapon | A thrown weapon item hits for 9 (kb 140/-70, stun 0.25) while speed >= 140. | data/weapons.ts (TOSS), item.ts | yes |
| M83 | Status effects (all) | burning (M67), flinch/stun (M5), knockdown, blockstun, guard break, grabbed, super-guard, invuln, speed boost, strength boost, bullet time, form layers, clone link (master), air-launched (airT). No poison, freeze or slow debuff outside hero moves (Rukia "bind" is a hero move). | various | yes |
| M84 | Map gimmick engine | Movers (elevator, hook, girder, platform, cart; one-way top, carries riders), hazards (crusher, laser, tunnel, fissure: off, warn, on cycle), gravity zones (optional toggle), supply drops, waves, cannons, conveyor tiles (45 px/s). | gimmicks.ts | yes |
| M85 | Tile materials | concrete, metal (ricochet), brick, wood (bullet pass, flammable), glass (breaks), one-way wood/metal platform, ladder, dirt, water (kill), steel (ricochet), conveyor L/R. | map/tiles.ts | yes |
| M86 | Replay | Brawl round = intents per tick; final kill re-simulated deterministically. | replay.ts | no (optional) |
| M87 | Bots | Bots press the same `Intent`. Difficulty easy / normal / hard / expert. Nav graph from simulated maneuvers. | src/ai | yes (own work item) |
| M88 | Netplay | Authoritative server, snapshots, client prediction. | src/net, server | no (later) |

## 2. Map hazard table

All maps are 16 px tile ASCII grids with 10 `S` spawns. Gimmick units: x, y, w, h in tiles; times in s; speeds px/s. Fall death applies everywhere unless noted. Hazard damage uses `applyHit` kind `hazard` (ignores i-frames).

| # | Map (id) | Gimmick / hazard | Behaviour (numbers) | Portable to 3D |
|---|---|---|---|---|
| H1 | Test Arena (test) | Practice features | Ladders, one-way platforms, ledge block, crawl space, glass wall, thin wood wall, metal ricochet block, props on every floor. No gimmick. | yes |
| H2 | Neon Rooftops (rooftops) | Heli supply drops | Crate falls every 14-22 s at x tiles 8, 24, 39, 52, 68; loot from minigun, bazooka, sniper, rifle, flamer, bullettime. Starts at 60 px/s down. | yes |
| H3 | Night Train (train) | Tunnel | Rect 2 x 0.44 tiles sweeps 100 tiles right over 1.6 s, every 14.6 s (off 13), warn 2 s, first at phase 3. Dmg 25, kb 420/-160. Duck under it (crouch height). | approximate |
| H4 | Factory (factory) | Conveyors | 31 left + 31 right belt tiles, push 45 px/s on bodies, items, props. | yes |
| H5 | Factory | Crusher A | 6 x 6 tiles at (32,26). On 1.2, off 4, warn 1. Dmg 999 (instant kill). Props destroyed. | yes |
| H6 | Factory | Crushers B and C | 2 x 4 tiles at (27,28) phase 2 and (40,28) phase 0.5. On 0.8, off 3.5, warn 0.8. Dmg 999. | yes |
| H7 | Factory | Crane hook | Mover 3 x 6 at (10,6). Path 46 tiles right, 45 px/s, pause 1.5 s. One-way top, carries riders. | yes |
| H8 | Construction Site (construction) | Swinging girder 1 | Mover 4 wide at (29,2), pendulum length 150 px, amp 0.55 rad, period 4.2 s. Rideable. | yes |
| H9 | Construction Site | Swinging girder 2 | (44,2), length 120, amp 0.6, period 3.6 s. | yes |
| H10 | Construction Site | Flammable scaffold | 12 wood tiles burn and collapse (M69). Kill margin 40 (bottomless foundation pit). | yes |
| H11 | Casino (casino) | Chandeliers | 3 `l` props, hp 8, hang until shot or poltergeist-shaken, then fall: crush 70 dmg. Also 18 wood tiles, 10 glass tiles. | yes |
| H12 | Casino | Elevator | Mover 2 x 6 at (19,32), stops at y-10 and y-24 tiles, 45 px/s, pause 1.5 s. | yes |
| H13 | Harbor Docks (docks) | Deadly water | 108 water tiles: instant kill, put out fire. Kill margin 24. | yes |
| H14 | Harbor Docks | Crane hook | Mover 4 x 8 at (16,12), path 38 tiles right, 40 px/s, pause 2 s. | yes |
| H15 | Harbor Docks | Wood decks | 36 wood tiles (flammable, bullets pass). | yes |
| H16 | Office Tower (office) | Elevator | Mover 4 x 6 at (33,38), stops at -9, -18, -27 tiles, 55 px/s, pause 1.2 s. | yes |
| H17 | Office Tower | Shatterable windows | 80 glass tiles: break by shot, blast, or thrown body. Kill margin 40. | yes |
| H18 | Office Tower | Server-room fire | 59 wood tiles burn and spread fire (M69). No timed hazard. | yes |
| H19 | Secret Lab (lab) | Low-gravity switch | Zone 22 x 25 tiles at (25,7), gravity x0.4, on 8 s / off 8 s. | yes |
| H20 | Secret Lab | Floor lasers | 2 lasers 1 x 3 at (24,29) and (47,29, phase 2.5). On 2, off 3, warn 0.8. Dmg 25, kb x160. | yes |
| H21 | Secret Lab | Wall lasers | 2 lasers 1 x 8 at (15,14, phase 1) and (56,14, phase 3). On 1.5, off 4, warn 0.8. Dmg 20. | yes |
| H22 | Abandoned Mine (mine) | Runaway minecarts | 2 carts 2 x 12: (2,31.25) right, (71,31.25) left, path 28 tiles, 150 px/s, pause 2.5 / 3.5, first departure 5 s / 6.5 s. Hit dmg 30, kb 320 (knockdown, 0.6 s per-fighter cooldown). Carts are rideable platforms. | yes |
| H23 | Abandoned Mine | TNT | 5 `t` props (blast r52 dmg 75, chain). | yes |
| H24 | Abandoned Mine | Lake | 18 water tiles kill. | yes |
| H25 | Leaf Forest (leaf) | Swinging canopy platform | Mover 3 wide at (38,1), length 80, amp 0.6, period 5 s. | yes |
| H26 | Leaf Forest | Wall-jump trees | Giant tree walls (wall jump, wall-walk heroes). 32 wood tiles flammable, 2 TNT, 2 `l` props, 1 orb spot. | yes |
| H27 | Grand Line Ship (ship) | Waves | Every 6-11 s: loose props +-70 px/s, items x0.8, grounded standing fighters x0.35 nudge. Random direction. | approximate |
| H28 | Grand Line Ship | Cannons x2 | At (7,14) facing right and (72,13) facing left. Interact at the breech fires. Cooldown 5 s. Ball speed 320, gravity 380, range 900, hit dmg 30, blast r40 dmg 40 knock 420. | yes |
| H29 | Grand Line Ship | Swinging platforms x2 | (24,9) and (52,9), 3 wide, length 64, amp 0.5, period 4.5 s. | yes |
| H30 | Grand Line Ship | Sea | 330 water tiles kill. Kill margin 40. | yes |
| H31 | Alien Planet (alien) | Low-gravity fields | Two zones 21 x 29 tiles: (16,3) gravity x0.5 and (39,3) gravity x0.42. | yes |
| H32 | Alien Planet | Energy fissures x2 | 2 x 4 tiles at (26,28) and (48,28, phase 3). On 1.6, off 4.5, warn 0.9. Dmg 22, kb 60/-420 (launches up). | yes |
| H33 | Valley of the End (valley) | Waterfall lip | One-way lip platform (row 18, cols 23-56) is the high floor. Crash-through breaks it; regen 4 s (fast row) instead of 10 s. Fighters stand on the river bed (no fall death there). Boulders in the falls (one-way, not mirrored). Vines. | yes |
| H34 | Sky Citadel (citadel) | Map gravity | `gravityScale` 0.9 for the whole map. | yes |
| H35 | Sky Citadel | Stone lift | Elevator 4 wide at (22,29), rises 14 tiles, 48 px/s, pause 0.8 s. | yes |
| H36 | Sky Citadel | Swinging garden | (40,13), 4 wide, length 64, amp 0.5, period 5.8 s. | yes |
| H37 | Sky Citadel | Low-gravity lane | Zone 10 x 27 at (27,4), x0.58. | yes |
| H38 | Neon Crossing (neon) | Central laser | 2 x 4 at (31,28). Off 5.5, on 1.1, warn 1. Dmg 16, kb y -180. | yes |
| H39 | Neon Crossing | Moving girder | 4 wide at (22,27), path 16 tiles right, 65 px/s, pause 0.5 s. | yes |
| H40 | Neon Crossing | Supply drops | Every 16-23 s at x tiles 14, 32, 49. Pool: shotgun, rifle, grenade. | yes |
| H41 | Neon Crossing | Conveyor lanes | 6 left + 6 right belt tiles on row 32 (45 px/s). | yes |
| H42 | Tournament Hall (dojo) | Open floor | No gimmick. 2 chandeliers (`l`), 2 orb spots. Long clear lines for ultimates. | yes |
| H43 | Museum Atrium (museum) | Open hall | No gimmick. Glass roof, marble, 2 chandeliers, 2 orb spots, long gallery bridge. | yes |
| H44 | Celestial Colosseum (celestial) | Floating slabs | No gimmick. One-way marble slabs (crash-through applies). Ordered spawns: P1 left tower, P2 right tower, P3 sky bridge. Edge pylons stop sideways knock-out. | yes |
| H45 | Void Arena (void) | Ring-out | One flat slab, no walls, hovering one-way chunks. Fall = gone. | yes |
| H46 | The Seam (seam) | Rope bridges | Five floating islands. One-way bridges sag toward the middle. Ladder from the undercroft. Void below. | yes |
| H47 | Door Hall (doorhall) | Tiered climb | Tall hall, tier gaps with ledges 4 rows below each tier, 2 ladders, sealed door is art. Walls both sides: no fall deaths. | yes |

Map list: `MAP_LIST` has 22 maps: test, rooftops, train, factory, construction, casino, docks, office, lab, mine, leaf, ship, alien, valley, citadel, neon, dojo, museum, celestial, void, seam, doorhall.
Map-wide rules: `roundMap('random')` rotates all maps once each, seeded. `orderedSpawns` on celestial and valley (reading-order spawns). `fastRegenRows` on valley. Kill margin: train and docks 24; construction, office, rooftops, ship 40; rest 48.

## 3. Controls summary (2D game)

Keyboard needs no jump key: Up is the jump (always on for keyboard players). Bots and pads use a real jump button.

| Action | P1 keyboard | P2 keyboard | Gamepad |
|---|---|---|---|
| Move / aim | W A S D | Arrows | Left stick / D-pad |
| Jump | W | Up | A |
| Drop through | Down twice (tap) | Down twice | Down twice |
| Attack (hold = aim) | F | Num4 or L | X |
| Block | G | Num5 or K | RT |
| Kick / hero ability 2 | H | Num6 or J | B |
| Interact | T | Num8 or O | Y |
| Cycle weapon | R | Num7 or I | RB |
| Use gadget (medkit) | V | Num9 or U | LB |
| Hero ability 1 | B | Num1 or P | LT |

Up to 4 local humans (2 keyboard sets, up to 4 pads) plus bots, 10 fighters max. All keys rebindable (conflict check, saved). Touch controls exist for phones. Menus work with keys, pad and mouse.

Combined inputs and gestures:
- Super: ABILITY + KICK within 0.1 s (transformed hero).
- Power-up: BLOCK + PUNCH within 0.12 s.
- Team combo (Naruto): ULT + BLOCK.
- Sprint: double-tap left or right (0.25 s). Flying: double-tap Up/Down = rush.
- Roll: Down while running. Dive: Down in air while moving.
- Double jump: Jump in air. Wall jump: Jump at a wall in the air. Wall slide: hold into wall. Wall walk: toward wall + Up (Naruto, Sasuke).
- Grab: Interact near enemy; then Attack or Interact throws, Kick = knee; Up/Down while throwing changes the arc.
- Aim: hold Attack, Up/Down sweeps angle. Gun: tap = hip shot. Throwable: hold = aim + cook, release = throw.
- Carry prop: Interact next to prop; any action button throws.
- Cannon: Interact at the breech. Revive (Co-op): hold Interact on a downed friend.
- Ghost: Attack / Kick / Interact = poltergeist.
- Debug: F1 hitboxes, F2 sim speed 1x/2x/4x, F3 frame step, Esc pause.

Lobby/match options (`MatchConfig`): mode, map (or random), roundsToWin (default 5), timeLimit (180), friendlyFire (off), weaponSpawnRate 0/1/2, suddenDeath (75, 0 = never), chaos, fixed modifiers, heroPowers (on), fallDeath (on), ghosts (on), countdown (on), impactSlowmo, KotH / Juggernaut target, respawnDelay (2.5), per-slot hero, start form, team, bot difficulty.

MECHANICS: 88
MAPS: 22
HAZARDS: 47
