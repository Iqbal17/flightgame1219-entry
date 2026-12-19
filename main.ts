// main.ts — the hand-in program for Tailwind Archipelago.
//
// What it does, in order:
//   1. Validates the entry in this repo: game/index.html exists, the game
//      tree fits the bounty's caps, and screenshots/ holds 3-4 PNG/JPEG
//      frames of at most 256 KiB each. Any violation fails loudly with a
//      non-zero exit before a single byte is copied.
//   2. Empties MAKEFUN_OUTPUT_DIR (default /output) — contents only, the
//      directory itself is never removed — then copies game/ and
//      screenshots/ into it in sorted path order.
//   3. Writes dossier.json with buildDossier from the vendored kit library,
//      using exactly the caps the scorer uses, so the dossier handed in is
//      byte-identical to the one the scorer recomputes.
//
// Determinism: sorted traversal, no timestamps, no randomness — two runs
// over the same repo produce byte-identical output trees. Node 22 standard
// library only; erasable TypeScript, so `node main.ts` runs it as-is.

import {
  copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const MIN_SCREENSHOTS = 3;

const repoDir = dirname(fileURLToPath(import.meta.url));
const gameDir = join(repoDir, 'game');
const shotsDir = join(repoDir, 'screenshots');
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function fail(message: string): never {
  console.error(`flightgame1219-entry: ${message}`);
  process.exit(1);
}

// Sorted recursive listing of a directory: entries in code-unit order at
// every level, so copy order (and any error message) is stable everywhere.
function walk(dir: string): { dirs: string[]; files: string[] } {
  const dirs: string[] = [];
  const files: string[] = [];
  const visit = (current: string): void => {
    const names = readdirSync(current).sort();
    for (const name of names) {
      const full = join(current, name);
      const info = lstatSync(full);
      if (info.isSymbolicLink()) fail(`symbolic link not allowed in entry: ${relative(repoDir, full)}`);
      if (info.isDirectory()) { dirs.push(full); visit(full); }
      else if (info.isFile()) files.push(full);
      else fail(`special file not allowed in entry: ${relative(repoDir, full)}`);
    }
  };
  visit(dir);
  return { dirs, files };
}

function validateGame(): { dirs: string[]; files: string[] } {
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    fail('game/ directory is missing');
  }
  if (!existsSync(join(gameDir, 'index.html'))) {
    fail('game/index.html is missing — the game needs its entry page');
  }
  const tree = walk(gameDir);
  const entryCount = tree.dirs.length + tree.files.length;
  if (entryCount > CAPS.game_max_files) {
    fail(`game/ holds ${entryCount} entries, cap is ${CAPS.game_max_files}`);
  }
  let totalBytes = 0;
  for (const file of tree.files) {
    const rel = relative(gameDir, file).split(sep).join('/');
    if (Buffer.byteLength(rel, 'utf8') > CAPS.game_path_max_bytes) {
      fail(`game path too long (${Buffer.byteLength(rel, 'utf8')} bytes): ${rel}`);
    }
    totalBytes += statSync(file).size;
  }
  if (totalBytes > CAPS.game_max_bytes) {
    fail(`game/ is ${totalBytes} bytes, cap is ${CAPS.game_max_bytes}`);
  }
  return tree;
}

function validateScreenshots(): string[] {
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    fail('screenshots/ directory is missing');
  }
  const names = readdirSync(shotsDir).sort()
    .filter((name) => !name.startsWith('.'));
  const images = names.filter((name) => /\.(png|jpe?g)$/i.test(name));
  if (images.length !== names.length) {
    fail(`screenshots/ holds non-image files: ${names.filter((n) => !images.includes(n)).join(', ')}`);
  }
  if (images.length < MIN_SCREENSHOTS || images.length > CAPS.screenshots.max) {
    fail(`need ${MIN_SCREENSHOTS}-${CAPS.screenshots.max} screenshots, found ${images.length}`);
  }
  for (const name of images) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > CAPS.screenshots.max_bytes) {
      fail(`screenshots/${name} is ${size} bytes, cap is ${CAPS.screenshots.max_bytes}`);
    }
    if (size === 0) fail(`screenshots/${name} is empty`);
  }
  return images;
}

function clearOutput(): void {
  mkdirSync(outputDir, { recursive: true });
  for (const name of readdirSync(outputDir)) {
    rmSync(join(outputDir, name), { recursive: true, force: true });
  }
}

function copyTree(sourceDir: string, destDir: string, tree: { dirs: string[]; files: string[] }): void {
  mkdirSync(destDir, { recursive: true });
  for (const dir of tree.dirs) {
    mkdirSync(join(destDir, relative(sourceDir, dir)), { recursive: true });
  }
  for (const file of tree.files) {
    copyFileSync(file, join(destDir, relative(sourceDir, file)));
  }
}

function main(): void {
  const gameTree = validateGame();
  const screenshots = validateScreenshots();

  clearOutput();
  copyTree(gameDir, join(outputDir, 'game'), gameTree);
  const shotsOut = join(outputDir, 'screenshots');
  mkdirSync(shotsOut, { recursive: true });
  for (const name of screenshots) {
    copyFileSync(join(shotsDir, name), join(shotsOut, name));
  }

  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  const gameBytes = gameTree.files.reduce((sum, f) => sum + statSync(f).size, 0);
  console.log(
    `flightgame1219-entry: handed in game/ (${gameTree.files.length} files, ${gameBytes} bytes) `
    + `+ ${screenshots.length} screenshots + dossier.json -> ${outputDir}`,
  );
}

main();
