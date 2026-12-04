# Small Magic inventory (commit 5a8fc4b, v2.2.1, MIT) for Brawlkai 3D

Source: `third_party/small-magic-mit` at `5a8fc4bbdfa75313a2bbb36ab4ffc66a2df4c1a7` (27 Nov 2026). Read-only.
Line counts are from `git ls-files` at that commit. Names in `code` are real functions or keys in the files.

## Summary (10 lines)

1. Tracked files: 224. Rows below: every file in src/, tools/ and the top level, plus folder summaries for public/, docs/ and vendor/.
2. Verdict counts (file rows): PORT 23, REWRITE 26, SKIP 62.
3. Big fact: Small Magic does NOT use Rapier. Its physics is three-avbd (WebGPU compute). That is not deterministic across GPUs, so it cannot go into `src/sim`.
4. Big fact: all gameplay code mixes sim and render in one file (fire, blast, cleave, wall, duel, world). Most ports are REWRITES that split the file.
5. Big fact: `Math.random` appears 468 times in 17 files of src/. `Date.now`/`performance.now` appear only in `main.js` (9) and `music.js` (2). Every one must become seeded RNG in the sim part.
6. Missing at 5a8fc4b: quality tiers (no tier system), a ward file (ward is inside `duel.js`), a frost-pool object (frost is a ground-map channel plus `duel.js` rules).
7. Port first (1): `src/physics/builder.ts` + `materials.ts` (pure TS, no random, MIT in all versions).
8. Port first (2-4): `src/noise.js` (seeded noise + `rng`), `src/fire.js` (as REWRITE to sim: cell fire, wind, fuel), `src/meadow/world.js` `dig`/`gash`/`cap`/`slide` (as REWRITE to a sim height-delta grid).
9. Port first (5-8): `src/wall.js` (`cross`/`push`/`floor` to sim), `src/ruin.js` `heave`/`relay` idea (render debris), `tools/gaps.mjs` + `tools/cast.mjs` + `tools/no-pointer-lock.mjs`, `src/stroke.js` (lightning render).
10. Do not use: wizard/Mixamo (`wizard.js`, `tools/wizard*.py`), Sonniss (`sound.js` layers, `tools/sounds.mjs`), Patch net, AI images in `public/ui`, Kevin MacLeod music (CC BY, not MIT).

Top 8 to port first, in order:

| # | File | Verdict | Why first |
| --- | --- | --- | --- |
| 1 | `src/physics/builder.ts`, `src/physics/materials.ts` | PORT | Pure TS. Piece-and-weld description of buildings. No random. |
| 2 | `src/noise.js` | PORT | Seeded noise and `rng(seed)`. Safe in sim. |
| 3 | `src/fire.js` | REWRITE | Fire cells, wind, fuel, tire-out. Sim core to `src/sim`; flames to render. |
| 4 | `src/meadow/world.js` (`dig`, `gash`, `cap`, `slide`, `mark`) | REWRITE | Living terrain. Height-delta grid to sim; textures to render. |
| 5 | `src/wall.js` (`cross`, `push`, `floor`) | REWRITE | Stone wall you can stand on. Queries to sim; slabs to render. |
| 6 | `src/duel.js` (`RULES`, ward, frost, gather-break) | REWRITE | Rules tables and ward/frost/charge-break logic to sim. |
| 7 | `tools/gaps.mjs`, `tools/cast.mjs`, `tools/no-pointer-lock.mjs` | PORT | Headless frame-gap and cast tools. Need a `window.lab` hook. |
| 8 | `src/stroke.js` | PORT | Lightning strokes (render only). |

## 1. Licence and asset facts (read at 5a8fc4b)

| File | What it says |
| --- | --- |
| `LICENSE` | MIT, "Copyright (c) 2026 Patch". Covers game code. |
| `LICENCE-NOTES.md` | Code in `src/`, `index.html`, `tools/` is Patch, MIT. three.js 0.186.1 MIT. three-avbd MIT (Steven Bobyn), one kernel changed. `src/physics/` is Patch's destruction block, MIT. Five grass footsteps `public/sfx/step1-5.ogg` are Kenney CC0. Eight spell medallions are AI-made (Nano Banana 2.1). Sound made in code (`src/sound.js`) is MIT. Sonniss recordings are not in the repo. |
| `MISSING_ASSETS.md` | Two things are left out of the repo on purpose: the wizard (Mixamo, `public/people/`, git-ignored) and 68 Sonniss recordings (`public/audio/`, git-ignored). Never use either. |
| `README.md` | Game description, controls, file map, address flags (`?capture`, `?noruin`, `?bare`, ...), tool list. Says physics runs on WebGPU and "where there is no WebGPU there is no ruin". |
| `package.json` | `three` 0.186.1; dev: `vite` 8.3.5, `playwright-core` ^1.64.1. Scripts: `build` (node build.mjs), `serve`. No test runner. |

Licence traps at 5a8fc4b:

| Item | Licence | Note |
| --- | --- | --- |
| `src/`, `tools/`, `index.html`, `build.mjs` | MIT (Patch) | No MIT header inside the files. We must add one to each ported file. |
| `vendor/three-avbd/` | MIT (Steven Bobyn); parts MIT Chris Giles, Erin Catto | Keep `LICENSE` and `THIRD_PARTY_NOTICES.md`. |
| `public/music/*.ogg` (3 files) | CC BY 4.0 (Kevin MacLeod) | Not MIT. Needs credit. Do not use. |
| `public/sfx/step1-5.ogg` | CC0 (Kenney) | Free to use. |
| `public/ui/*.webp` (18 files) | AI-made (Nano Banana 2.1) | Never use (brief says AI images are out). Includes `logo.webp` and `loading.webp`. |
| `docs/rune-circles.jpg` | Game screenshot | Do not use. |
| Rapier | Apache-2.0 (our own dependency) | Not in Small Magic. Add its notice in our THIRD-PARTY-NOTICES.md. |
| CC0 CMU clips | Not in Small Magic | Our own choice later. |

## 2. File inventory

Verdict key: PORT = copy with MIT header, small changes. REWRITE = take idea or algorithm, new TS. SKIP = not used.

### 2.1 Top level

| Path | Lines | What it does | Verdict | Notes |
| --- | --- | --- | --- | --- |
| `.gitattributes` | 2 | Git line-ending setting. | SKIP | |
| `.gitignore` | 16 | Ignores dist, shots, Sonniss audio, Mixamo files. | SKIP | Shows which assets are non-MIT. |
| `LICENSE` | 33 | MIT licence, Patch. | PORT | Copy the notice text into our THIRD-PARTY-NOTICES.md. |
| `LICENCE-NOTES.md` | 17 | Table of every asset and its licence. | PORT | Use as a model for our notices. |
| `MISSING_ASSETS.md` | 167 | How to fetch Mixamo wizard and Sonniss sounds. | SKIP | Both are banned for us. |
| `README.md` | 147 | Game description, controls, file map, tool list. | SKIP | Read only. |
| `build.mjs` | 32 | Runs vite build and copies licence files into `dist/`. | SKIP | Idea: ship notices beside index.html. |
| `docs/rune-circles.jpg` | 1363 (binary) | Screenshot of the explosion circles. | SKIP | Not code. Do not use. |
| `index.html` | 199 | Page shell, CSS for HUD and menus, loading screen. | SKIP | Small Magic style and text. |
| `package-lock.json` | 849 | npm lock file. | SKIP | |
| `package.json` | 12 | Deps: three 0.186.1, vite 8.3.5, playwright-core. | SKIP | We have our own. Same tool versions are a good guide. |
| `patch.json` | 13 | Patch platform manifest (version 2.2.1). | SKIP | Patch hosting only. |
| `vite.config.mjs` | 27 | Vite config: aliases `three-avbd`, shim for `three/webgpu`. | SKIP | Only needed for three-avbd. |

### 2.2 src/ (root)

| Path | Lines | What it does | Verdict | Notes |
| --- | --- | --- | --- | --- |
| `src/air.js` | 175 | `createAir()`: shared light, haze, wind, clock `uNow`, and the ground maps `tHeight`/`tKind`/`tState` as uniforms; `shadowed()` material helper. | REWRITE | Render. Keep the idea: ground state in 3 data textures (burnt, frozen, burning, overgrown). Our look differs (anime low-poly). |
| `src/beam.js` | 60 | `createBeam()`: ribbon stream from staff to target. | SKIP | Staff pour effect. Not needed now. |
| `src/billows.js` | 114 | `createBillows()`: ~80 lumpy billow bodies for an explosion cloud. 1 `Math.random`. | REWRITE | Render only. Optional. Needs a billow look for our style. |
| `src/blast.js` | 363 | `createBlast()`: Explosion spell. Phases gather, fall, boom. `impact()` calls `world.dig(C.x,C.z,7.2,2.7)`, `ruin.blast`, `ruin.heave`, `fire.scorch`, `world.mark`. 20 `Math.random`. | REWRITE | Sim: charge timer, phase, radius, damage, calls to crater and scorch. Render: rune circles, ball, shock ring, grass lean. |
| `src/cleave.js` | 421 | `createCleave()`: Cleave spell. States aim, draw, strike. `cut()` builds the cut plane from eye + two screen points, marks ground, calls `world.cap`, `world.gash`, `ruin.cleave`. 10 `Math.random`. | REWRITE | Sim: plane maths, which things it crosses. Render: seam, rings, grading. |
| `src/duel-frame.json` | 101 | Pixel boxes of the life-bar picture. | SKIP | Goes with AI art. |
| `src/duel-hud.js` | 432 | `createDuelHud()`: lives, hit numbers, messages. | SKIP | Our HUD is our own. |
| `src/duel.js` | 952 | `createDuel()`: two wizards, rules table `RULES`/`SETS`, ward, frost, fire bolt, explosion gather, wall, dash, rival AI, net sync, HUD hooks. 1 `R = Math.random` alias used ~33 times. | REWRITE | Sim: `RULES` numbers, ward timer, frost slow and `chilled`, charge break, lightning `strike()`. Rival AI (`mind`) is a bot-behaviour reference. Net, HUD, wizard figure: SKIP. |
| `src/fire.js` | 169 | `createFire()`: cell fire on a 1 m grid. Methods `ignite`, `quench`, `regrow`, `fan`, `scorch`, `near`, `drain`, `reset`, `memory`; `sim(dt)` spreads to 8 neighbours with wind. 20 `Math.random`. | REWRITE | Sim: fuel/heat/reach arrays, spread rule, tire-out (`reach`), tree burn. Render: flames, glow, spark spawn. |
| `src/flames.js` | 219 | `createFlames()`: instanced flame cards, one fire shader. Exports `FIRE` GLSL. | PORT | Render. Needs `air.js` uniform contract. Check style. |
| `src/fx.js` | 203 | `createFx()`: particle pool (flame, spark, puff, mote, leaf, streak, glow, rune). `spawn()`, `rnd`. 3 `Math.random`. | PORT | Render only. Seed or leave random (render may be random). |
| `src/giant.js` | 254 | `createGiant()`: Colossus (10th spell, unfinished, `?colossus` only). Calls `world.dig`, `world.gash`. | SKIP | Unfinished; not asked. |
| `src/grass.js` | 207 | `createGrass()`, `createFlowers()`: instanced blades tiled round the eye, read ground maps. | PORT | Render. Heavy: 300k + 420k blades. Needs tiers (missing here). |
| `src/hole.js` | 248 | `createHole()`: Singularity spell. | SKIP | Not asked. |
| `src/hud.js` | 98 | `spellBar()`: medallion row with fallback emblems. | SKIP | |
| `src/input.js` | 117 | `Input` class: keyboard, mouse, gamepad to one state per frame. | PORT | App side. Needs third-person change; also touch. |
| `src/main.js` | 755 | Page: renderer, loading, title, clock, `window.lab` test hook, `tick(dt)`. | REWRITE | Keep only the `window.lab` pattern (`step`, `setInput`, `teleport`, `view`) and `?capture` stepping. |
| `src/menu.js` | 68 | `createMenu()`: title menu. | SKIP | Small Magic menus. |
| `src/music.js` | 45 | `createMusic()`: plays 3 CC BY pieces. | SKIP | Music is not MIT. |
| `src/net.js` | 103 | `createNet()`: Patch rooms. | SKIP | We do networking differently. |
| `src/noise.js` | 27 | `noise(x,y)` smooth noise; `rng(seed)` seeded dice; fixed seed 20261110. | PORT | Pure, deterministic. Fine for `src/sim`. |
| `src/pads.js` | 37 | `kindOf()`, `glyph()`, `padNow()`: pad type and button marks. | PORT | Small. Mouse-only menus rule still applies. |
| `src/paint.js` | 246 | `createPaint()`, `createDabs()`, `createSolids()`: painted leaves, bark, rock. | REWRITE | Render. Rock material is used by `wall.js` (`world.paint.rock()`). Our own low-poly material. |
| `src/page.js` | 425 | `createPage()`: post pass: sun shafts, glow, tone map, vignette. | REWRITE | Render. Ideas only. |
| `src/player.js` | 105 | `Walker`: first-person walk, run, jump, tree collision. | REWRITE | Sim character controller for third person. Do not copy. |
| `src/ruin.js` | 1214 | `createRuin()`: buildings as AVBD bodies on a WebGPU device. Has `heave()`, `relay()`, `blast()`, `cleave()`, `orbit()`, `twist()`, `fling()`, `gust()`, `reset()`. 43 `Math.random`. Mixed render and sim. | REWRITE | See section 5. Keep ideas (heave sods/clods, ground tiles, weld breaks, cleave split). New code on Rapier. |
| `src/shape.js` | 106 | `ball`, `block`, `knead`, `roll`, `put`, `sstep`: hand-made geometry helpers. | PORT | Render. Rounded boxes useful for walls and stones. |
| `src/sigil.js` | 60 | `SIGIL` GLSL: rune circle. | SKIP | Small Magic look (Brawlkai has own element marks). |
| `src/sound.js` | 1277 | `createSound()`: layered synth sounds + Sonniss recordings; offline render. | SKIP | Mixed. Sonniss layers banned. Idea of code-built sound maybe later. |
| `src/spells.js` | 386 | `SPELLS` list, `createSpells()`: casting, frost pour, wind, growth. 40 `Math.random`. | REWRITE | Frost ground effect: `world.mark(...)` channels. Sim part to `src/sim`. |
| `src/staff.js` | 352 | `createStaff()`, `createHeld()`: wizard staff model. | SKIP | Wizard art. |
| `src/stroke.js` | 217 | `createStrokes()`: lightning path, forks, `bolt`, `crawl`, `earth`, `glare()`. 4 `Math.random`. | PORT | Render only. Sim must pick the bolt seed; render reads it. |
| `src/structures.js` | 360 | `SITES`, `PADS`, `LANES`, `plan()`: hamlet built piece by piece with `Builder`. | REWRITE | Keep the "piece-by-piece bond" approach for our buildings. Layout data is Small Magic's map. |
| `src/time.js` | 381 | `createTime()`: stop and rewind time (undo log). | SKIP | Not asked. Idea only: undo log of ground. |
| `src/twister.js` | 410 | `createTwister()`: tornado. 16 `Math.random`. | SKIP | Not asked. |
| `src/wall.js` | 227 | `createWalls()`: up to 4 stone walls: `raise`, `cross`, `push`, `floor`, `struck`, `left`, `clear`, `update`. 1 `Math.random`. | REWRITE | Sim: `cross`, `push`, `floor`, hit points. Render: slabs, chips, heave. |
| `src/wizard.js` | 516 | `loadWizard()`, `rehearse()`: loads Mixamo `wizard.glb`, mixes moves. | SKIP | Mixamo. Banned. |

### 2.3 src/meadow/ and src/physics/

| Path | Lines | What it does | Verdict | Notes |
| --- | --- | --- | --- | --- |
| `src/meadow/world.js` | 1273 | `createMeadow()`: ground height, stream, trees, boulders, hill. World methods: `bare`/`unbare`, `dig(x,z,r,depth)`, `gash(pts,w,depth)`, `cap({eye,n,e1,e2,theta,reach,slide})`, `slide(dt,...)`, `capBlock`, `pave`, `mark(x,z,r,channel,amount)`, `aim`, `walk`, `update`. 2 `Math.random`. | REWRITE | Sim: height-delta grid `dugMap`/`madeAt`, bowl and lip maths, gash, cap blocks. Render: textures, meshes, grass, trees. Hand-placed Small Magic map: SKIP. |
| `src/physics/builder.ts` | 314 | `Builder` class + vector/quaternion helpers + seeded `rng`; describes pieces and welds (`autoWeld`, `grain`). z up. | PORT | MIT in every version. Pure TS. 0 `Math.random`. Same in v2.8.0. |
| `src/physics/materials.ts` | 115 | `MATS` (timber, board, brick, stone, glass, steel, tile, plaster, ground, earth), `WELDS`, `weldKind()`. | PORT | MIT in every version. Pure data. Same in v2.8.0. |
| `src/physics/structure.ts` | 479 | `Structure.build()`: bodies and fixed joints in three-avbd; arms weld strength from settled load; `createWorld()` makes a WebGPU world. | REWRITE | Idea: weld strength = margin x load at rest. Code depends on three-avbd/WebGPU. Rapier has no joint-break; we must write break logic in sim. Same in v2.8.0. |
| `src/physics/three-webgpu-shim.js` | 7 | Stub for `three/webgpu` import. | SKIP | Only for three-avbd. |

### 2.4 tools/

All run the built page headless with `playwright-core` and the page hook `window.lab`. They need our own `window.lab` first.

| Path | Lines | What it does | Verdict | Notes |
| --- | --- | --- | --- | --- |
| `tools/calm-check.mjs` | 19 | Checks the calm rival never hurts you. | SKIP | Small Magic duel. |
| `tools/cast.mjs` | 97 | Casts a spell with the clock stepped by hand; stills or film; `--spell --hold --shots --then`. | PORT | The "cast tool". Change spell ids. Film needs ffmpeg. |
| `tools/cleave-look.mjs` | 78 | Stills of Cleave across a building; prints what was cut. | REWRITE | Re-write for our Cleave API. |
| `tools/cold.mjs` | 59 | First-visit load time with CPU and network throttle. | PORT | Good for bundle/load gate. |
| `tools/cover-stills.mjs` | 76 | Clean 2560x1440 stills for covers. | SKIP | |
| `tools/duel-check.mjs` | 106 | Plays duel rules with no hands. | REWRITE | Model for our rules checks (ward blocks bolt etc.). |
| `tools/duel-net-check.mjs` | 274 | Two browsers through Patch rooms. | SKIP | Patch. |
| `tools/edit.mjs` | 14 | Exact text replace helper. | SKIP | |
| `tools/errors.mjs` | 15 | Loads the page, prints errors. | PORT | Tiny. |
| `tools/fall-check.mjs` | 74 | Fallen wizard and staff pose check. | SKIP | Wizard. |
| `tools/firebench.mjs` | 54 | Keeps one patch burning; stills at 45 m to inside. | PORT | Fire-spread look check. Needs our lab hook. |
| `tools/gaps.mjs` | 67 | Plays in real time; reports frames slower than 30 ms and errors; `--cast`. | PORT | The "frame-gap tool". Matches our gate (no frame > 30 ms). |
| `tools/go.sh` | 6 | Build, then one still. | SKIP | |
| `tools/hear.mjs` | 82 | Renders the sound offline to WAV. | SKIP | Needs `sound.js`. |
| `tools/hits-level.py` | 13 | Loudness of hit sounds. | SKIP | |
| `tools/hits-level.sh` | 6 | Runs the above. | SKIP | |
| `tools/hud-check.mjs` | 84 | Stills of hit marks and numbers. | SKIP | |
| `tools/lives-look.mjs` | 44 | Stills of life bars. | SKIP | |
| `tools/loading-still.mjs` | 27 | Makes `loading.webp`. | SKIP | |
| `tools/lobby-look.mjs` | 33 | Stills of lobby. | SKIP | Patch. |
| `tools/move-check.mjs` | 78 | Measures jump height and dash distance. | REWRITE | Pattern for movement checks. |
| `tools/no-pointer-lock.mjs` | 52 | `guard(chromium)`: fake pointer lock so tests never grab the real mouse. | PORT | Needed by all page tools. |
| `tools/pad-check.mjs` | 148 | Pretend gamepad checks menus and spells. | REWRITE | Pattern for gamepad checks. |
| `tools/patch-test-link.mjs` | 64 | Uploads a test link to Patch. | SKIP | Patch. |
| `tools/play-page.mjs` | 35 | Stand-in Patch play page. | SKIP | Patch. |
| `tools/portrait.mjs` | 41 | Wizard portrait. | SKIP | Wizard. |
| `tools/probe.mjs` | 36 | Runs JS in the page against `window.lab`, prints result. | PORT | Good for sim snapshot checks. |
| `tools/reset-check.mjs` | 66 | After breaking, burning, freezing: reset and check everything is back. | REWRITE | Pattern for our reset and determinism checks. |
| `tools/resize-check.mjs` | 40 | Canvas size after resize during load. | PORT | Small. |
| `tools/rig.mjs` | 25 | Two players on one PC (Patch host). | SKIP | Patch. |
| `tools/rooms-check.mjs` | 82 | Patch rooms checks. | SKIP | Patch. |
| `tools/rounds-check.mjs` | 24 | Round length vs rival skill. | REWRITE | Idea for our bot balance survey. |
| `tools/rules-check.mjs` | 162 | Checks rule sets (lightning, ring, fire fade). | REWRITE | Pattern for rule checks. |
| `tools/rules-look.mjs` | 97 | Stills of ring and lightning. | SKIP | |
| `tools/sandbox-check.mjs` | 75 | Plays the sandbox through. | REWRITE | Pattern for a smoke test. |
| `tools/scene.mjs` | 65 | Plays a cast list and logs every state change (fell, broke). | PORT | Good for deterministic event logs. |
| `tools/screens.mjs` | 79 | Stills of each screen. | SKIP | Small Magic screens. |
| `tools/serve.mjs` | 27 | Static server for `dist/`, no cache. | PORT | Tiny. |
| `tools/sheet.sh` | 5 | Tiles four stills. | SKIP | |
| `tools/shots.mjs` | 75 | Stills with camera, yaw, pitch, `--time`. | PORT | Generic still tool. |
| `tools/sonniss-list.mjs` | 14 | Lists Sonniss files. | SKIP | Banned. |
| `tools/sound-live.mjs` | 24 | Checks live sound. | SKIP | |
| `tools/sound-sources.json` | 274 | Table of the 68 Sonniss sources. | SKIP | Banned. |
| `tools/sounds.mjs` | 182 | Downloads and cuts Sonniss recordings. | SKIP | Banned. |
| `tools/spells-look.mjs` | 50 | Stills of spell bar. | SKIP | |
| `tools/tap-check.mjs` | 49 | A click with no spell is not kept. | SKIP | |
| `tools/title-look.mjs` | 54 | Stills of title menu. | SKIP | |
| `tools/wall-check.mjs` | 134 | Wall stops fire, lightning, frost; explosion knocks it down; nobody walks through. | REWRITE | Test list for our wall. |
| `tools/wall-look.mjs` | 76 | Stills of wall rising, struck, falling. | REWRITE | |
| `tools/warmup-check.mjs` | 89 | Practice while matchmaking (Patch). | SKIP | |
| `tools/wizard-clear.mjs` | 37 | Staff near legs. | SKIP | Wizard. |
| `tools/wizard-drive.mjs` | 67 | Wizard stills. | SKIP | Wizard. |
| `tools/wizard-look.mjs` | 50 | Wizard stills. | SKIP | Wizard. |
| `tools/wizard-pour.mjs` | 47 | Wizard stills. | SKIP | Wizard. |
| `tools/wizard-strip.mjs` | 44 | Wizard stills. | SKIP | Wizard. |
| `tools/wizard.py` | 72 | Blender script: Mixamo files to `wizard.glb`. | SKIP | Mixamo. Banned. |

### 2.5 Folder summaries

| Folder | Files | Summary | Licence | Verdict |
| --- | --- | --- | --- | --- |
| `public/` | 29 (about 9 MB) | `music/` 3 Kevin MacLeod pieces; `sfx/` 5 Kenney footsteps; `ui/` 18 webp medallions, logo, life bar, loading; `LICENSES/` CC-BY-4.0 and CC0 texts; `CREDITS.md`. | music CC BY 4.0; sfx CC0; ui AI-made (not usable); rest MIT | SKIP (all). Only the CC0 steps could be used. |
| `docs/` | 1 | `rune-circles.jpg` screenshot. | n/a | SKIP |
| `vendor/three-avbd/` | 83 | See 2.6. | MIT (Steven Bobyn) | SKIP for sim (WebGPU, non-deterministic). Possible only for non-gameplay debris. |

### 2.6 vendor/three-avbd/ (by folder)

Upstream: https://github.com/sbobyn/three-avbd, commit `cd3ce901557aa9cf4f7ede489fac385971d383ea` (2026-10-24, the 0.4.0 release candidate). Source: `VENDOR.md`. npm only has up to 0.3.0.

| Folder | Files | Lines | What it is |
| --- | --- | --- | --- |
| root | `LICENSE`, `README.md`, `THIRD_PARTY_NOTICES.md`, `VENDOR.md` | 4 files | MIT text, readme (says WebGPU needed), notices, vendor note. |
| `src/lib/` | 9 | 2207 | Public API: `World`, bodies, joints, raycast, mesh, push, SDF, `advanced.ts` (joint record layout). |
| `src/avbd3d/` | 48 | 11561 | 3D GPU solver, WGSL kernels (collision, hull, solve, SDF), scenes, bench. |
| `src/avbd2d/` | 23 | 6207 | 2D version (CPU and GPU). Not used by Small Magic. |

Changes by Patch (VENDOR.md at 5a8fc4b): one kernel, `src/avbd2d/gpu/wgsl-topology.ts` `sortAdjacency` (heap sort for long lists). Order unchanged.

## 3. Changes in the two always-MIT folders after v2.2.1

Command: `git diff --stat 5a8fc4b 7a32e7b -- vendor/three-avbd src/physics`

```
 vendor/three-avbd/VENDOR.md        |  9 +++++++--
 vendor/three-avbd/src/lib/world.ts | 17 +++++++++++++++++
 2 files changed, 24 insertions(+), 2 deletions(-)
```

| Folder | Change |
| --- | --- |
| `src/physics/` | No change. `builder.ts`, `materials.ts`, `structure.ts` are the same in v2.8.0. Nothing to gain by taking the later version. |
| `vendor/three-avbd/` | `src/lib/world.ts`: new `Body.poseInto(pos,p,rot,q)` and `World.poseInto(...)`. It writes a body pose into caller arrays so no new array is made each read. Same numbers. Perf only (about a fifth of script time saved with hundreds of loose bodies). `VENDOR.md` text updated. Upstream commit is unchanged. |

Verdict: the later version is safe to take (both MIT). It matters only if we use three-avbd, which we do not plan to.

## 4. Special care

### 4.1 Non-deterministic code (cannot go into `src/sim` as is)

Counts are LINES with `Math.random` / `Date` / `performance.now` per file at 5a8fc4b (grep -n; a line can hold several calls; total 468 calls in 17 files).

| File | Hits | Where it matters |
| --- | --- | --- |
| `src/ruin.js` | 43 | Debris dust, leaf colour, `heave` sod and clod angles. Mixed sim and render. |
| `src/spells.js` | 40 | Frost and fire cast effects, tree hits. |
| `src/blast.js` | 20 | Particle spawn only (but also order of tree hits). |
| `src/fire.js` | 20 | Spread test `Math.random() < dt*0.26*...`, fuel use `0.75+0.5*Math.random()`, tree ignition, `drain`, `fan`. Must be seeded. |
| `src/twister.js` | 16 | Not used. |
| `src/main.js` | 13 | Timing and loading; includes `performance.now`/`Date.now` (9). |
| `src/hole.js` | 11 | Not used. |
| `src/cleave.js` | 10 | Particles. |
| `src/giant.js` | 7 | Not used. |
| `src/stroke.js` | 4 | Bolt path jitter. Render; seed from sim. |
| `src/fx.js`, `src/duel.js` | 3, 1 | `duel.js` aliases `R = Math.random` (33 uses): rival AI and spawn. |
| `src/meadow/world.js` | 2 | Dust and slide block sparks. |
| `src/billows.js`, `src/music.js`, `src/sound.js`, `src/time.js`, `src/wall.js` | 1-2 each | Render or audio. |
| `src/physics/*.ts` | 0 | Clean. Builder has its own seeded `rng`. |
| `src/noise.js` | 0 | Seeded (`20261110`). Clean. |

Other determinism risks:

| Risk | Where |
| --- | --- |
| Frame-rate dependent steps (`dt` varies; `U.uNow` clock) | `fire.js` `sim(dt)`, `world.slide(dt, real, ...)`, `ruin.update(dt)`. Our sim uses fixed 60 Hz, so this is fixed by design. |
| Iteration over `Set` (`active`) | `fire.js`: `[...active]`. JS `Set` keeps insertion order, so it is deterministic if inserts are. |
| Fire writes to `world`'s data texture `S.touch()` | Sim and render are mixed. Split on port. |
| `Math.sin` hash (`hash(n)` in `fire.js`) | Fine in one engine. Float differences across engines are rare but possible for `Math.sin`. Prefer an integer hash. |
| AVBD solver (GPU, float, async read-back) | `ruin.js`, `structure.ts`. Not deterministic across devices. Cannot be in sim. |

### 4.2 WebGPU-only code

| File | What |
| --- | --- |
| `src/ruin.js` (lines 38-45) | `navigator.gpu.requestAdapter()`; returns `null` (no ruin) when missing. |
| `src/physics/structure.ts` | `createWorld(renderer: WebGPURenderer, ...)`; type import of `three/webgpu`. |
| `src/physics/three-webgpu-shim.js` | Stub for the import. |
| `vendor/three-avbd/` | WGSL compute kernels. Needs WebGPU. |
| `src/main.js` | Main renderer is `WebGLRenderer` (WebGL2). Not WebGPU. Good: our render layer can stay WebGL. |

### 4.3 Files with mixed or non-MIT content

| File | Issue |
| --- | --- |
| `src/sound.js` | MIT code, but it is built to layer Sonniss recordings and names them. Skip. |
| `src/wizard.js`, `tools/wizard*.mjs`, `tools/wizard.py` | Mixamo-specific. Skip. |
| `src/music.js`, `public/music/` | CC BY 4.0 pieces. |
| `src/duel-hud.js`, `src/hud.js`, `src/duel-frame.json`, `public/ui/` | Built around AI-made pictures. |
| `tools/sounds.mjs`, `tools/sound-sources.json`, `tools/sonniss-list.mjs` | Sonniss. |
| `src/net.js`, `tools/rig.mjs`, `tools/rooms-check.mjs`, `tools/play-page.mjs`, `tools/patch-test-link.mjs`, `tools/duel-net-check.mjs`, `tools/lobby-look.mjs`, `tools/warmup-check.mjs`, `patch.json` | Patch platform. Not licence-bad, just not useful. Need `PATCH_REPO`. |
| Source files in general | No per-file licence header. Add the MIT header ("Copyright (c) 2026 Patch", Small Magic v2.2.1, commit 5a8fc4b) to each ported file and an entry in THIRD-PARTY-NOTICES.md. |
| Text style | Comments are in Patch's voice ("a painter's"). Fine. No third-party code found in `src/` other than three.js and three-avbd imports. |

### 4.4 Other points

| Point | Note |
| --- | --- |
| No Rapier here | Small Magic has no Rapier and no WASM. Rapier (Apache-2.0) is our choice; its notice goes in our notices file. |
| Physics for ground | `ruin.js` lays the dug ground as box "tiles" for the solver (`relay`, `layGround`). For Rapier use a heightfield collider rebuilt on dig, or tiles. |
| Cap/slide is hill-only | `world.cap` only looks at `HILL` (`onHill`). The README says the Cleave takes the hilltop off; other ground gets only a ravine (`gash`). Generalising it is new work. |
| Slide is by hand | `world.slide` moves cap blocks "worked out by hand, not by the engine" (README). Good for determinism: it is plain maths. |
| three.js version | 0.186.1. Check ours matches before porting shaders. |
| `?capture` mode | Clock off; `window.lab.step(dt,n)` advances. This is how headless tools work. We need the same. |

## 5. System map at 5a8fc4b

| System we want | Where (file: function) | Missing? | Notes |
| --- | --- | --- | --- |
| Fire spread over grass | `src/fire.js`: `createFire()`; `sim(dt)`; `ignite`, `fan`, `scorch`, `quench`, `regrow`, `drain`, `near`; helpers `can`, `light`, `each`, `at`. Grid 1 m cells, arrays `fuel`, `heat`, `reach`, `green`, `active`. Flames: `src/flames.js` `createFlames()` / `flames.add`. Grass reads burn: `src/grass.js`, ground map `tState` in `src/air.js`. | No | Spread chance uses wind dot product (downwind faster) and `reach` falls each hop, so a fire dies out. |
| Crater (explosion) | `src/blast.js`: `impact()` -> `world.dig(C.x,C.z,7.2,2.7)`, `fire.scorch(C.x,C.z,10.5)`, `world.mark(...)`, `ruin.blast(p,17,3.4)`, `ruin.heave(C.x,C.z,7.2,{sods:26,clods:56})`. | No | Gather phase `begin/gather/cancel/fire`, `windup` 1.25 s (`RULES.blast.gather`). |
| Dig | `src/meadow/world.js`: `dig(x,z,r,depth,{lip,rays})`; undo `unbare(n)`; sim side hook `onDig(box)`; `capBite`. Physics floor: `src/ruin.js` `relay(box)`, `layGround`, `groundTile`. | No | Bowl, steep edge, lip, flung rays. Seed from `x*0.37+z*0.73` (deterministic). |
| Gash (ravine) | `src/meadow/world.js`: `gash(pts,w,depth,{lip,small})`. Called from `src/cleave.js` `cut()` and `src/giant.js`. | No | Line of points from `world.aim` hits. |
| Cap (hill top removed) | `src/meadow/world.js`: `cap({eye,n,e1,e2,theta,reach,slide})`, `capRecut`, `capTop`, `capBlock`, `capState`. Hill only (`HILL`, `onHill`). | No | Returns false when plane normal `n.y < 0.3`. |
| Slide | `src/meadow/world.js`: `slide(dt,real,fx,heave)`. Cap blocks slide away, then break into blocks. | No | By hand, no physics engine. |
| Stones that settle in the crater | `src/ruin.js`: `heave(x,z,r,{sods,clods,power,up})` throws pre-made sod and clod bodies from the dug bowl (`throwOut`, `sodKs`, `clodKs`); AVBD bodies then rest. `hang(realDt)` for Cleave lifts. | No | New version: Rapier dynamic bodies, seeded throw, sleep. |
| Stone wall (stand on it) | `src/wall.js`: `createWalls()`; `raise({id,who,x,z,yaw})`, `cross(a,b)`, `push(f,r)`, `floor(x,z,y,ground)`, `struck(w,at,hard)`, `left(w,hp,side)`, `clear()`, `update(dt)`. Rules: `src/duel.js` `RULES.wall`, `raiseWall(w, on)`, `batter()`. | No | `floor()` is what makes it standable. |
| Ward | `src/duel.js`: `RULES.ward {lasts:0.75, sharp:0.22, every:1.3, slow:0.35}`; timer `w.ward` (lines ~428-430); fire block in the burst function (`w.ward >= 0` -> sparks, `tell('blocked')`); lightning block in `shock()`; "sent back" when raised in the sharp window; visual `w.shield` mesh with `uPower` (lines ~930-935). | Partly | No separate file. Ward is rules inside `duel.js` plus a shield mesh. |
| Frost pool | Rules: `src/duel.js` `RULES.frost {reach:13, wide:2.6, lasts:2.2, every:5, damage:9, slow:0.5, chill:1.5, ...}`, `w.frost`, `w.cold`, `w.chilled`, `frostOwed`. Ground effect: `src/spells.js` frost pour branch -> `world.mark(x,z,r,channel,amount)` (channel g = frozen), `fire.quench`; trees `tree.frost`; frozen water walkable: `world.walk()`. | Partly | No "pool" object. Frost is a poured stream that writes the frozen channel in the ground map. Blast clears it: `world.mark(C.x,C.z,17,1,-1)`. |
| Lightning stroke | Render: `src/stroke.js` `createStrokes(scene, ground)`: `bolt(a,b,colour,pin)`, `crawl`, `earth`, `update`, `glare(t)`. Rules: `src/duel.js` `strike(w)` (reach, wall stop via `walls.cross`, hit test `near(...)`, `shock(o,w)`), `RULES.spark`. | No | Instant hit-scan; tap of the left button. |
| Lightning breaks a charge | `src/duel.js` lines ~277-280: struck while `w.gather >= 0` -> `w.gather = -1; w.wait.blast = Rl.blast.broken (2.5)`; same for held fire `w.hold` (`Rl.fire.broken` 0.4). Sparks `sparks(w.circle,...)`. | No | In the damage function (about line 261-282). Ward and `quiet` skip it. |
| Cleave: cut line | `src/cleave.js`: `createCleave()`; `steer`, `hold(down,eyeAt,dir)`, `cancel`, `cut()` (plane through eye and two seam ends; `U.uCut`), `strike(eyeAt,from,to)`, `along(t)`. Things cut: `src/ruin.js` `cleave({eye,n,e1,e2,theta,reach,slide})` (welds, pieces, trees). Ground: `world.cap`, `world.gash`. | No | Pace/time-stop via `api.pace`. |
| Cleave: ravine | `src/cleave.js` `cut()`: builds `line` of ground hits with `world.aim`, then `world.gash(furrow,1.2,1.5)` and `ruin.heave(...,{sods:1,clods:2,power:0.5})`. | No | |
| Ruin / breaking buildings | `src/structures.js` `plan()` (uses `Builder`); `src/physics/builder.ts` `Builder` (`autoWeld`, `grain`, `weld`); `src/physics/materials.ts` `WELDS`, `weldKind`; `src/physics/structure.ts` `Structure.build`, `settle`, `markBroken`, weld arming; `src/ruin.js` `createRuin()`, `onBreak`, `blast`, `touches`, `block`, `ray`, `reset`, `memory`. | No | WebGPU AVBD. Needs a Rapier rewrite of the solver part. |
| Quality tiers | None. Only: `renderer.setPixelRatio(min(dpr,1.5))` (main.js:78); a listener for Patch `qualitychange` (main.js:724); a refusal when software GL is detected (main.js:84-91, `?slow` skips); fixed counts: grass 300000 + 420000, flowers 110000 (`meadow/world.js:465-467`), flames cap 2800 (`createFlames(air, cap=2800)`), shadow map 4096 (world.js `lamp.shadow.mapSize`). | YES, missing | We must design tiers. These counts are the knobs to tier. |
| Frame-gap tool | `tools/gaps.mjs` (`--seconds`, `--cast`); `tools/cold.mjs` (load gaps under throttle). | No | Real-time, reports frames over 30 ms. |
| Cast tools | `tools/cast.mjs` (stills/film), `tools/scene.mjs` (state log), `tools/shots.mjs` (stills), `tools/probe.mjs` (eval in page), `tools/firebench.mjs`, `tools/wall-check.mjs`, `tools/reset-check.mjs`. Page hook: `window.lab` in `src/main.js` line 361 (`step`, `setInput`, `teleport`, `view`, `reset`, `ready`, `begin`). | No | All depend on `?capture` and `window.lab`. |
| Headless determinism check | None. Nothing hashes state. `tools/reset-check.mjs` checks put-back only. | YES, missing | Write our own snapshot hash. |

## 6. Suggested port order

1. `src/physics/builder.ts`, `src/physics/materials.ts` (PORT, add MIT header, notice entry).
2. `src/noise.js` (PORT). Use `rng(seed)` in sim.
3. Sim: height-delta grid from `meadow/world.js` (`dig`, `gash`, `mark`) and cell fire from `fire.js` (REWRITE, seeded).
4. Sim: wall queries (`cross`, `push`, `floor`) and duel rules (ward, frost, charge break).
5. Render: `flames.js`, `fx.js`, `grass.js` (PORT, with tiers), `stroke.js` (PORT), `shape.js` (PORT).
6. Rapier debris: `heave` idea; building weld break logic from `structure.ts` idea.
7. Tools: `no-pointer-lock.mjs`, `gaps.mjs`, `cast.mjs`, `shots.mjs`, `scene.mjs`, `probe.mjs`, `serve.mjs`, plus our `window.lab`.
