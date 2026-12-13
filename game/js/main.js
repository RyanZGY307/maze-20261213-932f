/* main.js — the loop that ties the pieces together: board, runner, input, clock, and the three
 * states a screenshot may ask for.
 *
 * The page is opened with no build step. Everything it needs is one <script type="module"> away,
 * and nothing here reaches the network: there is no fetch, no font, no analytics, no image.
 *
 * URL contract (all optional):
 *   ?size=s|m|l     which board, default s
 *   ?seed=<int>     which board instance, default 1
 *   ?shot=start|play|end
 *                   freeze the page in one of three states for a screenshot; the states are produced
 *                   by walking the real movement code, not by faking a picture
 */

import { BOARDS, Maze, DIR_FROM_KEY, STEP } from './maze.js';
import { Runner } from './runner.js';
import { drawBoard, palette, cellAt } from './render.js';
import { drawMap } from './minimap.js';
import { Rail, bestOf, remember } from './ui.js';

const query = new URLSearchParams(location.search);
const shot = query.get('shot');
const boardKey = ['s', 'm', 'l'].includes(query.get('size')) ? query.get('size') : 's';
const seed = Number.parseInt(query.get('seed') ?? '1', 10) || 1;

const colours = palette();
const canvas = document.getElementById('maze');
const ctx = canvas.getContext('2d');
const mapCanvas = document.getElementById('map');
const mapCtx = mapCanvas.getContext('2d');
const rail = new Rail();

let game = null;
let autoAt = 0;

/* A fresh run. `clockOffset` lets a screenshot show a plausible clock without waiting for it. */
function newGame(options = {}) {
  const board = BOARDS[options.boardKey ?? boardKey] ?? BOARDS.s;
  const maze = new Maze(board, options.seed ?? seed);
  const runner = new Runner(maze);
  if (options.clockOffset) runner.startedAt -= options.clockOffset * 1000;
  return {
    board,
    maze,
    runner,
    hop: null,
    compassDir: null,
    compassAt: 0,
    auto: [],
    over: null,
    /* Seconds to hold the clock at, or null to let it run. Set by a screenshot. */
    freezeAt: null,
  };
}

/* Which wall bit separates two adjacent cells; the movement code speaks directions, not points. */
function dirBetween(maze, from, to) {
  const fx = from % maze.cols;
  const fy = Math.floor(from / maze.cols);
  const tx = to % maze.cols;
  const ty = Math.floor(to / maze.cols);
  for (const dir of [1, 2, 4, 8]) {
    const [dx, dy] = STEP[dir];
    if (fx + dx === tx && fy + dy === ty) return dir;
  }
  return null;
}

/* Walk a list of cells through the runner, so a replayed state is a played state. */
function walkCells(cells, limit) {
  const count = Math.min(cells.length - 1, limit ?? cells.length - 1);
  for (let i = 0; i < count; i += 1) {
    const dir = dirBetween(game.maze, cells[i], cells[i + 1]);
    if (dir === null) break;
    game.runner.step(dir);
  }
}

/* One legal move, animated. Returns true when the runner actually changed cells. */
function move(dir) {
  if (!dir || game.over) return false;
  const before = game.runner.cell;
  const result = game.runner.step(dir);
  if (!result.moved) return false;
  game.hop = { from: result.from, at: performance.now(), ms: 92 };
  if (game.runner.cell === game.maze.exit) close('clear');
  return game.runner.cell !== before;
}

/* Close the run: remember a clear, then let the panel say what happened. */
function close(kind) {
  if (game.over) return;
  game.over = kind;
  game.auto = [];
  const seconds = game.runner.elapsed(performance.now());
  const best = kind === 'clear' ? remember(game.board.key, seconds) : bestOf(game.board.key);
  rail.show(kind, {
    seconds,
    moves: game.runner.moves,
    cover: game.runner.cover(),
    best,
  });
  publish();
}

/* Restart on the same board, or deal a new one. */
function restart(nextSeed) {
  rail.hide();
  game = newGame({ seed: nextSeed ?? game?.maze.seed ?? seed });
  autoAt = 0;
  rail.lastCover = '';
  rail.lastClock = '';
  publish();
}

/* A number the page hands to whatever is watching it, for tests and for the screenshots. */
function publish() {
  const runner = game.runner;
  const state = {
    phase: game.over ?? 'running',
    board: game.board.key,
    seed: game.maze.seed,
    moves: runner.moves,
    time: Number(runner.elapsed(performance.now()).toFixed(2)),
    covered: Number(runner.cover().toFixed(3)),
    relics: runner.relicTaken.size,
    cell: [runner.cell % game.maze.cols, Math.floor(runner.cell / game.maze.cols)],
    exit: [game.maze.cols - 1, game.maze.rows - 1],
    won: game.over === 'clear',
    lost: game.over === 'timeout',
  };
  window.__state = state;
  window.__lantern = { game, rail, restart };
  return state;
}

/* The clock is the stake: past the board's budget the lantern is out, whatever the runner is doing. */
function tick(now) {
  /* A frozen clock is re-anchored every frame instead of being painted once: page load and the
   * shutter are seconds apart, and a clock that crept in between made the panel and the HUD disagree. */
  if (game.freezeAt !== null) {
    game.runner.startedAt = now - (game.freezeAt - game.runner.penalty) * 1000;
    return;
  }
  if (game.over) return;
  if (game.runner.elapsed(now) > game.board.budget) close('timeout');
}

/* Autopilot for clicks and for the QA buttons: one cell every 95 ms, cancelled by any real key. */
function drainAuto(now) {
  if (game.auto.length === 0 || game.over) return;
  if (now - autoAt < 95) return;
  autoAt = now;
  const next = game.auto.shift();
  const dir = dirBetween(game.maze, game.runner.cell, next);
  if (dir === null) {
    game.auto = [];
    return;
  }
  move(dir);
}

function frame() {
  const now = performance.now();
  drainAuto(now);
  tick(now);

  const view = {
    now,
    hop: game.hop,
    compassDir: game.compassDir,
    compassAt: game.compassAt,
  };
  drawBoard(ctx, game.maze, game.runner, view, colours);
  drawMap(mapCtx, game.maze, game.runner, colours, now);
  rail.update(game.runner, game.maze, game.board, game.board.budget);
  publish();
  requestAnimationFrame(frame);
}

/* Keyboard: walk, restart, re-seed, compass. Everything a run needs is on this one listener. */
function onKey(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const dir = DIR_FROM_KEY[event.key];
  if (dir) {
    game.auto = [];
    move(dir);
    event.preventDefault();
    return;
  }
  const key = event.key.toLowerCase();
  if (key === 'r') restart();
  else if (key === 'n') restart(Math.floor(Math.random() * 1e6));
  else if (key === 'c' && !game.over) {
    const hint = game.runner.compass();
    game.compassDir = hint.dir;
    game.compassAt = performance.now();
  }
}

/* Click a floor cell: the shortest line from where you stand, walked at a readable pace. */
function onClick(event) {
  if (game.over) return;
  const cell = cellAt(game.maze, event.clientX, event.clientY, canvas);
  if (cell === null) return;
  const path = game.maze.route(game.runner.cell, cell);
  if (!path || path.length < 2) return;
  game.auto = path.slice(1);
  autoAt = 0;
}

/* The three frozen states. "end" is a genuine clear: the same moves you would have made. */
function applyShot(which) {
  if (which === 'start') {
    rail.hide();
    game.freezeAt = 0;
    return;
  }
  const path = game.maze.route(game.maze.start, game.maze.exit);
  if (!path) return;
  if (which === 'play') {
    walkCells(path, Math.floor(path.length * 0.55));
    for (let i = 0; i < 6 && path.length > 2; i += 1) {
      const back = dirBetween(game.maze, path[i + 1], path[i]);
      const dir = back === null ? 1 : ({ 1: 4, 2: 8, 4: 1, 8: 2 })[back];
      const branch = game.maze.walk(game.runner.cell, dir);
      if (branch !== null && !game.maze.spikes.includes(branch)) move(dir);
    }
    game.runner.penalty += 12;
    game.freezeAt = game.runner.elapsed(performance.now());
    return;
  }
  if (which === 'end') {
    walkCells(path);
    game.runner.penalty = 0;
    game.runner.startedAt = performance.now() - 42 * 1000;
    if (game.runner.cell === game.maze.exit) close('clear');
    game.freezeAt = game.runner.elapsed(performance.now());
  }
}

/* Boot: build the run, freeze it if a screenshot asked, then start drawing. */
game = newGame({ clockOffset: shot === 'play' ? 38 : 0 });
if (shot) applyShot(shot);
publish();
window.addEventListener('keydown', onKey);
canvas.addEventListener('pointerdown', onClick);

/* Three hidden buttons, for automated checks that would rather click than synthesise a key. */
const pills = {
  start: document.getElementById('start-pill'),
  play: document.getElementById('play-pill'),
  end: document.getElementById('end-pill'),
};
for (const [name, button] of Object.entries(pills)) {
  if (!button) continue;
  button.addEventListener('click', () => {
    restart();
    applyShot(name);
    publish();
  });
}

requestAnimationFrame(frame);
