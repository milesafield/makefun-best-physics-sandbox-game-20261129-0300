// Beamworks — a 2D build-and-break physics sandbox (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline (game/index.html and its ES modules, plain Canvas 2D, a physics engine written
// from scratch — verlet particles, distance constraints, edge collision, joints that snap
// under stress — no library and no network request). The player picks parts from a toolbar
// (beams, crates, wheels, ropes, a steel ball, an anvil), places them on a canvas, and runs
// the simulation; beams weld into trusses that hold until they break. Three challenges sit
// beside free play: bridge the canyon, raise a tower above the red line, and knock a truss
// tower down with three flung balls.
//
// This program hands the game in: it copies game/ and screenshots/ from beside this file
// to /output and writes /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Before it copies anything it checks the entry is complete (game/index.html
// present, 1 to 4 screenshots, no links under game/), and when it is done it prints a short
// summary of what it handed in.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// Beamworks' own pre-flight: refuse to hand in an entry that is missing its page or its
// screenshots, or that smuggles a link under game/. The dossier would refuse it anyway, but
// this names the problem before anything is copied, so a local run tells you what is wrong.
function checkEntry(root: string): void {
  const problems: string[] = [];
  if (!existsSync(join(root, 'game', 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens)');
  }
  const shots = join(root, 'screenshots');
  if (!existsSync(shots)) {
    problems.push('screenshots/ is missing (it holds 1 to 4 PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const names = readdirSync(shots).filter((n) => !n.startsWith('.')).sort();
    if (names.length === 0) problems.push('screenshots/ holds no image');
    if (names.length > 4) problems.push(`screenshots/ holds ${names.length} images (max 4)`);
  }
  // No links under game/: the grader only accepts plain files and directories.
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isSymbolicLink()) problems.push(`${p} is a symbolic link (game/ holds plain files and directories only)`);
      else if (e.isDirectory()) walk(p);
    }
  };
  if (existsSync(join(root, 'game'))) walk(join(root, 'game'));
  if (problems.length > 0) {
    console.error(['main.ts: this entry is not ready to hand in:', ...problems.map((p) => `  ${p}`)].join('\n'));
    process.exit(1);
  }
}

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

checkEntry(here);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/
// or 48 MiB of game files in all).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    // buildDossier stops at its first refusal; its message names what it refused.
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

// What this run handed in, so a local run shows it at a glance.
const countFiles = (dir: string): number => {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? countFiles(join(dir, e.name)) : 1;
  }
  return n;
};
const gameFiles = countFiles(join(out, 'game'));
const shotFiles = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length;
const dossierBytes = lstatSync(join(out, 'dossier.json')).size;
console.log(`main.ts: handed in Beamworks: ${gameFiles} game files, ${shotFiles} screenshots, dossier.json ${dossierBytes} bytes -> ${out}`);
