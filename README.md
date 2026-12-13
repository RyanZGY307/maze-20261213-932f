# 灯下迷宫 · Lantern Maze

[![bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/RyanZGY307/maze-20261213-932f/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/RyanZGY307/maze-20261213-932f/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A one-screen maze game built for the [make.fun maze bounty](https://make.fun/bounty/best-maze-game-20261212-1200): walk a dark grid, fill in your own map as you go, and reach the corner arch before the clock runs out.

**The board hides nothing. The map hides everything.** The whole maze is drawn on screen from the first frame, so the challenge is never "what is behind that wall" — it is route memory, budget, and whether you can afford one more wrong turn. The small map on the right starts as fog and fills in only where your lantern has actually been.

## Play

Open `game/index.html` and walk.

| Key | Does |
| --- | --- |
| `WASD` / arrow keys | step one cell |
| click any floor tile | walk there, one cell at a time, until a wall or a key |
| `R` | restart this seed |
| `N` | deal a new seed |
| `C` | spend 5 seconds to face the exit |

Three boards, bigger and meaner: `15×15` in 2:30, `25×25` in 4:00, `40×40` in 6:00.

## What is in the maze

- **The corner arch** (bottom right) is the exit: amber, ringed, and breathing once a second so it stays findable in a still frame.
- **Relics** (teal diamonds) light a 7-cell radius of map, once each. Picking one up is the only way to buy information.
- **Spikes** (red hashes) cost 4 seconds and shove you back the way you came. They are placed down the far side of the true route, never on the opening stretch — the maze only starts taxing you once you have committed to a line.
- **The clock** is the stake. The status plate reads out how many seconds the board has taken from you so far, so a loss is always legible: it was the spikes, not the maze.

Clearing a run records your best time per board in `localStorage`; nothing else is stored, and the page makes no network requests at all.

## Seeds

`?seed=4127` reproduces a board exactly. The same seed always deals the same maze, relics and spikes, which is what makes the two screenshot runs in `screenshots/` comparable — `2-play.jpg` and `4-play2.jpg` are the same generator at two different sizes.

Screenshot states are reachable directly (`?shot=start`, `?shot=play`, `?shot=end`), and every one of them is produced by *playing* the run through the real movement code, not by painting a fake board.

## Layout of `game/`

One job per file, so the shape of the thing is readable before any of it is:

- `index.html` — the shell: board canvas, status rail, small map, win panel.
- `style.css` — the palette and the one-column-at-a-time layout.
- `js/maze.js` — board sizes, the seeded generator (iterative backtracker), braiding, BFS routes and distances, relic and spike placement.
- `js/runner.js` — the player's state: position, trail, what it has lit, and the cost of each mistake.
- `js/render.js` — the board: walls, trail, arch, relics, spikes, lantern, compass.
- `js/minimap.js` — the fogged map and its fill rule.
- `js/ui.js` — clock formatting, the status rail, best-time memory.
- `js/main.js` — input, the click-to-walk autopilot, the run clock, and the screenshot states.

`main.ts` is the submission handler: it copies `game/` and `screenshots/` into the build output and assembles the dossier.

## Notes

- ES modules, so the page needs an HTTP origin (`python3 -m http.server` in `game/`); `file://` is blocked by CORS.
- No dependencies, no build step, no analytics, no fetches. One canvas, two files of styles, six modules.

Design and code for the make.fun maze bounty, December 2026.
