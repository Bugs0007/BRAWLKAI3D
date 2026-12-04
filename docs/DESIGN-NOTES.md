# Design notes (Phase 0, 3 Dec 2026)

## Sources checked
| Source | Commit | Licence | Where |
|---|---|---|---|
| Small Magic v2.2.1 | 5a8fc4bbdfa75313a2bbb36ab4ffc66a2df4c1a7 (27 Nov 2026) | MIT, "Copyright (c) 2026 Patch" | third_party/small-magic-mit (git-ignored) |
| Small Magic HEAD (not used except MIT folders) | 7a32e7b (v2.8.0) | Patch licence for game code | same clone |
| three-avbd, as vendored by Small Magic | cd3ce901557aa9cf4f7ede489fac385971d383ea (24 Oct 2026) + 1 changed kernel | MIT, Steven Bobyn | small-magic-mit/vendor/three-avbd |
| three-avbd upstream | e0595cb1bd6347b98b297047ca5e72f4a4feb747 (2 Dec 2026), 75 commits newer | MIT | third_party/three-avbd-src (git-ignored) |

## Port / rewrite list
Full table: third_party/SMALL-MAGIC-INVENTORY.md (224 files; PORT 23, REWRITE 26, SKIP 62).

| Order | File(s) at 5a8fc4b | Verdict | Goes to |
|---|---|---|---|
| 1 | src/physics/builder.ts, materials.ts | PORT | src/sim/terrain (piece-and-weld plan of buildings; pure TS, no random) |
| 2 | src/noise.js | PORT | src/sim (seeded noise, rng) |
| 3 | src/fire.js (+ flames.js look) | REWRITE | rule: src/sim/elements (seeded cell grid); flames: src/render/fx |
| 4 | src/meadow/world.js dig / gash / cap / slide / mark | REWRITE | src/sim/terrain height-delta grid; mesh in src/render/terrain. Note: cap works only on the hill there |
| 5 | src/wall.js cross / push / floor | REWRITE | src/sim/terrain (standable stone wall) |
| 6 | src/duel.js RULES (ward, frost, strike breaks a charge) | REWRITE | src/sim/elements + combat |
| 7 | tools/gaps.mjs, cast.mjs, no-pointer-lock.mjs | PORT | tools/ (need a window.lab hook and ?capture) |
| 8 | src/stroke.js (lightning look) | PORT | src/render/fx |
| later | blast.js, cleave.js, ruin.js heave/relay, structures.js, structure.ts | REWRITE / PORT (render) | sim decides what breaks; render shows the fall (three-avbd on WebGPU, tweens on WebGL) |
| never | wizard.js + tools/wizard* (Mixamo), sound.js (Sonniss), net / menus / HUD, public/ui (AI images), public/music (CC BY) | SKIP | |

Not in 5a8fc4b, so we write our own: quality tiers, frost pool as an object, a ward object, any determinism or snapshot check.
Small Magic has no Rapier. Its physics is three-avbd on WebGPU, which is not deterministic across GPUs, so it is render-only for us.
Math.random appears 468 times in 17 src files (ruin.js, spells.js, blast.js, fire.js, duel.js the most). Every sim part we take must use our seeded RNG.
src/physics/ is the same in v2.8.0. vendor/three-avbd/ gained only World.poseInto (a speed helper, +17 lines); same upstream commit cd3ce90.

## Risks
1. **Most Small Magic code is render-side and not deterministic.** Its systems are written for one browser and use frame time and Math.random. Our sim must be deterministic for online play and bots. So most "ports" are rewrites: the rule goes into src/sim (seeded, fixed step), and the look goes into src/render. Only pure-visual files can be ported almost as they are.
2. **three-avbd needs WebGPU.** About a third of browsers (older Safari, many phones) fall back to WebGL2. On WebGL2, destruction uses simple tweens. The sim never reads avbd results, so both paths give the same match result.
3. **two avbd versions.** Small Magic's src/physics/ is tuned to its vendored commit (cd3ce90 + patched kernel). Upstream is 75 commits newer. Plan: start from the vendored copy (known to work with src/physics/), and try upstream later behind a flag.
4. **Determinism across machines (RESOLVED in design).** Rapier is gone. src/sim uses only + - * /, Math.sqrt and exact integer helpers; sin, cos, atan2 and exp come from src/sim/dmath.ts. The golden-hash e2e test gives the same hash in Chromium, Firefox and WebKit. The server stays the authority for online play; clients only predict.
5. **Bundle size (RESOLVED).** Rapier (1607 KB gzip) was dropped in Phase 1 with Bhagath's OK. Our own capsule controller (src/sim/physics) costs a few KB. Phase 1 bundle: 233 KB gzip of the 1500 KB budget.
6. **TypeScript 7 is now "latest".** It is the new native compiler. We pin TypeScript 6.0.3, because Vitest, Vite and three types are tested against it. Revisit at Phase 4.
7. **References are frames, not clips.** references/README.md asks for .mp4 clips (fire-dash, earth-ride, ice-surf, air-ball, wall-kick-chain, explosion-crater, fire-spread and others). None are in the folder. Only grid stills exist. Phase 2 (movement feel) and Phase 7 (FX) need the clips.
8. **TIDE reference** is in a softer style (Gemini). DECISIONS says a matching sheet comes on 4 Dec.
9. **Frame-gap check in headless mode** is a smoke test only. Real numbers come from a headed run on Bhagath's PC and a phone.
