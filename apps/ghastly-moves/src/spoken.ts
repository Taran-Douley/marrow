import { PROFILE_SETTINGS, SETTINGS_PAGES, SETUP_CHOICES, splitTemplate } from '@marrow/skeleton';
import { BOSS_PROMPT, LESSON_LINES, NUMBER_WORD_PIECES, PROMPTS, RESULTS, SAYS, WHERE, WHERE_AM_I } from './guide';
import { TABLES, timesTable } from './lessons';
import { STAGES, bossPrompt } from './stages';

/**
 * What the guide says around the menus, and what is recorded for it.
 *
 * The aside is the in-character line after a menu entry's plain label ("Music: Full. The keepers will hear us coming.").
 * It plays the first time the entry is lit in a session, and again when the entry's value changes. After that only
 * the plain label is said, so a menu stays quick. Keep it simple says the plain label only.
 */

// ---- the asides --------------------------------------------------------------------------------

/** Asides for entries that are actions, by entry id. */
const ACTION_ASIDES: Record<string, string> = {
  play: 'The road is waiting, Wick.',
  map: 'Let us see how far we have come.',
  practice: 'A little practice never hurt a ghost.',
  settings: 'Let me tune the lantern for you.',
  credits: 'The people who built this road.',
  resume: 'Back to the road.',
  quit: 'We can walk again later, Wick.',
  'practice-go': 'Stones and no keepers. Just you and me.',
  download: 'I will write your steps down for you.',
  'page:gameplay': 'How the road moves, and how much help I give.',
  'page:audio': 'What you hear, and how loudly I whisper it.',
  'page:display': 'What you see on the road.',
  'page:accessibility': 'The ways I can walk beside you.',
  'page:data': 'Your steps, kept safe.',
  'setup:just-play': 'Walk with me, Wick. I will light the way.',
  'setup:sound': 'Close your eyes. I will tell you everything.',
  'setup:sight': 'I will point out every sound you hear.',
  'setup:one-button': 'One press is all we need, Wick.',
  'setup:time': 'The stones will wait for us.',
  'setup:more': 'Every little knob, if you like.',
  'help:again': 'I will say it once more.',
  'help:where': 'Let me tell you where we stand.',
};

/** Asides for settings, by setting id, then by the choice's label. '*' is for any choice without its own. */
const SETTING_ASIDES: Record<string, Record<string, string>> = {
  'profile:speed': { Slow: 'Plenty of time between the hums.', Medium: 'A steady walk.', Fast: 'Quick feet, Wick. Stay with me.' },
  'profile:dwell': { '*': 'How long I wait on each choice.' },
  'profile:voice': { On: 'You will hear me.', '*': 'I will stay quiet. Your screen reader can read for us.' },
  'profile:picture': { On: 'You will see the road.', '*': 'Then we walk by ear, Wick.' },
  'profile:music': { Full: 'The keepers will hear us coming.', Normal: 'A steady tune for the road.', Quiet: 'Softly now.', Off: 'Just my voice, then.' },
  'profile:cues': { Full: 'Every hum, loud and clear.', Normal: 'The hums, at an easy volume.', Quiet: 'The hums, soft as moss.', Off: 'No hums. Listen to me instead.' },
  'profile:speechvol': { Full: 'I will speak up.', Normal: 'An easy voice.', Quiet: 'I will whisper.', Off: 'I will say nothing. The words are still written.' },
  'profile:text': { Normal: 'Words as they are.', Large: 'Bigger words for the road.', Largest: 'The biggest words I have.' },
  'profile:contrast': { Normal: 'The road in its own colours.', High: 'Black and white, with a bright edge.' },
  'profile:colours': { Normal: 'The road in its own colours.', '*': 'Colours that never blur together.' },
  'profile:motion': { Full: 'The road drifts and pulses.', '*': 'The road holds still. Nothing flashes, ever.' },
  'profile:shake': { '*': 'How the road bumps on the beat.', Off: 'The road keeps still.' },
  'profile:musicsource': { Songs: 'The real songs, then.', '*': 'My own little tunes, made on the spot.' },
  'profile:rumble': { Off: 'Your pad stays quiet.', '*': 'A light rumble in your hands.' },
  'profile:announce': { Normal: 'The things that matter.', '*': 'How much I say while we walk.', Minimal: 'Only what matters right now.', Detailed: 'Every little thing.' },
  'profile:coach': { Off: 'You will not hear me before a stone.', '*': 'I will warn you before each stone.' },
  'profile:voicespeed': { Normal: 'My usual pace.', '*': 'How fast I talk.' },
  'profile:controls': { '*': 'How you tell me what to do.' },
  'profile:simple': { Off: 'The road as it is.', '*': 'One thing at a time, in plain words.' },
  'profile:gentle': { Off: 'The road as it is.', '*': 'No sudden loud sounds, and no sudden flashes.' },
  'profile:mono': { Stereo: 'Sounds come from where they are.', Mono: 'Every sound in the middle.' },
  assist: { Off: 'You press on the fourth hum.', '*': 'Press any time in the hums, and I will leap on the beat for you.' },
  stage: { '*': 'Which keeper we go and meet.' },
  table: { '*': 'Which table we practise.' },
  item: { '*': 'What the keepers kept from us.' },
  level: { '*': 'Which road to walk.' },
  voicepick: { '*': 'Which voice says the numbers.' },
};

/** The aside for a lit entry, or undefined when it has none. `choice` is the value of a setting, as its label says. */
export function asideOf(id: string, choice?: string): string | undefined {
  if (choice === undefined) return ACTION_ASIDES[id];
  const own = SETTING_ASIDES[id];
  if (!own) return undefined;
  const key = Object.keys(own).find((k) => k !== '*' && choice.startsWith(k));
  return key ? own[key] : own['*'];
}

/**
 * What to say for a lit menu entry: its plain label, and the aside the first time it is lit in a session or when its
 * value has changed. Keep it simple says the plain label only. Make one for each page.
 */
export function createMenuVoice(): (lit: { id: string; label: string; kind: 'action' | 'setting' }, simple: boolean) => string {
  const heard = new Set<string>();
  return (lit, simple) => {
    if (simple) return lit.label;
    const choice = lit.kind === 'setting' ? lit.label.slice(lit.label.indexOf(': ') + 2) : undefined;
    const key = choice === undefined ? lit.id : `${lit.id}=${choice}`;
    if (heard.has(key)) return lit.label;
    heard.add(key);
    const aside = asideOf(lit.id, choice);
    return aside ? `${lit.label} ${aside}` : lit.label;
  };
}

// ---- what is recorded --------------------------------------------------------------------------

/** Every number a line can say: stones go up to 500, and the tries, hits and percents are far smaller. */
const NUMBERS = Array.from({ length: 501 }, (_, i) => i);

const taunts = STAGES.map((s) => s.boss.taunt);
const promptsOf = (): string[] => [
  ...STAGES.map((s) => s.lesson.prompt),
  ...STAGES.map((s) => bossPrompt(s)),
  ...TABLES.map((n) => timesTable(n).prompt),
];

/** What each {slot} of a spoken line can be, for stitching. A slot given as [] is built from the pieces below. */
export const GHASTLY_CLIP_VALUES: Record<string, readonly (string | number)[]> = {
  value: NUMBERS,
  attempt: NUMBERS,
  percent: NUMBERS,
  best: NUMBERS,
  right: NUMBERS,
  total: NUMBERS,
  need: NUMBERS,
  hits: NUMBERS,
  left: NUMBERS,
  streak: NUMBERS,
  here: NUMBERS,
  there: NUMBERS,
  rank: ['S', 'A', 'B', 'C'],
  place: STAGES.map((s) => s.name),
  boss: STAGES.map((s) => s.boss.name),
  item: STAGES.map((s) => s.boss.item.name),
  blurb: STAGES.map((s) => s.boss.item.blurb),
  prompt: promptsOf(),
  move: ['jump', 'flip', 'switch', 'decide', 'choose'],
  what: [...NUMBERS.map(String), 'Stone', 'Spike', 'Gate'],
  // Built from pieces: the words for a score, the menu's lines, where we are. Every piece is listed below.
  scoreWords: [],
  where: [],
  label: [],
  // The bosses' own words are recorded whole, in their own voices (scripts/voice-clips.mjs).
  taunt: taunts,
  rule: [],
  name: [],
  summary: [],
};

const templates = (...all: string[]): { text: string }[] =>
  all.flatMap((t) => splitTemplate(t).flatMap((p) => (p.kind === 'text' ? [{ text: p.text.charAt(0).toUpperCase() + p.text.slice(1) }] : [])));

/** The fixed phrases and values that lines are built from, beyond the events' own templates. */
function pieces(): { text: string; kind?: 'phrase' | 'value'; from: string }[] {
  const out: { text: string; kind?: 'phrase' | 'value'; from: string }[] = [];
  const add = (from: string, texts: readonly string[], kind: 'phrase' | 'value' = 'phrase'): void => void texts.forEach((text) => out.push({ text, kind, from }));
  add('numbers', NUMBERS.map(String), 'value');
  add('a score, in words', NUMBER_WORD_PIECES);
  add('after a mistake', templates(...Object.values(LESSON_LINES)).map((t) => t.text));
  add('where we are', templates(...Object.values(WHERE), ...Object.values(WHERE_AM_I)).map((t) => t.text));
  add('short lines of the page', templates(...Object.values(SAYS)).map((t) => t.text));
  add('the places, bosses and items', [
    ...STAGES.flatMap((s) => [s.name, s.rule, s.boss.name, s.boss.item.name]),
    ...STAGES.flatMap((s) => s.song.song.sections.map((p) => p.name.toLowerCase())),
    'Free practice',
    'times',
  ]);
  // A rule's own words: "a multiple of 4 or 6".
  add('a rule that names more than one table', ['or']);
  add('the items menu', ['won from', 'not won yet', 'Beat', 'to win it', 'Items', 'Stage', 'Practice table', 'Level number', 'Timing help']);
  add('the settings', PROFILE_SETTINGS.flatMap((s) => [s.name, ...s.choices.map((c) => c.label)]));
  add('the settings pages', SETTINGS_PAGES.map((p) => p.title));
  add('the setup', [
    'Welcome. How would you like to play?',
    ...SETUP_CHOICES.flatMap((c) => [c.label, ...(c.says ? [c.says] : [])]),
  ]);
  add('the menus', [
    'Play', 'Story map', 'Free practice', 'Settings', 'Credits', 'Paused', 'Resume', 'Quit to the title', 'Play this stage', 'Begin practice',
    'Download results (CSV)', 'Back', 'Say that again', 'Where am I? What next?', 'Pause', 'Carry on', 'Ghastly Moves',
    'Off', 'On, press any time in the countdown', 'Best natural voice, automatic', 'Another, set in the address or the number box',
    'Voice for the numbers',
  ]);
  add('the guide\u2019s asides', [...Object.values(ACTION_ASIDES), ...Object.values(SETTING_ASIDES).flatMap((m) => Object.values(m))]);
  add('the results', templates(RESULTS.menu, RESULTS.storyMenu, RESULTS.summary, RESULTS.intro).map((t) => t.text));
  add('how a boss is read', templates(BOSS_PROMPT.heard).map((t) => t.text));
  add('the rules', templates(...Object.values(PROMPTS)).map((t) => t.text));
  return out;
}

/** Pieces for `createKit({ clipPieces })`. */
export const GHASTLY_CLIP_PIECES = pieces();
