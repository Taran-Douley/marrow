import { proofResult, type ProofResult } from '../proof';

// Switch scanning: options light up and are spoken in turn, and one press chooses
// the lit one. It cycles until pressed, with no time limit, and never expires,
// skips or chooses for the player, so one switch is enough (Requirement 2).
// Pure state machine: the game decides what to say, show and sound for each
// option as it is lit.

export interface ScanOption {
  id: string;
  label: string;
  /** Where the option sounds from, in degrees (0 ahead, 90 right, 180 behind), for placed sound. */
  angle?: number;
  /** A sound made before the words (a character's signature and its pause), in ms. The option stays lit for it too. */
  leadMs?: number;
}

export interface ScannerOptions {
  options: readonly ScanOption[];
  /** How long each option stays lit, in ms. It is lengthened for long labels so every one can be heard in full. */
  dwellMs: number;
  /**
   * Is a line still being said (a speech end event, a clip not yet ended)? While it is, the highlight stays where it
   * is, however long the estimate said it would take, but never longer than `waitCapMs` (it never waits for ever).
   */
  speaking?: () => boolean;
}

export interface Scanner {
  readonly options: readonly ScanOption[];
  /** Light the first option. Returns it. Call once, when the menu appears. */
  start(nowMs: number): ScanOption | null;
  /** Move the clock. Returns the newly lit option when the highlight moves, otherwise null. */
  tick(nowMs: number): ScanOption | null;
  /** The press chooses the lit option, or nothing if the menu is empty. */
  press(): ScanOption | null;
  /** The lit option. */
  lit(): ScanOption | null;
  /** Hold the highlight still, for example while a keyboard user has a control focused (Requirement 2.4). */
  pause(): void;
  resume(nowMs: number): void;
}

// The voice speed (Requirement 3). Every estimate of how long a line takes is for the player's voice
// speed. The page tells the skeleton once when the profile changes (the web adapter does it); a proof
// names the speed it wants (`withVoiceSpeed`, or the `speed` argument) and never leans on this default.
let currentVoiceSpeed = 1;
const validSpeed = (v: number): number => (Number.isFinite(v) && v >= 0.5 && v <= 2 ? v : 1);

/** Tell every estimate which voice speed the player has chosen (0.5 to 2; anything else is 1). */
export function setVoiceSpeed(speed: number): void {
  currentVoiceSpeed = validSpeed(speed);
}

/** The voice speed estimates use now. */
export const voiceSpeedNow = (): number => currentVoiceSpeed;

/** Run `fn` with the estimates at another voice speed, then put the player's back. For proofs. */
export function withVoiceSpeed<T>(speed: number, fn: () => T): T {
  const before = currentVoiceSpeed;
  currentVoiceSpeed = validSpeed(speed);
  try {
    return fn();
  } finally {
    currentVoiceSpeed = before;
  }
}

/**
 * A fair guess at how long a line takes to say, in ms, at a voice speed (default: the player's).
 * A recorded clip counts for its real length. Both scale with the speed; a signature sound does not
 * (see `spokenMs`).
 */
export const speechMs = (label: string, speed: number = currentVoiceSpeed): number =>
  Math.max(400 + 65 * label.length, clipMs.get(label) ?? stitchedMs?.(label) ?? 0) / validSpeed(speed);

/**
 * The real length, in ms, of each recorded line, by its exact text. A game that plays recordings fills this
 * when it loads them, so every hold and proof waits for the clip and never for a shorter guess.
 */
const clipMs = new Map<string, number>();
/** The length of a line played as stitched pieces (the sum of its pieces), or undefined when it is not one. */
let stitchedMs: ((label: string) => number | undefined) | undefined;
export function setClipDurations(durations: Readonly<Record<string, number>>, stitched?: (label: string) => number | undefined): void {
  stitchedMs = stitched;
  clipMs.clear();
  for (const [text, ms] of Object.entries(durations)) if (Number.isFinite(ms) && ms > 0) clipMs.set(text, ms);
}

/** The beat of quiet after an option's words, in ms, before the highlight moves on. */
export const OPTION_GAP_MS = 600;

/** How long an option takes to say, in ms: its sound before the words, and the words, at a voice speed. */
export const spokenLabelMs = (option: ScanOption, speed: number = currentVoiceSpeed): number => (option.leadMs ?? 0) + speechMs(option.label, speed);

/** How long an option stays lit: the player's dwell, or long enough to hear it in full (its sound, its words) and a beat more. */
export const dwellFor = (option: ScanOption, dwellMs: number, speed: number = currentVoiceSpeed): number =>
  Math.max(dwellMs, spokenLabelMs(option, speed) + OPTION_GAP_MS);

/** The most a lit option waits for real speech to end: twice its estimate, and never less than its normal time. */
export const waitCapMs = (option: ScanOption, dwellMs: number, speed: number = currentVoiceSpeed): number =>
  Math.max(dwellFor(option, dwellMs, speed), 2 * spokenLabelMs(option, speed) + OPTION_GAP_MS);

/**
 * May the highlight move on? Not before the option has been lit for its time, and not while its words are still
 * being said (when the page can tell), up to the cap.
 */
export function mayMoveOn(option: ScanOption, dwellMs: number, litForMs: number, speaking?: () => boolean, speed: number = currentVoiceSpeed): boolean {
  if (litForMs < dwellFor(option, dwellMs, speed)) return false;
  return !(speaking?.() === true && litForMs < waitCapMs(option, dwellMs, speed));
}

export function createScanner(config: ScannerOptions): Scanner {
  const options = [...config.options];
  let index = 0;
  let litAt = 0;
  let paused = false;
  let started = false;

  return {
    options,
    start(nowMs) {
      started = true;
      index = 0;
      litAt = nowMs;
      paused = false;
      return options[0] ?? null;
    },
    tick(nowMs) {
      if (!started || paused || options.length < 2) return null;
      if (!mayMoveOn(options[index]!, config.dwellMs, nowMs - litAt, config.speaking)) return null;
      index = (index + 1) % options.length; // wraps: it cycles until pressed
      litAt = nowMs;
      return options[index]!;
    },
    press: () => (started ? (options[index] ?? null) : null),
    lit: () => (started ? (options[index] ?? null) : null),
    pause() {
      paused = true;
    },
    resume(nowMs) {
      paused = false;
      litAt = nowMs; // the lit option gets its full time again, so nothing is cut short
    },
  };
}

/**
 * Property 102, every option can be heard: each option stays lit for at least the
 * time it takes to say it, plus a beat, so a listener is never moved on mid-word.
 * `createScanner` guarantees this by lengthening a dwell, so this property checks
 * the result for a menu and a dwell, and is how a developer's own timing is judged.
 */
export function scanningAudible(options: readonly ScanOption[], dwellMs: number, label = 'Menu'): ProofResult {
  const problems: string[] = [];
  for (const option of options) {
    const lit = dwellFor(option, dwellMs);
    const needed = spokenLabelMs(option) + OPTION_GAP_MS;
    if (lit < needed) {
      problems.push(
        `${label}: the option '${option.label}' is lit for ${Math.round(lit)} ms but takes about ${Math.round(needed)} ms to say.`,
      );
    }
  }
  if (new Set(options.map((o) => o.id)).size !== options.length) {
    problems.push(`${label}: two options have the same id, so a press could choose the wrong one.`);
  }
  return proofResult(102, 'Every option can be heard', problems);
}
