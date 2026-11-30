import { defaultProfile, directEventsKeepTwoSenses, forDirect, noOptionReadAloud, subtitlesOffKeepSight, type OutputCommand, type Profile, type ScanOption, type SemanticEvent } from '@marrow/skeleton';
import { describe, expect, it } from 'vitest';
import { OPTION_EVENTS, blipOf, createRadar, directRules, optionFor, pickOfKey, pickOfTap, BLIP_MS } from '../src/direct';
import { keyHints } from '../src/direct-view';
import { createSeanceKit } from '../src/kit';

// R9: Séance Escape with direct controls. Arrows or WASD, a few keys, no scanning and no option read out; sounds shown as
// radar icons, ways out as lit doorways. Everything is still said and written for blind, deafblind and one-switch players.

const kit = createSeanceKit();
const types = kit.events.list();
const rules = directRules(types);
const profile: Profile = { ...defaultProfile(), setupDone: true };
const render = (event: SemanticEvent, p: Profile): OutputCommand[] => kit.render(event, p);

/** One sample of each event the house can send, with data that fills every slot. */
const sample = (type: string): SemanticEvent => ({
  type,
  at: 0,
  data: { label: 'Ahead', index: 1, count: 3, line: 'A line.', caption: 'A caption', summary: 'A summary.', facts: 'f', time: 't', rank: 'S', score: 1, catches: 0, whispers: 1, whisperTotal: 3, relic: 'The key', found: 1, total: 3, left: 2, angle: 45, distance: 0.5, mood: '', name: 'Hall' },
});

describe('property 105: no option is read aloud with direct controls (R9.5)', () => {
  it('the game\'s option events are not said by the built-in voice, and the live text keeps them', () => {
    const options = OPTION_EVENTS.map(sample);
    expect(noOptionReadAloud(options, render, rules, profile)).toMatchObject({ id: 105, pass: true });
  });

  it('with scanning, every option is still said aloud and captioned', () => {
    const scan: Profile = { ...profile, controls: 'scan' };
    for (const type of OPTION_EVENTS) {
      const out = forDirect(type, render(sample(type), scan), scan, rules);
      expect(out.some((c) => c.channel === 'speech' && c.aloud !== false), type).toBe(true);
      expect(out.some((c) => c.channel === 'captions'), type).toBe(true);
    }
  });
});

describe('property 106: every event has a visual form with direct controls (R9.5)', () => {
  it('every event that carries information has a sound or voice, and an icon, the HUD, a doorway or a subtitle', () => {
    const decorative = types.filter((t) => kit.events.presentation(t)?.decorative);
    const result = directEventsKeepTwoSenses(types.map(sample), render, rules, profile, ['atmosphere', ...decorative]);
    expect(result, result.counterexamples?.join('\n')).toMatchObject({ id: 106, pass: true });
  });

  it('property 107: with subtitles off no caption keeps its words, and only the story\'s own lines are left with nothing else to see', () => {
    const decorative = types.filter((t) => kit.events.presentation(t)?.decorative);
    const result = subtitlesOffKeepSight(types.map(sample), render, rules, profile, ['atmosphere', ...decorative]);
    expect(result, result.counterexamples?.join('\n')).toMatchObject({ id: 107, pass: true });
  });

  it('what the radar shows of a sound is where it sounded, nearer the middle the closer it is', () => {
    const radar = createRadar();
    radar.ping('ghost-sense', { angle: 90, distance: 0.2 }, 100);
    radar.ping('exit-sense', { angle: -90, distance: 0.9 }, 120);
    radar.ping('relic-sense-1', { angle: 0, distance: 0.5 }, 140);
    radar.ping('room-event-door-slam', { angle: 180, distance: 0.5 }, 160);
    radar.ping('walk-step', { angle: 10 }, 170); // not a sound the radar shows
    const live = radar.live(200);
    expect(live.map((b) => b.kind).sort()).toEqual(['bell', 'event', 'phantom', 'relic']);
    expect(live.find((b) => b.kind === 'phantom')).toMatchObject({ angle: 90, distance: 0.2 });
    expect(radar.live(160 + BLIP_MS + 1)).toHaveLength(0); // each pulse fades away
  });

  it('the phantom right behind you pulses behind you', () => {
    const radar = createRadar();
    radar.ping('ghost-close', undefined, 0);
    expect(radar.live(10)[0]).toMatchObject({ kind: 'phantom', angle: 180 });
    expect(blipOf('walk-room')).toBeNull();
  });
});

describe('subtitles with direct controls (R9.3)', () => {
  it('Mabel\'s lines are subtitled with her name, and spoken', () => {
    for (const type of ['intro', 'walk-relic', 'walk-hint', 'walk-sealed']) {
      const out = forDirect(type, render(sample(type), profile), profile, rules);
      const caption = out.find((c) => c.channel === 'captions');
      expect(caption && 'text' in caption ? caption.text : '', type).toMatch(/^Mabel: /);
      expect(out.some((c) => c.channel === 'speech' && c.aloud !== false), type).toBe(true);
    }
  });

  it('no description of an action is captioned: no "You step inside", no ways read out, no "A doorway"', () => {
    for (const type of ['walk-start', 'walk-crossing', 'walk-option', 'walk-hide', 'walk-unhide', 'ghost-hunts', 'ghost-lost', 'ghost-close', 'noise-meter-loud', 'room-event-door-slam']) {
      if (!types.includes(type)) continue;
      const out = forDirect(type, render(sample(type), profile), profile, rules);
      expect(out.filter((c) => c.channel === 'captions'), type).toEqual([]);
    }
  });

  it('every sound still plays with direct controls: nothing but captions and option speech is taken away', () => {
    for (const type of types) {
      const scan = render(sample(type), { ...profile, controls: 'scan' });
      const out = forDirect(type, scan, profile, rules);
      for (const channel of ['sound', 'haptics', 'indicator'] as const) {
        expect(out.filter((c) => c.channel === channel), `${type} ${channel}`).toEqual(scan.filter((c) => c.channel === channel));
      }
      expect(out.filter((c) => c.channel === 'speech'), type).toHaveLength(scan.filter((c) => c.channel === 'speech').length);
    }
  });
});

describe('the keys (R9.3)', () => {
  const options: ScanOption[] = [
    { id: 'dir:0', label: 'Ahead', angle: 0 },
    { id: 'dir:3', label: 'Left', angle: -90 },
    { id: 'dir:2', label: 'Turn back', angle: 180 },
    { id: 'listen', label: 'Listen' },
    { id: 'hide', label: 'Hide' },
    { id: 'hint', label: 'Hint' },
  ];

  it('Up or W is ahead, Left or A is left, Right or D is right, Down or S turns back', () => {
    const way = (code: string): string | null => optionFor(pickOfKey(code)!, options);
    expect(way('ArrowUp')).toBe('dir:0');
    expect(way('KeyW')).toBe('dir:0');
    expect(way('ArrowLeft')).toBe('dir:3');
    expect(way('KeyA')).toBe('dir:3');
    expect(way('ArrowRight')).toBeNull(); // no way on that side: nothing happens
    expect(way('KeyD')).toBeNull();
    expect(way('ArrowDown')).toBe('dir:2');
    expect(way('KeyS')).toBe('dir:2');
  });

  it('L listens, H hides (and comes out when hiding), F searches, Q asks for a hint, E asks where you are', () => {
    const choose = (code: string, offered: ScanOption[] = options): string | null => optionFor(pickOfKey(code)!, offered);
    expect(choose('KeyL')).toBe('listen');
    expect(choose('KeyH')).toBe('hide');
    expect(choose('KeyH', [{ id: 'come-out', label: 'Come out' }, { id: 'listen', label: 'Listen' }])).toBe('come-out');
    expect(choose('KeyF')).toBeNull(); // not on offer here
    expect(choose('KeyQ')).toBe('hint');
    expect(pickOfKey('KeyE')).toEqual({ kind: 'where' });
    expect(pickOfKey('KeyZ')).toBeNull();
  });

  it('a tap points the way from the middle of the picture, and the middle listens', () => {
    expect(pickOfTap(100, 270, 960, 540)).toEqual({ kind: 'way', direction: 'left' });
    expect(pickOfTap(900, 270, 960, 540)).toEqual({ kind: 'way', direction: 'right' });
    expect(pickOfTap(480, 40, 960, 540)).toEqual({ kind: 'way', direction: 'up' });
    expect(pickOfTap(480, 520, 960, 540)).toEqual({ kind: 'way', direction: 'down' });
    expect(pickOfTap(480, 270, 960, 540)).toEqual({ kind: 'choice', id: 'listen' });
  });

  it('the key prompts dim what is not on offer', () => {
    const hints = keyHints(options, false);
    expect(hints.find((h) => h.keys === 'F')!.on).toBe(false);
    expect(hints.find((h) => h.keys === 'L')!.on).toBe(true);
    expect(keyHints([{ id: 'come-out', label: 'Come out' }], true).find((h) => h.keys === 'H')).toMatchObject({ action: 'Come out', on: true });
  });
});
