/* minimap.js — the second, smaller picture, and the only place the run genuinely hides something.
 *
 * The big board is honest: every wall is already visible there. This canvas is the opposite. Unknown
 * cells are flat fog; a cell lights up only once the lantern has come within two cells of it; the
 * exit stays a rumour until the runner is six steps away, and a relic that has been walked past
 * leaves its own bright patch so the detour is visible in hindsight.
 */

import { N, E, S, W } from './maze.js';

export const MAP_W = 300;
export const MAP_H = 300;

/* The map redraws whole each frame: 1600 cells at 40×40 is well inside a frame's budget, and a full
 * redraw keeps the fog rules in one place instead of tracking dirty cells. */
export function drawMap(ctx, maze, runner, colours, now) {
  const span = Math.max(maze.cols, maze.rows);
  const cell = MAP_W / span;
  const pad = (MAP_W - cell * maze.cols) / 2;
  const pady = (MAP_H - cell * maze.rows) / 2;

  ctx.clearRect(0, 0, MAP_W, MAP_H);
  ctx.fillStyle = colours.fog;
  ctx.fillRect(0, 0, MAP_W, MAP_H);

  const line = Math.max(1, Math.floor(cell * 0.16));

  for (let i = 0; i < maze.walls.length; i += 1) {
    if (!runner.seen[i]) continue;
    const x = i % maze.cols;
    const y = (i - x) / maze.cols;
    const px = pad + x * cell;
    const py = pady + y * cell;
    const walked = runner.trail[i];

    ctx.fillStyle = walked ? 'rgba(19, 32, 60, 1)' : 'rgba(15, 24, 48, 1)';
    ctx.fillRect(px, py, cell, cell);

    const bits = maze.walls[i];
    ctx.fillStyle = walked ? 'rgba(64, 84, 122, 0.9)' : 'rgba(46, 62, 94, 0.75)';
    if (bits & N) ctx.fillRect(px, py, cell, line);
    if (bits & E) ctx.fillRect(px + cell - line, py, line, cell);
    if (bits & S) ctx.fillRect(px, py + cell - line, cell, line);
    if (bits & W) ctx.fillRect(px, py, line, cell);

    if (walked) {
      ctx.fillStyle = 'rgba(111, 214, 196, 0.35)';
      ctx.fillRect(px + cell * 0.42, py + cell * 0.42, Math.max(1, cell * 0.16), Math.max(1, cell * 0.16));
    }
  }

  /* The far corner is a rumour until the runner is close enough to feel the draught. */
  const nearExit = maze.toExit[runner.cell] >= 0 && maze.toExit[runner.cell] <= 6;
  if (nearExit || runner.seen[maze.exit]) {
    const px = pad + (maze.cols - 1) * cell;
    const py = pady + (maze.rows - 1) * cell;
    const beat = 0.6 + 0.4 * Math.sin(now / 420);
    ctx.save();
    ctx.globalAlpha = beat;
    ctx.fillStyle = colours.accent;
    ctx.fillRect(px + cell * 0.18, py + cell * 0.18, Math.max(2, cell * 0.64), Math.max(2, cell * 0.64));
    ctx.restore();
  }

  /* Taken relics stay on the map as pale patches: the map is a memory of light, not of loot. */
  for (const cellIndex of runner.relicTaken) {
    const px = pad + (cellIndex % maze.cols) * cell + cell / 2;
    const py = pady + Math.floor(cellIndex / maze.cols) * cell + cell / 2;
    const halo = ctx.createRadialGradient(px, py, 0, px, py, cell * 3.2);
    halo.addColorStop(0, 'rgba(155, 231, 220, 0.22)');
    halo.addColorStop(1, 'rgba(155, 231, 220, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, cell * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  /* You are the brightest thing on your own map. */
  const youX = pad + (runner.cell % maze.cols) * cell + cell / 2;
  const youY = pady + Math.floor(runner.cell / maze.cols) * cell + cell / 2;
  ctx.fillStyle = '#ffe7b0';
  ctx.beginPath();
  ctx.arc(youX, youY, Math.max(2, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(30, 42, 69, 0.85)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 0.5, pady + 0.5, cell * maze.cols - 1, cell * maze.rows - 1);
}

/* Cover as a rounded percentage: "0%", "43%", "100%". */
export function coverLabel(runner) {
  return `${Math.round(runner.cover() * 100)}%`;
}
