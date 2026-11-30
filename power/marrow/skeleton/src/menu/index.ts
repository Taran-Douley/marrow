import { VOICE_SPEEDS, mergeProfile } from '../profile';
import { mayMoveOn, scanningAudible, speechMs } from '../scanning';
import type { ProofResult } from '../proof';
import type { Profile, ProfilePatch } from '../types';

// A menu one switch can drive, settings included (Requirements 2 and 17). Entries light up and are
// said in turn, and one press chooses the lit one. A setting changes to its next value with each
// press, and stays lit so the new value is heard at once: press again to change it again, or wait
// and the highlight moves on. Nothing is timed: it cycles until pressed, at the player's scan speed.
//
// The menu is a pure state machine. It holds no values: each setting reads its value from the game
// every time, so a change made with a mouse in the page's own form shows up here too.

export interface MenuChoice {
  label: string;
}

export type MenuEntry =
  /** Something to do: "Play", "Settings", "Back". */
  | { kind: 'action'; id: string; label: string }
  /** A setting: "Speed: Slow". A press moves to the next choice, wrapping round. */
  | { kind: 'setting'; id: string; name: string; choices: readonly MenuChoice[]; current(): number };

export interface MenuLit {
  id: string;
  /** What is said and shown: "Play", or "Speed: Slow". */
  label: string;
  /** 1-based, for "2 of 5". */
  index: number;
  count: number;
  kind: MenuEntry['kind'];
}

export type MenuResult =
  | { kind: 'action'; id: string }
  /** A setting moved on. `choice` is the index of its new value; `lit` is the entry, lit again with it. */
  | { kind: 'changed'; id: string; choice: number; lit: MenuLit };

export interface Menu {
  readonly title: string;
  entries(): readonly MenuEntry[];
  /** Light the first entry (or `at`). Returns it, to be said. */
  start(nowMs: number, at?: string): MenuLit | null;
  /** Move the clock. Returns the newly lit entry when the highlight moves, otherwise null. */
  tick(nowMs: number): MenuLit | null;
  /** Choose the lit entry. A setting moves on and stays lit; the game applies the new choice. */
  press(nowMs: number): MenuResult | null;
  lit(): MenuLit | null;
  /** The scan speed changed: it applies from the next entry. */
  setDwell(ms: number): void;
  /** Keep the lit entry lit for `ms` more, so a line said now (a help line) is heard before the highlight moves on. */
  hold(nowMs: number, ms: number): void;
  /** Light entry `index` (0-based) now, as a pointer or an arrow key does. Returns it, or null when it already is lit. */
  select(nowMs: number, index: number): MenuLit | null;
  /** Move a lit setting `dir` values on (-1 or 1), wrapping round, as the left and right arrows do. Null on an action. */
  adjust(nowMs: number, dir: -1 | 1): MenuResult | null;
  pause(): void;
  resume(nowMs: number): void;
}

export interface MenuOptions {
  title: string;
  entries: readonly MenuEntry[];
  dwellMs: number;
  /** Is a line still being said? The highlight waits for it (see `mayMoveOn`), never for ever. */
  speaking?: () => boolean;
}

/** The words for an entry as it is now. */
export function entryLabel(entry: MenuEntry): string {
  if (entry.kind === 'action') return entry.label;
  const choice = entry.choices[((entry.current() % entry.choices.length) + entry.choices.length) % entry.choices.length];
  return `${entry.name}: ${choice?.label ?? ''}`;
}

export function createMenu(options: MenuOptions): Menu {
  const entries = [...options.entries];
  if (entries.length === 0) throw new Error(`Menu '${options.title}' needs at least one entry.`);
  for (const e of entries) {
    if (e.kind === 'setting' && e.choices.length < 2) throw new Error(`Menu '${options.title}': setting '${e.name}' needs at least two choices.`);
  }
  let dwell = options.dwellMs;
  let index = 0;
  let litAt = 0;
  let started = false;
  let paused = false;

  const litNow = (): MenuLit | null => {
    if (!started) return null;
    const e = entries[index]!;
    return { id: e.id, label: entryLabel(e), index: index + 1, count: entries.length, kind: e.kind };
  };

  const step = (e: Extract<MenuEntry, { kind: 'setting' }>, dir: -1 | 1, nowMs: number): MenuResult => {
    const n = e.choices.length;
    const choice = (((e.current() + dir) % n) + n) % n;
    litAt = nowMs; // the new value gets its full time, so it is heard and can be changed again
    const lit = { ...litNow()!, label: `${e.name}: ${e.choices[choice]!.label}` };
    return { kind: 'changed', id: e.id, choice, lit };
  };

  return {
    title: options.title,
    entries: () => entries,
    start(nowMs, at) {
      started = true;
      paused = false;
      const found = at === undefined ? -1 : entries.findIndex((e) => e.id === at);
      index = found >= 0 ? found : 0;
      litAt = nowMs;
      return litNow();
    },
    tick(nowMs) {
      if (!started || paused || entries.length < 2) return null;
      if (!mayMoveOn({ id: '', label: entryLabel(entries[index]!) }, dwell, nowMs - litAt, options.speaking)) return null;
      index = (index + 1) % entries.length;
      litAt = nowMs;
      return litNow();
    },
    press(nowMs) {
      if (!started) return null;
      const e = entries[index]!;
      if (e.kind === 'action') return { kind: 'action', id: e.id };
      return step(e, 1, nowMs);
    },
    select(nowMs, at) {
      if (!started || at < 0 || at >= entries.length || at === index) return null;
      index = at;
      litAt = nowMs;
      return litNow();
    },
    adjust(nowMs, dir) {
      if (!started) return null;
      const e = entries[index]!;
      return e.kind === 'setting' ? step(e, dir, nowMs) : null;
    },
    lit: litNow,
    setDwell(ms) {
      dwell = ms;
    },
    hold(nowMs, ms) {
      litAt = Math.max(litAt, nowMs + Math.max(0, ms));
    },
    pause() {
      paused = true;
    },
    resume(nowMs) {
      paused = false;
      litAt = nowMs;
    },
  };
}

/** Property 102 for a menu: every entry, at every value, can be said in full while it is lit. */
export function menuAudible(menu: Menu, dwellMs: number): ProofResult {
  const options = menu.entries().flatMap((e) =>
    e.kind === 'action' ? [{ id: e.id, label: e.label }] : e.choices.map((c, i) => ({ id: `${e.id}#${i}`, label: `${e.name}: ${c.label}` })),
  );
  return scanningAudible(options, dwellMs, menu.title);
}

// ---- the player's own settings, ready to put in a menu ---------------------------

/** One profile setting: its choices, and how each changes the profile. */
interface ProfileSetting {
  id: string;
  name: string;
  choices: readonly { label: string; patch: ProfilePatch; is(p: Profile): boolean }[];
}

const DWELLS = [1500, 2200, 3000, 4500, 6500] as const;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** Every setting a player can change with one switch. Scanning itself is left to the page's form, so it can never be switched off by mistake. */
export const PROFILE_SETTINGS: readonly ProfileSetting[] = [
  {
    id: 'speed',
    name: 'Game speed',
    choices: (['slow', 'medium', 'fast'] as const).map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), patch: { speed: s }, is: (p: Profile) => p.speed === s })),
  },
  {
    id: 'dwell',
    name: 'Scan speed',
    choices: DWELLS.map((ms) => ({ label: `${ms / 1000} seconds`, patch: { dwellMs: ms }, is: (p: Profile) => p.dwellMs === ms })),
  },
  {
    id: 'voice',
    name: 'Voice',
    choices: [
      { label: 'On', patch: { voice: true }, is: (p: Profile) => p.voice },
      { label: 'Off, for screen readers', patch: { voice: false }, is: (p: Profile) => !p.voice },
    ],
  },
  {
    id: 'picture',
    name: 'Picture',
    choices: [
      { label: 'On', patch: { picture: true }, is: (p: Profile) => p.picture },
      { label: 'Off, play by sound', patch: { picture: false }, is: (p: Profile) => !p.picture },
    ],
  },
  {
    id: 'music',
    name: 'Music',
    choices: [
      { label: 'Full', patch: { volume: { music: 1 } }, is: (p: Profile) => near(p.volume.music, 1) },
      { label: 'Normal', patch: { volume: { music: 0.85 } }, is: (p: Profile) => near(p.volume.music, 0.85) },
      { label: 'Quiet', patch: { volume: { music: 0.6 } }, is: (p: Profile) => near(p.volume.music, 0.6) },
      { label: 'Off', patch: { volume: { music: 0 } }, is: (p: Profile) => near(p.volume.music, 0) },
    ],
  },
  {
    id: 'cues',
    name: 'Cue volume',
    choices: [
      { label: 'Full', patch: { volume: { cues: 1 } }, is: (p: Profile) => near(p.volume.cues, 1) },
      { label: 'Normal', patch: { volume: { cues: 0.85 } }, is: (p: Profile) => near(p.volume.cues, 0.85) },
      { label: 'Quiet', patch: { volume: { cues: 0.6 } }, is: (p: Profile) => near(p.volume.cues, 0.6) },
      { label: 'Off', patch: { volume: { cues: 0 } }, is: (p: Profile) => near(p.volume.cues, 0) },
    ],
  },
  {
    id: 'speechvol',
    name: 'Speech volume',
    choices: [
      { label: 'Full', patch: { volume: { speech: 1 } }, is: (p: Profile) => near(p.volume.speech, 1) },
      { label: 'Normal', patch: { volume: { speech: 0.85 } }, is: (p: Profile) => near(p.volume.speech, 0.85) },
      { label: 'Quiet', patch: { volume: { speech: 0.6 } }, is: (p: Profile) => near(p.volume.speech, 0.6) },
      { label: 'Off', patch: { volume: { speech: 0 } }, is: (p: Profile) => near(p.volume.speech, 0) },
    ],
  },
  {
    id: 'text',
    name: 'Text size',
    choices: [1, 1.5, 2].map((n) => ({ label: n === 1 ? 'Normal' : n === 1.5 ? 'Large' : 'Largest', patch: { textScale: n }, is: (p: Profile) => near(p.textScale, n) })),
  },
  {
    id: 'contrast',
    name: 'Contrast',
    choices: [
      { label: 'Normal', patch: { theme: 'default' }, is: (p: Profile) => p.theme === 'default' },
      { label: 'High', patch: { theme: 'high-contrast' }, is: (p: Profile) => p.theme === 'high-contrast' },
    ],
  },
  {
    id: 'colours',
    name: 'Colours',
    choices: [
      { label: 'Normal', patch: { palette: 'default' }, is: (p: Profile) => p.palette === 'default' },
      { label: 'Colour-blind safe', patch: { palette: 'colourblind' }, is: (p: Profile) => p.palette === 'colourblind' },
    ],
  },
  {
    id: 'motion',
    name: 'Motion',
    choices: [
      { label: 'Full', patch: { reducedMotion: false }, is: (p: Profile) => !p.reducedMotion },
      { label: 'Reduced', patch: { reducedMotion: true }, is: (p: Profile) => p.reducedMotion },
    ],
  },
  {
    id: 'shake',
    name: 'Screen shake',
    choices: [
      { label: 'Gentle, a small bump on the beat', patch: { screenShake: 'gentle' }, is: (p: Profile) => p.screenShake === 'gentle' },
      { label: 'Full, a bigger bump, most in boss fights', patch: { screenShake: 'full' }, is: (p: Profile) => p.screenShake === 'full' },
      { label: 'Off', patch: { screenShake: 'off' }, is: (p: Profile) => p.screenShake === 'off' },
    ],
  },
  {
    id: 'musicsource',
    name: 'Music source',
    choices: [
      { label: 'Songs, the recorded songs', patch: { musicSource: 'songs' }, is: (p: Profile) => p.musicSource !== 'code' },
      { label: 'Made in code, the game plays its own music', patch: { musicSource: 'code' }, is: (p: Profile) => p.musicSource === 'code' },
    ],
  },
  {
    id: 'rumble',
    name: 'Gamepad rumble',
    choices: [
      { label: 'Off', patch: { rumble: false }, is: (p: Profile) => !p.rumble },
      { label: 'On, a light buzz on each bar', patch: { rumble: true }, is: (p: Profile) => p.rumble },
    ],
  },
  {
    id: 'subtitles',
    name: 'Subtitles',
    choices: [
      { label: 'On, every spoken line is written at the foot of the screen', patch: { subtitles: true }, is: (p: Profile) => p.subtitles },
      { label: 'Off, the lines are only spoken', patch: { subtitles: false }, is: (p: Profile) => !p.subtitles },
    ],
  },
  {
    id: 'announce',
    name: 'Announcements',
    choices: [
      { label: 'Normal', patch: { announce: 'normal' }, is: (p: Profile) => p.announce === 'normal' },
      { label: 'Detailed, every little thing', patch: { announce: 'detailed' }, is: (p: Profile) => p.announce === 'detailed' },
      { label: 'Minimal, only what matters now', patch: { announce: 'minimal' }, is: (p: Profile) => p.announce === 'minimal' },
    ],
  },
  {
    id: 'coach',
    name: 'Coach',
    choices: [0, 1000, 2000, 3000].map((ms) => ({
      label: ms === 0 ? 'Off' : `${ms / 1000} ${ms === 1000 ? 'second' : 'seconds'} early`,
      patch: { coachLeadMs: ms },
      is: (p: Profile) => p.coachLeadMs === ms,
    })),
  },
  {
    id: 'voicespeed',
    name: 'Voice speed',
    // Each choice is said at the speed it sets, so the player hears what they chose.
    choices: VOICE_SPEEDS.map((v) => ({
      // Below normal, the words that must fit a countdown (a gate's numbers, a boss's warning) are read a little
      // quicker than the rest, so they still fit (R6.3). The choice says so.
      label: ({ 0.5: 'Half speed. Countdown words stay quicker', 0.75: 'Three quarters. Countdown words stay quicker', 1: 'Normal', 1.25: 'A quarter faster', 1.5: 'One and a half times', 2: 'Twice as fast' } as Record<number, string>)[v] ?? `${v} times`,
      patch: { voiceSpeed: v },
      is: (p: Profile) => near(p.voiceSpeed, v),
    })),
  },
  {
    id: 'controls',
    name: 'Controls',
    choices: [
      { label: 'Direct: arrows, WASD, the d-pad or a tap', patch: { controls: 'direct' }, is: (p: Profile) => p.controls === 'direct' },
      { label: 'One button, scanning: every choice is lit and said in turn', patch: { controls: 'scan' }, is: (p: Profile) => p.controls === 'scan' },
    ],
  },
  {
    id: 'simple',
    name: 'Keep it simple',
    choices: [
      { label: 'Off', patch: { simple: false }, is: (p: Profile) => !p.simple },
      // Turning it on turns Gentle scares on too (R5.1). Gentle scares is its own setting after that.
      // Subtitles come on with it too: plain words are easier read as well as heard.
      { label: 'On: one thing at a time, plain words', patch: { simple: true, gentleScares: true, subtitles: true }, is: (p: Profile) => p.simple },
    ],
  },
  {
    id: 'gentle',
    name: 'Gentle scares',
    choices: [
      { label: 'Off', patch: { gentleScares: false }, is: (p: Profile) => !p.gentleScares },
      { label: 'On: no sudden loud sounds, no sudden flashes', patch: { gentleScares: true }, is: (p: Profile) => p.gentleScares },
    ],
  },
  {
    id: 'mono',
    name: 'Sound',
    choices: [
      { label: 'Stereo', patch: { mono: false }, is: (p: Profile) => !p.mono },
      { label: 'Mono', patch: { mono: true }, is: (p: Profile) => p.mono },
    ],
  },
];

/**
 * Menu entries for the player's settings. `profile` is read each time, so the menu always says the
 * value now in force. Apply a change with `applySetting`.
 */
export function profileEntries(profile: () => Profile, only?: readonly string[]): MenuEntry[] {
  return PROFILE_SETTINGS.filter((s) => !only || only.includes(s.id)).map((s) => ({
    kind: 'setting',
    id: `profile:${s.id}`,
    name: s.name,
    choices: s.choices.map((c) => ({ label: c.label })),
    current: () => Math.max(0, s.choices.findIndex((c) => c.is(profile()))),
  }));
}

/** The profile after a setting from `profileEntries` changed. Other ids leave it as it was. */
export function applySetting(profile: Profile, id: string, choice: number): Profile {
  const setting = PROFILE_SETTINGS.find((s) => `profile:${s.id}` === id);
  const c = setting?.choices[choice];
  return c ? mergeProfile(profile, c.patch) : profile;
}

// ---- first-run setup (Requirement 17) ------------------------------------------------

/**
 * The five ways to play, offered once, the first time. They say how to play, never why: nobody names
 * a disability. Each one is a change to the profile; "More settings" opens the settings menu.
 */
export const SETUP_CHOICES = [
  { id: 'setup:just-play', label: 'Just play', patch: { controls: 'direct', subtitles: false } as ProfilePatch, says: 'Arrow keys, W A S D, the d-pad or a tap. Everything is on.' },
  {
    id: 'setup:sound',
    label: 'Play by sound',
    patch: { controls: 'scan', voice: true, subtitles: true, volume: { music: 0.6, speech: 1, cues: 1 } } as ProfilePatch,
    says: 'One button. The voice says everything. Headphones help.',
  },
  {
    id: 'setup:sight',
    label: 'Play by sight',
    patch: { controls: 'direct', textScale: 1.5, subtitles: true } as ProfilePatch,
    says: 'Arrow keys, and a marker for every sound. Large subtitles.',
  },
  {
    id: 'setup:one-button',
    label: 'One button (scanning)',
    patch: { controls: 'scan', speed: 'slow', dwellMs: 3000, subtitles: true } as ProfilePatch,
    says: 'One button. Every choice is lit and said in turn.',
  },
  { id: 'setup:time', label: 'More time', patch: { speed: 'slow', dwellMs: 3000 } as ProfilePatch, says: 'Slow speed, and slower scanning.' },
  { id: 'setup:more', label: 'More settings', patch: {} as ProfilePatch, says: '' },
] as const;

/**
 * The setup entries. Given the profile, "Keep it simple" is offered too, as a setting that is pressed
 * on and off and can be combined with any way to play above it (Requirement 1.1). It names no condition.
 * Choosing any way to play afterwards keeps it.
 */
export function setupEntries(profile?: () => Profile): MenuEntry[] {
  const ways: MenuEntry[] = SETUP_CHOICES.map((c) => ({ kind: 'action', id: c.id, label: c.label }));
  if (!profile) return ways;
  const simple = profileEntries(profile, ['simple'])[0]!;
  // Before "More settings", which is last.
  return [...ways.slice(0, -1), simple, ...ways.slice(-1)];
}

/** Apply a setup choice. Returns the new profile and what to say; `more` means open the settings menu. */
export function applySetup(profile: Profile, id: string): { profile: Profile; says: string; more: boolean } | null {
  const c = SETUP_CHOICES.find((x) => x.id === id);
  if (!c) return null;
  const more = c.id === 'setup:more';
  return { profile: mergeProfile(profile, { ...c.patch, setupDone: true }), says: more ? '' : `${c.label}. ${c.says}`, more };
}

// ---- menus inside menus ------------------------------------------------------------

// ---- say that again, and where am I (Requirement 4) ------------------------------------

export const HELP_AGAIN = 'help:again';
export const HELP_WHERE = 'help:where';
export const HELP_AGAIN_LABEL = 'Say that again';
export const HELP_WHERE_LABEL = 'Where am I? What next?';

/** The two lines a player can ask for at any time. Neither changes the game or costs anything. */
export function helpEntries(): MenuEntry[] {
  return [
    { kind: 'action', id: HELP_AGAIN, label: HELP_AGAIN_LABEL },
    { kind: 'action', id: HELP_WHERE, label: HELP_WHERE_LABEL },
  ];
}

export const isHelpId = (id: string): boolean => id === HELP_AGAIN || id === HELP_WHERE;

/** The id of the "Back" entry a sub-menu gets first, so leaving it is always one press away. */
export const BACK_ID = 'menu:back';

export interface MenuStackOptions {
  /** The player's scan speed now. */
  dwellMs(): number;
  /**
   * Offer "Say that again" and "Where am I? What next?" at the end of every menu (Requirement 4.3). A
   * press on one comes back from `press` as an action with the id `HELP_AGAIN` or `HELP_WHERE`; the game
   * speaks the line and calls `hold` so the highlight waits for it.
   */
  help?: boolean | (() => boolean);
  /**
   * Is the highlight to move by itself (one-switch scanning)? Default yes. When it says no, only the player
   * moves it, with arrows, a pointer or a stick, and the menu still opens and still works.
   */
  scanning?(): boolean;
  /** Is a line still being said (a speech end event)? The scan keeps the lit entry lit while it is, up to twice its estimate. */
  speaking?(): boolean;
  /**
   * A setting changed. Called before its new value is said, so the game can apply it first: the new
   * value is then said in the new voice speed, with the new words.
   */
  apply?(result: Extract<MenuResult, { kind: 'changed' }>): void;
  /**
   * Say and show a lit entry. `opening` is the menu's title when the menu has just opened: say it
   * first, in the same line ("Settings. Back"), so nothing cuts it off.
   */
  say(lit: MenuLit, opening?: string): void;
}

export interface MenuStack {
  /** Open a menu on top. A sub-menu (any menu after the first) gets a "Back" entry first. `help: false` leaves the help entries out of this one. */
  open(options: Omit<MenuOptions, 'dwellMs'> & { help?: boolean }, nowMs: number, at?: string, intro?: string): void;
  /** Keep the lit entry of the top menu lit for `ms` more (see `Menu.hold`). */
  hold(nowMs: number, ms: number): void;
  /** Close the top menu and return to the one under it, at the entry that opened it. */
  back(nowMs: number): void;
  /** Close every menu. */
  close(): void;
  tick(nowMs: number): void;
  /** A press. "Back" is handled here; anything else is the game's to act on. */
  press(nowMs: number): MenuResult | null;
  top(): Menu | null;
  /** How many menus are open (1 is the first, 2 a sub-menu). */
  depth(): number;
  /**
   * Direct choosing, for a keyboard, a mouse, a touch or a gamepad stick. Each takes the scan out of the
   * player's way for a while (`MANUAL_IDLE_MS` of quiet), then the scan carries on. The lit entry is said.
   */
  select(nowMs: number, index: number): void;
  /** Light the entry `delta` rows on (1 or -1), wrapping round. */
  move(nowMs: number, delta: number): void;
  /** Change the lit setting a value back or forward. An action does nothing. Same results as `press`. */
  adjust(nowMs: number, dir: -1 | 1): MenuResult | null;
  /** For drawing: the top menu's title, its entries' words now, and which is lit (0-based). */
  view(): MenuView | null;
}

/** One row of an open menu, for drawing: a setting has a name and a value, an action just words. */
export interface MenuRow {
  id: string;
  kind: MenuEntry['kind'];
  label: string;
  name?: string;
  value?: string;
}

export interface MenuView {
  title: string;
  labels: string[];
  lit: number;
  rows: MenuRow[];
  /** 0 for the first menu, 1 for a sub-menu. */
  depth: number;
}

/** After a direct choice (arrow key, pointer), the scan waits this long before it carries on by itself. */
export const MANUAL_IDLE_MS = 12000;

/** End a title with a full stop, so "Settings" and "Back" are said as "Settings. Back". */
const sentence = (text: string | undefined): string | undefined =>
  text === undefined || text.trim() === '' ? undefined : /[.?!:]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

export function createMenuStack(options: MenuStackOptions): MenuStack {
  const stack: { menu: Menu; from?: string | undefined }[] = [];
  let manualUntil = 0;
  /** A direct choice: stop the scan for a while. */
  const manual = (nowMs: number): void => {
    manualUntil = nowMs + MANUAL_IDLE_MS;
    stack.at(-1)?.menu.pause();
  };
  const titleMs = (title: string): number => speechMs(title);

  const show = (menu: Menu, nowMs: number, at?: string, intro?: string): void => {
    // The first entry waits while the title (and any line before it) is said, then gets its full time.
    const opening = sentence(at ? intro : intro ? `${intro} ${menu.title}` : menu.title);
    const lit = menu.start(nowMs + (opening ? titleMs(opening) : 0), at);
    if (lit) options.say(lit, opening);
  };

  return {
    open(o, nowMs, at, intro) {
      const sub = stack.length > 0;
      const helpOn = typeof options.help === 'function' ? options.help() : options.help === true;
      const help = (o.help ?? helpOn) ? helpEntries() : [];
      const entries: MenuEntry[] = sub ? [{ kind: 'action', id: BACK_ID, label: 'Back' }, ...o.entries, ...help] : [...o.entries, ...help];
      const menu = createMenu({ ...o, entries, dwellMs: options.dwellMs(), ...(options.speaking ? { speaking: options.speaking } : {}) });
      stack.push({ menu, from: stack.at(-1)?.menu.lit()?.id });
      show(menu, nowMs, at, intro);
    },
    back(nowMs) {
      if (stack.length < 2) return;
      const { from } = stack.pop()!;
      const under = stack.at(-1)!.menu;
      under.setDwell(options.dwellMs());
      const lit = under.start(nowMs, from);
      if (lit) options.say(lit, sentence(under.title));
    },
    close() {
      stack.length = 0;
      manualUntil = 0;
    },
    tick(nowMs) {
      const top = stack.at(-1)?.menu;
      if (!top) return;
      if (options.scanning && !options.scanning()) return; // scanning is off: only the player moves the highlight
      if (manualUntil > 0) {
        if (nowMs < manualUntil) return;
        manualUntil = 0;
        top.resume(nowMs);
      }
      top.setDwell(options.dwellMs());
      const lit = top.tick(nowMs);
      if (lit) options.say(lit);
    },
    depth: () => stack.length,
    select(nowMs, index) {
      const top = stack.at(-1)?.menu;
      if (!top) return;
      manual(nowMs);
      const lit = top.select(nowMs, index);
      if (lit) options.say(lit);
    },
    move(nowMs, delta) {
      const top = stack.at(-1)?.menu;
      const now = top?.lit();
      if (!top || !now) return;
      manual(nowMs);
      const n = top.entries().length;
      const lit = top.select(nowMs, (((now.index - 1 + delta) % n) + n) % n);
      if (lit) options.say(lit);
    },
    adjust(nowMs, dir) {
      const top = stack.at(-1)?.menu;
      if (!top) return null;
      manual(nowMs);
      const result = top.adjust(nowMs, dir);
      if (result?.kind === 'changed') {
        options.apply?.(result);
        options.say(result.lit);
      }
      return result;
    },
    press(nowMs) {
      const top = stack.at(-1)?.menu;
      if (!top) return null;
      if (manualUntil > 0) manualUntil = nowMs + MANUAL_IDLE_MS; // a choice made by hand keeps the scan away a little longer
      const result = top.press(nowMs);
      if (!result) return null;
      if (result.kind === 'action' && result.id === BACK_ID) {
        this.back(nowMs);
        return null;
      }
      if (result.kind === 'changed') {
        options.apply?.(result);
        options.say(result.lit);
      }
      return result;
    },
    hold: (nowMs, ms) => stack.at(-1)?.menu.hold(nowMs, ms),
    top: () => stack.at(-1)?.menu ?? null,
    view() {
      const top = stack.at(-1)?.menu;
      if (!top) return null;
      const lit = top.lit();
      const rows = top.entries().map((e): MenuRow => {
        if (e.kind === 'action') return { id: e.id, kind: 'action', label: e.label };
        const n = e.choices.length;
        return { id: e.id, kind: 'setting', label: entryLabel(e), name: e.name, value: e.choices[((e.current() % n) + n) % n]?.label ?? '' };
      });
      return { title: top.title, labels: rows.map((r) => r.label), lit: lit ? lit.index - 1 : -1, rows, depth: stack.length - 1 };
    },
  };
}
