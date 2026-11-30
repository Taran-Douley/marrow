import type { DirectRules } from '@marrow/skeleton';
import { STORY_EVENT_TYPES } from './story';

// Direct controls in Ghastly Moves (R9): the game looks like a normal game. Space, a click, a tap or any gamepad button
// jumps, as it always has; the menus are lists you move through with the arrows. What was a caption becomes the picture:
// the four countdown pips (no numbers), the ghost jumping, the boss throwing, a word above the ghost for the timing, and
// the HUD. Only what a character says is subtitled, with the speaker's name, and the reason for a fall, because it is the
// lesson. This file says which events keep a caption and how each other event is seen.

/** The events that are an option being lit or listed. In direct mode the voice does not say them. */
export const OPTION_EVENTS = ['menu-option'] as const;

/** How each event is seen in direct mode, by exact type or by the start of its type. */
const VISUAL: readonly (readonly [string, string])[] = [
  ['obstacle-approaching', 'the obstacle slides in toward the ghost, and the countdown pips begin'],
  ['countdown-beat', 'the four countdown pips fill: three rings, then a diamond for the press'],
  ['cleared', 'the ghost clears it and the score in the HUD goes up'],
  ['passed', 'the ghost lets it by and the score in the HUD goes up'],
  ['jumped', 'the ghost jumps'],
  ['landed', 'the ghost lands'],
  ['judged', 'a word above the ghost for the timing, and the streak in the HUD'],
  ['hurt', 'the ghost stumbles'],
  ['fall-reason', 'the ghost falls, and the reason is a subtitle'],
  ['level-complete', 'the result screen'],
  ['portal', 'the portal ring in the world, and the move shown on the ghost'],
  ['coach', 'the obstacle is already drawn coming, with the pips ready'],
  ['gate', 'the gate in the world, with the numbers drawn on its lanes'],
  ['boss-throw', 'the boss throws, and the missile flies in'],
  ['boss-hurt', 'the boss flinches, and its health bar drops'],
  ['boss-laugh', 'the boss laughs at the mistake'],
  ['boss-', 'the boss in the picture, with its health bar'],
  ['menu', 'the title screen'],
  ['story-menu', 'the title screen'],
  ['summary', 'the result screen'],
  ['stage-', 'the stage card'],
  ['intro', 'the stage card, with the introduction as a subtitle'],
  ['story-card', 'the stage card'],
  ['run-stats', 'the attempts and the best score in the HUD'],
  ['card', 'the stage card'],
  ['new-best', 'the best score in the HUD, and a mark beside it'],
  ['attempt', 'the attempt and the best score in the HUD'],
  ['story-', 'the story card or the ending, with the line as a subtitle'],
];

/** How an event is seen in direct mode, or undefined when nothing is named for it. */
export function visualOf(type: string): string | undefined {
  return VISUAL.find(([key]) => type === key || (key.endsWith('-') && type.startsWith(key)) || type.startsWith(`${key}-`))?.[1];
}

/** The rules for this game: its option events, the captions that stay, and how every other event is seen. */
export function directRules(types: readonly string[]): DirectRules {
  const visual: Record<string, string> = {};
  for (const type of types) {
    const form = visualOf(type);
    if (form) visual[type] = form;
  }
  return {
    options: OPTION_EVENTS,
    // The reason for a fall is the lesson, and a result is a screen. A boss's taunt is subtitled by its speaker's name. The story's lines are subtitles: they are what the voice says.
    captions: ['fall-reason', 'level-complete', 'summary', 'new-best', 'attempt', ...STORY_EVENT_TYPES],
    visual,
    // The story's own lines ask nothing of the player: with subtitles off they are spoken only (property 107).
    narration: ['story-'],
  };
}
