import { NUMBER_WORD_PIECES, PROFILE_SETTINGS, SETTINGS_PAGES, SETUP_CHOICES, splitTemplate } from '@marrow/skeleton';
import { GHOST_HEARD, MABEL, MABEL_SIMPLE, NOISE_WORDS, ROOM_EVENT_STYLES, ROOM_STYLES, SEARCH_LINES, WHISPERS } from './content';
import { GUIDE } from './guide';
import { NO_PERK_LABEL, PERK_PLAY, PERK_TABLE, perkChoiceIntro, perkChosen, perkOffer, perkOptionLabel, perkStartLine } from './perks';

/**
 * Mabel talks to the heir of Hollowmere Manor, so every menu entry has her aside after its plain label:
 * "Music: Full. Mind the phantom, dear, it can hear that." The aside plays the first time the entry is lit in a
 * session, and again when its value changes. After that, only the plain label. Keep it simple says the plain label only.
 */

const ACTION_ASIDES: Record<string, string> = {
  enter: 'Come along, dear. The house is waiting.',
  guide: 'Let me teach your ears, dear.',
  settings: 'Let me tidy the house for you.',
  credits: 'The people who made this house.',
  resume: 'Back to it, dear.',
  quit: 'We can haunt another night.',
  download: 'I will keep a note of your steps.',
  'page:gameplay': 'How the house plays, and how much I help.',
  'page:audio': 'What you hear, and how softly I speak.',
  'page:display': 'What you see in the house.',
  'page:accessibility': 'The ways I can walk beside you.',
  'page:data': 'Your steps, kept safe.',
  'setup:just-play': 'Walk with me, dear. The ways out will glow.',
  'setup:sound': 'Close your eyes, dear. I will tell you everything.',
  'setup:sight': 'I will point out every sound you hear.',
  'setup:one-button': 'One press is all we need, dear.',
  'setup:time': 'The house will wait for us.',
  'setup:more': 'Every little knob, if you like.',
  'help:again': 'I will say it once more, dear.',
  'help:where': 'Let me tell you where we stand.',
};

const SETTING_ASIDES: Record<string, Record<string, string>> = {
  'profile:speed': { '*': 'How fast the house moves around you.' },
  'profile:dwell': { '*': 'How long I wait on each choice, dear.' },
  'profile:voice': { On: 'You will hear me, dear.', '*': 'I will keep quiet. Your screen reader can read for us.' },
  'profile:picture': { On: 'You will see the house.', '*': 'Then we go by ear, dear.' },
  'profile:music': { Full: 'Mind the phantom, dear. It can hear that.', Normal: 'A music box for the house.', Quiet: 'Softly now.', Off: 'Just the house, then, and me.' },
  'profile:cues': { '*': 'The sounds that tell you things, dear.' },
  'profile:speechvol': { Full: 'I will speak up.', Normal: 'An easy voice.', Quiet: 'I will whisper.', Off: 'I will say nothing, dear. The words are still written.' },
  'profile:text': { '*': 'The size of the words on the screen.' },
  'profile:contrast': { '*': 'How the house is lit.' },
  'profile:colours': { '*': 'Colours that never blur together.' },
  'profile:motion': { Full: 'The house sways a little.', '*': 'The house holds still. Nothing flashes, dear.' },
  'profile:shake': { '*': 'How the house bumps on the beat.' },
  'profile:rumble': { '*': 'A little buzz in your hands.' },
  'profile:announce': { '*': 'How much I say while we walk.' },
  'profile:voicespeed': { Normal: 'My usual pace.', '*': 'How fast I talk, dear.' },
  'profile:controls': { '*': 'How you tell me where to go.' },
  'profile:simple': { Off: 'The house as it is.', '*': 'One thing at a time, in plain words.' },
  'profile:gentle': { Off: 'The house as it is.', '*': 'No sudden loud sounds, and no sudden flashes, dear.' },
  'profile:mono': { Stereo: 'Sounds come from where they are.', Mono: 'Every sound in the middle.' },
  size: { '*': 'How big a house to haunt.' },
  fright: { Full: 'The house will try to scare you, dear.', Gentle: 'The house will be kinder.', Off: 'No jump scares at all.' },
  catches: { On: 'Three catches and the house lets us go.', '*': 'No limit. The phantom is patient.' },
  level: { '*': 'Which house to enter.' },
  voicepick: { '*': 'Which voice says the lines.' },
};

export function asideOf(id: string, choice?: string): string | undefined {
  if (choice === undefined) return ACTION_ASIDES[id];
  const own = SETTING_ASIDES[id];
  if (!own) return undefined;
  const key = Object.keys(own).find((k) => k !== '*' && choice.startsWith(k));
  return key ? own[key] : own['*'];
}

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

// ---- what is recorded -----------------------------------------------------------------------------

const NUMBERS = Array.from({ length: 101 }, (_, i) => i);

export const SEANCE_CLIP_VALUES: Record<string, readonly (string | number)[]> = {
  rank: ['S', 'A', 'B', 'C'],
  whispers: NUMBERS.slice(0, 11),
  whisperTotal: NUMBERS.slice(0, 11),
  side: ['ahead', 'behind', 'left', 'right', 'ahead left', 'ahead right', 'behind left', 'behind right'],
  range: ['close', 'near', 'far'],
  mood: ['It knows where you are!', 'It is hunting you.', 'It is wandering.', ''],
  // Built from the pieces below: the lines of the menus, the house and the run.
  line: [],
  label: [],
  summary: [],
  facts: [],
  score: [],
  scoreWords: [],
  caption: [],
  what: [],
};

const fixed = (...templates: string[]): string[] =>
  templates.flatMap((t) => splitTemplate(t).flatMap((p) => (p.kind === 'text' ? [p.text.charAt(0).toUpperCase() + p.text.slice(1)] : [])));

/** Words that the house puts together: room names, directions, the hint and the search. */
function pieces(): { text: string; kind?: 'phrase' | 'value'; from: string }[] {
  const out: { text: string; kind?: 'phrase' | 'value'; from: string }[] = [];
  const add = (from: string, texts: readonly string[], kind: 'phrase' | 'value' = 'phrase'): void => void texts.forEach((text) => out.push({ text, kind, from }));
  add('numbers', NUMBERS.map(String), 'value');
  add('a score, in words', NUMBER_WORD_PIECES);
  add('the rooms', ['The', ...Object.values(ROOM_STYLES).map((s) => s.name), 'Old', 'Small', 'Cold', 'Far', 'Dusty', 'Dark', 'Long', 'Little', 'Something glows here.', 'There is a wardrobe to hide in.', 'A whisper:', 'Mabel:']);
  add('the relics', ['the Silver Candle', 'the Locket', 'the Planchette', 'A relic']);
  add('the whispers', WHISPERS);
  add('Mabel\u2019s lines', [
    ...Object.values(MABEL.rooms),
    ...fixed(MABEL.ritual, MABEL.lastCatch, MABEL.offer, MABEL.relic('{n}', 1, 3), MABEL.relic('{n}', 3, 3), MABEL.sealed(0).replace('0', '{n}'), MABEL.hint('relic', 'here', 1).replace(/1/, '{n}'), MABEL.hint('exit', 'back', 2).replace(/2/, '{n}')),
    ...[1, 2, 3, 4].map((n) => MABEL.caught(n)),
    ...Object.values(MABEL_SIMPLE).filter((v): v is string => typeof v === 'string'),
    ...[1, 2, 3, 4].map((n) => MABEL_SIMPLE.caught(n)),
    ...fixed(MABEL_SIMPLE.relic('{n}', 1, 3), MABEL_SIMPLE.relic('{n}', 3, 3), MABEL_SIMPLE.sealed(0).replace('0', '{n}'), MABEL_SIMPLE.hint('relic', 'here', 1).replace(/1/, '{n}'), MABEL_SIMPLE.hint('exit', 'back', 2).replace(/2/, '{n}')),
    // Every hint, for one room away (singular) and for more (plural).
    ...(['relic', 'exit'] as const).flatMap((what) =>
      ['here', 'back', 'ahead', 'left', 'right', 'forward'].flatMap((way) =>
        [1, 2].flatMap((n) => [MABEL, MABEL_SIMPLE].flatMap((words) => fixed(words.hint(what, way, n).replace(String(n), '{n}')))),
      ),
    ),
    'It is right here', 'Turn back', 'Go left', 'Go right', 'Go forward', 'Go ahead', 'room', 'rooms', 'more to find', 'Just one more', 'One more',
  ]);
  add('the search', fixed(SEARCH_LINES.relic('{n}'), SEARCH_LINES.trail(0, 3, true).replace('3', '{n}'), SEARCH_LINES.trail(0, 3, false), SEARCH_LINES.nothing, 'The phantom is ahead, {n} rooms away.', 'The phantom is behind you, {n} rooms away.', 'The phantom is to your left, {n} rooms away.', 'The phantom is to your right, {n} rooms away.'));
  add('the noise', Object.values(NOISE_WORDS).flatMap((w) => [w.say, w.detail]));
  add('the phantom heard', [GHOST_HEARD.say]);
  add('the room events', Object.values(ROOM_EVENT_STYLES).flatMap((s) => [s.line, ...(s.soft ? [s.soft] : [])]));
  add('the perks', [
    ...PERK_TABLE.flatMap((p) => [p.name, p.does, p.relicName, perkOptionLabel(p)]),
    ...PERK_TABLE.map((p) => perkStartLine(p.id).trim()),
    NO_PERK_LABEL,
    ...Object.values(PERK_PLAY),
    perkOffer(0),
    ...fixed(perkOffer(1).replace('a relic', '{n} relics')),
    perkChoiceIntro(3),
    perkChosen(null),
    ...PERK_TABLE.map((p) => perkChosen(p)),
  ]);
  add('the sound guide', GUIDE.flatMap((g) => [g.label, ...(g.line ? [g.line] : [])]));
  add('the settings', PROFILE_SETTINGS.flatMap((s) => [s.name, ...s.choices.map((c) => c.label)]));
  add('the settings pages', SETTINGS_PAGES.map((p) => p.title));
  add('the setup', ['Welcome. How would you like to play?', ...SETUP_CHOICES.flatMap((c) => [c.label, ...(c.says ? [c.says] : [])])]);
  add('the menus', [
    'Enter the house', 'Sound guide', 'Settings', 'Credits', 'Paused', 'Resume', 'Quit to the title', 'Back', 'Say that again', 'Where am I? What next?',
    'Séance Escape', 'House size', 'Small: a shorter run', 'Medium: 5 to 8 minutes', 'Large: a longer run', 'Fright', 'Full, jump scares', 'Gentle, softer scares',
    'Off, no jump scares', 'Catches end a run', 'On: three catches end a run', 'Off: no limit', 'House number', 'Another, set in the address or the number box',
    'Voice for the lines', 'Best natural voice, automatic',
    'The sound guide. Choose a sound to hear it, or choose Enter the house.',
  ]);
  add('Mabel\u2019s asides', [...Object.values(ACTION_ASIDES), ...Object.values(SETTING_ASIDES).flatMap((m) => Object.values(m))]);
  return out;
}

export const SEANCE_CLIP_PIECES = pieces();
