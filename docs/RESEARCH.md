# Research for Brawlkai 3D (3 Dec 2026)

## Decisions (Bhagath, 3 Dec 2026)
- Camera: third-person arena, like Flowbound (camera behind the fighter, free 3D movement, mouse aim).
- Characters: built in code, low-poly, stylised (no model files, no Mixamo).
- Project: new repo, new folder (Desktop/BRAWLKAI3D). The 2D Brawlkai (SUPAFIGH) stays live and untouched.

## 1. Small Magic (patch.gg/games/blendi/small-magic). The main code source

- 3D browser game. three.js 0.186.1, Vite, Node 20. World drawn by code (no models, no textures).
- Git: git.patch.gg/blendi/small-magic (clone works from a normal PC; it was blocked only in Claude's cloud sandbox).

### What we may use (licence check, from its LICENCE-NOTES.md)
| Part | Licence | Can Brawlkai 3D use the code? |
|---|---|---|
| Game code at **v2.2.1 or older** (commit **5a8fc4b**, 28 Nov 2026) | **MIT** | **Yes**, keep the MIT notice and credit @blendi |
| Game code **after** v2.2.1 (Gather, Zenith, Doom, Shrine, book of spells, later fixes) | Patch licence: only on Patch | **No.** Read for ideas only, write our own |
| vendor/three-avbd (Steven Bobyn, upstream github.com/sbobyn/three-avbd) | **MIT** | **Yes** (any version), keep its notices |
| src/physics/ ("Patch's destruction block") | **MIT** | **Yes** (any version), keep the notice |
| three.js | MIT | Yes |
| Wizard (Mixamo) and 73 Sonniss sounds | not in repo, no redistribution | **No** |
| Medallions, book art (AI images), music (CC BY 4.0) | their own | Not needed. Do not copy |

Rule: we import Small Magic **at commit 5a8fc4b** into third_party/small-magic-mit/ (git-ignored, reference only) and port files from there with the MIT header. We may take src/physics/ and vendor/three-avbd from the latest version because they are MIT there too.

### What makes its magic feel good
| System | Effect | File (MIT if in v2.2.1) |
|---|---|---|
| Fire | spreads over grass and wood, burns out | src/fire.js, flames.js, billows.js, fx.js |
| Explosion | ground circle telegraph, blast, **crater**, stones settle, clods thrown ("heave"), floor relaid ("relay") | blast.js, ruin.js, meadow/world.js (dig) |
| Wall of stone | raised from ground, stand on it | src/wall.js |
| Lightning | instant, breaks a charging spell | src/stroke.js |
| Ward, Frost | reflect fire; pour a slowing pool | src/spells.js |
| Cleave | stop time, draw a line, cut everything; ravine in the ground | src/cleave.js (v2.1.0) |
| Ground that breaks | crater, ravine, hilltop sliced off into climbable blocks | world.dig / gash / cap / slide (v2.2.0 to 2.2.1) |
| Sleep until touched | broken pieces cost nothing until touched | src/ruin.js |
| Quality tiers | auto finds the right grade at load (high, medium, low) | src/quality.js |
| Headless tools | cast scripts, frame-gap checker, scene log of what broke | tools/*.mjs |
Exact contents of v2.2.1 must be checked after checkout (Phase 0).

### three-avbd
Augmented Vertex Block Descent (SIGGRAPH 2025) physics in TypeScript, Three.js and **WebGPU**. Very fast (100k+ rigid bodies), but needs WebGPU. So: use it for **visual** destruction and debris only, with a cheap fallback on WebGL devices. Gameplay physics stays deterministic (see PLAN).

## 2. Flowbound (flowbound.org, flowboundgame.com). The movement and element model
- Elemental **3D** PvP arena fighter (Windows, Mac). Alpha, free to play, solo lead dev. 1v1, 2v2, 3v3 (3v3 is the focus).
- **No public source code.** Clean-room only: we copy mechanics, never names, art or sound.
- Controls: WASD, mouse aim with crosshair, Space jump + double jump, Shift = element movement, LMB light string, RMB heavy, E / F skills, R ultimate, wheel zoom, wall kick in air near a wall.
- Shift moves: Fire fixed aimed dash (11.5 m in Build 33). Earth rides a rock, Jump halfway leaves at running speed. Water ice surf. Air ball / ridden tornado.
- Terrain: Water ice wall blocks shots, freezes people close to it, rolls forward as a wave. Earth stone pillars. Fire breaks ice at once. Earth grinds ice, one heavy hit breaks a wall. Air cannot chip ice. Air pushes people off ledges.
- Clash (same size): Fire > Air > Earth > Water > Fire, Fire = Earth, Water = Air. Bigger projectile wins first.
- Identities: Fire pressure, Water control (and heals allies), Earth weight (armour), Air speed (catch shots and throw them back).
- Light shots track the crosshair, heavy shots turn slowly, big moves have a wind-up that a hit cancels.

## 3. What we keep from Brawlkai 2D (SUPAFIGH)
- Netcode model: deterministic fixed 60 Hz sim, server-authoritative, 30 Hz snapshots, client prediction (server/, src/net/). Port the ideas, rewrite for 3D.
- Game rules: power orbs raise forms (4 forms), stacked form-health bar, bots, match setup, mouse menus, Supabase feedback/stats, clip recorder for Shorts.
- Hard rules in CLAUDE.md.

## 4. MakeHuman (evaluated 3 Dec 2026, Bhagath's suggestion)
- What it is: an open-source **human body generator** (sliders for body shape, clothes, hair), not a movement or animation system. MakeHuman 2 (standalone) and MPFB 2 (Blender add-on, Blender 4.2+, actively maintained) can export glTF.
- Licence: the programs are AGPL (MakeHuman) and GPLv3 (MPFB), but the **exported assets are CC0**. We ship only exported .glb files, so no GPL code enters the game.
- Rigs: default, "game engine" (fewer bones, best for the browser), and "CMU MB" (matches the CMU motion capture skeleton).
- CMU Graphics Lab motion capture database: thousands of free BVH clips (runs, jumps, kicks, flips, cartwheels). CMU places no restrictions on use, including commercial use.
- Verdict: **use it, but only for the base body and natural base motion.** Flowbound-style movement is code (character controller + physics), and supernatural moves are hand-made poses + procedural layers. MakeHuman does not do those.
- Risks: realistic proportions need stylising (bigger head, toon shader) to look anime; a full MakeHuman mesh is heavy, so use the low-poly proxy and test on a phone; needs Blender + MPFB on Bhagath's PC for the one-time export; retargeting CMU clips needs cleanup (foot sliding, root motion).

## Sources
patch.gg Small Magic source tab (README, LICENCE-NOTES.md, commits), flowbound.org (platforms, how-to-play, elements, faq), flowboundgame.com, trendshift.io entry for sbobyn/three-avbd, SUPAFIGH repo files.
