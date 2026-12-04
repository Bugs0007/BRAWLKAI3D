# Brawlkai 3D: the full plan

Goal: a 3D third-person browser arena brawler. Fighters move like Flowbound (flow movement, element Shift moves, wall kicks). Magic changes the world like Small Magic (spreading fire, craters, stone walls, cleave, breakable buildings). Same Brawlkai soul: bots, power-orb forms, anime heroes, Shorts.

Read docs/RESEARCH.md first. Code we may reuse: Small Magic **v2.2.1 (commit 5a8fc4b) = MIT**, plus **three-avbd** and **src/physics/** (MIT in every version). Everything else from Small Magic: ideas only. Flowbound: ideas only.

## Tech stack
| Layer | Choice | Why |
|---|---|---|
| Language / build | TypeScript, Vite, Vitest, Playwright | same as Brawlkai 2D |
| Render | three.js, **WebGPURenderer with WebGL2 fallback** | Small Magic runs on it; fallback keeps phones and Safari working |
| Gameplay physics | own deterministic capsule controller in src/sim/physics (Rapier dropped, see DECISIONS) | deterministic, runs in browser and Node (server + bots + tests) |
| Visual destruction | **three-avbd** (WebGPU) for debris and breaking buildings; simple tween debris on WebGL | looks like Small Magic, never decides who wins |
| Terrain | heightfield (diggable) + block structures (pre-split pieces) + element objects (ice wall, pillar, ice road) | deterministic edits, small snapshots |
| Navigation (bots) | recast-navigation-js navmesh + jump links, rebuilt in tiles when terrain changes | 3D bots |
| Net | WebSocket server, server-authoritative 60 Hz sim, 30 Hz snapshots, client prediction (port SUPAFIGH pattern) | proven in 2D Brawlkai |
| Look | toon shading (2 to 3 bands) + outline, painted post pass, bloom | anime + Small Magic painterly feel |
| Audio | procedural Web Audio + CC0 packs (Kenney) | no licence risk |
| Bodies and base motion | MakeHuman 2 / MPFB 2 base body (CC0 export, game engine rig) + CMU mocap clips; anime style built in code | realistic deformation and natural motion without hand-animating everything |

## Architecture
```
src/
  sim/            pure TS, no three.js imports. Deterministic. Runs in browser, Node server, tests.
    world.ts        one round: terrain, fighters, projectiles, element objects, orbs
    fighter/        state machine driven by an Intent each tick; flow movement; combat states
    movement/       flow.ts (momentum, slide, wall run, wall kick, air dash, ground pound, vault), shift.ts (element moves)
    physics/        own capsule controller: heightfield + OBB contacts, queries
    terrain/        heightfield, dig/gash/cap/slide, structures, element objects (hp, life, owner)
    elements/       rules table, clash matrix, status (wet, frozen, burning, slowed)
    combat/         hitboxes, damage, knockback, hit stop, forms and power orbs
    heroes/         hero kits as data + move logic
    ai/             bots (utility AI + navmesh)
    rng.ts, snapshot.ts, events.ts
  render/         three.js only. Reads sim state + events, never writes sim.
    characters/     code-built rig, toon material, procedural animation, secondary motion
    fx/             GPU particles, fire, frost, billows, lightning strokes, rune circles, trails, afterimages
    terrain/        heightfield mesh, grass, structure meshes, avbd debris
    camera/         third-person camera, zoom, collision, cinematic camera for Shorts
    post/           painted pass, bloom, outline
    quality.ts      high / medium / low, auto-detect at load
  net/  input/  ui/  audio/  dev/ (labs)
server/           WebSocket game server (Node)
third_party/      small-magic-mit/ (reference clone at 5a8fc4b, git-ignored), notices
```
The one rule: **sim never imports three.js**. Render never changes sim state.

## Hard rules
See CLAUDE.md. Short: no hero nerfs without approval; canon moves only for anime heroes; deterministic sim; Claude does not commit or push; no Claude co-author; no non-MIT Small Magic code; mouse-navigable menus; ASD-STE100 reports; Sonnet sub-agents for bulk work.

## Phases (stop points marked STOP: end the turn and wait for Bhagath)

### Phase 0. Setup and licence import (0.5 to 1 day)
- `git init` in BRAWLKAI3D. Scaffold Vite + TS + three + Rapier + Vitest + Playwright.
- Clone git.patch.gg/blendi/small-magic into third_party/small-magic-mit, `git checkout 5a8fc4b`, confirm LICENSE there is MIT, list its files in third_party/SMALL-MAGIC-INVENTORY.md (what each file does, what we will port). Copy MIT notices into THIRD-PARTY-NOTICES.md. If clone fails, tell Bhagath; he can use the Patch "remix"/"clone" button or download the files.
- Fetch three-avbd (github.com/sbobyn/three-avbd), note its commit and licence.
- Write docs/DESIGN-NOTES.md: port vs rewrite list per file, risks.
- Report the inventory and port list, then continue to Phase 1 (no wait).

### Phase 1. Core loop and grey-box arena (2 to 3 days)
- Fixed 60 Hz sim loop, render interpolation, seeded RNG, snapshot + hash.
- Own deterministic capsule controller (Rapier dropped), slopes, steps, ground snap.
- Third-person camera: over the shoulder, wheel zoom, camera collision, crosshair, smooth follow.
- Quality tiers with auto-detect (Small Magic idea): picture scale, shadows, particle budget.
- Grey-box test arena: floor, ramps, walls for wall kicks, ledges over a void, a tower.
- Dev labs by address flag: ?lab=move, ?lab=fx, ?lab=terrain, ?capture (manual clock), ?bot=0..1.
- Exit: run around the grey box at 60 fps on a mid laptop; same seed gives same hash twice.

### Phase 2. Flow movement (the heart) (4 to 5 days)
Base kit for every fighter (numbers in docs/specs/movement-tuning.json):
- Run with acceleration and momentum keep, sprint, double jump, coyote time, jump buffer, variable jump.
- Wall kick (jump near a wall in the air), wall run (short, along or up a wall), ledge grab and vault.
- Slide (keeps speed, slide-jump = long jump), air dash (one per airtime, toward the camera aim), ground pound with shockwave, landing roll.
- Element Shift moves: Fire aimed dash (about 11 m), Earth ride (rock slab, Jump halfway keeps speed), Ice surf (lays an ice road), Air ball (floaty, high air control, wall bounce).
- Movement profiles are data per hero. ?lab=move shows live sliders, ghost arcs, and speed readout.
- Headless movement tests: jump height, gap crossed, dash length, wall-run height, time to cross the arena per hero.
- **STOP**: Bhagath plays ?lab=move with grey capsules and says it feels right.

### Phase 3. Characters: MakeHuman base body + code-built style (4 to 5 days)
Confirmed 3 Dec. See RESEARCH.md section 4 and DECISIONS.md.
- Prep (Claude Code does it): install Blender 4.2+ (`winget install BlenderFoundation.Blender`), install the MPFB extension, write tools/export-bodies.py and run it headless (`blender -b -P tools/export-bodies.py`) to export 3 CC0 bodies (slim, normal, heavy) with the game engine rig, low-poly proxy, to public/bodies/*.glb. Also download the CMU BVH clips needed (idle, run, sprint, jump, land, kicks, flips) into tools/mocap/ (git-ignored source) and bake retargeted clips into public/anims/.
- Base body: CC0 bodies exported from MakeHuman 2 (glTF) or MPFB 2 in Blender, with the "game engine" rig, low-poly proxy, no textures. Make 2 to 3 builds (slim, normal, heavy) with the sliders. Export is a one-time step on Bhagath's PC; the game only loads the .glb files (public/bodies/).
- Anime look on top, built in code: toon material, outline, flat colours, scaled head bone for stylised proportions, spiky hair from cones/extrusions on the head bone, outfits from shapes bound to bones, eyes as canvas decals.
- Fallback (if the MakeHuman body looks wrong in toon style or is too heavy on phones): the pure code-built body below.
- Pure code body (fallback): a THREE.Skeleton built in code, body from primitives (capsules, boxes, lathe and extruded shapes), each part bound to one bone (rigid skin), chibi proportions.
- Anime look: toon material, outline, flat colours, spiky hair from cones/extrusions, eyes as decals drawn on a canvas texture in code.
- Animation sources: (1) CMU motion capture (free for any use) for natural base cycles: idle, run, sprint, jump, land, kicks, flips, cartwheels. Retarget in Blender (or three.js SkeletonUtils) onto the game rig and bake to clips, in place (root motion removed: the sim moves the body, the clip only animates it). (2) Hand-made poses as data (keyframes per bone) for supernatural moves (element casts, dashes, surf, ball, ultimates). (3) Procedural layers on top: foot IK on slopes, lean into turns, run cycle from speed, spring physics on hair, cape and scarf, squash and stretch on jump and land, anticipation and follow-through on attacks.
- Character creator lab (?lab=chars): turntable, pose scrubber, all animations on loop.
- Start with the 4 original Elementalists (EMBER fire, TIDE water, BOULDER earth, GALE air; names not final).
- Use references/heroes/ images as the target. **STOP**: show turntable stills and a short clip.

### Phase 4. Combat core (3 to 4 days)
- LMB light string (2 to 4 hits), RMB heavy (hold to charge with a rune circle), E / F skills, R ultimate, guard.
- Aimed projectiles: light ones track the crosshair, heavy ones turn slowly. Big moves have a wind-up; a hit first cancels them.
- Hitboxes on bones, hit stop, knockback, launch, ledge ring-out, stagger, armour (Earth).
- Health, power orbs and 4 forms per hero, stacked form-health bar (same rules as 2D Brawlkai).
- Modes: 1v1, 2v2, 3v3, free-for-all up to 8 with bots.

### Phase 5. Living terrain and destruction (5 to 6 days)
- Heightfield arena that can be dug: craters, ravines (cleave), hilltop sliced off into climbable blocks (port world.dig / gash / cap / slide from MIT code if present, else rewrite).
- Structures (huts, towers, trees) built from pre-split pieces. Sim tracks which pieces are broken (deterministic). Render shows the fall with three-avbd on WebGPU, simple tweens on WebGL. Pieces sleep until touched.
- Grass that burns and spreads (port fire.js idea, grid on the heightfield), scorch marks.
- Element objects with hp and life time: ice wall, ice road, stone pillar, stone wall (standable), mud, water pool, frost pool.
- Rules table + clash matrix (docs/specs/element-rules.md). Unit test every row.
- Navmesh rebuild in tiles after terrain changes.

### Phase 6. Kits: Elementalists + Small Magic spells (4 to 5 days)
| Hero | Light | Heavy | E | F | R ultimate | Shift |
|---|---|---|---|---|---|---|
| EMBER (fire, pressure) | fast fire string | charged fire bolt | Propel (jet back) | fire ring on ground | Sun Fall (a sun over the hand, thrown where you look) | fire dash |
| TIDE (water, control) | ice shards (slow) | water whip (pull) | ice wall, press again to roll as wave | frost pool | Kraken (water arms grab and freeze) | ice surf |
| BOULDER (earth, weight) | rock throw | meteor punch | stone pillar under target | wall of stone | Meteor Slam (leap, crater, debris) | earth ride |
| GALE (air, speed) | wind blades | gust (knock-off) | wind guard (catch and throw back shots) | tornado (follows aim) | Tornado Field | air ball |
Names of abilities are ours. Shared power-up runes on the map give Small Magic spells to anyone: Lightning (cancels charges), Ward (reflect), Explosion (ground circle then crater), Cleave (time slows, draw a line, everything on it is cut), Rewind (offline and sandbox only unless it works online).

### Phase 7. FX, post and sound (4 to 5 days)
- GPU particle system with budgets per quality tier.
- Fire that licks and spreads, smoke billows, frost crystals growing, water splashes, wind streaks, lightning strokes, rune circles for charges, explosion telegraph circles.
- Afterimages on dashes, speed lines, motion trails on weapons and fists, impact frames, camera shake by force, 0.15 s slow-mo on KO.
- Painted post pass + bloom + outline. Day/sunset lighting presets per map.
- Procedural sound in Web Audio (like Small Magic's sound.js idea) + CC0 hits and steps.
- Use references/flowbound and references/small-magic clips as the target. **STOP**: show a 20 s clip.

### Phase 8. Bots, menus, match flow (3 to 4 days)
- Bots: navmesh pathing with jump/dash links, utility AI (chase, keep range, dodge, use terrain: raise walls, melt ice, knock off ledges), skill 0..1.
- Menus: title, PLAY = match setup (solo + bots by default), hero select with turntables, map select, settings (quality, volume, mouse speed, key binds). Every menu works with the mouse.
- Touch controls (twin stick + buttons, editable layout) and gamepad.

### Phase 9. Online (3 to 4 days)
- Port SUPAFIGH server pattern: rooms, server-authoritative sim in Node, 30 Hz snapshots, prediction and reconciliation for the local fighter, interpolation for others.
- Terrain edits and element objects go in snapshots as compact diffs.
- Test: two tabs, 2v2 with heavy terrain use, no desync for 5 minutes. Host on Render later.

### Phase 10. Maps (ongoing)
- ELEMENT MEADOW (grass, huts, pond, hill, cliff ledge): first real map.
- Later: 3D versions of fan favourites (Valley of the End, Tournament of Power arena) when anime heroes arrive.

### Phase 11. Anime heroes (one at a time, after core is fun)
- Bhagath supplies reference screenshots per hero (base + forms). Code-built model must match the reference. Canon moves only.
- Order suggestion by channel data: Naruto, Sasuke, Goku, Luffy, Ichigo, Jiren. Giant avatars (Kurama, Susanoo) as big code-built rigs.

### Phase 12. Shorts tooling and deploy
- Replay from inputs (deterministic) + cinematic camera director (follow, orbit, pull out for ultimates) + recorder to vertical 1080x1920 and landscape.
- Deploy to a new Vercel project. Perf gate before deploy (frame time, load time, memory).

## Quality gates (every phase)
typecheck, unit tests, e2e smoke, determinism hash (same seed twice), frame-time report (gaps > 30 ms), bundle size, and from Phase 4 a bot balance survey before and after. Update docs/PROGRESS.md and docs/DECISIONS.md each phase.

## Size and honesty
About 8 to 12 weeks of Claude Code sessions for Phases 0 to 9. Phases 0 to 2 decide if the game feels good; do not rush them. Hardest parts: code-built characters that look good, 3D bots, and online sync with terrain changes. WebGPU is not on every phone: the WebGL fallback keeps it playable with simpler destruction.
