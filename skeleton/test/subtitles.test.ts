import { describe, expect, it } from 'vitest';
import { forDirect, withoutSubtitles, type DirectRules } from '../src/direct';
import { applySetting, applySetup, profileEntries } from '../src/menu';
import { pagedSettingIds, settingsPage } from '../src/menu/pages';
import { defaultProfile, parseProfile, serialiseProfile } from '../src/profile';
import { formBesidesSubtitle, subtitlesOffKeepSight } from '../src/proof';
import { createKit } from '../src/kit';
import type { OutputCommand, Profile, SemanticEvent } from '../src/types';

// The Subtitles setting: what the narrator and the characters say, written at the foot of the screen. On for every way
// to play but "Just play". Off, the words are still spoken and sent to the live text, and nothing a player needs to see
// is lost (property 107).

const RULES: DirectRules = { options: ['menu-option'], captions: ['summary'], visual: { cleared: 'the ghost clears it', 'story-line': 'a subtitle' }, narration: ['story-'] };
const cmds = (name?: string): OutputCommand[] => [
  { channel: 'sound', senses: ['hearing'], at: 0, role: 'cue', hz: 440, wave: 'sine', gain: 1, pan: 0 },
  { channel: 'speech', senses: ['hearing'], at: 0, text: 'Stone coming', ...(name ? { speaker: { id: 'x', name, pitch: 1, rate: 1, pan: 0 } } : {}) },
  { channel: 'captions', senses: ['sight'], at: 0, text: name ? `${name}: Stone coming` : 'Stone coming' },
];
const direct = (subtitles: boolean): Profile => ({ ...defaultProfile(), controls: 'direct', setupDone: true, subtitles });
const scan = (subtitles: boolean): Profile => ({ ...defaultProfile(), controls: 'scan', setupDone: true, subtitles });

describe('the Subtitles setting', () => {
  it('is on by default, and a profile saved before it existed gets it on', () => {
    expect(defaultProfile().subtitles).toBe(true);
    const old = JSON.parse(serialiseProfile(defaultProfile())) as Record<string, unknown>;
    delete old.subtitles;
    expect(parseProfile(JSON.stringify(old)).subtitles).toBe(true);
    expect(parseProfile(serialiseProfile({ ...defaultProfile(), subtitles: false })).subtitles).toBe(false);
  });

  it('the first-run choices: off for Just play, on for Play by sight, Play by sound and One button', () => {
    const after = (id: string): boolean => applySetup(defaultProfile(), id)!.profile.subtitles;
    expect(after('setup:just-play')).toBe(false);
    expect(after('setup:sight')).toBe(true);
    expect(after('setup:sound')).toBe(true);
    expect(after('setup:one-button')).toBe(true);
    // More time changes only the pace, so it keeps what was there.
    expect(applySetup({ ...defaultProfile(), subtitles: false }, 'setup:time')!.profile.subtitles).toBe(false);
  });

  it('Keep it simple turns subtitles on, and Subtitles can be turned off on its own afterwards', () => {
    const simple = profileEntries(() => defaultProfile(), ['simple'])[0]!;
    const on = applySetting({ ...applySetup(defaultProfile(), 'setup:just-play')!.profile }, simple.id, 1);
    expect(on.simple && on.subtitles).toBe(true);
    const sub = profileEntries(() => on, ['subtitles'])[0]!;
    expect(sub).toMatchObject({ kind: 'setting', name: 'Subtitles' });
    expect(applySetting(on, sub.id, 1).subtitles).toBe(false);
    expect(applySetting(on, sub.id, 1).simple).toBe(true);
  });

  it('is on the Display page of Settings, so it can be reached with one switch', () => {
    expect(pagedSettingIds()).toContain('subtitles');
    expect(settingsPage('display', { profile: () => defaultProfile() }).entries.some((e) => e.id === 'profile:subtitles')).toBe(true);
  });
});

describe('subtitles in forDirect', () => {
  it('on, with direct controls, a character\'s line and a line the game keeps are subtitled; a description of an action still is not', () => {
    expect(forDirect('walk-relic', cmds('Mabel'), direct(true), RULES).find((c) => c.channel === 'captions')).toMatchObject({ text: 'Mabel: Stone coming' });
    expect(forDirect('summary', cmds(), direct(true), RULES).find((c) => c.channel === 'captions')).toMatchObject({ text: 'Stone coming' });
    expect(forDirect('obstacle', cmds(), direct(true), RULES).some((c) => c.channel === 'captions')).toBe(false);
  });

  it('off, no caption keeps its words in either controls, and the voice and the live text keep them', () => {
    for (const p of [direct(false), scan(false)]) {
      for (const name of [undefined, 'Mabel']) {
        const out = forDirect('summary', cmds(name), p, RULES);
        expect(out.some((c) => c.channel === 'captions')).toBe(false);
        expect(out.find((c) => c.channel === 'speech')).toMatchObject({ text: 'Stone coming' });
        expect(out.some((c) => c.channel === 'sound')).toBe(true);
      }
    }
  });

  it('off, a countdown keeps its pip with no words', () => {
    const beat: OutputCommand[] = [{ channel: 'captions', senses: ['sight'], at: 0, text: 'Two', pip: 2 }];
    expect(forDirect('countdown-beat', beat, scan(false), RULES)).toEqual([{ channel: 'captions', senses: ['sight'], at: 0, text: '', pip: 2 }]);
    expect(withoutSubtitles(beat)).toEqual([{ channel: 'captions', senses: ['sight'], at: 0, text: '', pip: 2 }]);
  });

  it('on, scan mode is untouched', () => {
    expect(forDirect('menu-option', cmds(), scan(true), RULES)).toEqual(cmds());
  });
});

describe('property 107: subtitles off keeps what the player needs visible', () => {
  const kit = createKit({
    events: {
      cleared: { say: 'Cleared', caption: 'Cleared!', sound: { hz: 600, wave: 'sine' } },
      'story-line': { say: 'Once upon a time', caption: 'Once upon a time' },
      'fall-note': { say: 'Too late', caption: 'Too late', sound: { hz: 200, wave: 'sine' } },
    },
  });
  const render = (event: SemanticEvent, profile: Profile): OutputCommand[] => kit.render(event, profile);

  it('a form besides the subtitle is kept; a form that is only a subtitle is nothing', () => {
    expect(formBesidesSubtitle('the ghost falls, and the reason is a subtitle')).toBe('the ghost falls');
    expect(formBesidesSubtitle("subtitle with Mabel's name")).toBe('');
  });

  it('passes when every event has a picture, a HUD mark or a pip, and the story lines are narration', () => {
    const r = subtitlesOffKeepSight([{ type: 'cleared', at: 0 }, { type: 'story-line', at: 0 }], render, RULES, defaultProfile());
    expect(r, r.counterexample).toMatchObject({ id: 107, pass: true });
  });

  it('fails, naming the event, when its only form is the subtitle', () => {
    const r = subtitlesOffKeepSight([{ type: 'fall-note', at: 0 }], render, { ...RULES, visual: { ...RULES.visual, 'fall-note': 'the reason as a subtitle' } }, defaultProfile());
    expect(r.pass).toBe(false);
    expect(r.counterexample).toMatch(/'fall-note' has nothing to see/);
  });
});
