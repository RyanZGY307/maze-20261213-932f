// make.fun entry: "LANTERN — a fog-of-war maze run" (Node 22+, standard library only).
//
// The game lives in game/ as plain static files: game/index.html plus ES modules under game/js/.
// A browser opens game/index.html from any static server, works offline, and asks the network for
// nothing. This program is the hand-in step the bounty asks for: it mirrors game/ and screenshots/
// from beside this file into the output directory and writes the dossier.json the judge reads,
// using the kit's own buildDossier so the gate's re-computation matches byte for byte.
//
// The three screenshot states are driven from the URL, never from a special build:
//   ?shot=start&seed=1  a fresh 15x15 board, fog everywhere, timer and counter at zero
//   ?shot=play&seed=1   the same seed walked 55% of the way, so the map is half lit and the trail winds
//   ?shot=end&seed=1    the run finished through the real movement code, so the clear panel is real
//   &size=s|m|l picks the board; &seed=<int> makes any board reproducible.
//
// Run the hand-in locally with the output directory standing in for /output:
//   rm -rf out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

/** Where the entry is assembled; the grader mounts this at /output. */
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The source tree this program hands in: game/ and screenshots/, both beside main.ts. */
const repoRoot = fileURLToPath(new URL('.', import.meta.url));

/**
 * The scorer's caps, as the kit sets them: only text_max_bytes shapes the dossier's bytes, the other
 * numbers make this run refuse exactly what the scorer refuses, so a local run is the rehearsal.
 */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: DOSSIER_MAX_IMAGES === 8 ? 4 : 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

/** Structured refusal list for the caps the scorer enforces, one line per offender. */
function refusalReport(base: string): string[] {
  const lines: string[] = [];
  const shotsDir = join(base, 'screenshots');
  const gameDir = join(base, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    lines.push('entry: game/index.html is missing; the page a browser opens belongs at game/index.html');
  }
  if (!existsSync(shotsDir)) {
    lines.push('entry: screenshots/ is missing; it holds 3 or 4 renders of the game, the first by name the cover');
  }
  return lines;
}

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true, force: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true, force: true });
}

try {
  const dossier = buildDossier(outputDir, caps);
  if (dossier.byteLength > 1572864) {
    // The bounty's own ceiling on the file the judge reads; buildDossier's caps are looser.
    throw new DossierError(`dossier.json is ${dossier.byteLength} bytes, over the 1.5 MiB the bounty allows`, 'text_max_bytes');
  }
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`dossier.json written: ${dossier.byteLength} bytes, screenshots cap ${caps.screenshots?.max ?? 0} x ${caps.screenshots?.max_bytes ?? 0}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print the structural ones too, then exit 1. The grader
  // keeps a run's output away from you, so this local run is where the refusals are read.
  const extra = refusalReport(outputDir);
  console.error(String(err.message));
  for (const line of extra) console.error(line);
  console.error(`caps in force: dossier <= 1.5 MiB, screenshots 3..${DOSSIER_MAX_IMAGES === 8 ? 4 : DOSSIER_MAX_IMAGES}, game/index.html <= ${INDEX_HTML_MAX_BYTES} bytes, game <= ${DOSSIER_MAX_BYTES} bytes`);
  process.exitCode = 1;
}
