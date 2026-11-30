// The story player: lines of a story, said one after another, each skippable with one press.
//
// It is pure timing, so it can be proved and tested without a browser. The game says each line (through
// its channels) and tells the player how long the line takes; the player moves on when that time has
// passed, or earlier once the voice has been heard to start and stop. One press skips the line being said.
// "Say that again" is the game's own (it repeats the last line said), and `hold` makes the player wait for it.
//
// A story never runs inside a countdown: games start one only in the quiet (a card, a result, a title).

/** One line of a story: the event to say, and the data for its slots. */
export interface StoryLine {
  type: string;
  data?: Readonly<Record<string, unknown>>;
}

export interface StoryOptions {
  /** Say one line now, through the channels. Returns how long it takes to say, in ms (voice speed included). */
  say(line: StoryLine): number;
  /** Is a line still being said? */
  speaking(): boolean;
  /** Stop what is being said, silently, so the next line starts cleanly. */
  stop(): void;
}

/** A short breath between two lines, in ms. */
export const STORY_GAP_MS = 250;
/** A line is never waited for longer than this many times its estimate, even if the voice seems to go on. */
export const STORY_PATIENCE = 2;

export interface StoryPlayer {
  /** Play these lines in turn, from `now`. `onDone` runs once, after the last line has been said or skipped. */
  start(lines: readonly StoryLine[], now: number, onDone?: () => void): void;
  /** A story is being told. */
  active(): boolean;
  /**
   * One press: skip the line being said and go on to the next, or finish. Returns true when it was used, so the
   * game does not also treat it as a press. Returns false when no story is being told.
   */
  skip(now: number): boolean;
  /** Call each frame. Moves on when the line has been said. */
  tick(now: number): void;
  /** Wait for a line the game said by itself (a repeat) for this long, from `now`, before the next line. */
  hold(now: number, ms: number): void;
  /** Stop the story at once: nothing more is said, and `onDone` does not run. */
  cancel(): void;
  /** The line being said, or null. */
  current(): StoryLine | null;
  /** How many lines are still to come after the current one. */
  remaining(): number;
}

export function createStory(options: StoryOptions): StoryPlayer {
  let lines: readonly StoryLine[] = [];
  let index = -1;
  let startedAt = 0;
  let estimate = 0;
  let heard = false;
  let holdUntil = 0;
  let done: (() => void) | undefined;
  let running = false;

  const begin = (now: number): void => {
    const line = lines[index];
    if (!line) return;
    estimate = Math.max(0, options.say(line));
    startedAt = now;
    heard = false;
    holdUntil = 0;
  };

  const finish = (): void => {
    running = false;
    index = -1;
    lines = [];
    const callback = done;
    done = undefined;
    callback?.();
  };

  const next = (now: number, silence: boolean): void => {
    if (silence) options.stop();
    index += 1;
    if (index >= lines.length) finish();
    else begin(now);
  };

  return {
    start(list, now, onDone) {
      options.stop();
      lines = list;
      done = onDone;
      running = list.length > 0;
      index = -1;
      if (!running) {
        const callback = done;
        done = undefined;
        callback?.();
        return;
      }
      next(now, false);
    },
    active: () => running,
    skip(now) {
      if (!running) return false;
      next(now, true);
      return true;
    },
    tick(now) {
      if (!running || index < 0) return;
      if (holdUntil > 0) {
        // A line repeated by the game itself: wait for it, then go on.
        if (now >= holdUntil && (!options.speaking() || now >= holdUntil + 4000)) next(now, false);
        return;
      }
      if (options.speaking()) heard = true;
      const elapsed = now - startedAt;
      // Said when the estimate has passed, or, once the voice was heard, when it has stopped. Never kept waiting for ever.
      const over = elapsed >= estimate + STORY_GAP_MS || (heard && !options.speaking() && elapsed >= STORY_GAP_MS) || elapsed >= estimate * STORY_PATIENCE + STORY_GAP_MS;
      if (over) next(now, false);
    },
    hold(now, ms) {
      if (!running) return;
      holdUntil = Math.max(holdUntil, now + Math.max(1, ms));
    },
    cancel() {
      if (!running) return;
      running = false;
      index = -1;
      lines = [];
      done = undefined;
      options.stop();
    },
    current: () => (running ? (lines[index] ?? null) : null),
    remaining: () => (running ? Math.max(0, lines.length - index - 1) : 0),
  };
}
