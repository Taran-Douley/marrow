// Every spoken line and caption lives here, in one place, so the proof can
// check coverage (property 11) and a game can reword or translate them.
// Plain, short sentences, in the words players use (Requirement 4.5).

export const PHRASES = {
  approaching: '{name} ahead.',
  pressNow: 'Press now',
  fallEarly: 'Pressed a little early.',
  fallLate: 'Pressed a little late.',
  fallNone: 'No press.',
  cleared: 'Cleared.',
  hurt: 'Hurt.',
  levelComplete: 'Level complete.',
  /** A lesson's number, spoken and shown each time one approaches. */
  number: '{value}',
  /** Pressed on something that should have been let pass. */
  fallWrong: 'Not that one.',
  /** After a fall at an obstacle already fallen at: the short reason, then the try number (only with `run.explainOnce`). */
  fallAttempt: 'Attempt {attempt}.',
  /** The fourth beat in a lesson: it must not give away whether to press. */
  yourMove: 'Your move',
  perfect: 'Perfect',
  good: 'Good',
  ok: 'Ok',
  streak: '{streak} in a row',
  /** A portal: from here on, a press does something else. */
  portalJump: 'Jump mode. Press to jump.',
  portalFlip: 'Flip mode. Press to flip.',
  portalSwitch: 'Gates. Yours first. Press to switch.',
  /**
   * A number gate: the number in your lane first, then the one a press switches you to. Kept short so
   * it is said in full before the fourth beat even at Fast (property 104). The caption says "Stay" and "Switch".
   */
  gate: '{here} or {there}?',
  /** The same two numbers, read when the voice is slower than normal: shorter, so they still fit before the fourth beat. */
  gateShort: '{here}, {there}',
  /**
   * A number gate asked before its countdown (the `ask` event): the move first, then staying. It is heard in full before the
   * first beep, so it can be a whole sentence.
   */
  gateAsk: 'Switch {there}, or stay {here}.',
  /** The coach's heads-up before a countdown. {move} is jump, flip, switch, decide or choose. */
  coach: '{what} coming. Get ready to {move}.',
  /** The caption for a gate, which has room to say which is which. */
  gateCaption: 'Stay {here} · Switch {there}',
} as const;

export type PhraseKey = keyof typeof PHRASES;
export const PHRASE_KEYS = Object.keys(PHRASES) as PhraseKey[];

/** A full set of lines. Build one with createStrings. */
export type Strings = Readonly<Record<PhraseKey, string>>;

/**
 * Your own wording, or a translation. Anything you leave out keeps the default.
 * A line may not be empty, because a silent gap is an accessibility bug.
 */
export function createStrings(overrides: Partial<Record<PhraseKey, string>> = {}): Strings {
  const merged: Record<PhraseKey, string> = { ...PHRASES };
  for (const key of Object.keys(overrides)) {
    if (!(key in PHRASES)) {
      throw new Error(`Unknown line '${key}'. Lines you can change: ${PHRASE_KEYS.join(', ')}.`);
    }
    const text = overrides[key as PhraseKey];
    if (text === undefined) continue;
    if (text.trim() === '') throw new Error(`The line '${key}' cannot be empty.`);
    merged[key as PhraseKey] = text;
  }
  return merged;
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Fill {name}-style slots, then start the sentence with a capital letter. */
export function fillSlots(template: string, vars: Record<string, string> = {}): string {
  return capitalise(template.replace(/\{(\w+)\}/g, (_match, slot: string) => vars[slot] ?? '').trim());
}

export function phrase(key: PhraseKey, vars: Record<string, string> = {}, strings: Strings = PHRASES): string {
  return fillSlots(strings[key], vars);
}

/**
 * The plain-words column (Requirement 1.7): the same lines as short sentences with no idioms, used
 * while the player has Keep it simple on. A line left out here keeps its usual words. A game's own
 * `strings` win over this column for the lines it changed, and its `simpleStrings` win over both.
 */
export const SIMPLE_PHRASES: Partial<Record<PhraseKey, string>> = {
  fallEarly: 'Too early.',
  fallLate: 'Too late.',
  fallNone: 'You did not press.',
  fallWrong: 'Not that one.',
  fallAttempt: 'Try number {attempt}.',
  levelComplete: 'Level done.',
  streak: '{streak} right in a row',
  portalJump: 'Now press to jump.',
  portalFlip: 'Now press to flip.',
  portalSwitch: 'Now there are two lanes. Your number is first. Press to change lane.',
  coach: '{what} is coming. Get ready to {move}.',
};

/** The full set of lines for a player with Keep it simple on. */
export function createSimpleStrings(own: Partial<Record<PhraseKey, string>> = {}, simple: Partial<Record<PhraseKey, string>> = {}): Strings {
  const merged: Record<PhraseKey, string> = { ...PHRASES };
  for (const [key, text] of Object.entries({ ...SIMPLE_PHRASES, ...own, ...simple })) {
    if (!(key in PHRASES)) throw new Error(`Unknown line '${key}'. Lines you can change: ${PHRASE_KEYS.join(', ')}.`);
    if (text === undefined) continue;
    if (text.trim() === '') throw new Error(`The line '${key}' cannot be empty.`);
    merged[key as PhraseKey] = text;
  }
  return merged;
}
