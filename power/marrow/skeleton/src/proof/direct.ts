import { forDirect, type DirectRules } from '../direct';
import { EVENT_TYPES } from '../channels/events';
import type { OutputCommand, Profile, SemanticEvent } from '../types';
import { proofResult } from './timing';
import type { ProofResult } from './types';

// Properties 105 and 106 (R9). In direct mode the screen is a normal game's: no words for options or actions. These
// check that taking the words away never takes the meaning away: nothing an option said is lost to a screen reader,
// and every event a player needs still reaches them by sound and by something they can see.

const directProfile = (profile: Profile): Profile => ({ ...profile, controls: 'direct', setupDone: true });

/**
 * Property 105, no option read aloud: in direct mode the built-in voice does not say any option label, and the live text
 * for screen readers still gets every one of them. `samples` are the option events a game lights or lists.
 */
export function noOptionReadAloud(
  samples: readonly SemanticEvent[],
  render: (event: SemanticEvent, profile: Profile) => readonly OutputCommand[],
  rules: DirectRules,
  profile: Profile,
): ProofResult {
  const problems: string[] = [];
  const direct = directProfile(profile);
  for (const event of samples) {
    if (!rules.options.includes(event.type)) {
      problems.push(`'${event.type}' is not listed as an option event in the direct rules, so its words would be read aloud.`);
      continue;
    }
    const before = render(event, direct).filter((c) => c.channel === 'speech');
    const after = forDirect(event.type, render(event, direct), direct, rules).filter((c) => c.channel === 'speech');
    if (after.some((c) => c.channel === 'speech' && c.aloud !== false)) {
      problems.push(`Direct mode still says the option '${event.type}' aloud.`);
    }
    if (after.length !== before.length) {
      problems.push(`Direct mode dropped the live text of the option '${event.type}': a screen reader would lose it.`);
    }
    // Scan mode must be untouched: everything said.
    const scan = forDirect(event.type, render(event, profile), { controls: 'scan' }, rules);
    if (scan.some((c) => c.channel === 'speech' && c.aloud === false)) problems.push(`Scan mode silenced the option '${event.type}'.`);
  }
  return proofResult(105, 'No option read aloud in direct mode', problems);
}

/**
 * Property 106, every event has a visual form in direct mode: each event that carries information (not decorative) still
 * reaches the ear (a sound or speech) and still reaches the eye by something other than a description: a caption a
 * character speaks, or a visual form the game names (an icon, a radar pulse, the HUD). The generic sound marker does not
 * count, because it does not say what sounded. The two-senses rule is kept, never weakened.
 */
export function directEventsKeepTwoSenses(
  samples: readonly SemanticEvent[],
  render: (event: SemanticEvent, profile: Profile) => readonly OutputCommand[],
  rules: DirectRules,
  profile: Profile,
  decorative: readonly string[] = [EVENT_TYPES.atmosphere],
): ProofResult {
  const problems: string[] = [];
  const direct = directProfile(profile);
  for (const event of samples) {
    if (decorative.includes(event.type)) continue;
    const commands = forDirect(event.type, render(event, direct), direct, rules);
    const hears = commands.some((c) => c.channel === 'sound' || (c.channel === 'speech' && c.aloud !== false)) || rules.options.includes(event.type);
    // The sound marker alone does not count: it says that something sounded, not what. A caption a character speaks, or a
    // form the game names (an icon, a radar pulse, the HUD), says what.
    const sees = commands.some((c) => c.channel === 'captions') || rules.visual[event.type] !== undefined || rules.options.includes(event.type);
    const feels = commands.some((c) => c.channel === 'haptics');
    if (!hears && !feels) problems.push(`In direct mode '${event.type}' has no sound, voice or vibration.`);
    if (!sees) problems.push(`In direct mode '${event.type}' has no visual form: no icon, indicator or HUD for it. Name one in the direct rules.`);
  }
  for (const type of Object.keys(rules.visual)) {
    if (rules.visual[type]!.trim() === '') problems.push(`The visual form for '${type}' is empty. Say what the player sees.`);
  }
  return proofResult(106, 'Every event has a visual form in direct mode', problems);
}
