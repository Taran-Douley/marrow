import type { EventPresentation, Profile, StoryLine } from '@marrow/skeleton';
import { RESULTS } from './guide';

/**
 * "The Road to the Above": the words of Ghastly Moves' story (docs/story.md), word for word, in one place.
 *
 * Every line here is a fixed line (no {slot}), so each can be recorded with `npm run voice`. A line that depends on
 * how you play has one line for each way: by sight, with one button, or by sound. Each line also has a plain-words
 * version for Keep it simple. The narrator says every line; a boss's own words are its taunt (see stages.ts), which
 * keeps the boss's voice.
 *
 * Long paragraphs are cut into lines of one or two sentences, so each caption fits the screen and one press skips
 * a small piece, not a whole minute.
 */

export interface StoryText {
  /** The words, as written in docs/story.md. */
  full: string;
  /** The same in short, plain sentences, for Keep it simple. */
  plain: string;
}

const line = (full: string, plain: string): StoryText => ({ full, plain });

/** The opening, said once before the first stage, as five illustrated scenes. */
export const OPENING: Record<string, StoryText> = {
  'open-0': line(
    'Once, Grimsby Hollow was full of soft lights. Tonight the wind moves through its empty streets, past dark windows.',
    'Grimsby Hollow was once full of lights. Tonight its streets are empty and dark.',
  ),
  'open-1': line(
    'Every soul in Grimsby Hollow has gone home to the Above: a city of light high over the hills. Every soul but one.',
    'Everyone in Grimsby Hollow has gone to the Above. The Above is a city of light. Only you are left.',
  ),
  'open-2': line(
    'You are Wick, a small ghost with a lantern and a stubborn heart, and tonight the gate to the Above is open, just for an hour.',
    'You are Wick, a small ghost with a lantern. Tonight the gate to the Above is open for one hour.',
  ),
  'open-2b': line(
    'Far up on the hill, the gate glows gold, and a bell rings once, calling you home.',
    'The gate glows gold on the hill. A bell rings. It calls you home.',
  ),
  'open-3': line(
    'But seven keepers stand on the road. Each one has stolen a piece of the light, and each one wants you to stay down here, in the dark, forever.',
    'Seven keepers stand on the road. They stole the light. They want you to stay in the dark.',
  ),
  'open-3b': line(
    'You can see them from here: seven dark shapes on the road, each clutching a stolen spark.',
    'You can see them on the road. Each one holds a stolen spark.',
  ),
  'open-4': line(
    'The road is paved with stones, and every stone is carved with a number. Only the true numbers hold your weight. The rest are lies, and lies crumble.',
    'The road is made of stones. Each stone has a number. True numbers hold you up. The others crumble.',
  ),
};

/** How the controls are told, by how you play. */
export type ControlsVersion = 'sight' | 'switch' | 'sound';

export const CONTROLS: Record<ControlsVersion, StoryText> = {
  sight: line(
    "When a stone comes, it hums three times. On the fourth beat, press Space, click, or tap, and you'll leap. Leap the true numbers. Let the lies roll past.",
    'A stone hums three times. Then press Space, click, or tap. You jump. Jump on the true numbers. Let the others pass.',
  ),
  switch: line(
    "When a stone comes, it hums three times. On the fourth beat, press your switch, and you'll leap. Leap the true numbers. Let the lies roll past.",
    'A stone hums three times. Then press your switch. You jump. Jump on the true numbers. Let the others pass.',
  ),
  sound: line(
    "Listen. Each stone hums three times as it comes, a low hum for a grave and a high chime for a fence. On the fourth beat, press, and you'll leap. Leap the true numbers. Let the lies roll past.",
    'Listen. Each stone hums three times. A low hum is a grave. A high chime is a fence. Then press. You jump. Jump on the true numbers. Let the others pass.',
  ),
};

/** The secret, which ends the opening. */
export const SECRET: Record<string, StoryText> = {
  'secret-1': line(
    "And here is the secret the keepers don't want you to know: every leap on the beat lights your lantern brighter, and every keeper flinches from that light.",
    'Every jump on the beat makes your lantern brighter. The keepers hate the light.',
  ),
  'secret-2': line('Clear their stones, and you strike them. Ready, Wick? The hour has begun.', 'Clear their stones to hurt them. Ready, Wick? Go.'),
};

/** Before each stage, by stage id. */
export const STAGE_LINES: Record<number, StoryText> = {
  1: line(
    'The first keeper grows fat on stolen light in the pumpkin patch. Here, only even numbers are true.',
    'The first keeper is in the pumpkin patch. Only even numbers are true here.',
  ),
  2: line(
    'Down the cold steps, the dead keep count in fives. A portal waits on the stairs: when you hear it hum, a press flips you to the ceiling.',
    'The dead count in fives on the cold steps. A portal hums on the stairs. Press, and you flip to the ceiling.',
  ),
  3: line(
    'The trees whisper threes. Where the path splits in two, press to take the other path, or stay on yours.',
    'The trees whisper threes. The path splits in two. Press to switch paths, or wait to stay.',
  ),
  4: line('The gate opens only for fours and sixes. Jumps, flips and paths, all in one song.', 'The gate opens for fours and sixes. You jump, flip, and pick paths.'),
  5: line('The mill wheel grinds out squares: a number times itself.', 'The mill wheel makes squares: a number times itself.'),
  6: line('Deep in the hollow tree live the sevens, the trickiest of all.', 'The sevens live in the hollow tree. They are the hardest.'),
  7: line(
    'The last door before the Above. Only primes may pass: numbers that share with nothing but one and themselves.',
    'This is the last door before the Above. Only primes can pass. A prime can only be shared by one and itself.',
  ),
};

/**
 * Before each stage, the picture first: a few words of the place, said over its storybook panel, before its rule
 * (STAGE_LINES), which is the line the player needs.
 */
export const STAGE_SCENES: Record<number, StoryText> = {
  1: line('The road begins in a pumpkin patch, where carved faces grin in the dark.', 'The road starts in a pumpkin patch. Faces grin in the dark.'),
  2: line('Worn stone steps spiral down into a crypt, where candles shiver in the cold.', 'Stone steps go down into a cold crypt. Candles shiver.'),
  3: line('The road winds into the Whispering Woods, where the leaves hiss secrets.', 'Next come the Whispering Woods. The trees whisper.'),
  4: line('At the edge of the woods stands the Old Gate, groaning on its rusted hinges.', 'The Old Gate stands at the edge of the woods.'),
  5: line('Up the river, the Haunted Mill still turns, and flour dust drifts like snow.', 'The old mill still turns. Flour dust falls like snow.'),
  6: line('In the deep hollow, pale lights blink inside a great dead tree, like eyes.', 'Pale lights blink inside a great dead tree.'),
  7: line('And at last, Midnight Manor, its windows burning red as the clock nears twelve.', 'At last, Midnight Manor. The clock will soon strike twelve.'),
};

/** When each boss appears, said by the narrator before the boss's own words (its taunt). */
export const BOSS_ARRIVES: Record<number, StoryText> = {
  1: line('The Pumpkin King rises from the vines, swollen with your light.', 'The Pumpkin King rises from the vines.'),
  2: line('The Bone Warden rattles his keys.', 'The Bone Warden rattles his keys.'),
  3: line('The Moss Witch cackles from her mound.', 'The Moss Witch cackles from her mound.'),
  4: line('The Gatekeeper stamps his iron boots.', 'The Gatekeeper stamps his iron boots.'),
  5: line('The Spider Miller drops on a silver thread.', 'The Spider Miller drops on a silver thread.'),
  6: line('The Hollow Wraith drifts out of the dark.', 'The Hollow Wraith drifts out of the dark.'),
  7: line('Count Vexar sweeps down the stairs.', 'Count Vexar sweeps down the stairs.'),
};

/** What the first boss's throws look like, said after his words. */
export const BOSS_THROWS: Record<number, StoryText> = {
  1: line(
    'When he raises his arms, a bomb will lob high. When he crouches low, it will roll.',
    'He raises his arms: a bomb flies high. He crouches low: a bomb rolls.',
  ),
};

/** How boss fights work, said once, before the first one. */
export const BOSS_RULES: StoryText = line(
  "Every true number you leap strikes the keeper. A wrong press makes them laugh, and gives them strength. Listen to the sound before each throw: it tells you what's coming.",
  'A true number you jump hurts the keeper. A wrong press makes the keeper laugh. Listen to the sound before each throw. It tells you what is coming.',
);

/** After each boss falls, before the item. */
export const AFTER_BOSS: StoryText = line(
  'The keeper falls, and a piece of the light comes home to your lantern. The road climbs higher.',
  'The keeper falls. A piece of light comes back to your lantern. The road goes higher.',
);

/** The ending, over the lit Above. */
export const ENDING: Record<string, StoryText> = {
  'end-1': line(
    'Count Vexar crumbles into a swarm of bats, and the last piece of light flies home. Your lantern blazes like a small sun.',
    'Count Vexar turns into bats. The last piece of light flies home. Your lantern shines like a small sun.',
  ),
  'end-2': line(
    'Above you, the gate of the Above swings open, and every lantern in Grimsby Hollow lights at once. Welcome home, Wick.',
    'The gate of the Above opens. Every lantern in Grimsby Hollow lights up. Welcome home, Wick.',
  ),
};

/** The events the story uses. Each says one fixed line, shows it as a subtitle, and has a plain-words version. */
const told = (text: StoryText): EventPresentation => ({ say: text.full, caption: text.full, simple: { say: text.plain, caption: text.plain } });

export function storyEvents(): Record<string, EventPresentation> {
  const events: Record<string, EventPresentation> = {};
  for (const [id, text] of Object.entries(OPENING)) events[`story-${id}`] = told(text);
  for (const [id, text] of Object.entries(CONTROLS)) events[`story-controls-${id}`] = told(text);
  for (const [id, text] of Object.entries(SECRET)) events[`story-${id}`] = told(text);
  for (const [id, text] of Object.entries(STAGE_LINES)) events[`story-stage-${id}`] = told(text);
  for (const [id, text] of Object.entries(STAGE_SCENES)) events[`story-place-${id}`] = told(text);
  for (const [id, text] of Object.entries(BOSS_ARRIVES)) events[`story-boss-${id}`] = told(text);
  for (const [id, text] of Object.entries(BOSS_THROWS)) events[`story-throws-${id}`] = told(text);
  events['story-rules'] = told(BOSS_RULES);
  events['story-after'] = told(AFTER_BOSS);
  for (const [id, text] of Object.entries(ENDING)) events[`story-${id}`] = told(text);
  // The boss's own words: its taunt, in its own voice (the browser's, until it has a recording).
  events['story-taunt'] = { say: '{taunt}', speaker: '{boss}', caption: '{taunt}' };
  // The invitation to the fight, after the boss has spoken.
  events['story-fight'] = { say: RESULTS.fight, simple: { say: RESULTS.fightPlain }, caption: 'Press any key to fight {boss}.' };
  return events;
}

/** Every event type the story adds, so the game can keep their subtitles in direct controls. */
export const STORY_EVENT_TYPES: readonly string[] = Object.keys(storyEvents());

/** How you play decides which control line you hear: by sound (picture off), with one button (scanning), or by sight. */
export function controlsVersion(profile: Pick<Profile, 'picture'>, direct: boolean): ControlsVersion {
  if (!profile.picture) return 'sound';
  return direct ? 'sight' : 'switch';
}

const types = (...ids: string[]): StoryLine[] => ids.map((id) => ({ type: `story-${id}` }));

/** Lines told as one scene, over one storybook panel (story-art.ts draws it). */
const scene = (name: string, panel: string, lines: StoryLine[]): StoryLine[] => lines.map((l) => ({ ...l, scene: name, panel }));

/**
 * The lines of the opening, as five illustrated scenes: Grimsby Hollow empty under the dark; the gate of the Above on
 * its hill; the seven keepers on the road; the stones carved with numbers (and how to leap them); the lantern's secret.
 * The first time it is the whole opening; after that, only the control line, over the stones. It is told before the
 * first stage; the stage's own scene follows it.
 */
export function openingLines(profile: Pick<Profile, 'picture'>, direct: boolean, firstTime: boolean): StoryLine[] {
  const controls: StoryLine = { type: `story-controls-${controlsVersion(profile, direct)}` };
  if (!firstTime) return scene('stones', 'stones', [controls]);
  return [
    ...scene('hollow', 'hollow', types('open-0', 'open-1')),
    ...scene('gate', 'gate', types('open-2', 'open-2b')),
    ...scene('keepers', 'keepers', types('open-3', 'open-3b')),
    ...scene('stones', 'stones', [...types('open-4'), controls]),
    ...scene('lantern', 'lantern', types('secret-1', 'secret-2')),
  ];
}

/** What is said as a stage begins, over the place's panel: the picture of the place, its rule, then the invitation. */
export function stageLines(stageId: number, rule: string): StoryLine[] {
  return scene(`stage-${stageId}`, `stage-${stageId}`, [{ type: `story-place-${stageId}` }, { type: `story-stage-${stageId}` }, { type: 'story-card', data: { rule } }]);
}

/**
 * What is said when a stage is done: the result, the boss arriving, the boss's own words, how its throws look (the first
 * boss), the rules of a boss fight (once), and the invitation to fight.
 */
export function bossLines(
  stageId: number,
  result: { place: string; right: number; total: number; rank: string },
  boss: { name: string; taunt: string },
  rulesAlreadyHeard: boolean,
): StoryLine[] {
  return [
    { type: 'stage-clear', data: { ...result, boss: boss.name } },
    { type: `story-boss-${stageId}` },
    { type: 'story-taunt', data: { taunt: boss.taunt, boss: boss.name } },
    ...(BOSS_THROWS[stageId] ? [{ type: `story-throws-${stageId}` }] : []),
    ...(rulesAlreadyHeard ? [] : [{ type: 'story-rules' }]),
    { type: 'story-fight', data: { boss: boss.name } },
  ];
}

/** What is said when a boss is beaten: the keeper falls, then the item (the game's own boss-won line). */
export function afterBossLines(won: { boss: string; item: string; blurb: string }): StoryLine[] {
  return scene('light', 'light', [{ type: 'story-after' }, { type: 'boss-won', data: won }]);
}

/** The ending, over the lit Above. */
export const endingLines = (): StoryLine[] => types('end-1', 'end-2');
