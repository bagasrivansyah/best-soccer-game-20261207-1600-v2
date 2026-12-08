// Kampung Kickoff — a 5v5 arcade soccer game for the make.fun
// best-soccer-game competition. Plain static files under game/, four
// screenshots under screenshots/, and this program: it copies both into
// the output directory and writes dossier.json with the vendored
// make.fun library, so the judge can read the game at a glance.
//
//   Serve it locally:  python3 -m http.server 8000 --directory game
//   Build the hand-in: MAKEFUN_OUTPUT_DIR=out node main.ts
//   (Node 22+, standard library only; no dependencies.)

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: keep the hand-in inside them, and refuse
// loudly here instead of at the gate.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true, force: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true, force: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// ---- refusal report (my own checker, same caps, every reason at once) ----

interface Found {
  kind: 'cap' | 'rule';
  text: string;
}

function walkTree(root: string): { files: { rel: string; bytes: number }[]; dirs: string[]; entries: number } {
  const files: { rel: string; bytes: number }[] = [];
  const dirs: string[] = [];
  let entries = 0;
  const queue: string[] = [''];
  while (queue.length > 0) {
    const rel = queue.pop()!;
    const dir = rel === '' ? root : join(root, rel);
    let listing;
    try {
      listing = readdirSync(dir, { withFileTypes: true });
    } catch {
      return { files, dirs, entries: -1 };
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) {
        dirs.push(path);
        queue.push(path);
      } else if (st.isFile()) {
        files.push({ rel: path, bytes: st.size });
      }
    }
  }
  return { files, dirs, entries };
}

function checkAll(dir: string): Found[] {
  const found: Found[] = [];
  const fmt = (v: number) => v.toLocaleString('en-US');

  // game/ tree.
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    found.push({ kind: 'rule', text: 'game/ is missing (it holds index.html and the game files)' });
  } else {
    const tree = walkTree(gameDir);
    if (tree.entries > caps.game_max_files!) {
      found.push({ kind: 'cap', text: `game/ has ${fmt(tree.entries)} entries (max ${fmt(caps.game_max_files!)})` });
    }
    const total = tree.files.reduce((s, f) => s + f.bytes, 0);
    if (total > caps.game_max_bytes!) {
      found.push({ kind: 'cap', text: `game/ files total ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes!)})` });
    }
    for (const f of tree.files) {
      if (Buffer.byteLength(f.rel) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push({ kind: 'cap', text: `game/${f.rel} path is over ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)} bytes` });
      }
    }
    const index = tree.files.find((f) => f.rel === 'index.html');
    if (!index) found.push({ kind: 'rule', text: 'game/index.html is missing' });
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push({ kind: 'cap', text: `game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})` });
    }
  }

  // screenshots/ (plain files, name order, first is the cover).
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    found.push({ kind: 'rule', text: 'screenshots/ is missing (first by name is the cover)' });
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push({ kind: 'rule', text: 'screenshots/ holds no image' });
    if (shots.length > maxShots) {
      found.push({ kind: 'cap', text: `screenshots/ has ${shots.length} files (max ${maxShots}): ${shots.join(', ')}` });
    }
    const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push({ kind: 'rule', text: `screenshots/${name}: bad name (letters, digits, . _ -, 1-128 chars)` });
      }
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push({ kind: 'cap', text: `screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})` });
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(pngHead);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) found.push({ kind: 'rule', text: `screenshots/${name} is neither PNG nor JPEG` });
    }
  }
  return found;
}

function refusalReport(dir: string, err: Error): string {
  let found: Found[] = [];
  try {
    found = checkAll(dir);
  } catch {
    // A file vanished mid-walk; buildDossier's own words still follow.
  }
  const lines = found.map((f) => `  dossier${f.kind === 'cap' ? ' cap' : ''}: ${f.text}`);
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...lines,
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
