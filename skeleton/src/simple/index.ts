import { idealPress, resolveTiming, type Level, type Timing } from '../level';
import type { Speed } from '../types';

// Keep it simple (Requirement 1): one thing to decide at a time. What it asks of a level and of the
// sound is written down here, once, so the games, the generator and the proofs agree.

/** No two decisions closer than this, in real ms, at the speed the player chose (R1.2). */
export const SIMPLE_GAP_MS = 2500;

/** Music and ambience are played at this share of their usual loudness (R1.8). */
export const SIMPLE_QUIET_SHARE = 0.6;
/** While a line is spoken, the music drops to this share (the usual duck is 0.5), and other soft sounds to `SIMPLE_SPEECH_SHARE` (R1.8). */
export const SIMPLE_MUSIC_DUCK = 0.25;
export const SIMPLE_SPEECH_SHARE = 0.5;

/** The longest a stop in Séance Escape waits before its first choice, at least, after the choice before it (R1.2). */
export const SIMPLE_STOP_GAP_MS = SIMPLE_GAP_MS;

/** Running seconds that make `SIMPLE_GAP_MS` of real time at a speed's rate. */
export const simplePressGap = (rate: number): number => (SIMPLE_GAP_MS / 1000) * rate;

/** The options a generator takes for a Keep it simple player at a speed, for a timing. */
export function simpleLevelOptions(timing: Timing, speed: Speed, ease: number): { minPressGap: number; ease: number } {
  return { minPressGap: simplePressGap(timing.rates[speed]), ease };
}

/** When each decision is made, in real ms from the start of the level, at a speed. A gate and a jump are decisions alike. */
export function decisionTimesMs(level: Level, speed: Speed, timingInput?: Partial<Timing>): number[] {
  const tm = resolveTiming(timingInput);
  const rate = tm.rates[speed];
  return level.obstacles.map((o) => (idealPress(o, tm) / rate) * 1000);
}

/**
 * Plain-words problems for every pair of decisions closer than `SIMPLE_GAP_MS` at a speed. Empty means
 * the level asks one thing at a time (R1.2, R1.3). A gate is a decision like any other, so a gate never
 * sits inside a jump's margin.
 */
export function decisionsTooClose(level: Level, speed: Speed, timingInput?: Partial<Timing>, label = `Level ${level.seed}`): string[] {
  const times = decisionTimesMs(level, speed, timingInput);
  const problems: string[] = [];
  for (let i = 1; i < times.length; i++) {
    const gap = times[i]! - times[i - 1]!;
    if (gap < SIMPLE_GAP_MS - 1e-6) {
      const a = level.obstacles[i - 1]!;
      const b = level.obstacles[i]!;
      const what = (o: typeof a): string => ((o.move ?? 'jump') === 'switch' ? 'gate' : 'jump');
      problems.push(
        `${label} at ${speed}: the ${what(a)} at obstacle ${i} and the ${what(b)} at obstacle ${i + 1} are ${Math.round(gap)} ms apart. ` +
          `With Keep it simple they must be at least ${SIMPLE_GAP_MS} ms apart, so it is ${Math.round(SIMPLE_GAP_MS - gap)} ms too close.`,
      );
    }
  }
  return problems;
}
