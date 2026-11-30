// npm run music-demo -w apps/ghastly-moves [-- --speed slow|medium|fast] [--boss] [--bars 16]
//
// Renders the first bars of each stage's track to private/music/<stage>.wav, from the very note plan the game plays
// (trackNotes), with a small JavaScript synth (no Web Audio in node, so it is a stand-in: same notes, same voices,
// same sidechain pump, simpler filters). It also writes private/music/<stage>.txt, a readable table of the plan, one
// line per note, so the music can be read as well as heard. The song's parts (intro, verse, build, drop) come from
// the stage's song, as in the game.
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(root, '..', '..', 'private', 'music');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true;
};
const speed = arg('speed', 'fast');
const boss = process.argv.includes('--boss');
const barsWanted = Number(arg('bars', 16));
const RATE = 32000;
const SLUGS = ['stage1-pumpkin-patch', 'stage2-crypt-steps', 'stage3-whispering-woods', 'stage4-the-old-gate', 'stage5-haunted-mill', 'stage6-the-hollow', 'stage7-midnight-manor'];
const DEFAULT_ENERGY = { rest: 0.15, calm: 0.5, busy: 1 };

async function main() {
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
try {
  const tracks = await server.ssrLoadModule('/src/tracks.ts');
  const songs = await server.ssrLoadModule('/src/songs.ts');
  const sk = await server.ssrLoadModule('@marrow/skeleton');
  const rate = sk.resolveTiming().rates[speed];
  mkdirSync(out, { recursive: true });
  const summary = [];
  songs.SONGS.forEach((entry, i) => {
    const base = tracks.TRACKS[i];
    const spec = boss ? tracks.bossTrack(base) : base;
    const slot = entry.beat / 2; // running seconds
    const barLen = slot * 8;
    // The parts of the song, bar by bar.
    const parts = [];
    let b = 0;
    for (const s of entry.song.sections) {
      parts.push({ from: b, bars: s.bars, energy: s.energy ?? DEFAULT_ENERGY[s.feel] });
      b += s.bars;
    }
    const partOf = (bar) => parts.findIndex((p) => bar >= p.from && bar < p.from + p.bars);
    const notes = [];
    for (let bar = 0; bar < barsWanted; bar++) {
      const pi = partOf(bar);
      const p = parts[pi] ?? parts.at(-1);
      notes.push(
        ...sk.trackNotes(spec, {
          from: bar * barLen,
          to: (bar + 1) * barLen,
          tension: 0.1,
          level: 1,
          mono: false,
          slot,
          quiet: [],
          energy: p.energy,
          streak: 8,
          partBar: bar - p.from,
          partBars: p.bars,
          nextEnergy: parts[pi + 1]?.energy ?? 0,
          prevEnergy: parts[pi - 1]?.energy ?? 0,
          ...(boss ? { phase: 0 } : {}),
        }).filter((c) => c.channel === 'sound'),
      );
    }
    // Real seconds: the speed makes the song slower or faster.
    const real = notes.map((n) => ({ ...n, at: n.at / rate, span: (n.shape?.span ?? 0.16) / rate }));
    const total = (barsWanted * barLen) / rate + 3;
    // The third argument is the sample rate, not the speed: passing the speed rate made 30-sample files.
    const wav = render(real, total, 44100);
    const slug = SLUGS[i] + (boss ? '-boss' : '');
    writeFileSync(join(out, `${slug}.wav`), wav);
    writeFileSync(join(out, `${slug}.txt`), table(spec, entry, notes, barLen, parts, rate));
    const bpm = Math.round(60 / (entry.beat / rate));
    summary.push(`${slug}: ${spec.name}, ${Math.round(total)} s, ${bpm} beats a minute at ${speed}, ${notes.length} notes`);
  });
  console.log(summary.join('\n'));
  console.log(`Written to ${out}`);
} finally {
  await server.close();
}
}

function table(spec, entry, notes, barLen, parts, rate) {
  const lines = [`${spec.name}`, `Song: ${entry.song.name}, beat ${entry.beat} s (running), parts: ${parts.map((p) => `bar ${p.from + 1} x${p.bars} energy ${p.energy}`).join('; ')}`, `At ${speed}: ${Math.round(60 / (entry.beat / rate))} beats a minute`, '', 'bar slot voice            hz      gain  span(s)  extra'];
  for (const n of [...notes].sort((a, b) => a.at - b.at)) {
    const k = n.at / (barLen / 8);
    const bar = Math.floor(k / 8) + 1;
    const slot = (k % 8).toFixed(1);
    const s = n.shape ?? {};
    const extra = [s.pump && `pump ${s.pump}`, s.unison && `saws ${s.unison}`, s.duty && `duty ${s.duty}`, s.hzTo && `to ${Math.round(s.hzTo)}Hz`, s.wobbleHz && `lfo ${s.wobbleHz.toFixed(2)}/s`, s.noise && 'noise'].filter(Boolean).join(' ');
    lines.push(`${String(bar).padStart(3)} ${slot.padStart(4)} ${(s.voice ?? n.wave).padEnd(14)} ${n.hz.toFixed(1).padStart(7)} ${n.gain.toFixed(3)} ${(s.span ?? 0.16).toFixed(2).padStart(7)}  ${extra}`);
  }
  return lines.join('\n') + '\n';
}

// ---- a small synth: the same voices as the web player, simplified ---------------------------------------------

function render(notes, seconds, sr) {
  const n = Math.ceil(seconds * sr);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const KL = new Float32Array(n);
  const KR = new Float32Array(n);
  const kicks = notes.filter((c) => c.shape?.pump && (c.shape.voice === 'kick' || c.shape.voice === 'kick808'));
  for (const c of notes) {
    const isKick = c.shape?.voice === 'kick' || c.shape?.voice === 'kick808';
    voice(c, isKick ? KL : L, isKick ? KR : R, sr);
  }
  // The sidechain pump: every kick ducks the rest, which comes back over 0.2 s.
  const duck = new Float32Array(n).fill(1);
  for (const k of kicks) {
    const i0 = Math.floor(k.at * sr);
    const len = Math.floor(0.2 * sr);
    for (let i = 0; i < len && i0 + i < n; i++) duck[i0 + i] = Math.min(duck[i0 + i], 1 - k.shape.pump * (1 - i / len));
  }
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  let peak = 1e-9;
  for (let i = 0; i < n; i++) {
    left[i] = L[i] * duck[i] + KL[i];
    right[i] = R[i] * duck[i] + KR[i];
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const g = 0.85 / peak;
  const pcm = Buffer.alloc(44 + n * 4);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(36 + n * 4, 4);
  pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(sr, 24);
  pcm.writeUInt32LE(sr * 4, 28);
  pcm.writeUInt16LE(4, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(Math.tanh(left[i] * g) * 32767))), 44 + i * 4);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(Math.tanh(right[i] * g) * 32767))), 46 + i * 4);
  }
  return pcm;
}

var saw = (p) => 2 * (p - Math.floor(p + 0.5));
var square = (p, d = 0.5) => ((p % 1) + 1) % 1 < d ? 1 : -1;
var NOISE_VOICES = new Set(['snare', 'snap', 'clap', 'hat', 'ohat', 'shaker', 'riser', 'downlifter', 'creak']);

function voice(c, L, R, sr) {
  const s = c.shape ?? {};
  const v = s.voice ?? 'plain';
  const i0 = Math.floor(c.at * sr);
  const len = Math.max(8, Math.floor(c.span * sr));
  const amp = c.gain * 0.35 * (c.role === 'music' ? 1.6 : 1);
  const pl = c.pan <= 0 ? 1 : 1 - c.pan;
  const pr = c.pan >= 0 ? 1 : 1 + c.pan;
  const noise = NOISE_VOICES.has(v) || s.noise;
  let phase = 0;
  let lp1 = 0;
  let lp2 = 0;
  const detunes = v === 'supersaw' ? Array.from({ length: s.unison ?? 5 }, (_, k) => 2 ** ((((k / Math.max(1, (s.unison ?? 5) - 1)) * 2 - 1) * 14) / 1200)) : v === 'reese' ? [0.994, 1.006, 1] : [1];
  const phases = detunes.map((_, k) => (k * 0.37) % 1);
  for (let k = 0; k < len && i0 + k < L.length; k++) {
    const u = k / len;
    const t = k / sr;
    const a = Math.min(1, k / (0.002 * sr)); // a click-free start
    let env;
    switch (v) {
      case 'kick':
      case 'kick808':
      case 'timpani':
      case 'taiko':
      case 'impact':
        env = Math.exp(-4 * u);
        break;
      case 'snap':
      case 'clap':
      case 'hat':
      case 'ohat':
      case 'snare':
      case 'shaker':
        env = Math.exp(-(v === 'ohat' ? 7 : 9) * u);
        break;
      case 'riser':
      case 'sawriser':
        env = u;
        break;
      case 'downlifter':
        env = 1 - u;
        break;
      case 'pluck':
      case 'bell':
        env = Math.exp(-3.5 * u);
        break;
      case 'chip':
      case 'keys':
        env = Math.exp(-1.6 * u);
        break;
      case 'supersaw':
        env = u < 0.05 ? 1 : 0.8 * (1 - 0.3 * u);
        break;
      default:
        env = Math.min(1, u / 0.1, (1 - u) / 0.12);
    }
    env *= Math.min(a, (len - k) / (0.005 * sr + 1));
    let x;
    if (noise) {
      const w = Math.random() * 2 - 1;
      const f0 = s.filterHz ?? 3000;
      const f = f0 + ((s.filterTo ?? f0) - f0) * u;
      const cut = Math.min(0.99, (2 * Math.PI * f) / sr);
      lp1 += cut * (w - lp1);
      const high = ['snap', 'clap', 'hat', 'ohat', 'shaker', 'snare'].includes(v);
      x = high ? w - lp1 : v === 'riser' || v === 'downlifter' ? lp1 - lp2 + (lp2 += 0.1 * (lp1 - lp2), 0) : lp1;
      if (v === 'snap') x = 0.8 * x + 0.5 * Math.sin(2 * Math.PI * (210 - 80 * Math.min(1, u * 6)) * t);
      if (v === 'impact') x = 0.5 * x;
    } else {
      const hz0 = c.hz;
      const hz = s.hzTo !== undefined ? hz0 + (s.hzTo - hz0) * Math.min(1, v.startsWith('kick') ? t / 0.09 : u) : hz0;
      phase += hz / sr;
      switch (v) {
        case 'supersaw':
          x = 0;
          detunes.forEach((d, j) => {
            phases[j] += (hz * d) / sr;
            x += saw(phases[j]);
          });
          x = (x / detunes.length) * 1.3 + 0.2 * Math.sin(4 * Math.PI * phase);
          lp1 += Math.min(0.99, (2 * Math.PI * (s.filterHz ?? 3200)) / sr) * (x - lp1);
          x = lp1;
          break;
        case 'reese':
          x = 0;
          detunes.forEach((d, j) => {
            phases[j] += (hz * d) / sr;
            x += saw(phases[j]);
          });
          x = x / 3 + 0.4 * Math.sin(2 * Math.PI * phase);
          lp1 += Math.min(0.99, (2 * Math.PI * (s.filterHz ?? 520)) / sr) * (x - lp1);
          x = lp1;
          break;
        case 'wobble': {
          const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * (s.wobbleHz ?? 2) * t);
          x = saw(phase) + 0.6 * square(phase / 2);
          lp1 += Math.min(0.99, (2 * Math.PI * ((s.filterHz ?? 900) * (0.15 + 0.85 * lfo))) / sr) * (x - lp1);
          lp2 += Math.min(0.99, (2 * Math.PI * ((s.filterHz ?? 900) * (0.15 + 0.85 * lfo))) / sr) * (lp1 - lp2);
          x = lp2;
          break;
        }
        case 'chip':
          x = square(phase, s.duty ?? 0.5) * 0.6;
          break;
        case 'kick808':
        case 'kick':
          x = Math.sin(2 * Math.PI * phase) + (s.grit ? s.grit * 0.5 * saw(phase) * Math.exp(-30 * t) : 0);
          break;
        case 'sawriser':
          x = saw(phase) * 0.6;
          break;
        case 'pad':
        case 'brass':
        case 'organ':
          x = saw(phase) * 0.5 + saw(phase * 1.004) * 0.5;
          lp1 += Math.min(0.99, (2 * Math.PI * (s.filterHz ?? 900)) / sr) * (x - lp1);
          x = lp1;
          break;
        case 'pluck':
        case 'keys':
        case 'bell':
          x = Math.sin(2 * Math.PI * phase) + 0.4 * Math.sin(4 * Math.PI * phase) + (v === 'bell' ? 0.3 * Math.sin(2 * Math.PI * phase * 2.4) : 0);
          break;
        default:
          x = Math.sin(2 * Math.PI * phase);
      }
    }
    const y = x * env * amp;
    L[i0 + k] += y * pl;
    R[i0 + k] += y * pr;
  }
}

await main();
