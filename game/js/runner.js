/* runner.js — everything true about the person in the maze, and nothing about pixels.
 *
 * The runner knows where it stands, what it has walked over, what it has lit up, and what the run
 * has cost so far. It answers with facts; ui.js and render.js decide how those facts look.
 *
 * Two clocks are kept apart on purpose: wall time (a Date difference) and penalty time (spikes and
 * the compass). The HUD shows their sum, while the clock itself keeps ticking so a tab left alone
 * still loses the run.
 */

import { OPPOSITE, STEP } from './maze.js';

export class Runner {
  constructor(maze) {
    this.maze = maze;
    this.cell = maze.start;
    this.moves = 0;
    this.penalty = 0;
    this.startedAt = performance.now();
    this.seen = new Uint8Array(maze.cols * maze.rows);
    this.trail = new Uint8Array(maze.cols * maze.rows);
    this.relicTaken = new Set();
    this.spikeTaken = new Set();
    this.shoveFrom = null;
    this.lastDir = null;
    this.light(2);
  }

  /* Light everything within a Manhattan radius; the map is a record of where the lantern has been. */
  light(radius) {
    for (const i of this.maze.disc(this.cell, radius)) this.seen[i] = 1;
  }

  /* Seconds on the clock: wall time plus what spikes and the compass have added. */
  elapsed(now) {
    return (now - this.startedAt) / 1000 + this.penalty;
  }

  /* Fraction of the board the map knows about, 0..1. */
  cover() {
    let n = 0;
    for (let i = 0; i < this.seen.length; i += 1) n += this.seen[i];
    return n / this.seen.length;
  }

  /* A relic is only taken by standing on it, and it pays in light, not in seconds. */
  takeRelic() {
    if (!this.maze.relics.includes(this.cell)) return false;
    if (this.relicTaken.has(this.cell)) return false;
    this.relicTaken.add(this.cell);
    this.light(7);
    return true;
  }

  /* Walking: one cell per call, nothing about animation. Returns what happened so the caller can
   * animate and score it. A spike is consumed once, costs four seconds and shoves you back. */
  step(dir) {
    const next = this.maze.walk(this.cell, dir);
    if (next === null) return { moved: false, reason: 'wall', cell: this.cell };

    const from = this.cell;
    this.trail[from] = 1;
    this.cell = next;
    this.moves += 1;
    this.lastDir = dir;
    this.trail[next] = 1;
    this.light(2);

    let hitSpike = false;
    let tookRelic = this.takeRelic();
    if (this.maze.spikes.includes(next) && !this.spikeTaken.has(next)) {
      this.spikeTaken.add(next);
      this.penalty += 4;
      hitSpike = true;
      this.shoveFrom = next;
    }
    return { moved: true, from, cell: next, spike: hitSpike, relic: tookRelic, wallDir: OPPOSITE[dir] };
  }

  /* The compass is a legal cheat: it points at the exit for a second and charges five seconds. */
  compass() {
    this.penalty += 5;
    const here = this.cell;
    let dir = null;
    for (const candidate of [1, 2, 4, 8]) {
      const there = this.maze.walk(here, candidate);
      if (there === null) continue;
      if (dir === null || this.maze.toExit[there] < this.maze.toExit[here]) dir = candidate;
    }
    return { dir, cells: this.maze.toExit[here] };
  }

  /* Did the shove already happen this frame? The renderer draws it once, then forgets. */
  clearShove() {
    this.shoveFrom = null;
  }
}
