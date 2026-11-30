#!/usr/bin/env node
// Make the recorded voice of both games with ElevenLabs.
//
//   npm run voice -- --dry-run                 list every line and its cost; writes private/voice-lines.csv
//   ELEVENLABS_API_KEY=... npm run voice       record every line (skips files that already exist)
//
// Options:
//   --narrator <voice_id>   the narrator, both games (default 3bMMFnv44fDwVPsFtKwZ, "Elowen")
//   --mabel <voice_id>      Mabel in Seance Escape (without it she stays on the browser voice)
//   --boss <voice_id>       every boss's spoken lines and short sounds (without it the bosses stay on the browser voice)
//   --model <model_id>      default eleven_multilingual_v2
//   --delay <ms>            pause between calls, default 400
//   --dry-run               count and list only, call nothing (the default when there is no key)
//
// The key is read from the environment only, sent in one header, and never printed or written.
// Output: apps/<game>/public/voice/<slug>.mp3 and apps/<game>/public/voice/manifest.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const NARRATOR_VOICE = '3bMMFnv44fDwVPsFtKwZ';
export const DEFAULT_MODEL = 'eleven_multilingual_v2';
export const API = 'https://api.elevenlabs.io/v1/text-to-speech';

/** What a boss says for its short sounds. Kinds: grunt (a throw), hurt (a hit), laugh (a mistake). */
export const GRUNT_TEXT = { grunt: 'Hrrraaah!', hurt: 'Ngh!', laugh: 'Ha ha ha ha!' };

/** The same file-name-safe form the games use to find clips (skeleton/src/adapters/web/speech.ts). */
export function slugOf(text) {
  return (
    text
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || 'line'
  );
}

/** The words of a text, without case or punctuation: the key a piece is found by (skeleton/src/speech/pieces.ts). */
export const pieceKey = (text) =>
  text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}'\u2019-]+/gu, '').replace(/\u2019/g, "'"))
    .filter((w) => w !== '')
    .join(' ');

/** Who says a script line: the name after "said by" in where it comes from, else the narrator. */
export function speakerOf(line) {
  const m = /said by (\w[\w ]*)/.exec(line.from ?? '');
  return m ? m[1].trim().toLowerCase() : 'narrator';
}

/**
 * Every line that can be recorded: the non-template lines of each kit, plus each boss's taunt.
 * `games` is `[{ game, kits: [kit...], bosses: [{ name, taunt }] }]`. A line is listed once per game.
 */
export function collectLines(games) {
  const rows = [];
  for (const g of games) {
    const seen = new Map();
    const add = (text, speaker, narratorOnly = false) => {
      const known = seen.get(text);
      if (known) {
        if (known.speaker === 'narrator' && speaker !== 'narrator') known.speaker = speaker;
        return;
      }
      const row = { game: g.game, speaker, slug: slugOf(text), text, characters: text.length, ...(narratorOnly ? { narratorOnly: true } : {}) };
      seen.set(text, row);
      rows.push(row);
    };
    for (const kit of g.kits) {
      const whole = kit.clipScript ? kit.clipScript().lines : kit.lineScript().filter((l) => !l.template);
      for (const line of whole) add(line.text, speakerOf(line), /event 'escaped'(?! \(plain)/.test(line.from ?? '') && !/said by/.test(line.from ?? ''));
    }
    for (const boss of g.bosses ?? []) if (boss.taunt && !/\{\w+\}/.test(boss.taunt)) add(boss.taunt, `boss:${boss.name}`);
  }
  return rows;
}

/**
 * The pieces that lines with slots are stitched from: fixed phrases, and one clip for each value a slot can take
 * (`kit.clipScript().pieces`). A piece is listed once per game. The first speaker to need it records it, and the
 * game plays that recording for any other speaker.
 */
export function collectPieces(games) {
  const rows = [];
  for (const g of games) {
    const seen = new Set();
    for (const kit of g.kits) {
      for (const piece of kit.clipScript().pieces) {
        const key = pieceKey(piece.text);
        if (key === '' || seen.has(key)) continue;
        seen.add(key);
        rows.push({ game: g.game, speaker: piece.speaker, kind: piece.kind, slug: `p-${slugOf(piece.text)}`, text: piece.text, characters: piece.text.length });
      }
    }
  }
  return rows;
}

/** Lines that have slots with no listed values: they stay on the browser voice. */
export function collectBrowserVoice(games) {
  const rows = [];
  for (const g of games) {
    const seen = new Set();
    for (const kit of g.kits) {
      for (const l of kit.clipScript().browserVoice) {
        if (seen.has(l.text)) continue;
        seen.add(l.text);
        rows.push({ game: g.game, ...l });
      }
    }
  }
  return rows;
}

/** The short boss sounds: one of each kind per boss. */
export function collectGrunts(games) {
  const rows = [];
  for (const g of games) {
    for (const boss of g.bosses ?? []) {
      for (const [kind, text] of Object.entries(GRUNT_TEXT)) {
        rows.push({ game: g.game, speaker: `boss:${boss.name}`, boss: boss.name, kind, slug: `grunt-${slugOf(boss.name)}-${kind}`, text, characters: text.length });
      }
    }
  }
  return rows;
}

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const toCsv = (rows) =>
  ['game,speaker,slug,text,characters', ...rows.map((r) => [r.game, r.speaker, r.slug, r.text, r.characters].map(csvCell).join(','))].join('\n') + '\n';

/** The real length of an MP3 in ms, from its frames (MPEG-1 and 2 layer 3). Falls back to size at 128 kbit/s. */
export function mp3DurationMs(buf) {
  const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const BITRATES2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  let i = 0;
  if (buf.length > 10 && buf.toString('latin1', 0, 3) === 'ID3') {
    i = 10 + ((buf[6] & 0x7f) << 21) + ((buf[7] & 0x7f) << 14) + ((buf[8] & 0x7f) << 7) + (buf[9] & 0x7f);
  }
  let seconds = 0;
  let frames = 0;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) {
      i++;
      continue;
    }
    const version = (buf[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const layer = (buf[i + 1] >> 1) & 3; // 1 = layer III
    const br = buf[i + 2] >> 4;
    const sr = (buf[i + 2] >> 2) & 3;
    if (version === 1 || layer !== 1 || br === 0 || br === 15 || sr === 3) {
      i++;
      continue;
    }
    const rate = RATES[version][sr];
    const kbps = (version === 3 ? BITRATES : BITRATES2)[br];
    const samples = version === 3 ? 1152 : 576;
    const pad = (buf[i + 2] >> 1) & 1;
    const size = Math.floor(((version === 3 ? 144 : 72) * kbps * 1000) / rate) + pad;
    seconds += samples / rate;
    frames++;
    i += Math.max(size, 4);
  }
  return frames > 0 ? Math.round(seconds * 1000) : Math.round((buf.length * 8) / 128);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One text-to-speech call. Returns the MP3 bytes, or throws an error that never contains the key. */
export async function speak({ fetchImpl = fetch, apiKey, voiceId, text, model = DEFAULT_MODEL }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetchImpl(`${API}/${voiceId}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: model }),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 429 && attempt < 2) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    let detail = '';
    try {
      detail = String(await res.text()).slice(0, 200);
    } catch {
      // no body
    }
    const hint =
      res.status === 401 ? ' (the key was refused: check ELEVENLABS_API_KEY)' : res.status === 402 || res.status === 403 ? ' (the plan does not allow this voice or has no credits left)' : res.status === 404 ? ' (no such voice id)' : '';
    throw new Error(`ElevenLabs answered ${res.status} for voice ${voiceId}${hint}. ${detail}`.trim());
  }
  throw new Error('ElevenLabs kept asking to wait (429). Try again later.');
}

/** Who voices a row, or undefined when it stays on the browser voice. */
export function voiceFor(row, voices) {
  // In Seance Escape the guide is Mabel: the menus, the house and the run are in her voice too. Only the one line the
  // narrator tells (the escape, in the story) stays in the narrator's.
  if (row.speaker === 'narrator' && row.game === 'seance-escape' && !row.narratorOnly && voices.mabel) return voices.mabel;
  if (row.speaker === 'narrator') return voices.narrator;
  if (row.speaker === 'mabel') return voices.mabel;
  if (row.speaker.startsWith('boss:')) return voices.boss;
  return voices.narrator;
}

/**
 * Record what is missing and write each game's manifest. Files that exist are kept (and still listed).
 * `files` is `{ exists, read, write, mkdir }` so a test can run with no disk.
 */
export async function generate({ lines, pieces = [], grunts, voices, apiKey, fetchImpl, model, delayMs = 400, outDir, files, log = () => {} }) {
  const manifests = {};
  let made = 0;
  let kept = 0;
  const jobs = [...lines.map((r) => ({ r, kind: 'line' })), ...pieces.map((r) => ({ r, kind: 'piece' })), ...(voices.boss ? grunts.map((r) => ({ r, kind: 'grunt' })) : [])];
  for (const { r, kind } of jobs) {
    const voiceId = voiceFor(r, voices);
    if (!voiceId) continue;
    const dir = outDir(r.game);
    const path = join(dir, `${r.slug}.mp3`);
    let bytes;
    if (files.exists(path)) {
      bytes = files.read(path);
      kept++;
    } else {
      files.mkdir(dir);
      bytes = await speak({ fetchImpl, apiKey, voiceId, text: r.text, model });
      files.write(path, bytes);
      made++;
      log(`${r.game}: ${r.slug}.mp3`);
      if (delayMs) await sleep(delayMs);
    }
    const m = (manifests[r.game] ??= { version: 1, lines: {}, pieces: {}, grunts: {} });
    const clip = { file: `voice/${r.slug}.mp3`, ms: mp3DurationMs(bytes) };
    if (kind === 'line') m.lines[r.text] = clip;
    else if (kind === 'piece') m.pieces[r.text] = clip;
    else (m.grunts[r.boss] ??= {})[r.kind] = clip;
  }
  for (const [game, manifest] of Object.entries(manifests)) {
    const dir = outDir(game);
    files.mkdir(dir);
    files.write(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  }
  return { made, kept, manifests };
}

/** Read the options of the command line. */
export function parseArgs(argv) {
  const out = { narrator: NARRATOR_VOICE, model: DEFAULT_MODEL, delay: 400, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--narrator' || a === '--mabel' || a === '--boss' || a === '--model' || a === '--delay') {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value.`);
      out[a.slice(2)] = a === '--delay' ? Number(v) : v;
    } else throw new Error(`Unknown option ${a}.`);
  }
  return out;
}

/** Load both games' kits through Vite (so their TypeScript runs as it does in the tests). */
async function loadGames(root) {
  const { createServer } = await import('vite');
  const games = [];
  const load = async (app, build) => {
    const server = await createServer({ root: join(root, 'apps', app), configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
    try {
      games.push(await build((p) => server.ssrLoadModule(p)));
    } finally {
      await server.close();
    }
  };
  await load('ghastly-moves', async (mod) => {
    const { createGhastlyKit } = await mod('/src/kit.ts');
    const { STAGES } = await mod('/src/stages.ts');
    const kits = [];
    for (const stage of STAGES) for (const boss of [false, true]) kits.push(createGhastlyKit(stage, { boss }));
    return { game: 'ghastly-moves', kits, bosses: STAGES.map((s) => ({ name: s.boss.name, taunt: s.boss.taunt })) };
  });
  await load('seance-escape', async (mod) => {
    const { createSeanceKit, FRIGHTS } = await mod('/src/kit.ts');
    const kits = [];
    for (const fright of FRIGHTS) for (const chase of [false, true]) kits.push(createSeanceKit({ fright, chase }));
    return { game: 'seance-escape', kits, bosses: [] };
  });
  return games;
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const opts = parseArgs(process.argv.slice(2));
  // The ElevenLabs CLI (`onboard init`) writes the key to .env at the repo root, which git ignores.
  // Load it before reading the key, unless the environment already has one. Never printed.
  const envFile = join(root, '.env');
  if (!process.env.ELEVENLABS_API_KEY && existsSync(envFile)) process.loadEnvFile(envFile);
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const dry = opts.dryRun || !apiKey;
  const games = await loadGames(root);
  const lines = collectLines(games);
  const pieces = collectPieces(games);
  const browserVoice = collectBrowserVoice(games);
  const grunts = collectGrunts(games);
  const voices = { narrator: opts.narrator, mabel: opts.mabel, boss: opts.boss };

  const recorded = [...lines, ...pieces].filter((r) => voiceFor(r, voices));
  const chars = recorded.reduce((n, r) => n + r.characters, 0);
  // What is new: not in the manifest a game already ships. Counted by game and speaker, so the cost is clear.
  const have = (game) => {
    try {
      const m = JSON.parse(readFileSync(join(root, 'apps', game, 'public', 'voice', 'manifest.json'), 'utf8'));
      return { lines: new Set(Object.keys(m.lines ?? {})), pieces: new Set(Object.keys(m.pieces ?? {})) };
    } catch {
      return { lines: new Set(), pieces: new Set() };
    }
  };
  const report = [];
  for (const g of games) {
    const known = have(g.game);
    const speakers = [...new Set([...lines, ...pieces].filter((r) => r.game === g.game).map((r) => r.speaker))].sort();
    for (const who of speakers) {
      const mine = (rows) => rows.filter((r) => r.game === g.game && r.speaker === who);
      const fresh = (rows, set) => mine(rows).filter((r) => !set.has(r.text));
      const phrases = fresh(pieces.filter((r) => r.kind === 'phrase'), known.pieces);
      const values = fresh(pieces.filter((r) => r.kind === 'value'), known.pieces);
      const whole = fresh(lines, known.lines);
      report.push({ game: g.game, speaker: who, whole: whole.length, phrases: phrases.length, values: values.length, characters: [...whole, ...phrases, ...values].reduce((n, r) => n + r.characters, 0) });
    }
  }
  const gruntChars = opts.boss ? grunts.reduce((n, r) => n + r.characters, 0) : 0;
  mkdirSync(join(root, 'private'), { recursive: true });
  writeFileSync(join(root, 'private', 'voice-lines.csv'), toCsv([...lines, ...pieces, ...grunts]));
  const per = (g) => `${g}: ${lines.filter((r) => r.game === g).length} lines`;
  console.log(`${lines.length} lines (${games.map((g) => per(g.game)).join(', ')}), ${lines.reduce((n, r) => n + r.characters, 0)} characters in all.`);
  console.log(`Stitching: ${pieces.length} pieces (${pieces.filter((p) => p.kind === 'phrase').length} phrases, ${pieces.filter((p) => p.kind === 'value').length} values).`);
  for (const r of report) console.log(`  new in ${r.game}, ${r.speaker}: ${r.whole} whole lines, ${r.phrases} phrases, ${r.values} values, ${r.characters} characters`);
  if (browserVoice.length > 0) {
    console.log(`Left on the browser voice (a slot with no listed values): ${browserVoice.length} lines.`);
    for (const l of browserVoice) console.log(`  ${l.game}: ${l.text}  {${l.slots.join(', ')}}`);
  }
  console.log(`This run would record ${recorded.length} recordings, ${chars} characters${opts.boss ? `, plus ${grunts.length} boss sounds, ${gruntChars} characters` : ''}.`);
  if (!opts.mabel) console.log('Mabel stays on the browser voice (add --mabel <voice_id>).');
  if (!opts.boss) console.log('The bosses stay on the browser voice, with the synthesised hurt and laugh (add --boss <voice_id>).');
  console.log('Written: private/voice-lines.csv');
  if (dry) {
    console.log(apiKey ? 'Dry run: nothing was sent.' : 'No ELEVENLABS_API_KEY in the environment, so this was a dry run. Nothing was sent.');
    return;
  }
  const result = await generate({
    lines,
    pieces,
    grunts,
    voices,
    apiKey,
    model: opts.model,
    delayMs: opts.delay,
    outDir: (game) => join(root, 'apps', game, 'public', 'voice'),
    files: { exists: existsSync, read: (p) => readFileSync(p), write: (p, b) => writeFileSync(p, b), mkdir: (d) => mkdirSync(d, { recursive: true }) },
    log: (m) => console.log(`recorded ${m}`),
  });
  console.log(`Done: ${result.made} recorded, ${result.kept} already there. Manifests written. See docs/voices.md for the licence note.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`voice: ${e.message}`);
    process.exit(1);
  });
}
