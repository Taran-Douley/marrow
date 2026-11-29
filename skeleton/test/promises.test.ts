import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  GATE_MIN_VOICE_SPEED,
  GENTLE_FLOOR_DB,
  GENTLE_RISE_DB,
  GENTLE_SCARE_FILTER_HZ,
  GENTLE_SCARE_GAIN,
  GentleBus,
  RUN_BAND,
  RUN_PROFILES,
  VOICE_PROOF_SPEEDS,
  applySetting,
  charactersApart,
  createKit,
  defaultProfile,
  envelopeOf,
  estimateRunMs,
  generateMaze,
  gentleLoudness,
  maxRiseDb,
  mergeProfile,
  oneThingAtATime,
  oneThingInHouse,
  profileEntries,
  rawRiseDb,
  runBandAt,
  screenChangeShare,
  softSound,
  speechMs,
  timingAtEveryVoiceSpeed,
  proofResult,
  type Character,
  type OutputCommand,
  type Song,
} from '../src';
import { parseProfile } from '../src/profile';
import { createSoundPlayer, type AudioContextLike } from '../src/adapters/web/sound';

// Tasks 5 and 6 of simple-and-voices: Gentle scares (R5) and the four promises (R6), each a property with a
// plain-English counterexample. Proof ids: 24 one thing at a time, 25 characters apart, 26 timing at every voice
// speed, 27 gentle loudness.

const sound = (at: number, gain: number, seconds: number, role: 'cue' | 'effect' | 'music' = 'effect'): OutputCommand => ({
  channel: 'sound',
  senses: ['hearing'],
  at,
  role,
  hz: 440,
  wave: 'sine',
  gain,
  pan: 0,
  shape: { seconds },
});

describe('R5.1 Gentle scares is a setting, on by default with Keep it simple', () => {
  it('is off by default, and a profile saved with Keep it simple but before this setting reads it as on', () => {
    expect(defaultProfile().gentleScares).toBe(false);
    expect(parseProfile(JSON.stringify({ ...defaultProfile(), simple: true, gentleScares: undefined })).gentleScares).toBe(true);
    expect(parseProfile(JSON.stringify({ ...defaultProfile(), simple: true, gentleScares: false })).gentleScares).toBe(false);
    expect(parseProfile('{"gentleScares": 3}').gentleScares).toBe(false);
  });

  it('turning Keep it simple on in the scanned menu turns it on; it is its own entry and can be turned off again', () => {
    const entry = profileEntries(() => defaultProfile(), ['gentle'])[0]!;
    expect(entry.kind).toBe('setting');
    let p = applySetting(defaultProfile(), 'profile:simple', 1);
    expect(p).toMatchObject({ simple: true, gentleScares: true });
    p = applySetting(p, 'profile:gentle', 0);
    expect(p).toMatchObject({ simple: true, gentleScares: false });
    expect(applySetting(defaultProfile(), 'profile:gentle', 1)).toMatchObject({ simple: false, gentleScares: true });
  });
});

describe('R5.2 R5.4 R5.5 a scare is softer, and says and shows the same', () => {
  const kit = createKit({
    events: {
      shriek: { say: 'It heard you.', caption: 'It heard you!', scare: true, sound: { hz: 880, wave: 'square', gain: 0.9, role: 'effect', shape: { filterHz: 3800, seconds: 0.6 } }, haptic: [100] },
      chime: { say: 'A chime.', caption: 'Chime', sound: { hz: 880, wave: 'sine', gain: 0.9, shape: { seconds: 0.6 } } },
    },
  });
  kit.defineObstacle('grave', { width: [0.16, 0.3] });

  it('softSound caps the gain and the brightness, and twice is the same as once', () => {
    const soft = softSound({ gain: 0.9, shape: { filterHz: 3800, filterTo: 2000 } });
    expect(soft.gain).toBe(GENTLE_SCARE_GAIN);
    expect(soft.shape.filterHz).toBe(GENTLE_SCARE_FILTER_HZ);
    expect(soft.shape.filterTo).toBe(GENTLE_SCARE_FILTER_HZ);
    expect(softSound(soft)).toEqual(soft);
  });

  it('property: for any profile, only the sound of a scare changes; its words, caption, touch and timing stay', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.double({ min: 0, max: 100, noNaN: true }), (simple, at) => {
        const plain = mergeProfile(defaultProfile(), { simple });
        const gentle = { ...plain, gentleScares: true };
        const a = kit.render({ type: 'shriek', at }, plain);
        const b = kit.render({ type: 'shriek', at }, gentle);
        const without = (cs: OutputCommand[]) => cs.filter((c) => c.channel !== 'sound');
        expect(without(b)).toEqual(without(a));
        expect(b.map((c) => c.at)).toEqual(a.map((c) => c.at));
        const sa = a.find((c) => c.channel === 'sound')!;
        const sb = b.find((c) => c.channel === 'sound')!;
        if (sa.channel !== 'sound' || sb.channel !== 'sound') throw new Error('no sound');
        expect(sb.gain).toBeLessThan(sa.gain);
        expect(sb.shape?.filterHz).toBeLessThanOrEqual(GENTLE_SCARE_FILTER_HZ);
        // A sound that is not a scare is left as it was.
        expect(kit.render({ type: 'chime', at }, gentle)).toEqual(kit.render({ type: 'chime', at }, plain));
      }),
      { numRuns: 200 },
    );
  });

  it('the fall bonk is softer, and the reason is still said', () => {
    const plain = kit.render({ type: 'fall-reason', at: 0, data: { reason: 'early' } });
    const gentle = kit.render({ type: 'fall-reason', at: 0, data: { reason: 'early' } }, { ...kit.newProfile(), gentleScares: true });
    const gain = (cs: OutputCommand[]) => cs.flatMap((c) => (c.channel === 'sound' ? [c.gain] : []))[0]!;
    expect(gain(gentle)).toBeLessThan(gain(plain));
    expect(gentle.filter((c) => c.channel === 'speech')).toEqual(plain.filter((c) => c.channel === 'speech'));
  });

  it('a full-screen change arrives at once normally and over 0.7 s with Gentle scares, and is shown in full after', () => {
    expect(screenChangeShare(0, false)).toBe(1);
    expect(screenChangeShare(0, true)).toBe(0);
    expect(screenChangeShare(100, true)).toBeLessThan(0.1);
    expect(screenChangeShare(700, true)).toBe(1);
    expect(screenChangeShare(-5, true)).toBe(0);
  });
});

describe('27 gentle loudness (R6.4)', () => {
  const soundsArb = fc.array(
    fc.record({
      at: fc.double({ min: 0, max: 8, noNaN: true }),
      gain: fc.double({ min: 0, max: 1, noNaN: true }),
      seconds: fc.double({ min: 0.02, max: 3, noNaN: true }),
      role: fc.constantFrom('cue' as const, 'effect' as const, 'music' as const),
    }),
    { minLength: 1, maxLength: 30 },
  );

  it('property: whatever sounds are played and however they land together, through the bus nothing rises more than 12 dB in 200 ms', () => {
    fc.assert(
      fc.property(soundsArb, fc.constantFrom(0.6, 0.8, 1), (list, rate) => {
        const commands = list.map((s) => sound(s.at, s.gain, s.seconds, s.role));
        const result = gentleLoudness(commands, rate, 'Random sounds');
        // The rise rule always holds; a failure could only be a sound held down by more than 12 dB, said in words.
        expect(result.counterexamples?.filter((c) => /rises/.test(c)) ?? []).toEqual([]);
        for (const c of result.counterexamples ?? []) expect(c).toMatch(/held \d+\.\d dB under its loudness .* so it is \d+\.\d dB too much\./);
      }),
      { numRuns: 200 },
    );
  });

  it('property: the bus never makes a sound louder, and adding sounds one by one gives the same levels as all at once', () => {
    fc.assert(
      fc.property(soundsArb, (list) => {
        const curves = list.map((s) => envelopeOf({ start: s.at, end: s.at + s.seconds, peak: s.gain * 0.35 })).sort((a, b) => a[0]![0] - b[0]![0]);
        const once = new GentleBus(true);
        curves.forEach((c) => once.add(c, true));
        once.settle();
        const each = new GentleBus(true);
        // In any order: the game schedules sounds out of time order too.
        [...curves].reverse().forEach((c) => each.add(c));
        for (const [t, out, asked] of once.levels()) {
          expect(out).toBeLessThanOrEqual(asked + 1e-12);
          expect(each.levelAt(t).out).toBeCloseTo(out, 9);
        }
        expect(maxRiseDb(once.levels().map(([t, out]) => [t, out] as const)).riseDb).toBeLessThanOrEqual(GENTLE_RISE_DB);
      }),
      { numRuns: 200 },
    );
  });

  it('a sound that starts at once from silence and is loud would rise too far without the bus, and is softened with it', () => {
    const loud = [sound(1, 1, 0.5)];
    expect(rawRiseDb(loud)).toBeGreaterThan(GENTLE_RISE_DB);
    expect(gentleLoudness(loud).pass).toBe(true);
  });

  it('counterexample: a sound so loud the bus must hold it down by more than 12 dB fails, in plain words', () => {
    const r = gentleLoudness([sound(2, 1, 0.1)], 1, 'Level 3', { master: 1 });
    expect(r.pass).toBe(false);
    expect(r.id).toBe(27);
    expect(r.counterexample).toMatch(/^Level 3: the effect sound at 440 Hz at 2\.00 s is held 1[23]\.\d dB under its loudness/);
    expect(GENTLE_FLOOR_DB).toBe(-24);
  });

  it('the web player, with Gentle scares on, sends everything through one limited bus whose gain follows the plan', () => {
    const gains: { calls: [string, number, number][] }[] = [];
    let compressors = 0;
    const param = () => {
      const p = { value: 0, calls: [] as [string, number, number][], setValueAtTime: (v: number, t: number) => void p.calls.push(['set', v, t]), linearRampToValueAtTime: (v: number, t: number) => void p.calls.push(['ramp', v, t]), cancelScheduledValues: (t: number) => void p.calls.push(['cancel', 0, t]) };
      return p;
    };
    const ctx: AudioContextLike = {
      currentTime: 0,
      destination: {},
      createOscillator: () => ({ type: '', frequency: param(), connect: () => undefined, start: () => undefined, stop: () => undefined }),
      createGain: () => {
        const gain = param();
        gains.push(gain);
        return { gain, connect: () => undefined };
      },
      createDynamicsCompressor: () => {
        compressors += 1;
        return { threshold: param(), ratio: param(), connect: () => undefined };
      },
    };
    const player = createSoundPlayer(ctx);
    player.gentle(true);
    expect(compressors).toBe(1);
    const bus = gains[0]!;
    player.play(sound(0, 1, 0.5) as never, 1, false);
    const planned = bus.calls.filter((c) => c[0] !== 'cancel');
    expect(planned.length).toBeGreaterThan(2);
    expect(planned.every(([, g]) => g > 0 && g <= 1)).toBe(true);
    // At the start of the loud sound the bus holds it down; it opens up again by the time the sound has been on for a while.
    const at = (t: number) => planned.filter(([, , time]) => time <= t + 1e-9).at(-1)![1];
    expect(at(1.01)).toBeLessThan(0.9);
    player.gentle(false);
    expect(bus.calls.at(-1)).toEqual(['set', 1, 0]);
  });
});

describe('25 characters apart (R6.2)', () => {
  const charArb: fc.Arbitrary<Character> = fc.record({
    name: fc.constantFrom('Ada', 'Bo', 'Cy'),
    pitch: fc.double({ min: 0.5, max: 2, noNaN: true }),
    rate: fc.double({ min: 0.5, max: 2, noNaN: true }),
    pan: fc.double({ min: -1, max: 1, noNaN: true }),
  });

  it('property: two characters pass exactly when they differ in two of pitch (0.1), pace (0.08), position (0.3) and signature', () => {
    fc.assert(
      fc.property(charArb, charArb, (a, b) => {
        const ways = [Math.abs(a.pitch! - b.pitch!) >= 0.1, Math.abs(a.rate! - b.rate!) >= 0.08, Math.abs(a.pan! - b.pan!) >= 0.3].filter(Boolean).length;
        const r = charactersApart({ a, b }, 'Game');
        expect(r.id).toBe(25);
        expect(r.pass).toBe(ways >= 2);
        if (!r.pass) expect(r.counterexample).toMatch(/^Game: .+ and .+ differ only in .+ Their pitch is \d\.\d\d apart \(it needs 0\.1\)/);
      }),
      { numRuns: 300 },
    );
  });

  it('a signature counts as a difference when its wave differs or its pitch is a quarter apart', () => {
    const base: Character = { name: 'A', pitch: 1, rate: 1, pan: 0, signature: { hz: 400, wave: 'sine', ms: 100 } };
    expect(charactersApart({ a: base, b: { ...base, name: 'B', pitch: 1.3, signature: { hz: 400, wave: 'square', ms: 100 } } }).pass).toBe(true);
    expect(charactersApart({ a: base, b: { ...base, name: 'B', pitch: 1.3, signature: { hz: 420, wave: 'sine', ms: 100 } } }).pass).toBe(false);
  });
});

describe('24 one thing at a time (R6.1)', () => {
  const kit = createKit();
  kit.defineObstacle('grave', { width: [0.16, 0.3] });
  kit.defineObstacle('fence', { width: [0.12, 0.24] });

  it('property: every level made for Keep it simple, at every speed, has no two decisions within 2.5 s (200 seeds a speed)', () => {
    for (const speed of ['slow', 'medium', 'fast'] as const) {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
          const r = kit.proveSimple(kit.generate(seed, { simple: { speed } }), speed);
          expect(r.counterexample).toBeUndefined();
        }),
        { numRuns: 200 },
      );
    }
  });

  it('counterexample: the usual level at Fast is too busy for it, said in plain words', () => {
    const usual = kit.generate(7);
    // Two jumps 1.5 running seconds apart: fine for most players, too busy with Keep it simple.
    const busy = { ...usual, obstacles: usual.obstacles.map((o, i) => (i === 1 ? { ...o, start: usual.obstacles[0]!.start + 1.5 } : o)) };
    const r = oneThingAtATime(busy, 'fast', kit.timing, 'Level 7');
    expect(r.pass).toBe(false);
    expect(r.counterexample).toMatch(/^Level 7 at fast: the jump at obstacle \d+ and the jump at obstacle \d+ are \d+ ms apart\. .* so it is \d+ ms too close\.$/);
  });

  it('property: a house walked with Keep it simple never asks within 2.5 s and asks one thing at a stop (30 houses, every speed and dwell)', () => {
    let closest = Infinity;
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000 }), (seed) => {
        let maze;
        try {
          maze = generateMaze(seed, { width: 8, height: 8, relics: 3 });
        } catch {
          return; // no fair house for this seed: the game would not serve it
        }
        for (const speed of ['slow', 'medium', 'fast'] as const) {
          for (const dwellMs of [1500, 2200, 4000]) {
            const r = oneThingInHouse(maze, { speed, dwellMs, playMs: 90_000 });
            expect(r.counterexample).toBeUndefined();
            // The quickest player always takes the first way, so some houses give only a few choices in 90 s; each was judged.
            expect(r.choices).toBeGreaterThanOrEqual(3);
            expect(r.shortestGapMs).toBeGreaterThanOrEqual(2500 - 1e-6);
            closest = Math.min(closest, r.shortestGapMs);
          }
        }
      }),
      { numRuns: 30 },
    );
    // The rule is what holds the walk back: the quickest player meets it, not by chance.
    expect(closest).toBeLessThan(2600);
  });
});

describe('26 timing at every voice speed (R6.3)', () => {
  const gateSong: Song = { name: 'Gates', sections: [{ name: 'Intro', bars: 2, feel: 'rest' }, { name: 'Two paths', bars: 12, feel: 'busy', move: 'switch', kinds: ['gate'] }] };
  const lesson = { title: 'Big', prompt: 'Jump on even.', values: [10, 99] as const, isTarget: (v: number) => v % 2 === 0 };
  const kit = createKit({ song: gateSong, lesson, timing: { beat: 0.36 } });
  kit.defineObstacle('gate', { width: [0.16, 0.3] });

  it('the old way failed: at half speed "97 or 98?" takes longer than the countdown at Fast', () => {
    const countdownMs = ((3 * 0.36) / 1) * 1000;
    expect(speechMs('97 or 98?', 0.5)).toBeGreaterThan(countdownMs);
    // The short form, read no slower than three quarters, fits.
    expect(speechMs('97, 98', GATE_MIN_VOICE_SPEED)).toBeLessThanOrEqual(countdownMs);
  });

  it('property: every gate level passes every property at voice speeds 0.5x, 1x and 2x (200 seeds)', () => {
    expect(VOICE_PROOF_SPEEDS).toEqual([0.5, 1, 2]);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
        const r = kit.proveVoiceSpeeds(kit.generate(seed));
        expect(r.id).toBe(26);
        expect(r.counterexample).toBeUndefined();
      }),
      { numRuns: 200 },
    );
  });

  it('below normal speed a gate is spoken in the short form and never slower than three quarters; the caption keeps both numbers', () => {
    const event = { type: 'obstacle-approaching', at: 0, data: { object: 'gate', value: 98, here: 97, move: 'switch' } };
    const said = (voiceSpeed: number) => kit.render(event, mergeProfile(kit.newProfile(), { voiceSpeed })).filter((c) => c.channel === 'speech');
    expect(said(1)[0]).toMatchObject({ text: '97 or 98?', minSpeed: GATE_MIN_VOICE_SPEED });
    expect(said(0.5)[0]).toMatchObject({ text: '97, 98', minSpeed: GATE_MIN_VOICE_SPEED });
    const caption = kit.render(event, mergeProfile(kit.newProfile(), { voiceSpeed: 0.5 })).find((c) => c.channel === 'captions');
    expect(caption).toMatchObject({ text: 'Stay 97 · Switch 98' });
  });

  it('a failure names the voice speed and the property, in plain words', () => {
    const r = timingAtEveryVoiceSpeed((v) => [proofResult(104, 'Gate words in time', v < 1 ? ['Level 2, gate 3: too long.'] : [])]);
    expect(r.pass).toBe(false);
    expect(r.counterexample).toBe('At voice speed 0.5x, property 104 (Gate words in time) fails. Level 2, gate 3: too long.');
  });

  it('the run length band moves with the speech in it: the same at normal speed, longer slower, shorter faster', () => {
    expect(runBandAt(1)).toEqual({ ...RUN_BAND });
    expect(runBandAt(0.5).minMs).toBeGreaterThan(RUN_BAND.minMs);
    expect(runBandAt(0.5).maxMs).toBeGreaterThan(RUN_BAND.maxMs);
    expect(runBandAt(2).minMs).toBeLessThan(RUN_BAND.minMs);
    expect(runBandAt(2).maxMs).toBeLessThan(RUN_BAND.maxMs);
    // And a real house's run really does take longer at a slower voice.
    const maze = generateMaze(3, { width: 8, height: 8, relics: 3 });
    expect(estimateRunMs(maze, { ...RUN_PROFILES[0]!, voiceSpeed: 0.5 })).toBeGreaterThan(estimateRunMs(maze, RUN_PROFILES[0]!));
  });
});
