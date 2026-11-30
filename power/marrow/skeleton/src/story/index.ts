// The story player: lines of a story, said one after another, each skippable with one press.
//
// It is pure timing, so it can be proved and tested without a browser. The game says each line (through
// its channels) and tells the player how long the line takes. The player moves on only once the line has been
// said: never while the voice is still speaking it. A natural pause follows each sentence, a longer one the end
// of a scene. One press moves on to the next sentence; a second press within a second, or `skipScene` (Escape),
// skips the rest of the scene. "Say that again" is the game's own (it repeats the last line said), and `hold`
// makes the player wait for it.
//
// Lines may belong to a scene (an illustrated storybook panel, drawn by the game) and name the panel shown
// while they are said. A story never runs inside a countdown: games start one only in the quiet (a card, a
// result, a title).

/** One line of a story: the event to say, and the data for its slots. */
export interface StoryLine {
  type: string;
  data?: Readonly<Record<string, unknown>>;
  /** The scene the line belongs to. Lines in a row with the same scene are one scene: a second press skips the rest. */
  scene?: string;
  /** The picture shown while the line is said (the game draws it). */
  panel?: string;
}

export interface StoryOptions {
  /** Say one line now, through the channels. Returns how long it takes to say, in ms (voice speed included). */
  say(line: StoryLine): number;
  /** Is a line still being said? */
  speaking(): boolean;
  /** Stop what is being said, silently, so the next line starts cleanly. */
  stop(): void;
  /** The pause after a sentence, before the next one in the same scene, in ms. Default STORY_GAP_MS. */
  gapMs?: number;
  /** The pause at the end of a scene, before the next scene or line, in ms. Default STORY_SCENE_GAP_MS. */
  sceneGapMs?: number;
}

/** A natural pause between two sentences, in ms (400 to 700 reads as a breath, not a wait). */
export const STORY_GAP_MS = 550;
/** A longer pause between two scenes, in ms, so the picture changes after the words have settled. */
export const STORY_SCENE_GAP_MS = 1200;
/** A second press within this many ms of the first skips the rest of the scene. */
export const STORY_DOUBLE_PRESS_MS = 1000;
/**
 * A line is never waited for longer than this many times its estimate (plus STORY_STUCK_MS), even if the voice
 * seems to go on: only a voice engine that never reports its end is cut off like this, never a line being heard.
 */
export const STORY_PATIENCE = 2;
export const STORY_STUCK_MS = 2000;

/** What the story is showing now, for the game to draw. */
export interface StoryView {
  line: StoryLine;
  /** Real ms when this line began, and when its scene began (the first line of the scene). */
  lineAt: number;
  sceneAt: number;
  /** Where the line sits in its scene, from 0, and how many lines the scene has. */
  indexInScene: number;
  sceneLines: number;
}

export interface StoryPlayer {
  /** Play these lines in turn, from `now`. `onDone` runs once, after the last line has been said or skipped. */
  start(lines: readonly StoryLine[], now: number, onDone?: () => void): void;
  /** A story is being told. */
  active(): boolean;
  /**
   * One press: skip the line being said and go on to the next, or finish. A second press within
   * STORY_DOUBLE_PRESS_MS skips the rest of the scene. Returns true when it was used, so the game does not also
   * treat it as a press. Returns false when no story is being told.
   */
  skip(now: number): boolean;
  /** Skip the rest of the scene being told (Escape). Returns true when it was used. */
  skipScene(now: number): boolean;
  /** Call each frame. Moves on when the line has been said, and its pause has passed. */
  tick(now: number): void;
  /** Wait for a line the game said by itself (a repeat) for this long, from `now`, before the next line. */
  hold(now: number, ms: number): void;
  /** Stop the story at once: nothing more is said, and `onDone` does not run. */
  cancel(): void;
  /** The line being said, or null. */
  current(): StoryLine | null;
  /** The line, its scene and their times, for drawing; null when no story is being told. */
  view(): StoryView | null;
  /** How many lines are still to come after the current one. */
  remaining(): number;
}

export function createStory(options: StoryOptions): StoryPlayer {
  const gapMs = options.gapMs ?? STORY_GAP_MS;
  const sceneGapMs = options.sceneGapMs ?? STORY_SCENE_GAP_MS;
  let lines: readonly StoryLine[] = [];
  let index = -1;
  let startedAt = 0;
  let sceneAt = 0;
  let estimate = 0;
  let heard = false;
  /** Real ms when the voice was heard to stop, or null while it has not. */
  let endedAt: number | null = null;
  let holdUntil = 0;
  let lastSkip = Number.NEGATIVE_INFINITY;
  /** The scene the last press skipped a sentence inside of, so a second press soon after skips the rest of it. */
  let pressedIn: string | undefined;
  let done: (() => void) | undefined;
  let running = false;

  const sameScene = (a: StoryLine | undefined, b: StoryLine | undefined): boolean => a?.scene !== undefined && a.scene === b?.scene;

  const begin = (now: number): void => {
    const line = lines[index];
    if (!line) return;
    if (!sameScene(lines[index - 1], line)) sceneAt = now;
    estimate = Math.max(0, options.say(line));
    startedAt = now;
    heard = false;
    endedAt = null;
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

  const goTo = (to: number, now: number, silence: boolean): void => {
    if (silence) options.stop();
    index = to;
    if (index >= lines.length) finish();
    else begin(now);
  };

  /** The pause after the current line: a breath inside a scene, longer at its end. */
  const pauseAfter = (): number => (sameScene(lines[index], lines[index + 1]) ? gapMs : sceneGapMs);

  /** The first line after the current scene. */
  const afterScene = (): number => {
    let to = index + 1;
    while (to < lines.length && sameScene(lines[index], lines[to])) to += 1;
    return to;
  };

  return {
    start(list, now, onDone) {
      options.stop();
      lines = list;
      done = onDone;
      running = list.length > 0;
      index = -1;
      lastSkip = Number.NEGATIVE_INFINITY;
      pressedIn = undefined;
      if (!running) {
        const callback = done;
        done = undefined;
        callback?.();
        return;
      }
      goTo(0, now, false);
    },
    active: () => running,
    skip(now) {
      if (!running) return false;
      const scene = lines[index]?.scene;
      // A second press soon after the first, in the same scene: the rest of this scene. Otherwise only the sentence being
      // said. A first press that ended a scene never lets the next press skip the new one.
      const twice = scene !== undefined && pressedIn === scene && now - lastSkip <= STORY_DOUBLE_PRESS_MS;
      lastSkip = now;
      goTo(twice ? afterScene() : index + 1, now, true);
      pressedIn = !twice && running && lines[index]?.scene === scene ? scene : undefined;
      return true;
    },
    skipScene(now) {
      if (!running) return false;
      lastSkip = now;
      pressedIn = undefined;
      goTo(afterScene(), now, true);
      return true;
    },
    tick(now) {
      if (!running || index < 0) return;
      const speaking = options.speaking();
      if (holdUntil > 0) {
        // A line repeated by the game itself: wait for it, then go on after the pause.
        if (now >= holdUntil && (!speaking || now >= holdUntil + STORY_STUCK_MS)) {
          holdUntil = 0;
          heard = true;
          endedAt = now;
        }
        return;
      }
      if (speaking) {
        heard = true;
        endedAt = null;
      } else if (heard && endedAt === null) endedAt = now;
      const elapsed = now - startedAt;
      const pause = pauseAfter();
      // Said when the voice was heard and has stopped, and the pause has passed; with no voice heard (voice off,
      // or a voice that never reports), when the estimate and the pause have passed. Never while it is still speaking,
      // except a voice that seems never to stop, which is not waited for for ever.
      const said = heard ? endedAt !== null && now - endedAt >= pause : !speaking && elapsed >= estimate + pause;
      const stuck = elapsed >= estimate * STORY_PATIENCE + STORY_STUCK_MS;
      if (said || stuck) goTo(index + 1, now, stuck && speaking);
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
    view() {
      const line = running ? lines[index] : undefined;
      if (!line) return null;
      let first = index;
      while (first > 0 && sameScene(lines[first - 1], line)) first -= 1;
      let last = index;
      while (last + 1 < lines.length && sameScene(lines[last + 1], line)) last += 1;
      return { line, lineAt: startedAt, sceneAt, indexInScene: index - first, sceneLines: last - first + 1 };
    },
    remaining: () => (running ? Math.max(0, lines.length - index - 1) : 0),
  };
}
