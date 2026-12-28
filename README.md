# BRAWLKAI 3D

A 3D third-person arena brawler that runs in the browser. It is the 3D sister of Brawlkai 2D (brawlkai.vercel.app).

- **Movement:** supernatural "flow" movement: slide, double jump, wall run, wall kick, and element Shift moves for the four original Elementalists.
- **Combat:** 3-hit light string, charged heavy bolt, guard, power orbs that add form layers, E / F / R / V kits per hero.
- **Living terrain:** fire that spreads, craters, stone and ice walls, explosive props, a wooden building that burns.
- **Heroes:** EMBER, TIDE, BOULDER and GALE. Other heroes are in work and hidden. Add `&allheroes` to the address to open them.
- **Tech:** TypeScript, Vite, three.js (WebGPU with a WebGL2 fallback). The game logic is our own deterministic simulation.

Status: playtest build. It is playable, but many parts are approximations. See `docs/PROGRESS.md` and `docs/ROSTER.md`.

## Quick start

You need Node 22 (Node 20.19 or newer also works).

```
npm install
npm run dev
```

Open http://localhost:5173 and click the game to lock the mouse. Esc frees the mouse.

| Address | What |
|---|---|
| `/` | Start menu (mouse) |
| `/?mode=train&hero=naruto&foe=sasuke` | Training room: dummy, hero switch, zero cooldowns, hitboxes, slow motion |
| `/?mode=1v1&hero=ember` | 1v1 against a bot |
| `/?mode=watch&hero=ember&foe=gale` | Two bots fight, film camera. After the fight: CINEMATIC REPLAY |
| `/?mode=replay&id=...` | A finished duel as a film (menu: REPLAYS). DOWNLOAD writes a 1080p MP4 |
| `&bot=0.25 .. 1` | Skill of the bots, instead of the level in the menu (EASY, NORMAL, HARD, MASTER) |
| `/?mode=match&s=you.ember.1.0-75.tide.2.0-100.any.2.1&ko=5` | A match from MATCH SETUP: 2 to 10 spots, each is who (you or bot skill), fighter, team (0 alone, 1 to 4), start form. Without `you`: WATCH |
| `/?mode=2v2&hero=zoro` or `3v3` | Team match |
| `/?mode=ffa&n=8&hero=yuno` | Free for all, 3 to 8 fighters |
| `/?mode=royale` | Battle royale: one life, the storm closes in |
| `/?mode=death` | Deathmatch: most knock-outs in 3 minutes |
| `/?mode=hill` | Hold the ring of light |
| `/?mode=waves` | Survival: waves of enemies, a boss every fifth wave |
| `/?room` | Play with friends: make a game, join with a code, games on your Wi-Fi |
| `/?room=ABCD` | Go into the game with this code |
| `&rule=royale` (with `mode=match`) | Rules of a match from MATCH SETUP |
| `/?lab=move&hero=tide` | Movement lab with tuning sliders |
| `/?lab=anim` | Animation lab: every state and clip |
| `/?lab=chars` and `/?lab=chars&compare` | Hero looks and a height line-up |

## Controls

| Key | Action |
|---|---|
| W A S D | Move. Hold W to sprint. |
| Mouse | Aim and camera. Wheel zooms. |
| G | First person, or the camera behind the hero. |
| Space | Jump. Twice: double jump. Next to a wall: wall kick. |
| Shift | Shift move (element move, flight, blink or rush, by hero) |
| Caps Lock (or X) | Block |
| C | Slide, landing smash in the air and on a wind pad flight, drop from a ledge |
| Left mouse | Light string (3 hits) |
| Right mouse | Heavy bolt. Hold to charge. |
| E / F | Hero moves 1 and 2 |
| 1 2 3 4 | Attack skills, cost mana |
| R | Super (needs form 1 or higher): the first blow has to land, then a scene plays |
| V | Chord special |
| T | Reset (training room) |

## Where to read next

| File | Read it to learn |
|---|---|
| `docs/ONBOARDING.md` | How to work on the project (start here, also for your Claude) |
| `docs/ARCHITECTURE.md` | How the game works inside |
| `CLAUDE.md` | Rules that Claude Code reads every session |
| `docs/PROGRESS.md` | What is done and what is next |
| `docs/DECISIONS.md` | Why things are the way they are |
| `docs/ROSTER.md` | Every hero, move and mechanic from the 2D game, with status |
| `docs/PLAN.md` | The 13-phase plan |
| `docs/ANIMATION-STATUS.md` | Every animation state and its status |
| `docs/ADDING-A-HERO-MODEL.md` | How to give a hero its own .glb model |
| `docs/specs/` | Numbers: movement, combat, element rules |
| `THIRD-PARTY-NOTICES.md` | Licences of the code and assets we use |

## Check your work

```
npm run typecheck     # types
npm test              # unit tests (Vitest)
npm run test:e2e      # browser tests (Playwright)
npm run gates         # everything, plus build, bundle size and frame times
```

## Licence note

This is a non-commercial fan project. Anime character names and designs belong to their owners. Keep the repo private. Third-party code and assets are listed in `THIRD-PARTY-NOTICES.md`.

## Play on one Wi-Fi without internet

A laptop can be the server: `npm run lan`. It shows an address like `http://192.168.1.5:8080/?room`. Open it on every phone and computer
on the same Wi-Fi (or on the hotspot of the laptop). On the first start Windows asks about the firewall: allow Node on private networks.
