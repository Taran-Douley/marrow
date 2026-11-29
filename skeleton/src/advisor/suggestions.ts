import type { EsaTag } from '../report';
import type { Brief, Genre } from './brief';
import { GAG, WCAG, XBOX, type Reference } from './guidelines';
import { PALETTES, type Palette } from './palette';

// The suggestions (Requirement A2). Each is a rule: when it applies to a game, what to add, why, for
// whom (as ways of playing, never a disability), which guideline it follows, and how it gets done.
// Rules, not guesses: the same brief always gets the same advice, and every line can be tested.

export type Area = 'controls' | 'sound' | 'words' | 'sight' | 'difficulty' | 'menus' | 'story' | 'features';
export const AREAS: readonly { id: Area; title: string }[] = [
  { id: 'controls', title: 'Controls' },
  { id: 'sound', title: 'Sound' },
  { id: 'words', title: 'Speech and text' },
  { id: 'sight', title: 'Sight' },
  { id: 'difficulty', title: 'Difficulty and failure' },
  { id: 'menus', title: 'Menus and setup' },
  { id: 'story', title: 'Story and dialogue' },
  { id: 'features', title: "Your game's own features" },
];

/** What the advisor can build from an accepted suggestion. */
export type BuildKey = 'palette' | 'coach' | 'assist' | 'announce';

export type How =
  /** Marrow does it already, on by default: it only needs saying, and keeping. */
  | { kind: 'built-in'; detail: string }
  /** The advisor builds it from the plan into the game's settings. */
  | { kind: 'from-plan'; builds: BuildKey; detail: string }
  /** The game's own code does it; the advisor gives the how-to and keeps it on the to-do list. */
  | { kind: 'by-hand'; detail: string };

export interface Context {
  brief: Brief;
  palette: Palette;
  /** The game uses a pattern Marrow can build and prove, in the browser. */
  marrow: boolean;
  timed: boolean;
}

export interface Suggestion {
  id: string;
  area: Area;
  title: string;
  why: string;
  helps: string;
  /**
   * The Game Accessibility Guidelines item this follows (title, level, area and link, as written on
   * gameaccessibilityguidelines.com), or 'none' when no item matches: the plan then says "no matching
   * guideline item" and never guesses a name.
   */
  guideline: Reference | 'none';
  /** Other published items it also answers (Xbox Accessibility Guidelines, WCAG, more GAG items). */
  alsoSee: readonly Reference[];
  /**
   * The ESA Accessible Games Initiative tags this helps a game earn. Empty when none of the 24 tags
   * covers it (the tags have none for cues, coaching or failure, for example): the plan says so.
   */
  esa: readonly EsaTag[];
  how: How;
}

interface Rule {
  id: string;
  area: Area;
  applies(c: Context): boolean;
  title(c: Context): string;
  why: string;
  helps: string;
  guideline: Reference | 'none';
  alsoSee: readonly Reference[];
  esa: readonly EsaTag[];
  how(c: Context): How;
}

const TIMED: readonly Genre[] = ['runner', 'rhythm', 'platformer', 'shooter', 'racing'];
const MARROW: readonly Genre[] = ['runner', 'rhythm', 'quiz', 'maze'];
/** A feature in the brief mentions one of these words. */
const has = (c: Context, re: RegExp): boolean => c.brief.features.some((f) => re.test(f.toLowerCase()));
const builtOr = (c: Context, built: string, byHand: string): How => (c.marrow ? { kind: 'built-in', detail: built } : { kind: 'by-hand', detail: byHand });

const RULES: readonly Rule[] = [
  // ---- controls
  {
    id: 'one-switch',
    area: 'controls',
    applies: () => true,
    title: () => 'Every action, menus included, can be done with one switch',
    why: 'Some players use a single button, a head switch or a sip-and-puff switch. If one press can do everything, they can play the whole game.',
    helps: 'one-switch players, and anyone playing with one hand',
    guideline: GAG.switchControls,
    alsoSee: [GAG.simpleControls, XBOX.input],
    esa: ['Playable with Buttons Only', 'Playable with Keyboard Only', 'Playable with Mouse Only', 'Playable with Touch Only'],
    how: (c) => builtOr(c, 'Any key, click, tap or gamepad button is the switch, and menus are scanned (createGame, createMenuStack).', 'Offer a one-button mode: scan through actions, and let one press choose the lit one.'),
  },
  {
    id: 'no-holds',
    area: 'controls',
    applies: () => true,
    title: () => 'Nothing needs holding, two buttons at once, or fast repeated presses',
    why: 'Holding and mashing are hard or painful for many players, and they shut out switch users entirely.',
    helps: 'players who tire quickly, and one-switch players',
    guideline: GAG.noHolds,
    alsoSee: [GAG.noRepeats, XBOX.input],
    esa: ['Playable without Button Holds', 'Playable without Rapid Button Presses'],
    how: (c) => builtOr(c, 'Proof property 10 checks it: one tap is one press, and key repeat adds none.', 'Turn every hold into a toggle and every mash into one press.'),
  },
  {
    id: 'remap',
    area: 'controls',
    applies: (c) => !c.marrow || /keyboard|controller|gamepad|buttons/.test(c.brief.controls.toLowerCase()),
    title: () => 'Let players remap every control',
    why: 'Players use what their bodies allow: a different key, a foot pedal, one side of a pad.',
    helps: 'players with their own controllers or layouts',
    guideline: GAG.remap,
    alsoSee: [XBOX.input],
    esa: ['Basic Input Remapping', 'Full Input Remapping'],
    how: () => ({ kind: 'by-hand', detail: 'Keep a table of action to input in the player profile, with a screen to change it. (Marrow roadmap: full remapping.)' }),
  },
  {
    id: 'timing-help',
    area: 'controls',
    applies: (c) => c.timed,
    title: () => 'Timing help: a press anywhere in the countdown counts',
    why: 'Pressing on an exact beat is hard when your hands are slow to answer. Timing help keeps the choice yours and takes the stopwatch away.',
    helps: 'players who need more time to press',
    guideline: GAG.preciseTiming,
    alsoSee: [GAG.gameSpeed],
    esa: ['Difficulty Levels'],
    how: (c) => (c.marrow ? { kind: 'from-plan', builds: 'assist', detail: 'Timing help is offered in the menu, and turned on for new players if you choose.' } : { kind: 'by-hand', detail: 'Widen or remove timing windows when the player asks, without changing the content.' }),
  },
  {
    id: 'aim-help',
    area: 'controls',
    applies: (c) => c.brief.genre === 'shooter' || has(c, /aim|shoot|target/),
    title: () => 'Aim help: lock on to the nearest target, and say where it is',
    why: 'Fine aiming needs steady hands and sharp eyes. Lock-on keeps the action and drops the precision.',
    helps: 'players who aim slowly, and players who play by sound',
    guideline: GAG.assistModes,
    alsoSee: [XBOX.input],
    esa: ['Difficulty Levels'],
    how: () => ({ kind: 'by-hand', detail: 'Snap aim to the nearest target on one press; place its sound in space (Marrow events with spatial: true) and say its direction.' }),
  },
  {
    id: 'drive-help',
    area: 'controls',
    applies: (c) => c.brief.genre === 'racing',
    title: () => 'Steering and speed help',
    why: 'Holding a line and the throttle at once is two hard things. Help with one leaves the race.',
    helps: 'players who press slowly, and one-switch players',
    guideline: GAG.assistModes,
    alsoSee: [XBOX.input],
    esa: ['Difficulty Levels'],
    how: () => ({ kind: 'by-hand', detail: 'Offer auto-accelerate and steering assist; say turns before they come, as a countdown.' }),
  },

  // ---- sound
  {
    id: 'themed-cues',
    area: 'sound',
    applies: (c) => c.timed || c.brief.genre === 'quiz',
    title: (c) => `Countdown cues as ${c.palette.sounds.cueLow.words} and ${c.palette.sounds.cueHigh.words}`,
    why: 'A cue you can hear coming lets players time a move by ear. Making the cues part of the world keeps the mood instead of breaking it.',
    helps: 'players who play by sound, and everyone in a busy moment',
    guideline: GAG.distinctSounds,
    alsoSee: [XBOX.audio],
    esa: [],
    how: (c) => (c.marrow ? { kind: 'from-plan', builds: 'palette', detail: `The two cue voices come from the ${c.palette.theme} palette. They differ in pitch and timbre and stay above the music (palette proof).` } : { kind: 'by-hand', detail: 'Give each kind of thing its own sound, different in pitch and timbre, and play it before it needs an answer.' }),
  },
  {
    id: 'themed-world',
    area: 'sound',
    applies: () => true,
    title: (c) => `World sounds that fit: ${c.palette.sounds.step.words} for steps, ${c.palette.sounds.reward.words} for a reward, ${c.palette.sounds.fall.words} for a fall`,
    why: 'Every action should be heard, and heard as part of the game. Random beeps tire the ear; sounds from the world tell a story.',
    helps: 'players who play by sound, and anyone who likes a game that sounds alive',
    guideline: GAG.distinctDesign,
    alsoSee: [XBOX.audio],
    esa: [],
    how: (c) => (c.marrow ? { kind: 'from-plan', builds: 'palette', detail: `The jump, landing and fall sounds come from the ${c.palette.theme} palette. ${c.palette.mood}` } : { kind: 'by-hand', detail: `Use the ${c.palette.theme} palette's sounds and words as a guide: ${c.palette.mood}` }),
  },
  {
    id: 'placed-sound',
    area: 'sound',
    applies: (c) => ['maze', 'shooter', 'racing', 'platformer'].includes(c.brief.genre) || has(c, /enem|monster|ghost|explor|map/),
    title: () => 'Sounds come from where things are, quieter when far away',
    why: 'Direction and distance by ear let a player find the way, and the danger, without seeing.',
    helps: 'players who play by sound',
    guideline: GAG.surround,
    alsoSee: [XBOX.audio],
    esa: ['Stereo Sound', 'Surround Sound'],
    how: (c) => builtOr(c, 'Events with spatial: true are placed in 3D on headphones and panned in mono-safe stereo; nearest() keeps only the closest few.', 'Use your engine’s 3D audio for every important thing, and a mono option.'),
  },
  {
    id: 'music-steps-aside',
    area: 'sound',
    applies: (c) => c.brief.genre === 'rhythm' || has(c, /music|song|soundtrack/),
    title: () => 'Music steps aside for every cue, and never shares its pitch',
    why: 'Music sets the mood, but a cue lost under it is a cue missed.',
    helps: 'players who play by sound, and players who hear less in some pitches',
    guideline: GAG.volume,
    alsoSee: [GAG.quietSpeech],
    esa: ['Multiple Volume Controls'],
    how: (c) => builtOr(c, 'Tracks duck under cues and stay below them (proofs 13 and 14); the music volume is a setting.', 'Duck the music under every cue, and keep separate volumes for music, speech and effects.'),
  },
  {
    id: 'mono',
    area: 'sound',
    applies: () => true,
    title: () => 'A mono setting',
    why: 'Players who hear with one ear, or with one earbud, miss half of a stereo mix.',
    helps: 'players who hear with one ear',
    guideline: GAG.monoToggle,
    alsoSee: [XBOX.audio],
    esa: ['Mono Sound'],
    how: (c) => builtOr(c, 'Sound: Mono, in the settings menu.', 'Add a mono toggle that mixes left and right.'),
  },

  // ---- words
  {
    id: 'speech',
    area: 'words',
    applies: () => true,
    title: () => 'Everything said is also written, for screen readers, and the voice can be turned off',
    why: 'Screen-reader and braille users get every line; players who use their own reader avoid hearing it twice.',
    helps: 'players who play by sound, and screen-reader and braille users',
    guideline: GAG.screenReader,
    alsoSee: [XBOX.narration],
    esa: ['Narrated Menus'],
    how: (c) => builtOr(c, 'Every spoken line goes to an aria-live region; Voice is a setting.', 'Write every spoken line to the platform’s screen reader API, and offer a voice-off setting.'),
  },
  {
    id: 'captions',
    area: 'words',
    applies: () => true,
    title: (c) => (c.timed ? 'Captions for every sound, with countdown pips you can see' : 'Captions for every sound that matters'),
    why: 'If a sound tells you something, a caption must tell you the same thing.',
    helps: 'players who play by sight, and anyone playing with the sound off',
    guideline: GAG.captionsBackground,
    alsoSee: [GAG.noSoundAlone, XBOX.captions],
    esa: ['Large & Clear Subtitles'],
    how: (c) => builtOr(c, 'Every event reaches at least two senses (proof 8); captions wrap rather than shrink.', 'Caption every meaningful sound with what it is and where it is.'),
  },
  {
    id: 'announce',
    area: 'words',
    applies: (c) => ['shooter', 'racing', 'maze', 'story'].includes(c.brief.genre) || has(c, /enem|crowd|many|chat|inventory|shop/),
    title: () => 'Players choose how much is announced: minimal, normal or detailed',
    why: 'A busy game can say too much. Letting players choose keeps it clear for those who need less, and rich for those who want more.',
    helps: 'players who want fewer words, and players who want every detail',
    guideline: 'none',
    alsoSee: [],
    esa: [],
    how: (c) => (c.marrow ? { kind: 'from-plan', builds: 'announce', detail: 'Events get priorities; the announce setting drops what the player does not want (proof 18 keeps speech followable).' } : { kind: 'by-hand', detail: 'Give each announcement a priority, and let the player set a level.' }),
  },

  // ---- sight
  {
    id: 'sound-marker',
    area: 'sight',
    applies: () => true,
    title: () => 'A marker you can see for every sound',
    why: 'A player who plays by sight still needs to know a sound happened, and roughly when.',
    helps: 'players who play by sight',
    guideline: GAG.noSoundAlone,
    alsoSee: [GAG.captionsBackground, XBOX.channels],
    esa: [],
    how: (c) => builtOr(c, 'The sound marker in the caption box lights for every cue; it holds steady with reduced motion.', 'Show an on-screen indicator for each important sound, with its direction.'),
  },
  {
    id: 'contrast-text',
    area: 'sight',
    applies: () => true,
    title: () => 'High contrast, large text, and colours every eye can tell apart, never colour alone',
    why: 'Low contrast and small text lock out many players; meaning carried by colour alone locks out more.',
    helps: 'players who see less, and players who see colour differently',
    guideline: GAG.highContrast,
    alsoSee: [GAG.fixedColour, GAG.fontSize, WCAG.contrast, WCAG.graphics, XBOX.textDisplay, XBOX.contrast],
    esa: ['Clear Text', 'Large Text', 'Color Alternatives'],
    how: (c) => builtOr(c, 'Contrast, Text size and Colours are settings, and proof 9 checks every theme.', 'Meet 4.5:1 for text and 3:1 for graphics; add shapes or words wherever colour carries meaning.'),
  },
  {
    id: 'motion-flash',
    area: 'sight',
    applies: () => true,
    title: () => 'Reduced motion, and nothing flashes more than three times a second',
    why: 'Motion can make players sick, and flashing can cause seizures.',
    helps: 'players sensitive to motion or light',
    guideline: GAG.flicker,
    alsoSee: [GAG.backgroundMovement, WCAG.flashes, XBOX.photosensitivity, XBOX.motion],
    esa: ['Camera Comfort'],
    how: (c) => builtOr(c, 'Motion is a setting (it follows the OS); proof 7 checks flashing at every speed.', 'Cap flashes at three per second and add a reduced-motion setting.'),
  },
  {
    id: 'play-by-sound',
    area: 'sight',
    applies: () => true,
    title: () => 'The whole game can be played with the picture off',
    why: 'If it can be finished by sound alone, players who cannot see can finish it, and sighted testers can check it.',
    helps: 'players who play by sound',
    guideline: 'none',
    alsoSee: [GAG.distinctDesign, GAG.screenReader],
    esa: ['Narrated Menus'],
    how: (c) => builtOr(c, 'Picture: Off, in the settings; the audio-only bot checks levels can be cleared by sound.', 'Test with the screen off; every needed fact must also be heard.'),
  },

  // ---- difficulty
  {
    id: 'gentle-failure',
    area: 'difficulty',
    applies: () => true,
    title: () => 'Gentle failure: say why, then try again just before',
    why: 'Losing progress is the fastest way to lose a player. Knowing why turns a mistake into learning.',
    helps: 'everyone, and players who need more tries',
    guideline: 'none',
    alsoSee: [GAG.practice],
    esa: [],
    how: (c) => builtOr(c, 'Falls say why ("Pressed a little early"), wait until it is heard, and retry just before the obstacle. No lives, no game over.', 'Checkpoint often, explain failures in plain words, and never take away more than a few seconds.'),
  },
  {
    id: 'speed',
    area: 'difficulty',
    applies: (c) => c.timed || c.brief.genre === 'maze',
    title: () => 'A game speed setting, starting slow',
    why: 'Speed changes how hard it is without changing what it is.',
    helps: 'players who need more time',
    guideline: GAG.gameSpeed,
    alsoSee: [],
    esa: ['Difficulty Levels'],
    how: (c) => builtOr(c, 'Game speed is a setting; Slow is the default, and the proof checks the timing window at every speed.', 'Add a speed setting that slows the whole game, not just the player.'),
  },
  {
    id: 'coach',
    area: 'difficulty',
    applies: (c) => c.timed,
    title: () => 'A coach who says what is coming before each countdown',
    why: 'A heads-up gives time to think and get ready, without changing the cues.',
    helps: 'players who need more warning, and players new to the game',
    guideline: GAG.contextHelp,
    alsoSee: [GAG.objectives, XBOX.objectives],
    esa: [],
    how: (c) => (c.marrow ? { kind: 'from-plan', builds: 'coach', detail: 'The coach is offered in the settings (1 to 3 seconds early); proof 17 checks it never talks over a jump.' } : { kind: 'by-hand', detail: 'Announce each challenge a few seconds before it arrives.' }),
  },
  {
    id: 'finishable',
    area: 'difficulty',
    applies: () => true,
    title: () => 'Every level is proved finishable before it is served',
    why: 'A level that cannot be finished with one switch, or by sound, excludes someone without anyone noticing.',
    helps: 'everyone',
    guideline: GAG.playtest,
    alsoSee: [],
    esa: ['Playable with Buttons Only'],
    how: (c) =>
      c.marrow
        ? { kind: 'built-in', detail: 'The proof runs before every level, and a failing level is refused with the reason. Bot players report how it plays.' }
        : { kind: 'by-hand', detail: `Marrow has no proof pattern for ${c.brief.genre} games yet: test every level with one switch and with the picture off, and log where players fail.` },
  },
  {
    id: 'checkpoints',
    area: 'difficulty',
    applies: (c) => c.brief.genre === 'platformer' || has(c, /long level|checkpoint|save/),
    title: () => 'Checkpoints close together, and a practice mode',
    why: 'Long stretches between saves turn one hard jump into a wall.',
    helps: 'players who need more tries',
    guideline: GAG.autosave,
    alsoSee: [GAG.manualSave, GAG.practice],
    esa: ['Save Anytime'],
    how: () => ({ kind: 'by-hand', detail: 'Add a checkpoint before every hard section, and a practice mode that repeats it.' }),
  },

  // ---- menus
  {
    id: 'setup',
    area: 'menus',
    applies: () => true,
    title: () => 'A first-run setup that asks how you like to play',
    why: 'Good settings help only if players find them. Asking once, at the start, in ways of playing, gets them on.',
    helps: 'everyone, first of all new players',
    guideline: GAG.accessDetails,
    alsoSee: [GAG.settingsSaved, GAG.startNoMenus],
    esa: ['Narrated Menus'],
    how: (c) => builtOr(c, 'Just play, Play by sound, Play by sight, More time, More settings: the first time only.', 'Show a short setup before play: ways of playing, not conditions, each changing a group of settings.'),
  },
  {
    id: 'sound-guide',
    area: 'menus',
    applies: (c) => ['maze', 'rhythm', 'shooter', 'racing'].includes(c.brief.genre) || has(c, /enem|ghost|monster/),
    title: () => 'A sound guide: every important sound, and what it means, before play',
    why: 'Players who play by ear learn the sounds faster when they can hear each one on its own, named.',
    helps: 'players who play by sound',
    guideline: 'none',
    alsoSee: [GAG.distinctSounds],
    esa: ['Narrated Menus'],
    how: () => ({ kind: 'by-hand', detail: 'A scanned menu where each entry names a sound and plays it (Séance Escape’s guide.ts is an example).' }),
  },

  // ---- story
  {
    id: 'speaker-names',
    area: 'story',
    applies: (c) => c.brief.genre === 'story' || has(c, /dialog|talk|character|story|narrat|cutscene/),
    title: () => 'Captions with speaker names, and a voice for each character',
    why: 'In speech and text, who is talking is half the meaning.',
    helps: 'players who play by sight, and players who play by sound',
    guideline: GAG.whoSpeaking,
    alsoSee: [XBOX.captions],
    esa: ['Large & Clear Subtitles'],
    how: (c) => builtOr(c, 'Put the name in the caption, and give the character a voice with voice: { pitch, rate } on the event (as Mabel has).', 'Prefix captions with the speaker, and use a distinct voice or colour plus name.'),
  },
  {
    id: 'replay-lines',
    area: 'story',
    applies: (c) => c.brief.genre === 'story' || has(c, /dialog|story|clue|hint|tutorial/),
    title: () => 'Lines can be heard again, and story waits for the player',
    why: 'A missed line is a missed clue. Text that moves on by itself leaves slow readers behind.',
    helps: 'players who read or listen slowly',
    guideline: GAG.replay,
    alsoSee: [GAG.textOwnPace],
    esa: [],
    how: () => ({ kind: 'by-hand', detail: 'Keep a log of recent lines the player can scan, and advance story only on a press.' }),
  },

  // ---- features
  {
    id: 'boss-warning',
    area: 'features',
    applies: (c) => has(c, /boss/),
    title: (c) => `Every boss attack warned with ${c.palette.sounds.danger.words} and a caption, before it lands`,
    why: 'Boss fights are the peak of a game. A warning by sound and sight lets every player read the fight.',
    helps: 'players who play by sound, by sight, or need more warning',
    guideline: GAG.noSudden,
    alsoSee: [GAG.supplementaryInfo, XBOX.channels],
    esa: [],
    how: (c) => (c.marrow ? { kind: 'by-hand', detail: `Emit an event before each attack with the palette's danger sound (${c.palette.sounds.danger.words}), a caption and a buzz; keep it a clear beat before the countdown, as Ghastly Moves' boss throw does.` } : { kind: 'by-hand', detail: 'Telegraph every attack by sound, sight and vibration, a moment before it can hit.' }),
  },
  {
    id: 'timer',
    area: 'features',
    applies: (c) => has(c, /timer|time limit|countdown clock|clock|hurry/),
    title: () => 'Timers can be slowed or switched off',
    why: 'A clock is pressure some players cannot work under. Content should not be locked behind speed.',
    helps: 'players who need more time',
    guideline: GAG.gameSpeed,
    alsoSee: [GAG.preciseTiming, XBOX.timeLimits],
    esa: ['Difficulty Levels'],
    how: () => ({ kind: 'by-hand', detail: 'Read the time limit from a setting (normal, longer, off), and say the time left at set points.' }),
  },
  {
    id: 'pickups',
    area: 'features',
    applies: (c) => has(c, /coin|collect|pick ?up|gem|item|loot|treasure/),
    title: (c) => `Pickups heard where they are, as ${c.palette.sounds.reward.words}, nearest few only`,
    why: 'Collectibles reward exploring. Placing them by sound lets players who cannot see go looking too.',
    helps: 'players who play by sound',
    guideline: GAG.surround,
    alsoSee: [GAG.distinctDesign, XBOX.audio],
    esa: ['Stereo Sound'],
    how: (c) => builtOr(c, 'A spatial event per pickup with the reward sound; nearest(items, 3, distance) keeps it clear.', 'Give each pickup a placed sound, and only sound the nearest few.'),
  },
  {
    id: 'hints',
    area: 'features',
    applies: (c) => c.brief.genre === 'puzzle' || c.brief.genre === 'maze' || has(c, /puzzle|riddle|lost/),
    title: () => 'Hints on request, and one offered after a few tries',
    why: 'Being stuck ends more games than being hurt. A hint keeps players moving at their own pace.',
    helps: 'players who need more help, and players who play by sound',
    guideline: GAG.contextHelp,
    alsoSee: [],
    esa: ['Difficulty Levels'],
    how: (c) => builtOr(c, 'Ask for a hint is a choice at every stop, and one is given free after two catches (walk settings).', 'Add a hint button with escalating hints, and offer one after repeated failure.'),
  },
  {
    id: 'lessons',
    area: 'features',
    applies: (c) => c.brief.genre === 'quiz' || has(c, /lesson|maths|math|spelling|learn|times table|question/),
    title: () => 'Wrong answers are explained, in plain words, before the next question',
    why: 'An explanation turns a mistake into learning; waiting for it means nobody misses it.',
    helps: 'learners, and players who think at their own pace',
    guideline: GAG.simpleLanguage,
    alsoSee: [GAG.tutorials],
    esa: [],
    how: (c) => builtOr(c, 'A lesson in the kit (explainWrong, explainMiss); the run waits until the explanation is said.', 'Show and say why an answer was wrong, and wait for a press before going on.'),
  },
  {
    id: 'multiplayer-chat',
    area: 'features',
    applies: (c) => has(c, /chat|multiplayer|online|co-?op|voice chat/),
    title: () => 'Chat read aloud, and speech turned into text',
    why: 'Talking with others is part of the game. Every player should get to join in.',
    helps: 'players who play by sound, and players who play by sight',
    guideline: GAG.transcription,
    alsoSee: [GAG.textChat, XBOX.communication],
    esa: ['Chat Speech-to-Text & Text-to-Speech'],
    how: () => ({ kind: 'by-hand', detail: 'Speak incoming text chat, caption incoming voice chat, and offer quick phrases one press can send.' }),
  },

  // ---- Keep it simple and voices (simple-and-voices, R7)
  {
    id: 'keep-it-simple',
    area: 'difficulty',
    applies: () => true,
    title: () => 'A "Keep it simple" way to play: one decision at a time, plain words, quieter music',
    why: 'A busy game asks for too much at once. Keep it simple spaces every decision at least 2.5 seconds apart, offers one choice at a time, picks easier numbers that adapt to how the player is doing, and keeps music and ambience low under speech.',
    helps: 'players who find a busy game hard, players who are tired, and anyone new to the game',
    guideline: GAG.simpleControls,
    alsoSee: [GAG.simpleLanguage, GAG.difficulty, XBOX.difficulty],
    // Not Difficulty Levels: that tag asks for several named presets, and this is one way of playing.
    esa: [],
    how: (c) =>
      builtOr(
        c,
        'Keep it simple is offered in first-run setup and the settings, and can be combined with the other ways of playing. The "One thing at a time" proof checks that no two decisions come within 2.5 s of each other in every level.',
        'Add one setting that spaces decisions out, offers one choice at a time, slows or removes pressure, and uses plain words. Prove the spacing with a test over your levels.',
      ),
  },
  {
    id: 'character-voices',
    area: 'story',
    applies: (c) => c.brief.genre === 'story' || has(c, /dialog|talk|character|story|narrat|cutscene|ghost|voice/),
    title: () => 'Each character sounds different: a name, a pitch and pace, a place in the stereo, and a short signature sound',
    why: 'Following a story by ear means knowing who is talking without looking. A name in the caption, a different pitch and pace, a place left or right and a short sound before each line tell characters apart by sound, by text and by screen reader.',
    helps: 'players who play by sound, players who play by sight, and screen-reader users',
    guideline: GAG.whoSpeaking,
    alsoSee: [GAG.distinctSounds, XBOX.captions],
    esa: ['Large & Clear Subtitles'],
    how: (c) =>
      builtOr(
        c,
        'A characters table in the kit gives each speaker a name, preferred voices, pitch, rate, stereo position and a signature under 300 ms. The "Characters apart" proof checks every pair differs in at least two ways. The browser voice cannot be placed or filtered, so position applies to the signature only.',
        'Give each character a name, pitch, pace and a short signature sound; put the name in the caption; put no filter or echo on the words.',
      ),
  },
  {
    id: 'voice-speed',
    area: 'words',
    applies: () => true,
    title: () => 'Voice speed the player sets, from half speed to double',
    why: 'Fast speech is hard to follow for some players, and slow speech is a wait for others. A speed setting lets each player choose, and every timing in the game has to hold at every speed.',
    helps: 'players who need speech slower, and players who want it faster',
    // GAG's speed item is about the pace of the game; no item covers the pace of speech. Xbox 106 does.
    guideline: 'none',
    alsoSee: [XBOX.narration],
    esa: [],
    how: (c) =>
      builtOr(
        c,
        'Voice speed from 0.5x to 2.0x is a step in the scanned settings menu, saved in the profile and used for the voice and for every estimate of how long a line takes. The "Timing at every voice speed" proof passes at 0.5x, 1.0x and 2.0x.',
        'Let the player set the speech rate, use it in every estimate of how long a line takes, and test your timings at the slowest and fastest settings.',
      ),
  },
  {
    id: 'say-it-again',
    area: 'story',
    applies: () => true,
    title: () => 'A "Say that again" choice that repeats the last line, at any time',
    why: 'A missed line is a missed clue or a missed instruction. One press to hear it again, with the same voice, costs the player nothing.',
    helps: 'players who missed a line, players who listen slowly, and players who got distracted',
    guideline: GAG.replay,
    alsoSee: [GAG.textOwnPace, XBOX.narration],
    esa: [],
    how: (c) =>
      builtOr(
        c,
        '"Say that again" is a choice reachable with one switch in play and in menus. It speaks the last line again with its speaker, is written as a caption and to the aria-live region, and never changes a countdown or costs anything.',
        'Keep the last spoken line, and add an always-reachable action that speaks it again with the same voice and caption, without changing the game.',
      ),
  },
  {
    id: 'where-am-i',
    area: 'words',
    applies: () => true,
    title: () => 'A "Where am I / What next?" choice that says the place and the goal in one line',
    why: 'Losing your place is the usual way to give up. One short line with where you are and what to do next gets the player back in without a menu hunt.',
    helps: 'players who lost their place, players who play by sound, and players who come back after a break',
    guideline: GAG.objectives,
    alsoSee: [GAG.progressSummaries, GAG.controlsReminder, XBOX.objectives],
    esa: [],
    how: (c) =>
      builtOr(
        c,
        '"Where am I / What next?" is reachable with one switch at any time and speaks one line with the place and the goal. It is captioned and written to the aria-live region, and it never changes the game.',
        'Add an always-reachable action that says the current place and goal in one short line, spoken and written.',
      ),
  },
  {
    id: 'plain-words',
    area: 'words',
    applies: () => true,
    title: () => 'A plain-words version of every line: short sentences, everyday words, no idioms',
    why: 'Short sentences with everyday words are easier to follow by ear and by eye, and they translate better too.',
    helps: 'players who find long sentences hard, players who read in a second language, and everyone in a busy moment',
    guideline: GAG.simpleLanguage,
    alsoSee: [],
    esa: [],
    how: (c) =>
      builtOr(
        c,
        'Every line has a plain-words entry in the strings table, used while Keep it simple is on.',
        'Write a plain version of every line, keep both in one table so they cannot drift apart, and use it when the player asks for simpler words.',
      ),
  },
  {
    id: 'gentle-scares',
    area: 'sound',
    applies: (c) => c.brief.theme === 'haunted' || c.brief.genre === 'story' || has(c, /scare|ghost|monster|horror|haunt|creep|phantom|spook|boss|jump/),
    title: () => 'Gentle scares: no sudden loud sound or sudden full-screen change for a fright',
    why: 'Some players are startled easily, and a jump scare takes the game away from them. Turning scares gentle keeps the mood without the shock, and still tells the player everything the scare told.',
    helps: 'players who are startled easily, players who use headphones, and anyone playing late at night',
    guideline: GAG.noSudden,
    alsoSee: [XBOX.mentalHealth],
    esa: [],
    how: (c) =>
      builtOr(
        c,
        'Gentle scares is a profile setting, on by default when Keep it simple is on. The "Gentle loudness" proof checks that no sound rises more than 12 dB within 200 ms, and what a scare told the player is still heard and read.',
        'Offer a setting that removes jump scares, limits how fast any sound can get louder, and keeps the information a scare carried in text and sound.',
      ),
  },
];

/** The context a brief gives every rule. */
export function contextOf(brief: Brief): Context {
  const marrow = MARROW.includes(brief.genre) && /browser|web|marrow/.test(brief.engine.toLowerCase() || 'browser');
  return { brief, palette: PALETTES[brief.theme], marrow, timed: TIMED.includes(brief.genre) || brief.genre === 'rhythm' };
}

/** Every suggestion that applies to a game, in the order of the areas. */
export function suggestionsFor(brief: Brief): Suggestion[] {
  const c = contextOf(brief);
  return AREAS.flatMap((area) =>
    RULES.filter((r) => r.area === area.id && r.applies(c)).map((r) => ({ id: r.id, area: r.area, title: r.title(c), why: r.why, helps: r.helps, guideline: r.guideline, alsoSee: r.alsoSee, esa: r.esa, how: r.how(c) })),
  );
}

/** Every rule id, for tests and docs. */
export const RULE_IDS: readonly string[] = RULES.map((r) => r.id);
