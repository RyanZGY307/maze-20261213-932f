/* maze.js — the board, the fog bookkeeping and every path question the run asks.
 *
 * Three things live here and nothing else does:
 *   makeRng     a seeded generator, so "?seed=1" is the same board on every machine
 *   Maze        cells with a wall bitmask, carved by iterative backtracking, then lightly braided
 *   Maze#route  breadth-first answers: distance to the exit, and the shortest line between two cells
 *
 * Wall bits are the only encoding the renderer and the runner share: N, E, S and W are set while a
 * wall stands, cleared when the backpacker knocked it down. A cell index is y * cols + x.
 */

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

/* Opposite walls, so opening a door between two cells never leaves a half-open seam. */
export const OPPOSITE = { [N]: S, [E]: W, [S]: N, [W]: E };
export const STEP = { [N]: [0, -1], [E]: [1, 0], [S]: [0, 1], [W]: [-1, 0] };
export const DIR_FROM_KEY = { ArrowUp: N, w: N, W: N, ArrowRight: E, d: E, D: E, ArrowDown: S, s: S, S: S, ArrowLeft: W, a: W, A: W };

/* Three boards, each harder for a stated reason: more cells, fewer dead ends removed, more spikes. */
export const BOARDS = {
  s: { key: 's', cols: 15, rows: 15, label: '15×15', budget: 150, braid: 0.00, relics: 2, spikes: 3 },
  m: { key: 'm', cols: 25, rows: 25, label: '25×25', budget: 240, braid: 0.08, relics: 3, spikes: 7 },
  l: { key: 'l', cols: 40, rows: 40, label: '40×40', budget: 360, braid: 0.16, relics: 4, spikes: 12 },
};

/* mulberry32: 32 bits of state, uniform enough for a maze and small enough to reason about. */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function countWalls(bits) {
  let n = 0;
  for (let i = 0; i < 4; i += 1) if (bits & (1 << i)) n += 1;
  return n;
}

export class Maze {
  constructor(board, seed) {
    this.board = board;
    this.seed = seed;
    this.cols = board.cols;
    this.rows = board.rows;
    this.rng = makeRng(seed * 2654435761);
    this.walls = new Uint8Array(this.cols * this.rows).fill(N | E | S | W);
    this.start = 0;
    this.carve();
    if (board.braid > 0) this.braid(board.braid);
    this.exit = this.index(this.cols - 1, this.rows - 1);
    this.toExit = this.breadth(this.exit);
    this.relics = this.placePrizes(board.relics);
    this.spikes = this.placeSpikes(board.spikes);
  }

  index(x, y) {
    return y * this.cols + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }

  wallsAt(i) {
    return this.walls[i];
  }

  /* Iterative backtracking: a stack, not recursion, so a 40×40 board cannot blow the JS stack. */
  carve() {
    const seen = new Uint8Array(this.cols * this.rows);
    const stack = [this.start];
    seen[this.start] = 1;
    while (stack.length > 0) {
      const here = stack[stack.length - 1];
      const x = here % this.cols;
      const y = (here - x) / this.cols;
      const open = [];
      for (const dir of [N, E, S, W]) {
        const [dx, dy] = STEP[dir];
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const ni = this.index(nx, ny);
        if (!seen[ni]) open.push([dir, ni]);
      }
      if (open.length === 0) {
        stack.pop();
        continue;
      }
      const pick = open[Math.floor(this.rng() * open.length)];
      const [dir, ni] = pick;
      this.walls[here] &= ~dir;
      this.walls[ni] &= ~OPPOSITE[dir];
      seen[ni] = 1;
      stack.push(ni);
    }
  }

  /* Braiding turns some dead ends into loops. On the wide boards it is the difference between a
   * corridor that punishes every wrong turn and one where a mistake costs time instead of the run. */
  braid(ratio) {
    for (let i = 0; i < this.walls.length; i += 1) {
      if (countWalls(this.walls[i]) !== 3) continue;
      if (this.rng() > ratio) continue;
      const x = i % this.cols;
      const y = (i - x) / this.cols;
      const candidates = [];
      for (const dir of [N, E, S, W]) {
        if (!(this.walls[i] & dir)) continue;
        const [dx, dy] = STEP[dir];
        if (!this.inBounds(x + dx, y + dy)) continue;
        candidates.push(dir);
      }
      if (candidates.length === 0) continue;
      const dir = candidates[Math.floor(this.rng() * candidates.length)];
      const [dx, dy] = STEP[dir];
      const ni = this.index(x + dx, y + dy);
      this.walls[i] &= ~dir;
      this.walls[ni] &= ~OPPOSITE[dir];
    }
  }

  /* Distance table from one cell to every other, -1 where the wall graph says "no way through". */
  breadth(from) {
    const dist = new Int16Array(this.cols * this.rows).fill(-1);
    dist[from] = 0;
    const queue = [from];
    for (let head = 0; head < queue.length; head += 1) {
      const here = queue[head];
      const x = here % this.cols;
      const y = (here - x) / this.cols;
      for (const dir of [N, E, S, W]) {
        if (this.walls[here] & dir) continue;
        const [dx, dy] = STEP[dir];
        const ni = this.index(x + dx, y + dy);
        if (dist[ni] !== -1) continue;
        dist[ni] = dist[here] + 1;
        queue.push(ni);
      }
    }
    return dist;
  }

  /* The shortest walk between two cells as a list of cells, start included and goal last. */
  route(from, to) {
    if (from === to) return [from];
    const prev = new Int16Array(this.cols * this.rows).fill(-2);
    prev[from] = -1;
    const queue = [from];
    for (let head = 0; head < queue.length; head += 1) {
      const here = queue[head];
      if (here === to) break;
      const x = here % this.cols;
      const y = (here - x) / this.cols;
      for (const dir of [N, E, S, W]) {
        if (this.walls[here] & dir) continue;
        const [dx, dy] = STEP[dir];
        const ni = this.index(x + dx, y + dy);
        if (prev[ni] !== -2) continue;
        prev[ni] = here;
        queue.push(ni);
      }
    }
    if (prev[to] === -2) return null;
    const path = [to];
    let cursor = to;
    while (prev[cursor] !== -1) {
      cursor = prev[cursor];
      path.push(cursor);
    }
    path.reverse();
    return path;
  }

  /* Dead ends far from the mouth of the maze, where a reward is worth the detour and not free. */
  placePrizes(want) {
    const pools = [];
    for (let i = 0; i < this.walls.length; i += 1) {
      if (i === this.start || i === this.exit) continue;
      if (countWalls(this.walls[i]) !== 3) continue;
      if (this.toExit[i] < 4) continue;
      pools.push(i);
    }
    const picks = [];
    const shuffled = pools.slice();
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (const cell of shuffled) {
      if (picks.length >= want) break;
      const tooClose = picks.some((other) => this.toExit[other] === this.toExit[cell]);
      if (tooClose) continue;
      picks.push(cell);
    }
    return picks;
  }

  /* Spikes sit on the run's shortest line only in its slow half, so the first minute is honest and
   * the last minute is where a careless step gets paid for. */
  placeSpikes(want) {
    const path = this.route(this.start, this.exit) || [this.start];
    const picks = [];
    const guarded = new Set([this.start, this.exit]);
    const candidates = [];
    for (let i = Math.floor(path.length * 0.25); i < path.length - 3; i += 1) {
      const cell = path[i];
      if (guarded.has(cell)) continue;
      candidates.push(cell);
    }
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const cell of candidates) {
      if (picks.length >= want) break;
      if (picks.some((other) => Math.abs((other % this.cols) - (cell % this.cols)) + Math.abs(Math.floor(other / this.cols) - Math.floor(cell / this.cols)) < 3)) continue;
      picks.push(cell);
    }
    return picks;
  }

  /* One step in a direction, or null when a wall is in the way. */
  walk(from, dir) {
    if (this.walls[from] & dir) return null;
    const [dx, dy] = STEP[dir];
    const x = (from % this.cols) + dx;
    const y = Math.floor(from / this.cols) + dy;
    if (!this.inBounds(x, y)) return null;
    return this.index(x, y);
  }

  /* Every cell within a Manhattan radius, walls ignored: light spills under a door. */
  disc(center, radius) {
    const x0 = center % this.cols;
    const y0 = Math.floor(center / this.cols);
    const out = [];
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) > radius) continue;
        const x = x0 + dx;
        const y = y0 + dy;
        if (!this.inBounds(x, y)) continue;
        out.push(this.index(x, y));
      }
    }
    return out;
  }
}
