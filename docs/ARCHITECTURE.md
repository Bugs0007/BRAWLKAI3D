# Architecture: how Brawlkai 3D works

Read this before you change code. It is short on purpose. For the reason behind a choice, see `docs/DECISIONS.md`.

## 1. The big idea: two halves

```
 keyboard / mouse / bot            src/input, src/sim/ai
          |  Intent (small integers)
          v
   +--------------+   events, state    +----------------+
   |  src/sim     | -----------------> |  src/render    |
   |  (the game)  |   (read only)      |  (the picture) |
   +--------------+                    +----------------+
          ^
          |  data only
     src/data  (heroes, maps)
```

- **`src/sim` is the game.** It is pure TypeScript. It never imports three.js or any browser API. It is deterministic: the same seed and the same inputs always give the same result.
- **`src/render` is the picture.** It reads sim state and sim events. It never writes to the sim.
- **`src/data` is content.** One file per hero, one file per map. Plain data.
- **`src/dev` holds the lab pages** (movement, animation, characters). **`src/input`** turns keys and mouse into an `Intent`.

Why: online play (planned) needs the server and every client to compute the same result. Bots and tests also run the sim without a browser.

### The determinism rules (do not break them)
1. No `Math.random`, no `Date`, no `performance.now` in `src/sim`. Use `world.rng` (`src/sim/rng.ts`).
2. Use `src/sim/dmath.ts` for sin, cos, atan2 and exp. Do not use `**`. Native trig can differ between machines.
3. Do not loop over a `Set` or object keys in an order that changes the result. Sort first.
4. Render code must never change sim state.
5. A test (`tests/sim-rules.test.ts`) scans `src/sim` for banned calls.

The **golden hash** (`tests/golden.json`, test `tests/determinism.test.ts`) hashes a scripted match. If you change sim behaviour on purpose, the hash changes. Update it on purpose, and write one line in `docs/DECISIONS.md`. If it changes and you did not expect it, you have a bug. The hash must also be the same in Chromium, Firefox and WebKit (`npm run test:e2e`).

## 2. The tick loop

`src/render/app.ts` runs the sim at a fixed 60 Hz (`STEP_HZ` in `src/sim/world.ts`). It draws every frame and interpolates between ticks.

`step(world, intents)` in `src/sim/world.ts` does this each tick:
1. Clear `world.events`.
2. For each fighter: take the bot intent or the player intent. Skip dead fighters (respawn timer) and fighters in hit stop.
3. `combatPre` (mask buttons during attacks) -> `stepFighter` (movement) -> `combatPost` (attacks, hits).
4. `stepWorldCombat` (projectiles, orbs) -> `stepAbilitiesWorld` (shots, zones, clones, beams) -> `stepLiving` (hazards, props, fire, walls) -> `resolveLiving` (explosions, queued deaths).
5. `world.tick += 1`.

**Events** (`src/sim/events.ts`) are things that happened this tick (`hit`, `land`, `break`, `cast` ...). Render and sound read them. They are not hashed.

## 3. Folder map

| Path | What it holds |
|---|---|
| `src/sim/world.ts` | `World` type, `createWorld`, `step`, snapshot hash |
| `src/sim/fighter.ts` | `Fighter` state (position, velocity, act, hp, cooldowns ...) |
| `src/sim/input.ts` | `Intent` and the `BTN` bit flags |
| `src/sim/movement/flow.ts` | The movement state machine: ground, slide, air, wall run, wall kick, Shift moves |
| `src/sim/movement/tuning.ts` | Movement numbers per hero, from `docs/specs/movement-tuning.json` |
| `src/sim/physics/controller.ts`, `geom.ts` | Capsule character controller, heightfield and box (OBB) collision, raycasts |
| `src/sim/combat/combat.ts` | Light string, heavy bolt, guard, poise, form layers, orbs, KO, respawn, teams |
| `src/sim/combat/tuning.ts` | Combat numbers, from `docs/specs/combat-tuning.json` |
| `src/sim/abilities/engine.ts` | The ability engine: runs hero moves built from library patterns |
| `src/sim/abilities/forms.ts` | Form levels and their multipliers |
| `src/sim/level/living.ts` | Living terrain: hazards, props, breakable walls, fire, craters, element objects |
| `src/sim/level/registry.ts`, `greybox.ts` | Map lookup and the grey-box arena |
| `src/sim/level/scale.ts` | The larger copy of the map that the sim uses (`WORLD_K`). `src/render/world/raw-view.ts` is the way back for the scenery |
| `src/sim/ai/wander.ts` | The bot brain (movement, melee, moves, orbs) |
| `src/data/heroes/*.ts` | One file per hero (`HeroDef`). Auto-registered. |
| `src/data/maps/test-arena.ts` | The test map |
| `src/render/app.ts` | Main loop, scene, camera, HUD wiring |
| `src/render/char/*` | Characters: rig, body, hero looks, animation (see section 7) |
| `src/render/living.ts` | Draws walls, props, fire, craters, debris |
| `src/render/hud.ts`, `train.ts`, `menu.ts` | HUD, training panel, start menu |
| `src/dev/*` | Lab pages |
| `tests/`, `e2e/` | Unit tests (Vitest) and browser tests (Playwright) |
| `tools/` | Build and check scripts: mocap baking, body export, frame gaps, bundle size, balance survey |
| `public/anims`, `public/bodies` | Baked animation clips and exported base bodies |

## 4. Heroes are data

A hero is one file `src/data/heroes/<id>.ts` that exports a `HeroDef` (`src/data/heroes/types.ts`). The registry (`src/data/heroes/index.ts`) loads every file in that folder. A new hero needs no change in sim or render code.

A `HeroDef` has:
- `stats`: hp, attack speed, damage, reach, knockback, poise, speed, form layer size, flies.
- `shift`: the Shift move. `{ kind: 'element', element }` is only for EMBER, TIDE, BOULDER and GALE. Anime heroes use `flight`, `blink` or `dash`.
- `look`: colours and shapes for the code-built body (`src/data/heroes/look.ts`). `model` (optional) points to a `.glb` file.
- `kit`: moves `e` (E), `f` (F), `q` (V), `ult` (R, one per form level), `forms`.

A move is an `Ability`: cooldown, windup, recovery, animation name, colours, and `do: Pattern[]`. A pattern is one piece of the **ability library**: `projectile`, `dash`, `blast`, `beam`, `blink`, `stretch`, `flurry`, `strikes`, `buff`, `summon`, `transform`, `object`. The engine runs the patterns in order. Units: 1 px of the 2D game = 0.1 m (`px()`), 2D damage x 0.6 (`dm()`).

To add a hero: copy a similar hero file, change the data, run `npm test`. `tests/roster.test.ts` checks that every hero loads and casts every move.

## 5. Combat in one page

- Numbers live in `docs/specs/combat-tuning.json`. Heroes scale them with `stats`.
- Melee hits are **distance and arc checks in front of the fighter** at the active frame (`hitMelee`). They are not weapon or bone hitboxes.
- `deal()` applies a hit: guard, armour (poise), form layers, stagger, hit stop, then `pushBack()` sets a short horizontal push (`kbX`, `kbZ`, `kbT`) and an optional upward speed.
- Who an attack goes for is decided in one place: `src/sim/combat/aim.ts` (`meant`, `markOf`). Fists, grabs and skills all use it.
- Forms only go up (`setForm` in `src/sim/abilities/forms.ts`). Each form adds health and damage. Nothing takes a form away. A start form is the base.
- What a mode counts and when it ends: `src/sim/rules.ts` (`World.rule`). Its pictures: `src/render/rulefx.ts` and `src/render/ui/rulebar.ts`.
- Teams have no friendly fire. A fall into the void credits the last attacker if the hit was under 4 s ago.

## 6. Living terrain in one page

- `Level` (map data) has static geometry (`geo`: a heightfield plus oriented boxes) and a `living` block: hazards, props and breakable walls.
- At runtime `world.living` holds the state: wall HP, prop HP and fuses, raised objects (stone wall, pillar, ice wall, frost pool, ward), fires, craters.
- Attacks call `hurtWorld(...)` with a point, a radius, damage and an element. Walls, props and objects take damage. Fire spreads on flammable walls. Fire melts ice. Craters dig the heightfield.
- Destruction is **sim state**. A wall is whole or gone. The renderer adds debris as particles. Debris does not affect the sim.

## 7. Characters and animation (render only)

1. **Body:** `src/render/char/body.ts` builds a code-made body on a 22-bone rig (`rig.ts`) in three builds (slim, normal, heavy). `look.ts` and `heroes.ts` add hair, clothes and face from the hero's `look` data. Optional `.glb` models load through `model.ts` and `retarget.ts`.
2. **Clips:** CMU motion capture is baked by `tools/anim/bake.mjs` into `public/anims`. `clipmeta.ts` measures them (natural speed, stride).
3. **State machine:** `machine.ts` maps the sim state (`ground`, `slide`, `air`, `icesurf`, attack, stagger ...) to one of about 55 animation states.
4. **Animator:** `animator.ts` samples the clip for the state, cross-fades, then applies layers (`layers.ts`): lean, look-at, foot IK, springs for hair and cloth, crouch and slide poses (`poses.ts`).
5. Status of every state: `docs/ANIMATION-STATUS.md`. Lab: `/?lab=anim`.

Animation never changes the sim. Hit boxes do not follow the animation. They are sim volumes, timed to match.

## 8. Dev tools

URL flags (full list at the top of `src/main.ts`): `?hero=`, `?mode=`, `?map=`, `?foe=`, `?lab=`, `?quality=`, `?webgl`, `?seed=`, `?capture` (manual clock, for tests only).

`window.__brawlkai` is the test hook: `ready`, `backend`, `frames`, `tick`, `hash()`, `fighter()`, `advance()`.

## 9. Tests and gates

| Command | What it checks |
|---|---|
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests in `tests/` |
| `npm run test:e2e` | Browser tests (golden hash in 3 browsers, training room, menu) |
| `npm run check:determinism` | Same seed twice gives the same hash |
| `npm run survey` | Bot balance survey (win rate per hero) |
| `npm run check:frames` | No frame over 30 ms in a lab scene |
| `npm run check:size` | Bundle size budget (1500 KB gzip) |
| `npm run gates` | All of the above in order |

## 10. Known limits (honest list)

- Physics: launch, splat, bounce and body collisions exist (docs/PHYSICS.md). Falling chunk groups do not rotate. Debris does not collide with other debris. Props are spheres. The tumble of a launched body is a sim spin value only; the render ragdoll comes in the animation milestone.
- Destruction: chunks (3000), debris bodies (256) and a support graph are in the sim. Structures are axis-aligned boxes only. Level boxes that are not structures (perimeter, ramps) do not break.
- Moves: every hero uses the same light string and heavy bolt. Only E, F, R and V differ by hero.
- Animation: about half of the 55 states are procedural poses on top of 10 baked clips. See `docs/ANIMATION-STATUS.md`.
- Characters: the generic code-built body is the default. Real hero models are possible through the `.glb` pipeline but none are installed.
- Many 2D mechanics are not built yet (giant avatars, grabs, weapons, extra modes). See `docs/ROSTER.md`.


## Moves (M4)
`HeroDef.moves` (src/data/heroes/moves.ts) is a MoveSet of timelines. `src/sim/combat/moves.ts` runs them as ACT.ATTACK: each tick every active hit sweeps a capsule (fighter space, scaled by the reach stat) against target body capsules; `deal()` applies guard, armour, launch. Input buffer, cancel windows, juggle decay, knockdown and wake-up live there too. Render: `attack`/`attack_b` states with key pose pairs (src/render/char/attacks.ts); HITBOXES view draws the same capsules. Frame data and docs/MOVESETS.md are computed from the data.

## Wall walk (M5)
- Sim: `state 'wallrun'` is standing on a wall. `wnx,wny,wnz` is the surface normal (the fighter's up). `wallUp(f)` is world up with the normal part removed (the climb direction). The aim yaw is read in the wall frame: virtual axes X = up x n, Y = n, Z = -up, so yaw 0 climbs. Jump kicks off. Crouch drops. An attack press steps off into the air. A ledge on top is vaulted. The normal follows corners and slopes each tick.
- Render: `CameraRig.update(..., wall)` slerps a frame quaternion to that basis, so the wall looks like flat ground. `app.ts` remaps `km.yaw` on enter (0) and exit (world heading) and gives the rig a fading yaw offset so the view does not jump. `fighters.ts` stands the body on the wall (up = n, forward = move direction in the plane) and `toAnimIn` feeds the normal ground poses.

## Body proportions (M6)
- `src/render/char/rig.ts` BUILDS: about 7.2 heads tall. Torso shapes and look data are authored in old units; `torsoK`, `OLD_ARMS` and `HEAD_FIT` map them to the new body (see `addPart` in look.ts). Look data of a hero is checked with `node tools/body-sheets.mjs <url> <hero,...>`.

## Play with friends (src/net)

wire.ts packs the inputs, sync.ts is the clock of the host and the guests (no browser API), link.ts is a line between two devices, mail.ts the
first contact, room.ts the room, play.ts the part inside the game loop. The page of the room is src/render/ui/rooms.ts; the match is the same
app in a frame with `?mode=net`. Anything in src/sim that is not deterministic breaks this: see "The one rule".
