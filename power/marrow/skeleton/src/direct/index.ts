import type { Controls, OutputCommand, Profile } from '../types';

// Direct controls (R9): a normal-looking game for sighted players, including deaf ones. Arrows, WASD, the d-pad or a
// tap choose. Nothing is scanned, no option label is read out, and the screen carries no words that describe an
// action. What a sound says is shown as an icon or an indicator, never as a sentence. Everything a character says is
// still subtitled, with the speaker's name. Scan mode is untouched: everything said, everything captioned.
//
// Pure data and functions, so the rules can be proved without a browser.

/** What decides the controls: the profile's choice, and whether the first-run setup has been done. */
export type ControlsProfile = Pick<Profile, 'controls'> & { setupDone?: boolean; subtitles?: boolean };

/**
 * The controls in force. Before the first-run setup is done the game is scanned and spoken whatever the default says, so a
 * player who cannot see the setup menu is told about it and can choose "Play by sound" (R9.2).
 */
export const controlsOf = (profile: ControlsProfile): Controls => (profile.setupDone === false ? 'scan' : profile.controls);
export const isDirect = (profile: ControlsProfile): boolean => controlsOf(profile) === 'direct';

export interface DirectRules {
  /**
   * Event types that are an option being lit or read (a menu entry, a way out, a guide item). In direct mode the built-in
   * voice does not say them. The live text for screen readers still gets them.
   */
  options: readonly string[];
  /**
   * Event types whose caption stays on screen although they are not speech: a sound that no icon, indicator or HUD can
   * carry. Keep this list short. A caption that starts with a speaker's name ("Mabel: ...") always stays.
   */
  captions?: readonly string[];
  /**
   * How a sighted player sees each event that has no caption in direct mode: an icon, a pulse on the sound radar, the HUD,
   * the world itself. Plain words naming the form (`'radar: phantom'`). Property 106 checks every event has one.
   */
  visual: Readonly<Record<string, string>>;
  /**
   * The story's own lines, by exact type or by a prefix ending in '-': they tell the tale and ask nothing of the player.
   * With subtitles off they are only spoken (and sent to the live text). Property 107 lets them have no other visual form.
   */
  narration?: readonly string[];
}

/** A caption that is a character's line: it starts with the name of someone who speaks in the same event. */
export function isDialogue(text: string, commands: readonly OutputCommand[]): boolean {
  return commands.some((c) => c.channel === 'speech' && c.speaker?.name !== undefined && text.startsWith(`${c.speaker.name}:`));
}

/**
 * What an event sends in direct mode. Scan mode returns the commands as they are.
 *
 * - An option's label is not said by the built-in voice (`aloud: false`), but stays in the live text.
 * - A caption is dropped unless a character says it, or the game keeps it (`rules.captions`).
 * - A countdown caption keeps its pip and loses its words, so the pips alone count down.
 * - Sound, the indicator and touch are never changed.
 *
 * Subtitles (`profile.subtitles`, on unless it is `false`):
 * - On: as above. The narrator's story and every character's line are subtitles; a description of an action is still
 *   not written in direct mode, because the picture shows it (R9).
 * - Off, no caption keeps its words, in scan mode too: a countdown keeps only its pip. The words still go to the voice
 *   and the live text, and what the player must see keeps its picture, icon or HUD mark (property 107).
 */
export function forDirect(eventType: string, commands: readonly OutputCommand[], profile: ControlsProfile, rules: DirectRules): OutputCommand[] {
  const subtitles = profile.subtitles !== false;
  if (!isDirect(profile)) return subtitles ? [...commands] : withoutSubtitles(commands);
  const isOption = rules.options.includes(eventType);
  const out: OutputCommand[] = [];
  for (const c of commands) {
    if (c.channel === 'speech' && isOption) out.push({ ...c, aloud: false, recall: false });
    else if (c.channel === 'captions') {
      if (c.pip !== undefined) out.push({ ...c, text: '' });
      else if (subtitles && (isDialogue(c.text, commands) || rules.captions?.includes(eventType))) out.push(c);
    } else out.push(c);
  }
  return out;
}

/** The captions an event keeps with subtitles off: only the countdown's pips, with no words. */
export const withoutSubtitles = (commands: readonly OutputCommand[]): OutputCommand[] =>
  commands.flatMap((c): OutputCommand[] => (c.channel !== 'captions' ? [c] : c.pip !== undefined ? [{ ...c, text: '' }] : []));

/** The four ways a key can point, for any game: arrows and WASD, by `KeyboardEvent.code` or `key`. */
export type Direction = 'up' | 'down' | 'left' | 'right';
const KEY_DIRECTION: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  KeyW: 'up',
  w: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  s: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  a: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  d: 'right',
};
export const directionOfKey = (code: string, key = ''): Direction | null => KEY_DIRECTION[code] ?? KEY_DIRECTION[key.length === 1 ? key.toLowerCase() : key] ?? null;
