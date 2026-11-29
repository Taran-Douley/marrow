import { proofResult } from '../proof/timing';
import type { ProofResult } from '../proof/types';
import type { OutputCommand, SoundShape } from '../types';

// Gentle scares (Requirement 5): no jump scare, and no sound that rises more than 12 dB within 200 ms.
//
// How it works, said plainly. The same code runs in the web player and in the proof, so what is proved is
// what is played.
//  - Loudness is the total gain of every sound at the speakers, in dB against full scale (gain 1 is 0 dB).
//    Sounds are added as amplitudes, the loudest way two sounds can land together.
//  - The room is never silent: a level below GENTLE_FLOOR_DB counts as GENTLE_FLOOR_DB. A sound that starts
//    from nothing is measured from there.
//  - The rise at a moment t is how many dB louder the total is at t + 200 ms than at t.
//  - With Gentle scares on, every sound goes through one gain on the master bus (`GentleBus`). It follows the
//    total, and holds it down wherever the total would rise faster than the rule allows: the level it lets out
//    at any moment is at most 11.5 dB over the quietest it let out in the 200 ms before. It never holds a
//    sound back in time and never drops one; it only softens the first moments of a sudden one. Because one
//    gain is shared, the beeps keep their lead over everything under them.
//  - The level is worked out every 5 ms. The 0.5 dB kept in hand covers what happens between those points.
//  - The browser's voice cannot go through Web Audio (see speech/index.ts), so it is not limited. It is not a
//    scare: it speaks at a steady volume.

/** The most a sound may rise, in dB, within `GENTLE_WINDOW_S` (R5.3). */
export const GENTLE_RISE_DB = 12;
export const GENTLE_WINDOW_S = 0.2;
/** Below this level (dB against full scale) a sound counts as starting from here: about the quiet of the room. */
export const GENTLE_FLOOR_DB = -24;
/** The bus lets the level rise this much at most in a window: a little under the rule, for what happens between steps. */
export const GENTLE_BUS_RISE_DB = GENTLE_RISE_DB - 0.5;
/** How often the bus works out its gain, in seconds. */
export const GENTLE_STEP_S = 0.005;
/** A sound that is a fright is never louder than this share of full gain with Gentle scares on (R5.2). */
export const GENTLE_SCARE_GAIN = 0.4;
/** ...and is duller than this, in Hz (a low-pass filter). */
export const GENTLE_SCARE_FILTER_HZ = 900;
/** If the bus has to hold a sound's start down by more than this, the proof fails: it could hide what the sound tells (R5.4). */
export const GENTLE_MAX_CUT_DB = 12;

/** The web player's loudest-cue share and the music bus gain: the same numbers the player uses (see adapters/web/sound.ts). */
export const MASTER_GAIN = 0.35;
export const MUSIC_BUS_GAIN = 1.6;
const CUE_SECONDS = 0.16;
/** Long sounds fade in and out over a quarter of their length, at most half a second (see the player). */
const LONG_SECONDS = 0.6;
/** How Keep it simple turns music and ambience down (see simple/index.ts). Repeated here to avoid a cycle. */
const QUIET_SHARE = 0.6;

export const toDb = (gain: number): number => 20 * Math.log10(Math.max(gain, 1e-9));
export const fromDb = (db: number): number => 10 ** (db / 20);
const FLOOR = fromDb(GENTLE_FLOOR_DB);
const BUS_RATIO = fromDb(GENTLE_BUS_RISE_DB);
const WINDOW_STEPS = Math.round(GENTLE_WINDOW_S / GENTLE_STEP_S);

/**
 * A fright, softened: lower in gain (never above `GENTLE_SCARE_GAIN`) and duller (a low-pass at or under
 * `GENTLE_SCARE_FILTER_HZ`). Softening twice changes nothing more, so it combines with a game's own softer setting.
 */
export function softSound<S extends { gain?: number; shape?: SoundShape | undefined }>(sound: S): S {
  const shape: SoundShape = { ...sound.shape };
  shape.filterHz = Math.min(shape.filterHz ?? 1200, GENTLE_SCARE_FILTER_HZ);
  if (shape.filterTo !== undefined) shape.filterTo = Math.min(shape.filterTo, GENTLE_SCARE_FILTER_HZ);
  return { ...sound, gain: Math.min(sound.gain ?? 1, GENTLE_SCARE_GAIN), shape };
}

/** With Gentle scares on, a change to the whole screen (a wash of colour, the room going dark) takes this long to arrive, in ms. */
export const GENTLE_FADE_MS = 700;

/**
 * How much of a full-screen change to show, 0 to 1, `sinceMs` after it began: all of it at once normally, and
 * over `GENTLE_FADE_MS` with Gentle scares on (R5.2). The change is still shown in full; it only arrives slowly.
 */
export function screenChangeShare(sinceMs: number, gentle: boolean): number {
  if (!(sinceMs >= 0)) return 0;
  if (!gentle) return 1;
  const x = Math.min(1, sinceMs / GENTLE_FADE_MS);
  return x * x * (3 - 2 * x);
}

// ---- envelopes ------------------------------------------------------------------------------

/** A gain envelope: (seconds, linear gain) points joined by straight lines, zero before the first and after the last. */
export type Curve = readonly (readonly [number, number])[];

function valueAt(curve: Curve, t: number): number {
  const first = curve[0];
  const last = curve[curve.length - 1];
  if (!first || !last || t <= first[0] || t >= last[0]) return 0;
  for (let i = 1; i < curve.length; i++) {
    const b = curve[i]!;
    if (t <= b[0]) {
      const a = curve[i - 1]!;
      return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
    }
  }
  return 0;
}

/** What the player will play: when, for how long, and how loud at most (linear gain at the speakers). */
export interface PlannedSound {
  start: number;
  end: number;
  peak: number;
  /** The command it came from, for plain-words problems. */
  what: string;
  /** Music and ambience are a bed: they carry no message of their own, so holding one down is not a failure. */
  bed?: boolean;
}

/** The envelope the player gives a sound (before the bus): a quick start, or a slow fade for a long sound. */
export function envelopeOf(s: Pick<PlannedSound, 'start' | 'end' | 'peak'>): Curve {
  const seconds = Math.max(0.002, s.end - s.start);
  const fade = seconds > LONG_SECONDS ? Math.min(0.5, seconds / 4) : Math.min(0.01, seconds / 4);
  const hold = Math.max(s.start + fade, s.end - fade);
  return [[s.start, 0], [s.start + fade, s.peak], [hold, s.peak], [Math.max(hold + 1e-6, s.end), 0]];
}

/**
 * The gentle master bus. Add each sound as it is scheduled; it returns the bus gain to play from that sound's
 * start on (it replaces what was planned from there). Adding sounds in any order gives the same gain in the end.
 */
export class GentleBus {
  /** Every sound's envelope, filed by each second it sounds in, so the total at a moment is quick to find. */
  private bySecond = new Map<number, { from: number; to: number; curve: Curve }[]>();
  /** The level let out at each step (index), and the total asked for. */
  private out = new Map<number, number>();
  private asked = new Map<number, number>();
  private horizon = -Infinity;

  /** The total asked for at a step, from every sound. */
  private totalAt(k: number): number {
    const t = k * GENTLE_STEP_S;
    let sum = 0;
    for (const c of this.bySecond.get(Math.floor(t)) ?? []) if (k >= c.from && k <= c.to) sum += valueAt(c.curve, t);
    return sum;
  }

  /**
   * Add a sound (its envelope). Returns (time, gain) points for the bus from the sound's start to the end of
   * everything planned. With `later`, nothing is worked out yet: call `settle` once after adding many.
   */
  add(curve: Curve, later = false): (readonly [number, number])[] {
    const from = Math.floor(curve[0]![0] / GENTLE_STEP_S);
    const to = Math.ceil(curve[curve.length - 1]![0] / GENTLE_STEP_S);
    const entry = { from, to, curve };
    for (let s = Math.floor(curve[0]![0]); s <= Math.floor(curve[curve.length - 1]![0]); s++) {
      const list = this.bySecond.get(s);
      if (list) list.push(entry);
      else this.bySecond.set(s, [entry]);
    }
    this.horizon = Math.max(this.horizon, to);
    this.earliest = Math.min(this.earliest, from);
    if (later) return [];
    const gains = this.work(from);
    this.earliest = Infinity;
    return gains;
  }

  private earliest = Infinity;

  /** Work out everything added with `later`. */
  settle(): void {
    if (Number.isFinite(this.earliest)) this.work(this.earliest);
    this.earliest = Infinity;
  }

  /** Work the levels out again from step `from`, and return the gains from there. */
  private work(from: number): (readonly [number, number])[] {
    const gains: [number, number][] = [];
    let last = NaN;
    // The last 200 ms let out (never below the floor), oldest first.
    const recent: number[] = [];
    for (let j = from - WINDOW_STEPS; j < from; j++) recent.push(Math.max(this.out.get(j) ?? 0, FLOOR));
    for (let k = from; k <= this.horizon + 1; k++) {
      const want = this.totalAt(k);
      // The level may be at most 11.5 dB over the quietest let out in the last 200 ms.
      let low = Infinity;
      for (const v of recent) if (v < low) low = v;
      const level = Math.min(want, low * BUS_RATIO);
      recent.shift();
      recent.push(Math.max(level, FLOOR));
      this.out.set(k, level);
      this.asked.set(k, want);
      const g = want > 1e-9 ? level / want : 1;
      // Only where the gain changes, so the browser is not given a point every 5 ms for nothing.
      if (!(Math.abs(g - last) < 0.002) || k === from) {
        gains.push([k * GENTLE_STEP_S, g]);
        last = g;
      }
    }
    this.prune(from - 400);
    return gains;
  }

  /** Forget what ended long ago, so a long game does not slow down. */
  private prune(before: number): void {
    if (!this.keepAll && this.bySecond.size > 30) {
      const second = Math.floor(before * GENTLE_STEP_S);
      for (const s of [...this.bySecond.keys()]) if (s < second) this.bySecond.delete(s);
    }
    if (!this.keepAll && this.out.size > 4000) {
      for (const k of [...this.out.keys()]) if (k < before) {
        this.out.delete(k);
        this.asked.delete(k);
      }
    }
  }

  /** The level let out at a time (what the speakers play), and what was asked for. */
  levelAt(t: number): { out: number; asked: number } {
    const k = Math.round(t / GENTLE_STEP_S);
    return { out: this.out.get(k) ?? 0, asked: this.asked.get(k) ?? 0 };
  }

  /** Every step worked out, in order: [time, level out, level asked]. */
  levels(): [number, number, number][] {
    return [...this.out.keys()].sort((a, b) => a - b).map((k) => [k * GENTLE_STEP_S, this.out.get(k)!, this.asked.get(k) ?? 0]);
  }

  /** A proof keeps every step, to measure them all afterwards. The player forgets what is long past. */
  constructor(private readonly keepAll = false) {}

  /** Forget everything (after the player silences every sound). */
  clear(): void {
    this.bySecond.clear();
    this.out.clear();
    this.asked.clear();
    this.horizon = -Infinity;
  }
}

/** The biggest rise, in dB, within 200 ms, in a list of levels taken every 5 ms ([time, level]). */
export function maxRiseDb(levels: readonly (readonly [number, number])[]): { riseDb: number; at: number } {
  let best = { riseDb: 0, at: levels[0]?.[0] ?? 0 };
  for (let i = 0; i < levels.length; i++) {
    const before = toDb(Math.max(levels[i]![1], FLOOR));
    for (let j = i + 1; j < levels.length && levels[j]![0] - levels[i]![0] <= GENTLE_WINDOW_S + 1e-9; j++) {
      const rise = toDb(Math.max(levels[j]![1], FLOOR)) - before;
      if (rise > best.riseDb) best = { riseDb: rise, at: levels[i]![0] };
    }
  }
  return best;
}

// ---- the proof ------------------------------------------------------------------------------

/**
 * The sounds a list of commands makes when the web player plays them, at `rate` running seconds per real second.
 * `simple` applies what Keep it simple does to the music and ambience.
 */
export function plannedSounds(
  commands: readonly OutputCommand[],
  rate = 1,
  options: { master?: number; simple?: boolean; cueSeconds?: number } = {},
): PlannedSound[] {
  const master = options.master ?? MASTER_GAIN;
  const cueSeconds = options.cueSeconds ?? CUE_SECONDS;
  const out: PlannedSound[] = [];
  for (const c of commands) {
    if (c.channel !== 'sound') continue;
    const start = c.at / Math.max(rate, 0.01);
    const shape = c.shape ?? {};
    const seconds = shape.span !== undefined ? shape.span / Math.max(rate, 0.01) : shape.seconds ?? (c.role === 'reward' ? 0.14 : cueSeconds);
    const quiet = options.simple && (c.role === 'music' || c.role === 'ambience') ? QUIET_SHARE : 1;
    const peak = Math.max(0, Math.min(1, c.gain * quiet)) * master * (c.role === 'music' ? MUSIC_BUS_GAIN : 1);
    const what = `the ${c.role} sound at ${c.hz > 0 ? `${Math.round(c.hz)} Hz` : 'noise'}`;
    const bed = c.role === 'music' || c.role === 'ambience' ? { bed: true } : {};
    if (c.role === 'reward') {
      // A rising chime: the note, then a fifth above it (see the player).
      out.push({ start, end: start + 0.14, peak, what }, { start: start + 0.12, end: start + 0.32, peak, what });
    } else {
      out.push({ start, end: start + seconds, peak, what, ...bed });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Property 27, gentle loudness: with Gentle scares on, the sounds together never rise more than 12 dB within
 * 200 ms. Pass what a level or an event renders under a profile with `gentleScares` on, and the speed rate.
 * Every sound goes through the same bus the web player uses (`GentleBus`), and the level it lets out is then
 * measured again from scratch. It also fails when the bus would hold a sound (not music or ambience) more than
 * 12 dB under what it asked for at its loudest, since it could then no longer tell the player what it told them.
 */
export function gentleLoudness(
  commands: readonly OutputCommand[],
  rate = 1,
  label = 'Level',
  options: { master?: number; simple?: boolean } = {},
): ProofResult {
  const problems: string[] = [];
  const bus = new GentleBus(true);
  const sounds = plannedSounds(commands, rate, options);
  const curves = sounds.map((s) => envelopeOf(s));
  // Adding them all, then working the bus out once, gives the same levels as adding them one by one.
  curves.forEach((c) => void bus.add(c, true));
  bus.settle();
  // How much the bus holds each sound down at the moment it is loudest.
  sounds.forEach((s, i) => {
    if (s.bed) return;
    const at = curves[i]![1]![0];
    const { out, asked } = bus.levelAt(at);
    const cut = asked > 1e-9 ? toDb(asked) - toDb(Math.max(out, 1e-9)) : 0;
    if (cut > GENTLE_MAX_CUT_DB) {
      problems.push(
        `${label}: ${s.what} at ${s.start.toFixed(2)} s is held ${cut.toFixed(1)} dB under its loudness to keep the 12 dB rule. ` +
          `More than ${GENTLE_MAX_CUT_DB} dB could hide what it tells the player, so it is ${(cut - GENTLE_MAX_CUT_DB).toFixed(1)} dB too much.`,
      );
    }
  });
  const worst = maxRiseDb(bus.levels().map(([t, out]) => [t, out] as const));
  if (worst.riseDb > GENTLE_RISE_DB + 1e-6) {
    const near = [...sounds].sort((a, b) => Math.abs(a.start - worst.at - GENTLE_WINDOW_S) - Math.abs(b.start - worst.at - GENTLE_WINDOW_S))[0];
    problems.push(
      `${label}: at ${Math.max(0, worst.at).toFixed(2)} s the sound rises ${worst.riseDb.toFixed(1)} dB within ${GENTLE_WINDOW_S * 1000} ms` +
        `${near ? ` (${near.what})` : ''}. With Gentle scares on it may rise at most ${GENTLE_RISE_DB} dB, so it is ${(worst.riseDb - GENTLE_RISE_DB).toFixed(1)} dB too much.`,
    );
  }
  return proofResult(27, 'Gentle loudness', problems);
}

/** The biggest rise a list of commands makes when played as they are, without the gentle bus, in dB. For the report. */
export function rawRiseDb(commands: readonly OutputCommand[], rate = 1, options: { master?: number; simple?: boolean } = {}): number {
  const curves = plannedSounds(commands, rate, options).map((s) => envelopeOf(s));
  if (curves.length === 0) return 0;
  const from = Math.floor(Math.min(...curves.map((c) => c[0]![0])) / GENTLE_STEP_S);
  const to = Math.ceil(Math.max(...curves.map((c) => c[c.length - 1]![0])) / GENTLE_STEP_S);
  const levels: [number, number][] = [];
  for (let k = from; k <= to; k++) {
    const t = k * GENTLE_STEP_S;
    levels.push([t, curves.reduce((sum, c) => sum + valueAt(c, t), 0)]);
  }
  return maxRiseDb(levels).riseDb;
}
