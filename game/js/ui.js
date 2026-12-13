/* ui.js — the rail: three numbers, the map caption, and the panel that ends a run.
 *
 * Nothing here decides anything about the game. It reads the runner and writes text into nodes that
 * index.html already lays out, so the layout can be restyled without touching a line of logic.
 *
 * Records are keyed by board ("lantern.best.s"), never by seed: the same board should get easier the
 * tenth time you meet it, which is the only progression a one-screen maze can honestly offer.
 */

const BEST_PREFIX = 'lantern.best.';

/* Seconds as mm:ss, the format the HUD and the clear panel both use. */
export function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(whole / 60)).padStart(2, '0');
  const ss = String(whole % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/* Best clear time for a board, or null when this browser has never finished it. */
export function bestOf(boardKey) {
  try {
    const raw = localStorage.getItem(BEST_PREFIX + boardKey);
    const value = raw === null ? NaN : Number.parseFloat(raw);
    return Number.isFinite(value) ? value : null;
  } catch (err) {
    return null;
  }
}

/* Store a clear time if it beats the old one. Returns the best time on record either way. */
export function remember(boardKey, seconds) {
  const previous = bestOf(boardKey);
  if (previous !== null && previous <= seconds) return previous;
  try {
    localStorage.setItem(BEST_PREFIX + boardKey, String(seconds));
  } catch (err) {
    return previous;
  }
  return seconds;
}

export class Rail {
  constructor() {
    this.time = document.getElementById('time');
    this.moves = document.getElementById('moves');
    this.boardSize = document.getElementById('board-size');
    this.seedLabel = document.getElementById('seed-label');
    this.budget = document.getElementById('budget');
    this.cover = document.getElementById('cover');
    this.plate = document.getElementById('status-plate');
    this.panel = document.getElementById('win-panel');
    this.kicker = document.getElementById('win-kicker');
    this.title = document.getElementById('win-title');
    this.winTime = document.getElementById('win-time');
    this.winMoves = document.getElementById('win-moves');
    this.winCover = document.getElementById('win-cover');
    this.winBest = document.getElementById('win-best');
    this.hint = document.getElementById('win-hint');
    this.lastCover = '';
    this.lastClock = '';
  }

  /* Called every frame with the live runner; cheap because unchanged strings are skipped. */
  update(runner, maze, board, limit) {
    const clock = formatClock(runner.elapsed(performance.now()));
    if (clock !== this.lastClock) {
      this.time.textContent = clock;
      this.lastClock = clock;
    }
    this.moves.textContent = String(runner.moves);
    this.budget.textContent = `of ${formatClock(limit)}`;
    this.boardSize.textContent = board.label;
    this.seedLabel.textContent = `seed ${maze.seed}`;

    const cover = `${Math.round(runner.cover() * 100)}%`;
    if (cover !== this.lastCover) {
      this.cover.textContent = cover;
      this.lastCover = cover;
    }

    if (runner.penalty > 0) {
      this.plate.hidden = false;
      this.plate.textContent = `+${Math.round(runner.penalty)}s lost to the board`;
    } else {
      this.plate.hidden = true;
    }
  }

  /* The panel that closes a run. `kind` is 'clear' or 'timeout'. */
  show(kind, { seconds, moves, cover, best }) {
    this.panel.hidden = false;
    if (kind === 'clear') {
      this.kicker.textContent = 'RUN COMPLETE';
      this.title.textContent = 'CLEAR';
      this.hint.textContent = 'R walks this seed again · N deals a new one';
    } else {
      this.kicker.textContent = 'THE LANTERN WENT OUT';
      this.title.textContent = 'OUT OF TIME';
      this.hint.textContent = 'R tries the same seed again · N deals a new one';
    }
    this.winTime.textContent = formatClock(seconds);
    this.winMoves.textContent = String(moves);
    this.winCover.textContent = `${Math.round(cover * 100)}%`;
    this.winBest.textContent = best === null ? '—' : formatClock(best);
  }

  hide() {
    this.panel.hidden = true;
  }
}
