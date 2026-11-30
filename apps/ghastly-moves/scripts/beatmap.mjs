// Offline beat maps: decode each song in public/music, find its tempo and first downbeat, and its parts
// (intro / build / drop / breakdown / outro) in whole bars. Writes src/music/beatmaps.json.
//
//   npm run beatmap -w apps/ghastly-moves
//
// A person can correct any value in OVERRIDES below (by file name): bpm, firstBeat, bars, sections.
// Everything else is measured: an onset envelope (energy rises, whole band and low band), an
// autocorrelation for the tempo (checked against half and double), a comb filter for the beat phase,
// and the strongest low-band bar position for the downbeat.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MPEGDecoder } from 'mpg123-decoder';

const here = dirname(fileURLToPath(import.meta.url));
const MUSIC = join(here, '../public/music');
const OUT = join(here, '../src/music/beatmaps.json');

/**
 * Human corrections, by file name. Any of: { bpm, firstBeat, bars, sections: [{ name, fromBar, bars, feel, energy }] }.
 * Example: 'some-song.mp3': { bpm: 128, firstBeat: 0.12 }
 */
const OVERRIDES = {};

const HOP = 512;

async function decode(path) {
  const decoder = new MPEGDecoder();
  await decoder.ready;
  const { channelData, samplesDecoded, sampleRate } = decoder.decode(new Uint8Array(readFileSync(path)));
  decoder.free();
  const n = samplesDecoded;
  const mono = new Float32Array(n);
  for (const ch of channelData) for (let i = 0; i < n; i++) mono[i] += ch[i] / channelData.length;
  return { mono, sampleRate };
}

/** Frame energies: whole band and a low band (one-pole low-pass at about 150 Hz, where the kick is). */
function frames(mono, sampleRate) {
  const count = Math.floor(mono.length / HOP);
  const full = new Float32Array(count);
  const low = new Float32Array(count);
  const a = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate);
  let y = 0;
  for (let f = 0; f < count; f++) {
    let e = 0;
    let l = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) {
      const x = mono[i];
      y += a * (x - y);
      e += x * x;
      l += y * y;
    }
    full[f] = Math.sqrt(e / HOP);
    low[f] = Math.sqrt(l / HOP);
  }
  return { full, low };
}

const logOnset = (e) => {
  const out = new Float32Array(e.length);
  let prev = Math.log(e[0] + 1e-4);
  for (let i = 1; i < e.length; i++) {
    const v = Math.log(e[i] + 1e-4);
    out[i] = Math.max(0, v - prev);
    prev = v;
  }
  return out;
};

function onsetEnvelope(full, low) {
  const a = logOnset(full);
  const b = logOnset(low);
  const env = new Float32Array(a.length);
  for (let i = 0; i < env.length; i++) env[i] = a[i] + 1.2 * b[i];
  // Remove the slow average so a loud part does not dominate.
  const w = 43;
  const out = new Float32Array(env.length);
  let sum = 0;
  for (let i = 0; i < env.length; i++) {
    sum += env[i];
    if (i >= w) sum -= env[i - w];
    out[i] = Math.max(0, env[i] - sum / Math.min(i + 1, w));
  }
  return out;
}

const framesPerSecond = (sampleRate) => sampleRate / HOP;

/** Score of a tempo and phase: the onset strength summed on the comb of beats (with a little reach either side). */
function combScore(env, period, phase) {
  let s = 0;
  let n = 0;
  for (let p = phase; p < env.length - 2; p += period) {
    const i = Math.round(p);
    s += env[i] * 1 + 0.5 * (env[i - 1] ?? 0) + 0.5 * (env[i + 1] ?? 0);
    n++;
  }
  return n ? s / n : 0;
}

function tempo(env, fps) {
  // Autocorrelation over lags for 60..200 beats a minute.
  const minLag = Math.floor((fps * 60) / 200);
  const maxLag = Math.ceil((fps * 60) / 60);
  const n = Math.min(env.length, Math.floor(fps * 120)); // the first two minutes are enough
  const start = Math.max(0, Math.floor((env.length - n) / 2)); // the middle, past any slow intro
  const ac = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let s = 0;
    for (let i = start; i + lag < start + n; i++) s += env[i] * env[i + lag];
    ac[lag] = s / (n - lag);
  }
  // A mild preference for tempos near 120, so a half or double is not chosen by accident.
  const prior = (bpm) => Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.6) ** 2);
  let best = 0;
  let bestScore = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (fps * 60) / lag;
    // Support from the multiples of the lag too (beats, bars).
    const sc = (ac[lag] + 0.5 * (ac[lag * 2] ?? 0) + 0.25 * (ac[lag * 4] ?? 0)) * prior(bpm);
    if (sc > bestScore) {
      bestScore = sc;
      best = lag;
    }
  }
  // Refine on the comb: bpm +-3% in small steps, best phase for each.
  let top = { score: -1, period: best, phase: 0 };
  for (let k = -60; k <= 60; k++) {
    const period = best * (1 + k * 0.0005);
    const steps = Math.ceil(period * 2);
    for (let j = 0; j < steps; j++) {
      const phase = (j * period) / steps;
      const score = combScore(env, period, phase);
      if (score > top.score) top = { score, period, phase };
    }
  }
  // Half / double check: does the comb at twice the period (every other beat) hold as well as at the beat?
  const asDouble = (period) => period * 2;
  const doubleScore = Math.max(...Array.from({ length: 16 }, (_, j) => combScore(env, asDouble(top.period), top.phase + (j * top.period) / 16)));
  let bpm = (fps * 60) / top.period;
  let period = top.period;
  if (bpm < 78 && doubleScore > 0) {
    // Too slow to be a pulse: try the half period (twice the tempo).
    const halfPeriod = top.period / 2;
    const halfScore = combScore(env, halfPeriod, top.phase);
    if (halfScore > top.score * 0.8) {
      period = halfPeriod;
      bpm *= 2;
    }
  } else if (bpm > 170) {
    period = top.period * 2;
    bpm /= 2;
  }
  return { bpm, period, phase: top.phase };
}

function analyse(mono, sampleRate) {
  const { full, low } = frames(mono, sampleRate);
  const fps = framesPerSecond(sampleRate);
  const env = onsetEnvelope(full, low);
  const { bpm, period, phase } = tempo(env, fps);
  const beat = 60 / bpm;
  // The downbeat: the position in four beats whose low band is strongest on average.
  const lowOn = logOnset(low);
  const sums = [0, 0, 0, 0];
  let b = 0;
  for (let p = phase; p < lowOn.length - 1; p += period, b++) sums[b % 4] += lowOn[Math.round(p)] + low[Math.round(p)] * 4;
  const down = sums.indexOf(Math.max(...sums));
  // The first downbeat: the earliest beat in the track at that position.
  const firstFrame = phase + down * period;
  const firstBeat = firstFrame / fps;
  // Bars: from the first downbeat to the end of the track.
  const duration = mono.length / sampleRate;
  const bars = Math.floor((duration - firstBeat) / (4 * beat) + 1e-9);
  // Energy per bar (RMS), in dB, from the first downbeat.
  const barEnergy = [];
  for (let k = 0; k < bars; k++) {
    const a = Math.max(0, Math.floor(((firstBeat + k * 4 * beat) * sampleRate) / HOP));
    const z = Math.min(full.length, Math.floor(((firstBeat + (k + 1) * 4 * beat) * sampleRate) / HOP));
    let e = 0;
    for (let i = a; i < z; i++) e += full[i] * full[i] + 0.5 * low[i] * low[i];
    barEnergy.push(Math.sqrt(e / Math.max(1, z - a)));
  }
  const confidence = combScore(env, period, phase) / (env.reduce((s, v) => s + v, 0) / env.length + 1e-9);
  return { bpm, firstBeat, bars, barEnergy, duration, confidence, downbeatShare: sums[down] / (sums.reduce((s, v) => s + v, 0) || 1) };
}

/** Parts in whole bars, from per-bar energy. Low is a rest, middle calm, high busy. */
function sectionsOf(barEnergy) {
  const n = barEnergy.length;
  if (n === 0) return { sections: [], energy: [] };
  const sorted = [...barEnergy].sort((x, y) => x - y);
  const q = (p) => sorted[Math.min(n - 1, Math.floor(p * n))];
  const lo = q(0.1);
  const hi = q(0.92);
  const norm = barEnergy.map((e) => Math.min(1, Math.max(0, (e - lo) / Math.max(1e-9, hi - lo))));
  // Smooth a little, so one quiet bar does not split a part.
  const smooth = norm.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) {
      s += norm[j];
      c++;
    }
    return s / c;
  });
  const feelOf = (e) => (e < 0.3 ? 'rest' : e < 0.62 ? 'calm' : 'busy');
  let runs = [];
  smooth.forEach((e, i) => {
    const feel = feelOf(e);
    const last = runs.at(-1);
    if (last && last.feel === feel) last.bars++;
    else runs.push({ feel, fromBar: i, bars: 1 });
  });
  // A part is at least four bars (two at the ends): shorter runs join the part before them.
  const MIN = 4;
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < runs.length; i++) {
      if (runs[i].bars < MIN && runs.length > 1) {
        const into = i > 0 ? i - 1 : 1;
        runs[into].bars += runs[i].bars;
        if (i === 0) runs[1].fromBar = runs[0].fromBar;
        runs.splice(i, 1);
        again = true;
        break;
      }
    }
    for (let i = 1; i < runs.length; i++) {
      if (runs[i].feel === runs[i - 1].feel) {
        runs[i - 1].bars += runs[i].bars;
        runs.splice(i, 1);
        again = true;
        break;
      }
    }
  }
  let drops = 0;
  let builds = 0;
  let breaks = 0;
  const sections = runs.map((r, i) => {
    const energy = Math.round((smooth.slice(r.fromBar, r.fromBar + r.bars).reduce((s, v) => s + v, 0) / r.bars) * 100) / 100;
    let name;
    if (i === 0 && r.feel !== 'busy') name = 'Intro';
    else if (i === runs.length - 1 && r.feel === 'rest') name = 'Outro';
    else if (r.feel === 'busy') name = ++drops === 1 ? 'Drop' : `Drop ${drops}`;
    else if (r.feel === 'calm') name = runs[i + 1]?.feel === 'busy' ? (++builds === 1 ? 'Build' : `Build ${builds}`) : 'Verse';
    else name = ++breaks === 1 ? 'Breakdown' : `Breakdown ${breaks}`;
    return { name, fromBar: r.fromBar, bars: r.bars, feel: r.feel, energy };
  });
  return { sections, energy: smooth.map((e) => Math.round(e * 100) / 100) };
}

const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

const files = readdirSync(MUSIC).filter((f) => f.endsWith('.mp3')).sort();
const maps = [];
for (const file of files) {
  const { mono, sampleRate } = await decode(join(MUSIC, file));
  const a = analyse(mono, sampleRate);
  const over = OVERRIDES[file] ?? {};
  const bpm = over.bpm ?? round(a.bpm, 2);
  const firstBeat = over.firstBeat ?? round(a.firstBeat, 3);
  // A corrected tempo or first beat changes the bars: measure them again from the same energies.
  const bars = over.bars ?? Math.floor((a.duration - firstBeat) / ((4 * 60) / bpm) + 1e-9);
  const found = sectionsOf(a.barEnergy.slice(0, bars));
  const sections = over.sections ?? found.sections;
  maps.push({ file, bpm, firstBeat, bars, duration: round(a.duration, 1), sections, barEnergy: found.energy });
  console.log(`\n${file}\n  ${bpm} bpm, first downbeat ${firstBeat} s, ${bars} bars of ${round(240 / bpm, 2)} s, ${round(a.duration, 1)} s long (comb ${round(a.confidence, 2)}, downbeat share ${round(a.downbeatShare, 2)})`);
  console.log('  part          from   bars  feel   energy');
  for (const s of sections) console.log(`  ${s.name.padEnd(13)} ${String(s.fromBar).padStart(4)} ${String(s.bars).padStart(6)}  ${s.feel.padEnd(5)}  ${s.energy}`);
}
writeFileSync(OUT, `${JSON.stringify(maps, null, 2)}\n`);
console.log(`\nWrote ${OUT}`);
