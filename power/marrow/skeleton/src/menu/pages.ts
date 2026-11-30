import type { Profile } from '../types';
import { profileEntries, setupEntries, type MenuEntry } from './index';

// The settings of a game, in pages, the way studio games lay them out: Gameplay, Audio, Display and
// Accessibility, with Data last. Every player setting is on exactly one page, so each can be reached
// with one switch, a keyboard, a pointer, a touch or a gamepad. A game adds its own entries to a page
// (`extras`): the stage to play, the house size. Pure data: no DOM, so it can be proved and tested.

export interface SettingsPage {
  id: 'gameplay' | 'audio' | 'display' | 'accessibility' | 'data';
  title: string;
  /** One line under the list when the page itself is lit. */
  help: string;
}

export const SETTINGS_PAGES: readonly SettingsPage[] = [
  { id: 'gameplay', title: 'Gameplay', help: 'How fast it goes, and how much help you get.' },
  { id: 'audio', title: 'Audio', help: 'Music, cues, the voice, and how loud each is.' },
  { id: 'display', title: 'Display', help: 'The picture, the size of the words, colours and motion.' },
  { id: 'accessibility', title: 'Accessibility', help: 'Ways to play, set up in one choice. Controls, and one-button scanning speed.' },
  { id: 'data', title: 'Data', help: 'Your results, and the level you play.' },
];

export const PAGE_PREFIX = 'page:';
export const pageId = (id: string): SettingsPage['id'] | null => {
  const found = SETTINGS_PAGES.find((p) => `${PAGE_PREFIX}${p.id}` === id);
  return found ? found.id : null;
};

/** Which page each profile setting lives on. */
const HOME: Record<string, SettingsPage['id']> = {
  speed: 'gameplay',
  coach: 'gameplay',
  simple: 'gameplay',
  music: 'audio',
  cues: 'audio',
  speechvol: 'audio',
  mono: 'audio',
  voice: 'audio',
  voicespeed: 'audio',
  gentle: 'audio',
  picture: 'display',
  text: 'display',
  subtitles: 'display',
  contrast: 'display',
  colours: 'display',
  motion: 'display',
  shake: 'display',
  rumble: 'display',
  musicsource: 'audio',
  controls: 'accessibility',
  dwell: 'accessibility',
  announce: 'accessibility',
};

/** What each setting does, said in one line at the foot of the menu when it is lit. */
export const SETTING_HELP: Readonly<Record<string, string>> = {
  'profile:speed': 'Slow gives the most time between beats.',
  'profile:coach': 'A spoken hint this long before each move.',
  'profile:simple': 'One thing at a time, plain words, easier numbers.',
  'profile:music': 'How loud the music is.',
  'profile:cues': 'How loud the cue sounds are: the beeps and chimes.',
  'profile:speechvol': 'How loud the spoken lines are.',
  'profile:mono': 'Mono puts every sound in the middle.',
  'profile:voice': 'Turn the built-in voice off if you use a screen reader. Every line is still written.',
  'profile:voicespeed': 'How fast the voice speaks.',
  'profile:gentle': 'No sudden loud sounds and no sudden flashes.',
  'profile:picture': 'Turn the picture off to play by sound alone.',
  'profile:text': 'The size of the words on the screen.',
  'profile:subtitles': 'What the narrator and the characters say, written at the foot of the screen. Off, it is only spoken.',
  'profile:contrast': 'High contrast is black and white with a bright outline.',
  'profile:colours': 'Colours that stay apart for every kind of colour sight. Shapes and words carry the meaning too.',
  'profile:motion': 'Reduced stops drifting and pulsing. Nothing ever flashes.',
  'profile:shake': 'The picture bumps a little on each kick. Off whenever motion is reduced.',
  'profile:musicsource': 'Songs plays the recorded songs. Made in code plays the music the game makes itself. A song that will not load is replaced by it.',
  'profile:rumble': 'A light rumble on a gamepad at the start of each bar. Follows Screen shake.',
  'profile:controls': 'Direct plays like any game: arrows, WASD, the d-pad, a tap. One button lights each choice in turn and says it, for one switch or playing by sound.',
  'profile:dwell': 'How long each menu choice is lit before the next. It only applies to one-button play.',
  'profile:announce': 'How much is said while you play.',
  'setup:just-play': 'Everything on, as it comes.',
  'setup:sound': 'One button. The voice says everything, and music steps back. Headphones help.',
  'setup:sight': 'Arrow keys, a picture of every sound, and large subtitles.',
  'setup:one-button': 'One button: every choice is lit and said in turn.',
  'setup:time': 'Slow speed, and slower scanning.',
};

export interface SettingsPagesOptions {
  profile(): Profile;
  /** The game's own entries, added to a page after the shared ones that come first. */
  extras?: Partial<Record<SettingsPage['id'], readonly MenuEntry[]>>;
  /** Profile setting ids this game has no use for (a game with no coach leaves 'coach' out). */
  without?: readonly string[];
}

/** The entries of Settings itself: one action for each page. */
export function settingsRoot(): MenuEntry[] {
  return SETTINGS_PAGES.map((p) => ({ kind: 'action' as const, id: `${PAGE_PREFIX}${p.id}`, label: p.title }));
}

/** The menu for one settings page. */
export function settingsPage(id: SettingsPage['id'], options: SettingsPagesOptions): { title: string; entries: MenuEntry[] } {
  const page = SETTINGS_PAGES.find((p) => p.id === id)!;
  const ids = Object.keys(HOME).filter((k) => HOME[k] === id && !options.without?.includes(k));
  const shared = profileEntries(options.profile, ids);
  // Keep the order above, not the order of PROFILE_SETTINGS, so a page reads in the order a player expects.
  shared.sort((a, b) => ids.indexOf(a.id.slice('profile:'.length)) - ids.indexOf(b.id.slice('profile:'.length)));
  const extras = [...(options.extras?.[id] ?? [])];
  if (id === 'accessibility') {
    // The first-run choices, again: five ways to play. "More settings" is this page, so it is left out.
    const presets = setupEntries(options.profile).filter((e) => e.id !== 'setup:more');
    return { title: page.title, entries: [...presets, ...shared, ...extras] };
  }
  if (id === 'gameplay') return { title: page.title, entries: [...shared.slice(0, 1), ...extras, ...shared.slice(1)] };
  return { title: page.title, entries: [...shared, ...extras] };
}

/** Every profile setting id that a page offers, for a test that nothing is left out. */
export function pagedSettingIds(): string[] {
  return Object.keys(HOME);
}
