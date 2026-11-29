import type { Level, Timing } from '../level';
import { decisionsTooClose } from '../simple';
import { withVoiceSpeed } from '../scanning';
import { charactersTooAlike } from '../speech';
import type { Character, Speed } from '../types';
import { proofResult } from './timing';
import type { ProofResult } from './types';

// The four promises of "simple and voices" (Requirement 6), each with a plain-English counterexample.
//  24 One thing at a time (levels here; houses in navigation/proof.ts)
//  25 Characters apart
//  26 Timing at every voice speed
//  27 Gentle loudness (gentle/index.ts)

/**
 * Property 24, one thing at a time: with Keep it simple on, no two decisions in a level are within 2.5 s of
 * each other, in real time, at the speed the player chose. A gate and a jump are decisions alike.
 */
export function oneThingAtATime(level: Level, speed: Speed, timing?: Partial<Timing>, label = `Level ${level.seed}`): ProofResult {
  return proofResult(24, 'One thing at a time', decisionsTooClose(level, speed, timing, label));
}

/**
 * Property 25, characters apart: every pair of speaking characters differs in at least two of pitch (by 0.1),
 * pace (by 0.08), position (by 0.3) and signature (another wave, or a pitch a quarter higher or lower),
 * so a player can tell who is speaking. See `differences` in speech/index.ts.
 */
export function charactersApart(characters: Readonly<Record<string, Character>>, label = 'Characters'): ProofResult {
  return proofResult(25, 'Characters apart', charactersTooAlike(characters, label));
}

/** The voice speeds the timing proofs are run at: the slowest, the normal and the fastest a player can ask for. */
export const VOICE_PROOF_SPEEDS: readonly number[] = [0.5, 1, 2];

/**
 * Property 26, timing at every voice speed: every timing and speech-fit property in `check` passes at each
 * of the voice speeds, 0.5x, 1x and 2x. `check` is given the voice speed and returns the properties to judge;
 * every estimate made inside it (a line's length, how long an option stays lit) uses that speed too.
 * A failure names the speed and the property that broke.
 */
export function timingAtEveryVoiceSpeed(
  check: (voiceSpeed: number) => readonly ProofResult[],
  speeds: readonly number[] = VOICE_PROOF_SPEEDS,
): ProofResult {
  const problems: string[] = [];
  for (const voiceSpeed of speeds) {
    for (const result of withVoiceSpeed(voiceSpeed, () => check(voiceSpeed))) {
      if (result.pass) continue;
      for (const why of result.counterexamples ?? [result.counterexample ?? 'failed']) {
        problems.push(`At voice speed ${voiceSpeed}x, property ${result.id} (${result.name}) fails. ${why}`);
      }
    }
  }
  return proofResult(26, 'Timing at every voice speed', problems);
}
