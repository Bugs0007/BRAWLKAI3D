# TEST CHECKLIST (Test Arena)

How to play: `npm run dev`, then open the addresses in docs/PROGRESS.md. Best start: `?mode=train&hero=<id>&foe=<id>`. Click a hero in the side panel to switch. Press T to reset. Set FORM LEVEL to LOCK 1 or higher to test supers (R). Set COOLDOWNS to zero to repeat moves.
Keys: E / F moves, R super (form 1+), V chord special, LMB light, RMB heavy, Caps Lock (or X) block, Shift element move, C crouch, Space jump.

## Every hero: common checks

- [ ] The model looks like the anime hero (hair, outfit, colours). Note what is wrong.
- [ ] LMB gives 3 hits. RMB charged heavy fires a bolt. Caps Lock blocks.
- [ ] The HUD ability row shows each move with its cooldown, and the side panel shows last damage.
- [ ] Orbs add form layers. A form changes the name, speed and damage.
- [ ] A KO respawns after 3 s.

## Test Arena checks (once)

- [ ] Pond (west): a fighter in the water dies. Fire is put out.
- [ ] Crusher, laser, fissure: warn flash, then damage on the active phase.
- [ ] Belts push. Low-gravity zone lowers gravity during its on-phase.
- [ ] Elevator, girder and minecart carry riders; the minecart hurts.
- [ ] Barrels and TNT explode and chain. Crates break.
- [ ] The wooden house burns and collapses after fire or a blast. Fire spreads, then dies.
- [ ] A big blast leaves a crater in the floor. Ice wall melts to fire and shatters to earth.
- [ ] 1v1, 2v2 and ffa with 8 players: bots move, cast, and the match runs.

## Per hero

### EMBER (ember)  (`?mode=train&hero=ember`)
- [ ] **E** PROPEL (cd 4, dmg 6, ported): look for dash strike (back) invuln + self blast r3 burn. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** FIRE RING (cd 7, dmg 9, ported): look for fire-ring + self blast r4.5 burn. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1+)** LAST SUNRISE: the first blow lands -> scene (uppercut into the sky, seven blows out of the fire, a sun that grows over his hands and buries the enemy). Roll or Shift in time: it misses. Hold jump: faster. After it the camera is behind you again.

### TIDE (tide)  (`?mode=train&hero=tide`)
- [ ] **E** ICE WALL (cd 6, dmg 0, approximated): look for ice-wall. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** FROST POOL (cd 8, dmg 0, ported): look for frost-pool. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1+)** LEVIATHAN: the first blow lands -> scene (a ball of the sea carries the enemy up, the leviathan goes through him three times, all of it freezes, she snaps her fingers). Roll or Shift in time: it misses. Hold jump: faster. After it the camera is behind you again.

### BOULDER (boulder)  (`?mode=train&hero=boulder`)
- [ ] **E** STONE PILLAR (cd 5, dmg 0, ported): look for pillar. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** WALL OF STONE (cd 7, dmg 0, ported): look for stone-wall. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1+)** WORLD FIST: the first blow lands -> scene (a pillar throws the enemy into the sky, two hands of stone close on him, a planet of rocks, a giant fist sends it home). Roll or Shift in time: it misses. Hold jump: faster. After it the camera is behind you again.

### GALE (gale)  (`?mode=train&hero=gale`)
- [ ] **E** WIND GUARD (cd 6, dmg 0, ported): look for ward. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** TORNADO (cd 8, dmg 32, approximated): look for aim blast r3.5 x8 pull. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1+)** SKY CUT: the first blow lands -> scene (a tornado up, eight cuts that nobody sees, a breath, all of them open at once, a sword of wind cuts the sky in two). Roll or Shift in time: it misses. Hold jump: faster. After it the camera is behind you again.

### ASH KETCHUM (ash)  (`?mode=train&hero=ash`)
  - Known gap: NOT ported: the 7 other species (squirtle, bulbasaur, pikachu, froakie, treecko, riolu, gible), ball cycling and Poke Ball release, mounting a partner, partner HP and the damage shield it gives Ash, recall, the 18 s faint lock, evolution by orb (here a form level stands for the stage), orb dash, and the stage 0 Charmander. Ash is a trainer with weak punches; his moves are the Charmander line partn
- [ ] **E** EMBER / FLAMETHROWER (cd 0.9, dmg 8.4, approximated): look for beam 26 m. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** FLAME CHARGE / DRAGON CLAW (cd 1.2, dmg 10.8, approximated): look for 1 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** FIRE SPIN (cd 16.7, dmg 22.2, approximated): look for orb shot explodes burn (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** SEISMIC TOSS (cd 16.7, dmg 27.6, approximated): look for 1 strikes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** BLAST BURN (cd 16.7, dmg 195, approximated): look for aim blast r2.7 x5 burn (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** PARTNER PUNCH (cd 2.4, dmg 21.6, approximated): look for 3 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.
  - Known gap: Approximation of the partner system. See hero note.

### ASTA (asta)  (`?mode=train&hero=asta`)
- [ ] **E** DEMON-SLAYER RUSH (cd 3.1, dmg 10.2, ported): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** BLACK SLASH (cd 3.6, dmg 9, ported): look for crescent shot pierce. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** BLACK DIVIDER (cd 16.7, dmg 20.4, ported): look for self blast r5.3 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** BLACK DIVIDER (cd 16.7, dmg 25.2, ported): look for self blast r6.3 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** UNION: BLACK DIVIDER (cd 16.7, dmg 30, ported): look for self blast r7.3 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** TRUE UNION: BLACK DIVIDER (cd 16.7, dmg 34.8, ported): look for self blast r8.3 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** CAUSALITY BREAK (cd 5.6, dmg 9.6, approximated): look for 1 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.

### BYAKUYA (byakuya)  (`?mode=train&hero=byakuya`)
- [ ] **E** SHUNPO (cd 3.5 (2 charges), dmg 0, approximated): look for blink behind foe. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** SCATTER, SENBONZAKURA (cd 3.1, dmg 9, ported): look for leaf shot pierce. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** PETAL WAVE (cd 16.7, dmg 17.4, ported): look for leaf shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** SENBONZAKURA KAGEYOSHI (cd 16.7, dmg 22.2, ported): look for leaf shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** SENKEI (cd 16.7, dmg 27, ported): look for leaf shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** SHUKEI HAKUTEIKEN (cd 16.7, dmg 31.8, ported): look for leaf shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** SAKURASHIGURE (cd 6.2, dmg 12.6, approximated): look for foe blast r3.9 x3. Hits the dummy, cooldown shows, effect colour matches the hero.
  - Known gap: Element air is a stand-in for the Shift move.

### GOKU (goku)  (`?mode=train&hero=goku`)
  - Known gap: Always flies. Air launch (knee + blink + smash) not in the library. Ultra Instinct counter window (blink charge back, damage x1.3) not in the library: only the dodge chance.
- [ ] **E** INSTANT TRANSMISSION (cd 3.6 (3 charges), dmg 0, approximated): look for blink behind foe. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** KAMEHAMEHA (cd 3.8, dmg 18, ported): look for beam 28 m (chargeable). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** SPIRIT BOMB (cd 16.7, dmg 19.2, approximated): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** SUPER SPIRIT BOMB (cd 16.7, dmg 32.6, approximated): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** UNIVERSAL SPIRIT BOMB (cd 16.7, dmg 43, approximated): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** SILVER SPIRIT BOMB (cd 16.7, dmg 53.4, approximated): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** VANISH STRIKE (cd 6, dmg 17.4, approximated): look for blink behind foe + 2 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.

### ICHIGO (ichigo)  (`?mode=train&hero=ichigo`)
- [ ] **E** SHUNPO (cd 3.4 (3 charges), dmg 0, approximated): look for blink behind foe. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** GETSUGA TENSHO (cd 2.8, dmg 13.2, ported): look for crescent shot. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** BLACK GETSUGA (cd 16.7, dmg 16.8, ported): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** HOLLOW GETSUGA (cd 16.7, dmg 21.6, ported): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** HOLLOW CERO (cd 16.7, dmg 26.4, ported): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** GETSUGA JUJISHO (cd 16.7, dmg 31.2, approximated): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** SYZYGY (cd 5.3, dmg 12.6, approximated): look for 2 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.
  - Known gap: TODO, not implemented (no key, no library pattern): ZANGETSU RUSH (2D chord PUNCH + KICK, cd 2.5, dash 455 px/s, tap .23 s / hold .56 s, 15 dmg, knock 300, stun .36; a dash pattern exists but the slot is free) and AIR LAUNCH (combo follow-up: launch 6, Shunpo to foe, 3 hits 7/7/13, crash down, air-guard parry). Element air is a stand-in.

### JIREN (jiren)  (`?mode=train&hero=jiren`)
- [ ] **E** JIREN'S EYE FORCE (cd 2.6, dmg 10.8, approximated): look for self blast r3. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** POWER IMPACT (cd 4.2, dmg 42, ported): look for beam 27 m (chargeable). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** FULL POWER ENERGY WAVE (cd 16.7, dmg 25.8, approximated): look for beam 30 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** FULL POWER ENERGY WAVE II (cd 16.7, dmg 29.4, approximated): look for beam 30 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** FULL POWER ENERGY WAVE III (cd 16.7, dmg 33, approximated): look for beam 30 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** FULL POWER ENERGY WAVE: LIMIT BREAK (cd 16.7, dmg 36.6, approximated): look for beam 30 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** PRIDE STRIKE (cd 5.2, dmg 7.8, ported): look for 1 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.

### TRAFALGAR LAW (law)  (`?mode=train&hero=law`)
- [ ] **E** SHAMBLES (cd 5.1 (2 charges), dmg 0, approximated): look for blink behind foe. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** ROOM: AMPUTATE (cd 4.8, dmg 15.6, approximated): look for beam 20.5 m (chargeable). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** COUNTER SHOCK (cd 16.7, dmg 14.4, ported): look for beam 25 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** GAMMA KNIFE (cd 16.7, dmg 18, ported): look for beam 25 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** SHOCK WILLE (cd 16.7, dmg 21.6, ported): look for beam 25 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** PUNCTURE WILLE (cd 16.7, dmg 25.2, ported): look for beam 25 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** TAKT (cd 6.8, dmg 12, approximated): look for 2 strikes (marked). Hits the dummy, cooldown shows, effect colour matches the hero.
  - Known gap: Element air is a stand-in for the Shift move (Law has no element in 2D). The ROOM dome is not built; moves fire without it.

### LUFFY (luffy)  (`?mode=train&hero=luffy`)
  - Known gap: Rubber guard reflect: forms[].reflect (base form 2D: first 0.3 s of the guard, keeps 50%). Stretch combo reach is a combo matter. Air launch (Jet Uppercut) not in the library.
- [ ] **E** GUM-GUM PISTOL (cd 2 (3 charges), dmg 0, approximated): look for stretch self. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** GUM-GUM GATLING (cd 2.8, dmg 26.9, ported): look for flurry. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** JET PISTOL (cd 16.7, dmg 16.8, approximated): look for giantfist shot explodes pierce (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** ELEPHANT GUN (cd 16.7, dmg 22.8, approximated): look for giantfist shot explodes pierce (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** KING KONG GUN (cd 16.7, dmg 28.8, approximated): look for giantfist shot explodes pierce (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** BAJRANG GUN (cd 16.7, dmg 34.8, approximated): look for giantfist shot explodes pierce (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** JET BAZOOKA (cd 6, dmg 18, approximated): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.

### NARUTO (naruto)  (`?mode=train&hero=naruto`)
  - Known gap: Wall walk is a movement matter, not in this data. Air launch with a clone is not in the library.
- [ ] **E** RASENGAN (cd 3.2, dmg 7.8, approximated): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** SHADOW CLONES (cd 6, dmg 0, approximated): look for summon 2. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** RASENSHURIKEN (cd 16.7, dmg 16.2, ported): look for shuriken shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** TAILED BEAST BOMB (cd 16.7, dmg 24, ported): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** TAILED BEAST BOMB (cd 16.7, dmg 31.8, ported): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** KURAMA BIJUDAMA (cd 16.7, dmg 39.6, approximated): look for orb shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** CLONE SLINGSHOT (cd 6, dmg 13.2, approximated): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.

### RUKIA (rukia)  (`?mode=train&hero=rukia`)
- [ ] **E** SHIRAFUNE (cd 3.3 (2 charges), dmg 6, ported): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** TSUGI NO MAI, HAKUREN (cd 3.4, dmg 14.4, approximated): look for beam 20.5 m (chargeable). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** SOME NO MAI, TSUKISHIRO (cd 16.7, dmg 18, ported): look for self blast r4.5 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** WHITE HAZE (cd 16.7, dmg 22.8, ported): look for self blast r5.4 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** ABSOLUTE ZERO (cd 16.7, dmg 27.6, ported): look for self blast r6.3 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** HAKKA NO TOGAME (cd 16.7, dmg 32.4, ported): look for self blast r7.2 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** WHITE RIBBON SNARE (cd 6.1, dmg 12, approximated): look for 2 strikes (marked). Hits the dummy, cooldown shows, effect colour matches the hero.

### SANJI (sanji)  (`?mode=train&hero=sanji`)
- [ ] **E** COLLIER STRIKE (cd 2.5, dmg 10.2, ported): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** CONCASSE BARRAGE (cd 3.7, dmg 12.8, approximated): look for flurry. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** FLAMBAGE SHOT (cd 16.7, dmg 19.8, approximated): look for self blast r3.8 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** HELL MEMORIES (cd 16.7, dmg 24.6, approximated): look for self blast r4.7 burn (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** BOEUF BURST (cd 16.7, dmg 29.4, approximated): look for self blast r5.6 burn (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** IFRIT JAMBE: BOEUF BURST (cd 16.7, dmg 34.2, approximated): look for self blast r6.5 burn (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** PARTY TABLE KICK COURSE (cd 5.7, dmg 11.4, approximated): look for 3 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.
  - Known gap: Flight has no stamina meter here (2D has one).

### SASUKE (sasuke)  (`?mode=train&hero=sasuke`)
- [ ] **E** CHIDORI (cd 2.8 (3 charges), dmg 10.8, approximated): look for dash strike + shock arcs. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** FIRE STYLE: FIREBALL (cd 3, dmg 14.4, approximated): look for orb shot explodes burn. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F (form 3+)** AMATERASU (cd 4.2, dmg 4.8, approximated): look for foe blast r1.4 burn. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** CHIDORI SHARP SPEAR (cd 16.7, dmg 22.2, ported): look for spear shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** ONYX CHIDORI SPEAR (cd 16.7, dmg 30, ported): look for spear shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** SUSANOO ARROW (cd 16.7, dmg 37.8, approximated): look for arrow shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** INDRA'S ARROW (cd 16.7, dmg 45.6, approximated): look for arrow shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** KIRIN (cd 6, dmg 13.2, ported): look for foe blast r1.8. Hits the dummy, cooldown shows, effect colour matches the hero.

### VEGETA (vegeta)  (`?mode=train&hero=vegeta`)
- [ ] **E** SUPER DASH (cd 2.4, dmg 8.4, approximated): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** BIG BANG ATTACK (cd 3.9, dmg 8.4, approximated): look for orb shot explodes. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** GALICK GUN (cd 16.7, dmg 23.4, approximated): look for beam 29.5 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** FINAL FLASH (cd 16.7, dmg 27, approximated): look for beam 29.5 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** GOD FINAL FLASH (cd 16.7, dmg 30.6, approximated): look for beam 29.5 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** FINAL FLASH EVOLUTION (cd 16.7, dmg 34.2, approximated): look for beam 29.5 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** ROYAL KNUCKLE (cd 5.8, dmg 13.2, approximated): look for 2 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.
  - Known gap: Hair colour does not change with the form: the look data has one hair colour. Aura tints only.

### YAMI SUKEHIRO (yami)  (`?mode=train&hero=yami`)
- [ ] **E** DARK CLOAKED IAI SLASH (cd 3.4, dmg 10.8, ported): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** DARK CLOAKED DEATH THRUST (cd 3.9, dmg 15, approximated): look for beam 12.2 m (chargeable). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** DIMENSION SLASH (cd 16.7, dmg 19.8, ported): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** DIMENSION SLASH (cd 16.7, dmg 24.6, ported): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** DIMENSION SLASH: EQUINOX (cd 16.7, dmg 29.4, ported): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** EQUINOX (cd 16.7, dmg 34.2, ported): look for crescent shot explodes (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** BLACK MOON (cd 6.2, dmg 12.6, approximated): look for 1 strikes. Hits the dummy, cooldown shows, effect colour matches the hero.

### YUNO (yuno)  (`?mode=train&hero=yuno`)
- [ ] **E** GALE STEP (cd 3.2 (2 charges), dmg 4.8, ported): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** TORNADO FANG (cd 3, dmg 7.8, ported): look for crescent shot pierce. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** SPIRIT STORM (cd 16.7, dmg 16.2, ported): look for beam 27 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** SPIRIT STORM (cd 16.7, dmg 19.8, ported): look for beam 27 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** BOREAS: SPIRIT STORM (cd 16.7, dmg 23.4, ported): look for beam 27 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** STAR MAGIC: SPIRIT STORM (cd 16.7, dmg 27, ported): look for beam 27 m (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** GALE VORTEX (cd 6.7, dmg 11.4, approximated): look for foe blast r4.2 x2 pull + foe blast r3.4. Hits the dummy, cooldown shows, effect colour matches the hero.

### RORONOA ZORO (zoro)  (`?mode=train&hero=zoro`)
- [ ] **E** ONI GIRI (cd 2.7, dmg 13.8, ported): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **F** 108 POUND PHOENIX (cd 3.9, dmg 10.2, approximated): look for crescent shot pierce. Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 1)** DRAGON TWISTER (cd 16.7, dmg 22.8, ported): look for self blast r5.1 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 2)** BLACK ROPE DRAGON TWISTER (cd 16.7, dmg 27.6, ported): look for self blast r6.3 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 3)** KING OF HELL: DRAGON DAMNATION (cd 16.7, dmg 32.4, ported): look for self blast r7.5 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **R (form 4)** ASURA: DEAD MAN'S GAME (cd 16.7, dmg 37.2, ported): look for self blast r8.7 (needs form 1). Hits the dummy, cooldown shows, effect colour matches the hero.
- [ ] **V (chord)** LION'S SONG (cd 5.7, dmg 12.6, approximated): look for dash strike. Hits the dummy, cooldown shows, effect colour matches the hero.

