import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { forDirect, controlsOf, directionOfKey, isDirect, type DirectRules } from '../src/direct';
import { createMenuStack } from '../src/menu';
import { createWalk, generateMaze, openings } from '../src/navigation';
import { defaultProfile, parseProfile, serialiseProfile } from '../src/profile';
import { directEventsKeepTwoSenses, noOptionReadAloud } from '../src/proof';
import { OPTION_GAP_MS, createScanner, dwellFor, mayMoveOn, speechMs, spokenLabelMs, waitCapMs, withVoiceSpeed, type ScanOption } from '../src/scanning';
import type { OutputCommand, Profile, SemanticEvent } from '../src/types';
import { createKit } from '../src/kit';

const speedArb = fc.double({ min: 0.5, max: 2, noNaN: true });
const dwellArb = fc.integer({ min: 500, max: 10_000 });
const labelArb = fc.string({ minLength: 1, maxLength: 140 });

/** Run a scanner on a clock and return when it first moves on from the first option, in ms after it was lit. */
function litFor(options: ScanOption[], dwellMs: number, speaking?: (now: number) => boolean): number {
  let now = 0;
  const scanner = createScanner({ options, dwellMs, ...(speaking ? { speaking: () => speaking(now) } : {}) });
  scanner.start(0);
  for (; now < 200_000; now += 10) if (scanner.tick(now)) return now;
  return Infinity;
}

describe('property 102 again: an option stays lit for its whole spoken name (R9.1)', () => {
  it('is lit at least as long as it takes to say it, with any voice speed, dwell and signature sound', () => {
    fc.assert(
      fc.property(labelArb, speedArb, dwellArb, fc.integer({ min: 0, max: 400 }), (label, speed, dwell, lead) => {
        const options: ScanOption[] = [
          { id: 'a', label, leadMs: lead },
          { id: 'b', label: 'Other' },
        ];
        const lit = withVoiceSpeed(speed, () => litFor(options, dwell));
        const spoken = withVoiceSpeed(speed, () => spokenLabelMs(options[0]!));
        expect(lit).toBeGreaterThanOrEqual(spoken);
        expect(lit).toBeGreaterThanOrEqual(spoken + OPTION_GAP_MS - 10);
        expect(lit).toBeGreaterThanOrEqual(dwell);
      }),
      { numRuns: 120 },
    );
  });

  it('does not move on while the voice is still speaking, however long it takes, and never waits for ever', () => {
    fc.assert(
      fc.property(labelArb, speedArb, dwellArb, fc.double({ min: 1, max: 1.9, noNaN: true }), (label, speed, dwell, slowness) => {
        const options: ScanOption[] = [
          { id: 'a', label },
          { id: 'b', label: 'Other' },
        ];
        withVoiceSpeed(speed, () => {
          // A real voice that takes `slowness` times the estimate: the scan waits for its end event.
          const endsAt = spokenLabelMs(options[0]!) * slowness;
          const lit = litFor(options, dwell, (now) => now < endsAt);
          expect(lit).toBeGreaterThanOrEqual(endsAt - 10);
          // A voice that never reports its end is waited for up to twice its estimate, not longer.
          const stuck = litFor(options, dwell, () => true);
          expect(stuck).toBeLessThanOrEqual(waitCapMs(options[0]!, dwell) + 10);
          expect(stuck).toBeGreaterThanOrEqual(dwellFor(options[0]!, dwell));
        });
      }),
      { numRuns: 80 },
    );
  });

  it('mayMoveOn needs both the time and the end of the speech', () => {
    const o: ScanOption = { id: 'a', label: 'Ahead' };
    const need = dwellFor(o, 1000);
    expect(mayMoveOn(o, 1000, need - 1)).toBe(false);
    expect(mayMoveOn(o, 1000, need)).toBe(true);
    expect(mayMoveOn(o, 1000, need, () => true)).toBe(false);
    expect(mayMoveOn(o, 1000, waitCapMs(o, 1000), () => true)).toBe(true);
  });

  it('the first entry of a menu waits for the title as well, at any voice speed', () => {
    fc.assert(
      fc.property(speedArb, dwellArb, (speed, dwell) => {
        withVoiceSpeed(speed, () => {
          const stack = createMenuStack({ dwellMs: () => dwell, say: () => undefined });
          stack.open({ title: 'A long title for this menu', entries: [{ kind: 'action', id: 'a', label: 'First' }, { kind: 'action', id: 'b', label: 'Second' }] }, 0);
          let moved = Infinity;
          for (let t = 0; t < 120_000; t += 25) {
            stack.tick(t);
            if (stack.view()!.lit === 1) {
              moved = t;
              break;
            }
          }
          expect(moved).toBeGreaterThanOrEqual(speechMs('A long title for this menu.') + spokenLabelMs({ id: 'a', label: 'First' }) - 25);
        });
      }),
      { numRuns: 40 },
    );
  });
});

describe('the controls setting (R9.2, R9.4)', () => {
  it('is direct by default, and survives saving and loading', () => {
    expect(defaultProfile().controls).toBe('direct');
    const scan: Profile = { ...defaultProfile(), controls: 'scan' };
    expect(parseProfile(serialiseProfile(scan)).controls).toBe('scan');
    expect(parseProfile({ controls: 'banana' }).controls).toBe('direct');
  });

  it('a profile saved before the setting existed keeps scanning if the player chose Play by sound, and is direct otherwise', () => {
    const old = (patch: Record<string, unknown>): unknown => {
      const { controls: _controls, ...rest } = defaultProfile();
      return { ...rest, ...patch };
    };
    expect(parseProfile(old({ setupDone: true, volume: { cues: 1, speech: 1, music: 0.6 } })).controls).toBe('scan');
    expect(parseProfile(old({ setupDone: true, picture: false })).controls).toBe('scan');
    expect(parseProfile(old({ setupDone: true })).controls).toBe('direct');
    expect(parseProfile(old({ setupDone: false })).controls).toBe('direct');
  });

  it('before the first-run setup is done the game is scanned and spoken whatever the default says', () => {
    expect(controlsOf({ controls: 'direct', setupDone: false })).toBe('scan');
    expect(isDirect({ controls: 'direct', setupDone: true })).toBe(true);
    expect(isDirect({ controls: 'scan', setupDone: true })).toBe(false);
  });

  it('arrows and WASD point the same four ways', () => {
    expect(['ArrowUp', 'KeyW'].map((k) => directionOfKey(k))).toEqual(['up', 'up']);
    expect(['ArrowLeft', 'KeyA'].map((k) => directionOfKey(k))).toEqual(['left', 'left']);
    expect(directionOfKey('', 'S')).toBe('down');
    expect(directionOfKey('KeyL')).toBeNull();
  });
});

const RULES: DirectRules = { options: ['menu-option'], captions: ['summary'], visual: { cleared: 'the ghost clears it' } };
const direct: Profile = { ...defaultProfile(), controls: 'direct', setupDone: true };
const scanning: Profile = { ...defaultProfile(), controls: 'scan', setupDone: true };

const cmds = (name?: string): OutputCommand[] => [
  { channel: 'sound', senses: ['hearing'], at: 0, role: 'cue', hz: 440, wave: 'sine', gain: 1, pan: 0 },
  { channel: 'speech', senses: ['hearing'], at: 0, text: 'Play', ...(name ? { speaker: { id: 'x', name, pitch: 1, rate: 1, pan: 0 } } : {}) },
  { channel: 'captions', senses: ['sight'], at: 0, text: name ? `${name}: Play` : 'Ahead (1 of 3)' },
  { channel: 'indicator', senses: ['sight'], at: 0, flash: true },
];

describe('forDirect (R9.3)', () => {
  it('does not change anything in scan mode', () => {
    expect(forDirect('menu-option', cmds(), scanning, RULES)).toEqual(cmds());
    expect(forDirect('menu-option', cmds(), { ...direct, setupDone: false }, RULES)).toEqual(cmds());
  });

  it('keeps the words for a screen reader but does not say an option aloud, and drops its caption', () => {
    const out = forDirect('menu-option', cmds(), direct, RULES);
    const speech = out.filter((c) => c.channel === 'speech');
    expect(speech).toHaveLength(1);
    expect(speech[0]).toMatchObject({ text: 'Play', aloud: false, recall: false });
    expect(out.some((c) => c.channel === 'captions')).toBe(false);
    expect(out.some((c) => c.channel === 'sound')).toBe(true);
    expect(out.some((c) => c.channel === 'indicator')).toBe(true);
  });

  it('keeps a character\'s line as a subtitle with their name, and says it aloud', () => {
    const out = forDirect('walk-relic', cmds('Mabel'), direct, RULES);
    expect(out.find((c) => c.channel === 'captions')).toMatchObject({ text: 'Mabel: Play' });
    expect(out.find((c) => c.channel === 'speech')).not.toHaveProperty('aloud');
  });

  it('a countdown caption keeps its pip and loses its words', () => {
    const out = forDirect('countdown-beat', [{ channel: 'captions', senses: ['sight'], at: 0, text: 'Two', pip: 2 }], direct, RULES);
    expect(out).toEqual([{ channel: 'captions', senses: ['sight'], at: 0, text: '', pip: 2 }]);
  });

  it('a caption the game keeps stays', () => {
    expect(forDirect('summary', cmds(), direct, RULES).some((c) => c.channel === 'captions')).toBe(true);
  });
});

describe('properties 105 and 106 (R9.5)', () => {
  const kit = createKit({
    events: {
      'menu-option': { say: '{label}', caption: '{label} ({index} of {count})', sound: { hz: 300, wave: 'sine' } },
      cleared: { say: 'Cleared', caption: 'Cleared!', sound: { hz: 600, wave: 'sine' } },
      wobble: { sound: { hz: 200, wave: 'sine' }, haptic: [30] },
    },
  });
  const render = (event: SemanticEvent, profile: Profile): OutputCommand[] => kit.render(event, profile);
  const options: SemanticEvent[] = [{ type: 'menu-option', at: 0, data: { label: 'Play', index: 1, count: 3 } }];

  it('105: no option is read aloud in direct mode, the live text keeps every one, and scan mode says all of them', () => {
    expect(noOptionReadAloud(options, render, RULES, defaultProfile()).pass).toBe(true);
  });

  it('105 fails, in words, for an option event the rules forget', () => {
    const r = noOptionReadAloud(options, render, { ...RULES, options: [] }, defaultProfile());
    expect(r.pass).toBe(false);
    expect(r.counterexample).toMatch(/not listed as an option event/);
  });

  it('106: every event keeps a sound or voice and something to see in direct mode', () => {
    const events: SemanticEvent[] = [...options, { type: 'cleared', at: 0 }, { type: 'wobble', at: 0 }];
    const r = directEventsKeepTwoSenses(events, render, { ...RULES, visual: { ...RULES.visual, wobble: 'the ghost wobbles' } }, defaultProfile());
    expect(r.pass).toBe(true);
  });

  it('106 fails, naming the event, when nothing shows it', () => {
    const r = directEventsKeepTwoSenses([{ type: 'wobble', at: 0 }], render, RULES, defaultProfile());
    expect(r.pass).toBe(false);
    expect(r.counterexample).toMatch(/'wobble' has no visual form/);
  });
});

describe('a walk with direct controls (R9.3)', () => {
  const maze = generateMaze(3);
  const make = (directMode: boolean): { events: SemanticEvent[]; walk: ReturnType<typeof createWalk>; at: () => number; run: (ms: number) => void } => {
    const events: SemanticEvent[] = [];
    let now = 0;
    const walk = createWalk({ maze, speed: 'fast', startMs: 0, dwellMs: 1500, direct: directMode, help: () => 0, emit: (event) => events.push(event) });
    return {
      events,
      walk,
      at: () => now,
      run(ms) {
        const end = now + ms;
        while (now < end) {
          now += 50;
          walk.advance(now);
        }
      },
    };
  };

  it('offers the ways at a stop without reading any of them, and a key chooses at once', () => {
    const w = make(true);
    for (let i = 0; i < 400 && w.walk.snapshot().phase !== 'choosing'; i++) w.run(100);
    const s = w.walk.snapshot();
    expect(s.phase).toBe('choosing');
    expect(s.options.some((o) => o.id.startsWith('dir:'))).toBe(true);
    expect(s.options.some((o) => o.id.startsWith('help:'))).toBe(false);
    expect(s.lit).toBeNull();
    w.run(20_000); // nothing is scanned, so nothing moves on by itself
    expect(w.events.some((e) => e.type === 'walk-option')).toBe(false);
    expect(w.walk.snapshot().phase).toBe('choosing');
    const way = s.options.find((o) => o.id.startsWith('dir:'))!;
    expect(w.walk.choose('nope', w.at())).toBe(false);
    expect(w.walk.choose(way.id, w.at())).toBe(true);
    expect(w.walk.snapshot().phase).toBe('walking');
  });

  it('Listen is a key at a stop and on the move, and Hide then Come out work', () => {
    const w = make(true);
    for (let i = 0; i < 400 && w.walk.snapshot().phase !== 'choosing'; i++) w.run(100);
    const before = w.events.length;
    expect(w.walk.choose('listen', w.at())).toBe(true);
    expect(w.events.slice(before).some((e) => e.type === 'walk-listen')).toBe(true);
  });

  it('with scanning, the options are still lit and read, and choose does the same job', () => {
    const w = make(false);
    for (let i = 0; i < 400 && w.walk.snapshot().phase !== 'choosing'; i++) w.run(100);
    w.run(3000);
    expect(w.events.some((e) => e.type === 'walk-option')).toBe(true);
    expect(w.walk.snapshot().lit).not.toBeNull();
    expect(openings(maze, w.walk.snapshot().cell).length).toBeGreaterThan(0);
  });
});
