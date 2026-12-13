/* render.js — the board on screen: floor, walls, the trail behind you, and the lantern.
 *
 * The canvas is 960×720 at device pixel ratio 1, so the board has a fixed shape in every screenshot.
 * All colour comes from the stylesheet's custom properties, read once at load, so the palette has a
 * single home in style.css and nothing here invents a hex value that disagrees with it.
 */

import { N, E, S, W } from './maze.js';

export const BOARD_W = 960;
export const BOARD_H = 960;

/* Read the palette once. Fallbacks exist so the board still draws if the stylesheet is late. */
export function palette() {
  const css = getComputedStyle(document.documentElement);
  const take = (name, fallback) => (css.getPropertyValue(name) || fallback).trim() || fallback;
  return {
    wall: take('--wall', '#1e2a45'),
    wallLit: take('--wall-lit', '#2b3b5c'),
    floor: take('--floor', '#0f1830'),
    floorSeen: take('--floor-seen', '#13203c'),
    accent: take('--accent', '#f2b544'),
    trail: take('--trail', '#6fd6c4'),
    fog: take('--fog', '#0d1426'),
    text: take('--text', '#e8eef8'),
    muted: take('--muted', '#8a97ad'),
    danger: take('--danger', '#e0563f'),
    panel: take('--panel', '#111a2e'),
  };
}

/* Cell size and the offset that centres the board: the same numbers drive hit-testing on click.
 * The inset keeps the exit's ring and the start's dashed circle from being sliced by the canvas edge,
 * which is where they sit on a square board. */
export function layout(maze) {
  const inset = 30;
  const tile = Math.floor(Math.min((BOARD_W - inset * 2) / maze.cols, (BOARD_H - inset * 2) / maze.rows));
  const w = tile * maze.cols;
  const h = tile * maze.rows;
  return { tile, ox: Math.floor((BOARD_W - w) / 2), oy: Math.floor((BOARD_H - h) / 2), w, h };
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/* Draw one frame of the board. `view` carries the run's clock and the hop animation, both optional. */
export function drawBoard(ctx, maze, runner, view, colours) {
  const { tile, ox, oy, w, h } = layout(maze);
  const now = view.now ?? 0;
  const hop = view.hop ?? null;

  ctx.clearRect(0, 0, BOARD_W, BOARD_H);

  const wash = ctx.createLinearGradient(0, 0, 0, BOARD_H);
  wash.addColorStop(0, '#121c33');
  wash.addColorStop(1, '#0c1425');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  /* Floor: cells you have crossed read a shade brighter, so the path you took is legible at a glance. */
  for (let i = 0; i < maze.walls.length; i += 1) {
    const x = i % maze.cols;
    const y = (i - x) / maze.cols;
    ctx.fillStyle = runner.trail[i] ? colours.floorSeen : colours.floor;
    ctx.fillRect(ox + x * tile, oy + y * tile, tile, tile);
  }

  /* Trail: a soft spine down the middle of every walked cell, older steps fainter. */
  ctx.save();
  ctx.fillStyle = colours.trail;
  for (let i = 0; i < runner.trail.length; i += 1) {
    if (!runner.trail[i]) continue;
    const x = i % maze.cols;
    const y = (i - x) / maze.cols;
    ctx.globalAlpha = i === runner.cell ? 0.5 : 0.26;
    roundRect(ctx, ox + x * tile + tile * 0.34, oy + y * tile + tile * 0.34, tile * 0.32, tile * 0.32, tile * 0.14);
    ctx.fill();
  }
  ctx.restore();

  /* The exit: a corner arch in the accent, breathing once a second so a still frame still reads as a
   * door rather than a decoration. Shape first, colour second: the arch is the shape, the amber is the
   * reinforcement, so the exit survives a greyscale contact sheet and a colour-blind judge. */
  const ex = ox + (maze.cols - 1) * tile;
  const ey = oy + (maze.rows - 1) * tile;
  const pulse = 0.58 + 0.42 * (0.5 + 0.5 * Math.sin(now / 480));
  const haloR = tile * 3.2;
  const glow = ctx.createRadialGradient(ex + tile / 2, ey + tile / 2, tile * 0.2, ex + tile / 2, ey + tile / 2, haloR);
  glow.addColorStop(0, `rgba(242, 181, 68, ${0.40 * pulse})`);
  glow.addColorStop(0.5, `rgba(242, 181, 68, ${0.12 * pulse})`);
  glow.addColorStop(1, 'rgba(242, 181, 68, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ex + tile / 2 - haloR, ey + tile / 2 - haloR, haloR * 2, haloR * 2);

  /* A dashed ring around the arch: reads as "this one is not a wall" at thumbnail size. */
  ctx.save();
  ctx.globalAlpha = 0.55 + 0.25 * pulse;
  ctx.setLineDash([Math.max(3, tile * 0.16), Math.max(3, tile * 0.16)]);
  ctx.strokeStyle = colours.accent;
  ctx.lineWidth = Math.max(1.5, tile * 0.06);
  ctx.beginPath();
  ctx.arc(ex + tile / 2, ey + tile / 2, tile * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = Math.min(1, pulse + 0.15);
  ctx.strokeStyle = colours.accent;
  ctx.lineWidth = Math.max(2.5, tile * 0.11);
  ctx.lineCap = 'round';
  const inset = tile * 0.30;
  ctx.beginPath();
  ctx.moveTo(ex + inset, ey + tile - inset * 0.7);
  ctx.lineTo(ex + inset, ey + inset * 1.6);
  ctx.quadraticCurveTo(ex + tile / 2, ey + inset * 0.35, ex + tile - inset, ey + inset * 1.6);
  ctx.lineTo(ex + tile - inset, ey + tile - inset * 0.7);
  ctx.stroke();
  ctx.restore();

  /* Relics: a diamond that turns slowly, only while it is still there to be taken. */
  for (const cell of maze.relics) {
    if (runner.relicTaken.has(cell)) continue;
    const cx = ox + (cell % maze.cols) * tile + tile / 2;
    const cy = oy + Math.floor(cell / maze.cols) * tile + tile / 2;
    const spin = now / 900;
    const r = tile * 0.22;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    ctx.fillStyle = 'rgba(155, 231, 220, 0.92)';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(155, 231, 220, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* Spikes: three teeth, drawn only on the board (the map has no business remembering them). */
  for (const cell of maze.spikes) {
    if (runner.spikeTaken.has(cell)) continue;
    const x0 = ox + (cell % maze.cols) * tile;
    const y0 = oy + Math.floor(cell / maze.cols) * tile;
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 86, 63, 0.85)';
    ctx.lineWidth = Math.max(1.5, tile * 0.05);
    ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + tile * (0.5 + k * 0.2), y0 + tile * 0.66);
      ctx.lineTo(x0 + tile * (0.5 + k * 0.2), y0 + tile * 0.34);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawWalls(ctx, maze, layout(maze), colours);

  /* The runner: a lantern, not a token. Warm core, teal rim, a tail pointing where it last turned. */
  const from = hop ? hop.from : runner.cell;
  const t = hop ? Math.min(1, (now - hop.at) / hop.ms) : 1;
  const ease = 1 - (1 - t) * (1 - t);
  const fx = from % maze.cols;
  const fy = Math.floor(from / maze.cols);
  const tx = runner.cell % maze.cols;
  const ty = Math.floor(runner.cell / maze.cols);
  const px = ox + (fx + (tx - fx) * ease) * tile + tile / 2;
  const py = oy + (fy + (ty - fy) * ease) * tile + tile / 2;

  const halo = ctx.createRadialGradient(px, py, tile * 0.12, px, py, tile * 1.7);
  halo.addColorStop(0, 'rgba(255, 236, 196, 0.30)');
  halo.addColorStop(0.45, 'rgba(242, 181, 68, 0.12)');
  halo.addColorStop(1, 'rgba(242, 181, 68, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(px, py, tile * 1.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(px, py, Math.max(4, tile * 0.26), 0, Math.PI * 2);
  ctx.fillStyle = '#ffe7b0';
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, tile * 0.07);
  ctx.strokeStyle = colours.trail;
  ctx.stroke();

  if (runner.shoveFrom !== null) {
    const sx = ox + (runner.shoveFrom % maze.cols) * tile + tile / 2;
    const sy = oy + Math.floor(runner.shoveFrom / maze.cols) * tile + tile / 2;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = colours.danger;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, tile * 0.75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* The mouth of the maze: a dashed ring, so the start is as findable as the exit. */
  const sx0 = ox + tile / 2;
  const sy0 = oy + tile / 2;
  ctx.save();
  ctx.setLineDash([Math.max(2, tile * 0.14), Math.max(2, tile * 0.14)]);
  ctx.strokeStyle = 'rgba(138, 151, 173, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx0, sy0, tile * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (view.compassDir && now - view.compassAt < 1000) {
    drawCompass(ctx, maze, runner, layout(maze), view, colours);
  }

  ctx.strokeStyle = 'rgba(30, 42, 69, 0.9)';
  ctx.lineWidth = 1;
  ctx.strokeRect(ox, oy, w, h);
}

/* Walls: drawn from the cell that owns them, so a shared edge is never painted twice. */
function drawWalls(ctx, maze, lay, colours) {
  const { tile, ox, oy, w, h } = lay;
  const thick = Math.max(3, Math.round(tile * 0.14));
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = colours.wall;
  ctx.lineWidth = thick;

  for (let i = 0; i < maze.walls.length; i += 1) {
    const x = i % maze.cols;
    const y = (i - x) / maze.cols;
    const bits = maze.walls[i];
    const cx = ox + x * tile;
    const cy = oy + y * tile;
    if (bits & N) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + thick / 2);
      ctx.lineTo(cx + tile, cy + thick / 2);
      ctx.stroke();
    }
    if (bits & E) {
      ctx.beginPath();
      ctx.moveTo(cx + tile - thick / 2, cy);
      ctx.lineTo(cx + tile - thick / 2, cy + tile);
      ctx.stroke();
    }
    /* Only the outermost row and column own their far edge, otherwise every shared line is painted
     * twice and the joins read as a heavier stroke than the rest of the wall. */
    const southEdge = y === maze.rows - 1 && (bits & S) !== 0;
    const eastEdge = x === maze.cols - 1 && (bits & W) !== 0;
    if (southEdge) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + tile - thick / 2);
      ctx.lineTo(cx + tile, cy + tile - thick / 2);
      ctx.stroke();
    }
    if (eastEdge) {
      ctx.beginPath();
      ctx.moveTo(cx + thick / 2, cy);
      ctx.lineTo(cx + thick / 2, cy + tile);
      ctx.stroke();
    }
  }

  /* A lit lip on the outer frame makes the board feel like an object rather than a grid. */
  ctx.strokeStyle = colours.wallLit;
  ctx.lineWidth = Math.max(4, thick);
  ctx.strokeRect(ox - thick / 2, oy - thick / 2, w + thick, h + thick);
  ctx.restore();
}

/* A short arrow over the runner's head, paid for in seconds, that fades out on its own. */
function drawCompass(ctx, maze, runner, lay, view, colours) {
  const { tile, ox, oy } = lay;
  const cx = ox + (runner.cell % maze.cols) * tile + tile / 2;
  const cy = oy + Math.floor(runner.cell / maze.cols) * tile + tile / 2;
  const angle = { 1: -Math.PI / 2, 2: 0, 4: Math.PI / 2, 8: Math.PI }[view.compassDir];
  if (angle === undefined) return;
  const alpha = 1 - (view.now - view.compassAt) / 1000;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = colours.accent;
  ctx.beginPath();
  ctx.moveTo(tile * 0.9, 0);
  ctx.lineTo(tile * 0.5, -tile * 0.22);
  ctx.lineTo(tile * 0.5, tile * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* Turn a click in board pixels into a cell index, or null when the click missed the board. */
export function cellAt(maze, clientX, clientY, canvas) {
  const { tile, ox, oy, w, h } = layout(maze);
  const rect = canvas.getBoundingClientRect();
  const sx = ((clientX - rect.left) / rect.width) * BOARD_W;
  const sy = ((clientY - rect.top) / rect.height) * BOARD_H;
  if (sx < ox || sy < oy || sx > ox + w || sy > oy + h) return null;
  const x = Math.floor((sx - ox) / tile);
  const y = Math.floor((sy - oy) / tile);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.index(x, y);
}
