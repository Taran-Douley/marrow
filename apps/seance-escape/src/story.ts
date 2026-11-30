import type { EventPresentation, Profile, StoryLine } from '@marrow/skeleton';

/**
 * "The Inheritance": the words of Séance Escape's story (docs/story.md), word for word, in one place.
 *
 * Mabel speaks the opening and her lines; the narrator says only the neutral line of the escape. Every line here is a
 * fixed line (no {slot}), so each can be recorded with `npm run voice`. A line that depends on how you play has one
 * line for each way: by sight, with one button, or by sound. Each line also has a plain-words version for Keep it simple.
 * Long paragraphs are cut into lines of one or two sentences, so each caption fits and one press skips a small piece.
 */

export interface StoryText {
  /** The words, as written in docs/story.md. */
  full: string;
  /** The same in short, plain sentences, for Keep it simple. */
  plain: string;
}

const line = (full: string, plain: string): StoryText => ({ full, plain });

/** The arrival, told by the narrator before Mabel speaks: the door, the rain, the dark hall. */
export const ARRIVAL: Record<string, StoryText> = {
  'arrive-1': line(
    'Rain drums on the roof of Hollowmere Manor. The front door creaks open before you can knock, and you step into a dark hall that smells of dust and candle smoke.',
    'Rain falls on Hollowmere Manor. The front door opens by itself. You step into a dark hall.',
  ),
  'arrive-2': line(
    'Behind you, the door slams shut. The lock turns on its own. Then, at the top of the stairs, a small candle flame begins to glow.',
    'The door slams shut behind you. It locks. A candle glows at the top of the stairs.',
  ),
};

/** The opening, told once, before the house begins. */
export const OPENING: Record<string, StoryText> = {
  'open-1': line(
    "Oh! A living visitor. Hello, dear. My name is Mabel. I was the maid here, a long, long time ago, and I'm afraid I never quite left.",
    'Hello, dear. I am Mabel. I was the maid here a long time ago. I never left.',
  ),
  'open-2': line(
    "You've inherited Hollowmere Manor from a great-aunt you never met. I'm sorry to tell you she didn't leave you the house to be kind. She left you to it.",
    'You got this house from a great-aunt. She did not give it to be kind.',
  ),
  'open-3': line(
    'There\'s a phantom in these halls. It locked the front door the moment you stepped inside, and it is listening for you right now.',
    'A phantom lives here. It locked the front door. It is listening for you now.',
  ),
  'open-3b': line(
    "Can you feel how cold the air has gone, dear? That is where it has just been. It drifts through the walls like smoke through a keyhole.",
    'Feel how cold it is, dear? The phantom was just here. It moves through walls.',
  ),
  'open-4': line(
    'The only way out is a s\u00e9ance in reverse. Three relics are hidden in this house: a silver candle, a locket and a planchette. Find all three, ring the great bell in the front hall, and the phantom will be banished.',
    'Find three relics: a silver candle, a locket and a planchette. Then ring the big bell in the front hall. The phantom will go away.',
  ),
};

/** How the controls are told, by how you play. */
export type ControlsVersion = 'sight' | 'switch' | 'sound';

export const CONTROLS: Record<ControlsVersion, StoryText> = {
  sight: line(
    "The ways out of each room glow. Use the arrow keys, or W A S D, to walk. Press L to listen, F to search, H to hide, and Q if you'd like a hint from me.",
    'The ways out glow. Use the arrow keys or W A S D to walk. Press L to listen, F to search, H to hide, and Q to ask me for a hint.',
  ),
  switch: line(
    "In each room, I'll read you the ways out, one by one, each from its own direction. Press your switch when you hear the way you want. Listening, searching, hiding and asking me for a hint are on the list too.",
    'In each room I read you the ways out, one at a time. Press your switch when you hear the way you want. Listen, search, hide and hint are on the list too.',
  ),
  sound: line(
    'Listen closely. Each way out breathes a draught from its own direction: ahead, left, right or behind you. Relics hum, the great bell tolls, and the phantom whispers. The nearer it is, the louder it gets.',
    'Listen. Each way out has a wind from its own side: ahead, left, right or behind. Relics hum. The big bell rings. The phantom whispers. It is louder when it is near.',
  ),
};

/** The last of the opening: how the phantom hunts, and what happens at three catches. */
export const SECRET: Record<string, StoryText> = {
  'secret-1': line(
    "One more thing, dear. The phantom hunts by sound. Walking is quiet. Searching is loud. Listening and hiding make no sound at all, but every moment you stand still, it moves.",
    'The phantom hunts by sound. Walking is quiet. Searching is loud. Listening and hiding are silent. But it moves when you stand still.',
  ),
  'secret-2': line(
    "If it catches you three times, the house will let you go, and we'll try again with a new house. Now, quietly. Follow me.",
    'If it catches you three times, the house lets you go. Then we try a new house. Now be quiet. Follow me.',
  ),
};

/** When you find a relic, by how many you have now: the first, the second, the third. */
export const RELIC_LINES: Record<number, StoryText> = {
  1: line('Oh, well done! The candle. One down, two to go.', 'Well done. The candle. Two more to find.'),
  2: line("That's my old locket. I'd know it anywhere. One more, dear.", 'That is my old locket. One more to find.'),
  3: line("The planchette! That's all three. Now run to the bell, and don't look back!", 'The planchette! You have all three. Run to the bell.'),
};

/** The chase, when the third relic is found and the bell calls. */
export const CHASE: StoryText = line(
  'It knows. The phantom always knows where you are now. Follow the toll of the bell. Run!',
  'The phantom knows where you are now. Follow the bell. Run!',
);

/** When you are caught: the first time, the second (the last chance, when three catches end a run), and later ones when they do not. */
export const CAUGHT_LINES: Record<'first' | 'last' | 'more', StoryText> = {
  first: line("It's got you! Back to the last room, quickly.", 'It got you. Go back to the last room.'),
  last: line("Last chance, dear. If it catches you again, the house will let you go.", 'Last chance. If it catches you again, the house lets you go.'),
  more: line("Don't give up. Listen for its whisper before you move.", 'Do not give up. Listen for its whisper first.'),
};

/** The escape: the narrator tells it, then Mabel says goodbye. */
export const ESCAPED: { told: StoryText; said: StoryText } = {
  told: line(
    'You ring the great bell. The phantom shrieks, thins to smoke, and is gone. The front door swings open on the morning.',
    'You ring the big bell. The phantom screams and is gone. The front door opens to the morning.',
  ),
  said: line(
    'Thank you, dear. For the first time in a hundred years, this house is quiet. Will you come back and visit an old maid sometimes?',
    'Thank you, dear. This house is quiet for the first time in a hundred years. Will you visit me sometime?',
  ),
};

/** Three catches: the house lets you go. */
export const LETS_GO: StoryText = line(
  "The house lets you go, for now. You found some of the relics, and they'll help you next time. Shall we try again, in a new house?",
  'The house lets you go for now. The relics you found will help next time. Shall we try a new house?',
);

/** What one line is: said by Mabel, shown as a subtitle under her name, with a plain-words version. */
const mabel = (text: StoryText): EventPresentation => ({ say: text.full, speaker: 'mabel', caption: text.full, simple: { say: text.plain, caption: text.plain } });

/** What one line the narrator tells is: no speaker (the narrator), shown as a plain subtitle, with a plain-words version. */
const narrated = (text: StoryText): EventPresentation => ({ say: text.full, caption: text.full, simple: { say: text.plain, caption: text.plain } });

/** The events of the story that stand alone. The relic, chase, caught and escape lines are built into those events (kit.ts). */
export function storyEvents(): Record<string, EventPresentation> {
  const events: Record<string, EventPresentation> = {};
  for (const [id, text] of Object.entries(ARRIVAL)) events[`story-${id}`] = narrated(text);
  for (const [id, text] of Object.entries(OPENING)) events[`story-${id}`] = mabel(text);
  for (const [id, text] of Object.entries(CONTROLS)) events[`story-controls-${id}`] = mabel(text);
  for (const [id, text] of Object.entries(SECRET)) events[`story-${id}`] = mabel(text);
  events['story-lets-go'] = mabel(LETS_GO);
  return events;
}

export const STORY_EVENT_TYPES: readonly string[] = Object.keys(storyEvents());

/** The presentation of a line Mabel says, to build into an event that also has a sound, a caption and the rest. */
export const mabelSays = (text: StoryText): Pick<EventPresentation, 'say' | 'speaker' | 'simple'> => ({
  say: text.full,
  speaker: 'mabel',
  simple: { say: text.plain },
});

/** How you play decides which control line you hear: by sound (picture off), with one button (scanning), or by sight. */
export function controlsVersion(profile: Pick<Profile, 'picture'>, direct: boolean): ControlsVersion {
  if (!profile.picture) return 'sound';
  return direct ? 'sight' : 'switch';
}

const types = (...ids: string[]): StoryLine[] => ids.map((id) => ({ type: `story-${id}` }));

/**
 * The lines of the opening, before the house begins. The first time it is the whole opening; after that, only the control
 * line. A note (the size of a small or large house, or a perk) follows, if there is one.
 */
export function openingLines(profile: Pick<Profile, 'picture'>, direct: boolean, firstTime: boolean, note = ''): StoryLine[] {
  const controls: StoryLine = { type: `story-controls-${controlsVersion(profile, direct)}` };
  // Five illustrated scenes: the door slamming shut; Mabel by candlelight; the phantom in the halls; the three relics on
  // a table; the glowing ways out, where she tells how to move and how the phantom hunts.
  const lines = firstTime
    ? [
        ...scene('arrival', 'door', types('arrive-1', 'arrive-2')),
        ...scene('mabel', 'mabel', types('open-1', 'open-2')),
        ...scene('phantom', 'phantom', types('open-3', 'open-3b')),
        ...scene('relics', 'relics', types('open-4')),
        ...scene('halls', 'halls', [controls, ...types('secret-1', 'secret-2')]),
      ]
    : scene('halls', 'halls', [controls]);
  return note ? [...lines, { type: 'intro', data: { line: note } }] : lines;
}

/** Lines told as one scene, over one storybook panel (story-art.ts draws it). */
const scene = (name: string, panel: string, lines: StoryLine[]): StoryLine[] => lines.map((l) => ({ ...l, scene: name, panel }));

/** The panel for a key beat during the house: each relic as it is found, the bell as the ritual is done, the morning. */
export function beatPanel(type: string, found = 0): string | null {
  if (type === 'walk-relic') return ['candle', 'locket', 'planchette'][Math.max(0, Math.min(2, Math.round(found) - 1))] ?? null;
  if (type === 'walk-ritual') return 'bell';
  if (type === 'escaped') return 'morning';
  return null;
}

/** Which relic line goes with how many relics you have: 1, 2 or 3. */
export const relicLineType = (found: number): string => `walk-relic-${Math.max(1, Math.min(3, Math.round(found) || 1))}`;

/**
 * Which caught event goes with this catch. The first catch, the second (the last chance, when three catches end a run), and
 * the later ones when they do not. The catch that ends a run is said by the house letting you go (`story-lets-go`).
 */
export function caughtType(catches: number, ends: boolean, limit: number): string {
  if (ends && catches >= limit) return 'caught-final';
  if (catches <= 1) return 'caught-1';
  return ends ? 'caught-last' : 'caught-more';
}
