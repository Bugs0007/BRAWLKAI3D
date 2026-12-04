# Brief: write one hero's basic moveset (M4)

Project: Brawlkai 3D. Read `src/data/heroes/moves.ts` (schema, builders `hit()` and `mv()`) and the finished example `ZORO_MOVES` in `src/data/heroes/zoro.ts`.
Engine that runs the data: `src/sim/combat/moves.ts`. Do not change it.

## Task
For each hero given to you, add a `MoveSet` to the hero file `src/data/heroes/<id>.ts`:
1. `import { hit, mv, type MoveSet } from './moves'`
2. `const <ID>_MOVES: MoveSet = { light: [...], heavy, airLight, dashAtk, launcher, slam, counter }`
3. Add `moves: <ID>_MOVES,` to the HeroDef, right after `stats:`.
Change nothing else in the file. Never change stats, damage, HP, cooldowns, range, kit or look. No nerfs. Do not commit or push. Do not touch other files.

## Hard rules
- Anime heroes get only their own canon fighting style. Use the 2D roster text in `docs/roster-parts/*.md` and the hero's `kit` notes for what the hero does. Never copy another hero's moves. Move names: use canon names where they exist (or plain names like "RISING KICK").
- No two heroes share a timeline. Make your light string have its own number of steps (2 to 5), its own timing and its own paths. Your set must also differ from every other hero file already in the folder (the test `tests/movesets.test.ts` checks this).
- Pick `style` for the pose (list `ATK_STYLES` in moves.ts) and `limb` for the body part (rh/lh right/left hand, rf/lf foot, weapon, body). Style and limb must fit the move (a sword hero uses slash/thrust styles with limb 'weapon').
- Hit volume: capsule from `base` (default shoulder [0,1.2,0.1]; use a hip base like [0.2,0.9,0] for kicks) to a moving `tip` from `from` to `to`. Fighter space: x right, y up from the feet, z forward. Tip must move along the real limb or weapon path. Fist reach is 1.3 to 1.9 m from the base, kick 1.5 to 2.1, sword 2.0 to 2.8, long weapon or stretch up to 4.5. Hit `r` (radius) 0.3 to 0.6.
- Times are seconds. Fighter attack speed (stats.attack_speed, about 1.2) makes timelines run faster in play. `dur` is the whole move. Hits must start after 0.06 s and end before `dur`.

## Numbers (balance: buff or equal, never nerf)
The old string was 3 hits of 7, 8, 12 damage and about 1.3 s long. Your numbers are base values; the engine multiplies by the hero's damage stat.
- Light string: total damage at least 24 and at least 17 damage per second of string (sum damage / sum dur). Steps 0.34 to 0.65 s each. Early steps kb 3 to 5 (push only), `up` 1 to 2. The last step is a finisher: `heavy: true`, kb 8 to 12, up 3 to 5, hit stop 0.09.
- `kb` is launch speed in m/s. kb 7 or more launches the target (flung, ballistic). Use that only for finishers and heavies.
- heavy: damage 16 to 26, kb 9 to 14, dur 0.6 to 1.0, slow, `heavy: true`.
- airLight: damage 6 to 9, `grav` 0.3 to 0.6 (floats the fighter while it swings), dur 0.32 to 0.5.
- dashAtk (used at run speed): damage 9 to 13, `lunge` 8 to 11 with `lungeT` 0.15 to 0.25, kb 7 to 10.
- launcher: damage 8 to 11, kb 2 to 4, `up` 13 to 17 (this launches the target upward for air combos), `stun` 0.8 to 1.0, add a cancel into `airLight` after the hit.
- slam (used in the air): damage 10 to 15, `down: true`, kb 5 to 7, `heavy: true`.
- counter (used right after a block): `armor` 0.2 to 0.4 (seconds of invulnerability at the start), damage 12 to 16, kb 9 to 12, `heavy: true`.
- Cancel windows: `cancels: [{ from, to, into: [...], onHit?: boolean }]`. `onHit` defaults to true (needs a hit first). Light steps: into 'light', 'launcher', 'heavy' (onHit false is fine for the next light step). Give light steps a window starting near the end of the active frames. airLight may cancel into 'airLight' and 'slam'. launcher into 'airLight'.
- Use `lunge` (m/s forward, `lungeT` seconds) on grounded steps so the fighter steps in.
- Use `move` (movement scale 0..1, default 0.3) for rooted heavy moves (0.1 to 0.15).
- Make heroes feel different: a fast fighter has short light steps and more of them; a heavy hitter has fewer, slower, harder steps. Elementalists: use the element in the move names and the limb (fire fist, water whip, stone fist, wind palm).

## Check your work
```
npx tsc --noEmit -p .
npx vitest run tests/movesets.test.ts -t "<id>"
```
Only your heroes' tests need to pass; tests of heroes not yet done by other writers may still fail. Fix every failure in your own files. The "no two heroes share a timeline" test must pass for your heroes.
Report: one short line per hero (string steps, light string damage, notes). Short sentences, simple words.
