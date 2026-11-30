import { defaultProfile, directEventsKeepTwoSenses, forDirect, noOptionReadAloud, subtitlesOffKeepSight, type OutputCommand, type Profile, type SemanticEvent } from '@marrow/skeleton';
import { describe, expect, it } from 'vitest';
import { OPTION_EVENTS, directRules } from '../src/direct';
import { createGhastlyKit } from '../src/kit';
import { STAGES } from '../src/stages';

// R9: Ghastly Moves with direct controls. Space, a click, a tap or any gamepad button jumps, as it always has; menus are lists
// moved through with the arrows. The words that describe what happens leave the screen: the four countdown pips and the
// picture carry them. Everything is still said and written for blind, deafblind and one-switch players.

const profile: Profile = { ...defaultProfile(), setupDone: true };

/** Every kit the game builds: a free-practice table, each stage, and each stage's boss fight. */
const kits = [createGhastlyKit(3), ...STAGES.flatMap((stage) => [createGhastlyKit(stage), createGhastlyKit(stage, { boss: true })])];
const types = [...new Set(kits.flatMap((k) => k.events.list()))];
const rules = directRules(types);

const sample = (type: string): SemanticEvent => ({
  type,
  at: 0,
  data: {
    label: 'Play', index: 1, count: 3, object: 'Stone', first: true, beat: 2, grade: 'good', streak: 2, score: 10, points: 5, reason: 'late', move: 'jump', value: 12, here: 35,
    attempt: 2, percent: 50, best: 60, rank: 'A', right: 9, total: 12, place: 'The Woods', taunt: 'Ha.', boss: 'Count Vexar', need: 6, left: 2, hits: 1, item: 'Key', where: 'Next.', rule: 'Rule', prompt: 'p', name: 'n', angle: 45, distance: 0.5,
  },
});

const renderWith = (event: SemanticEvent, p: Profile): OutputCommand[] => {
  const kit = kits.find((k) => k.events.has(event.type)) ?? kits[0]!;
  return kit.render(event, p);
};

describe('property 105: no option is read aloud with direct controls (R9.5)', () => {
  it('menu options are not said by the built-in voice, and the live text keeps them', () => {
    expect(noOptionReadAloud(OPTION_EVENTS.map(sample), renderWith, rules, profile)).toMatchObject({ id: 105, pass: true });
  });
});

describe('property 106: every event has a visual form with direct controls (R9.5)', () => {
  it('every event that carries information still has a sound or voice, and a picture, a HUD mark or a subtitle', () => {
    const decorative = types.filter((t) => kits.some((k) => k.events.presentation(t)?.decorative));
    const result = directEventsKeepTwoSenses(types.map(sample), renderWith, rules, profile, ['atmosphere', ...decorative]);
    expect(result, result.counterexamples?.join('\n')).toMatchObject({ id: 106, pass: true });
  });
});

describe('property 107: subtitles off keeps what the player needs visible', () => {
  it('no caption keeps its words, and every event but the story\'s own lines has a pip, a picture or a HUD mark', () => {
    const decorative = types.filter((t) => kits.some((k) => k.events.presentation(t)?.decorative));
    const result = subtitlesOffKeepSight(types.map(sample), renderWith, rules, profile, ['atmosphere', ...decorative]);
    expect(result, result.counterexamples?.join('\n')).toMatchObject({ id: 107, pass: true });
  });
});

describe('the countdown with direct controls (R9.3)', () => {
  it('every beat keeps its pip and loses its words, so the pips alone count down', () => {
    const kit = createGhastlyKit(STAGES[0]!);
    for (const beat of [1, 2, 3, 4]) {
      const out = forDirect('countdown-beat', kit.render({ type: 'countdown-beat', at: 0, data: { object: 'stone', beat } }, profile), profile, rules);
      const caption = out.find((c) => c.channel === 'captions');
      expect(caption, `beat ${beat}`).toMatchObject({ pip: beat, text: '' });
      if (beat < 4) expect(out.some((c) => c.channel === 'sound'), `beat ${beat} sound`).toBe(true);
    }
  });

  it('a boss\'s taunt is subtitled with its name, and the reason for a fall stays, because it is the lesson', () => {
    const kit = createGhastlyKit(STAGES[0]!);
    const taunt = forDirect('story-taunt', kit.render({ type: 'story-taunt', at: 0, data: { taunt: 'Ha.', boss: STAGES[0]!.boss.name } }, profile), profile, rules);
    // The story's own lines are subtitles too: they are what the voice says.
    const arrives = forDirect('story-boss-1', kit.render({ type: 'story-boss-1', at: 0 }, profile), profile, rules);
    expect(arrives.some((c) => c.channel === 'captions' && c.text.length > 0)).toBe(true);
    expect(taunt.some((c) => c.channel === 'captions' && c.text.startsWith(`${STAGES[0]!.boss.name}:`))).toBe(true);
    const fall = forDirect('fall-reason', kit.render({ type: 'fall-reason', at: 0, data: { reason: 'late', object: 'stone' } }, profile), profile, rules);
    expect(fall.some((c) => c.channel === 'captions' && c.text.length > 0)).toBe(true);
  });

  it('with scanning, every caption is as it was', () => {
    const scan: Profile = { ...profile, controls: 'scan' };
    const kit = createGhastlyKit(STAGES[0]!);
    const event = { type: 'countdown-beat', at: 0, data: { object: 'stone', beat: 2 } };
    expect(forDirect('countdown-beat', kit.render(event, scan), scan, rules)).toEqual(kit.render(event, scan));
  });
});
