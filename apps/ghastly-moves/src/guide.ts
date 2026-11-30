/**
 * The guide's voice, in one place: every line Ghastly Moves speaks that is not part of the story proper (story.ts),
 * said by the narrator to Wick. The narrator is Wick's guide on the Road to the Above: it says "you" and "we", and
 * it knows the keepers, the stones and the lantern.
 *
 * Rules the lines follow (docs/story.md, "The guide's voice"):
 * - Clarity first. The thing Wick must know comes first, in plain words. The flavour follows and never hides it.
 * - Short where time is short. The countdown and gate words, the jump feedback and anything said inside a countdown are
 *   as short as they were (properties 26 and 104 still pass at every voice speed).
 * - A menu entry's in-character aside plays the first time the entry is lit in a session, or when its value changes.
 *   After that only the plain label is said. Keep it simple says the plain label only.
 *
 * Lines with slots are written as templates with {slots}, so the same text is used to speak and to list the pieces
 * for recording by stitching (spoken.ts).
 */

export const fill = (template: string, vars: Record<string, string | number> = {}): string =>
  template.replace(/\{(\w+)\}/g, (_m, slot: string) => String(vars[slot] ?? ''));

// ---- the lessons: what a wrong press and a missed stone teach ---------------------------------

/** Templates for what the guide says after a mistake. {v} is the stone's number. */
export const LESSON_LINES = {
  multiplesWrong: '{v} is not a multiple of {words}. A lie, Wick. Let it roll past.',
  multiplesMiss: '{v} is a multiple of {n}: {q} times {n}. A true stone, Wick.',
  evenWrong: '{v} is odd, Wick. Even numbers end in 0, 2, 4, 6 or 8.',
  evenMiss: '{v} is even, Wick: it ends in {last}.',
  squareWrong: '{v} is not a square, Wick. No whole number times itself makes {v}.',
  squareMiss: '{v} is a square, Wick: {r} times {r}.',
  primeWrong: '{v} is not prime, Wick: {f} times {g} makes {v}.',
  primeMiss: '{v} is prime, Wick: only 1 and {v} go into it.',
} as const;

/** What the guide says before a stage's stones: the rule, to Wick. */
export const PROMPTS = {
  multiples: 'Jump on every multiple of {words}, Wick. Let the others pass.',
  even: 'Jump on every even number, Wick. Let the odd ones pass.',
  square: 'Jump on every square number, Wick. That is a number times itself, like 3 times 3. Let the others pass.',
  prime: 'Jump on every prime number, Wick. A prime can only be shared out by 1 and itself. Let the others pass.',
} as const;

/** How the guide tells the timing mistakes, after the short reason, the first time at a stone. */
export const TIMING_LESSONS = {
  early: 'Wait for the fourth hum.',
  late: 'Press on the fourth hum.',
};

// ---- the bosses: a story the guide once heard -------------------------------------------------

/** What the guide heard about each keeper, to say as the fight begins. The rule is in the fight's own words after it. */
export const BOSS_LORE: Record<string, string> = {
  'The Pumpkin King': 'I heard a story once that the Pumpkin King only trusts even numbers.',
  'The Bone Warden': 'I heard a story once that the Bone Warden counts everything in fives.',
  'The Moss Witch': 'I heard a story once that the Moss Witch hates any multiple of 3.',
  'The Gatekeeper': 'I heard a story once that the Gatekeeper cannot bear a four or a six.',
  'The Spider Miller': 'I heard a story once that the Spider Miller spins only squares.',
  'The Hollow Wraith': 'I heard a story once that the Hollow Wraith lives on sevens.',
  'Count Vexar': 'I heard a story once that Count Vexar is afraid of the primes.',
};

export const BOSS_PROMPT = {
  pattern: '{lore} Jump over every {noun} with {rule}, Wick. The others are duds: let them fly through you. Before each volley you hear what is coming. {sounds} Every right move hurts {boss}.',
  single: '{lore} Jump over every {noun} with {rule}, Wick. The others are duds: let them fly through you. Every right move hurts {boss}.',
  heard: '{heard} means {plural}.',
};

// ---- where we are, the map and the results ---------------------------------------------------

export const WHERE = {
  noItems: 'No items yet, Wick.',
  someItems: '{n} of {total} items won, Wick.',
  next: 'Next: stage {id}, {name}.',
  done: 'You have won every item, Wick, and the lights are back on. Pick any stage to play it again.',
  bestRun: 'Best run {percent} percent.',
  bossBest: 'Boss best {percent} percent.',
};

export { NUMBER_WORD_PIECES, numberWords } from '@marrow/skeleton';

// ---- results and the places in between --------------------------------------------------------

export const RESULTS = {
  summary: 'Rank {rank}, Wick. {right} of {total} right. {scoreWords} points. Press any key to play again.',
  summaryPlain: 'You got {right} of {total} right, Wick. Press any key to play again.',
  stageClear: '{place} done, Wick. {right} of {total} right. Rank {rank}.',
  stageClearPlain: '{place} is done, Wick. {right} of {total} right.',
  bossIntro: '{boss}! {prompt} Hit {need} times to win.',
  bossIntroPlain: '{boss} is here, Wick. {prompt} Get {need} right to win.',
  bossWon: 'You beat {boss}, Wick! You win the {item}. {blurb} Press any key to go on.',
  bossWonPlain: 'You beat {boss}, Wick. You win the {item}. Press any key to go on.',
  bossLost: '{boss} laughs, Wick. You hit {hits} times. You need {need}. We can do this. Press any key to try again.',
  bossLostPlain: 'You got {hits}, Wick. You need {need}. Press any key to try again.',
  fight: 'Press any key to fight {boss}. Stay close, Wick.',
  fightPlain: 'Press any key to fight {boss}, Wick.',
  card: 'Press any key to begin, Wick.',
  newBest: 'New best, Wick.',
  stats: 'Attempt {attempt}, Wick. {percent} percent. Best {best} percent.',
  statsPlain: 'Try number {attempt}, Wick. You got {percent} percent. Your best is {best} percent.',
  intro: 'Here we go, Wick. {prompt}',
  menu: 'Ghastly Moves. Press any key to start. Escape comes back here. I am right beside you, Wick.',
  menuPlain: 'Ghastly Moves. Press any key to start, Wick.',
  storyMenu: 'Ghastly Moves. {where} Press any key to go. Escape comes back here. Ready, Wick?',
  storyMenuPlain: 'Ghastly Moves. {where} Press any key to go, Wick.',
};

/** Short lines the page says that have no event of their own. */
export const SAYS = {
  voiceSpeed: 'Voice speed: {speed}.',
  saved: 'I have written your steps down, Wick. The results are saved as a file.',
  nothingSaved: 'Nothing to write down yet, Wick.',
  back: 'Back on the road, Wick.',
  pausing: 'One moment, Wick. I will stop us at the next quiet moment.',
  endingDone: 'That was our road, Wick. Press any key to go back to the title.',
  nothingAgain: 'Nothing to repeat yet, Wick.',
  nothingAgainPlain: 'There is nothing to say again yet, Wick.',
};

/** "Where am I? What next?", in the guide's voice. */
export const WHERE_AM_I = {
  stage: 'Stage {id}, {name}, Wick.',
  practice: 'Free practice, the {table} times table, Wick.',
  fight: 'Boss fight: {boss}.',
  fightHits: 'Boss fight: {boss}, {hits} hits to go.',
  part: 'The {part} part of the song.',
  done: '{percent} percent done.',
  press: 'Press on the fourth beat.',
  flip: 'A press flips.',
  switch: 'A press switches lane.',
  nextBoss: 'Next is the fight with {boss}.',
  tried: 'You have tried {n} times.',
  fightKey: 'Press any key to fight.',
  card: 'Stage {id}, {name}. Today: {rule}. Press any key to begin.',
  menu: 'You are at the menu, Wick.',
  chosenStage: 'Stage {id}, {name}, is chosen: {rule}.',
  chosenPractice: 'Free practice, the {table} times table, is chosen.',
  choose: 'Choose Play to start.',
};
