# makefun-best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/milesafield/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/milesafield/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Beamworks — a 2D build-and-break physics sandbox. Pick parts from a toolbar (beams, crates, wheels, ropes, a steel ball, an anvil) and place them on a canvas; press Run and gravity, collisions, and joints under stress take over. Beams weld into trusses that hold — until they snap. Beyond free play there are three challenges: bridge a canyon so a steel ball rolls across to the flag, build a beam tower that stays above the red line for five seconds, and knock a truss tower down with three flung balls.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No network is needed; every sound is generated in the browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=01yssyge&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

---

## How to play

Serve `game/` with any static server (or run `node serve.ts` from this repo) and open `game/index.html` in desktop Chrome.

| Action | How |
| --- | --- |
| Pick a part | Click a toolbar button, or press 1–6 (beam, crate, wheel, rope, ball, anvil) |
| Place a beam or rope | Drag from one end to the other |
| Place a crate, wheel, ball, or anvil | Click where it goes |
| Run / pause the simulation | Space, or the Run button |
| Rotate the ghost | R (15° steps) |
| Grid snap | G (toggles, 16 px) |
| Undo | U |
| Clear | C |
| Delete the nearest part | Delete / Backspace |
| Grab and fling a part while running | Drag it with the mouse |

Beams weld where their ends land on an existing point, so beams join into trusses. A truss is triangulated and stands; a loose stack of crates does not. Wood beams snap when their strain passes the limit — the renderer colours a beam red as it approaches breaking. In Knockdown, drag a ball back and let go to fling it at the truss tower.

## The challenges

- **Bridge the Gap.** A canyon splits the meadow. Span it with long planks — drag one beam from ledge to ledge, and add a second below to stiffen it. If the steel ball rolls across to the flag, the bridge holds. Three stars for six parts or fewer.
- **High Tower.** Build a tower from beams whose top stays above the red line for five seconds. Three stars for eight parts or fewer.
- **Knockdown.** Three balls. Fling them at the truss tower on the right platform — snap its beams and bring it down. Three stars for knocking it down with one ball.

Sandbox mode is free play: build anything, run it, watch it collapse, and improve it.

## Structure

- `game/index.html` — the page, a full-screen canvas.
- `game/src/config.js` — every tuning number, colour, part definition, and challenge goal.
- `game/src/physics.js` — the engine from scratch: verlet particles, distance constraints, particle and edge collision, breakable joints, ground and walls.
- `game/src/parts.js` — part factories (beam, crate, wheel, rope, ball, anvil, the knockdown truss).
- `game/src/input.js` — mouse and keyboard input, the toolbar, grid snap, grab and fling.
- `game/src/render.js` — the dusk meadow, the parts with stress colours, the toolbar, dust, splinters, confetti, and the pass/fail banners.
- `game/src/audio.js` — sound effects generated with the Web Audio API (click, thud, snap, clank, win chime).
- `game/src/shots.js` — the four staged screenshot scenes.
- `game/src/main.js` — boot, the fixed-timestep loop, the challenge checks, and the star scores.
- `main.ts` — hands `game/` and `screenshots/` to `/output` with a dossier.

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own code in a browser, staged with `?shot=cover|collapse|build|win` (see `shots.json`).
