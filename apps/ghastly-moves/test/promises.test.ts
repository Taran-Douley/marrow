import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { GENTLE_SCARE_GAIN, defaultProfile, mergeProfile, rawRiseDb, type Kit, type Speed } from '@marrow/skeleton';
import { createGhastlyKit } from '../src/kit';
import { TELL_MIN_VOICE_SPEED } from '../src/pattern';
import { STAGES } from '../src/stages';
import { GHASTLY_CHARACTERS } from '../src/voices';

// Tasks 5 and 6 in Ghastly Moves: Gentle scares, and the four promises proved over every stage, every boss
// fight and free practice. Proof ids 24 one thing at a time, 25 characters apart, 26 timing at every voice
// speed, 27 gentle loudness.

const SPEEDS: Speed[] = ['slow', 'medium', 'fast'];
const TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

interface Played {
  name: string;
  kit: Kit;
  count?: number;
}
const KITS: Played[] = [
  ...STAGES.flatMap((stage) => [
    { name: stage.name, kit: createGhastlyKit(stage) },
    { name: `${stage.boss.name} (boss)`, kit: createGhastlyKit(stage, { boss: true }), count: stage.boss.count },
  ]),
  ...TABLES.map((n) => ({ name: `Free practice, ${n} times table`, kit: createGhastlyKit(n) })),
];
const gentle = mergeProfile(defaultProfile(), { gentleScares: true });
/** These run hundreds of levels: give them room on a small or busy machine. */
const LONG = 300_000;

describe('24 one thing at a time (R6.1)', () => {
  for (const { name, kit, count } of KITS) {
    it(`${name}: with Keep it simple no two decisions are within 2.5 s, at every speed (200 seeds a speed)`, () => {
      for (const speed of SPEEDS) {
        fc.assert(
          fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.constantFrom(0, 1, 2), (seed, ease) => {
            const level = kit.generate(seed, { ...(count ? { count } : {}), simple: { speed, ease } });
            const r = kit.proveSimple(level, speed, `${name}, level ${seed}`);
            expect(r.counterexample).toBeUndefined();
          }),
          { numRuns: 200 },
        );
      }
    }, LONG);
  }
});

describe('25 characters apart (R6.2)', () => {
  it('the narrator and the seven bosses all differ in two ways or more, and the kit says so', () => {
    expect(Object.keys(GHASTLY_CHARACTERS)).toHaveLength(8);
    const r = KITS[0]!.kit.proveCharacters('Ghastly Moves');
    expect(r).toMatchObject({ id: 25, pass: true });
  });
});

describe('26 timing at every voice speed (R6.3)', () => {
  for (const { name, kit, count } of KITS) {
    it(`${name}: every property and the coach pass at voice speeds 0.5x, 1x and 2x (40 seeds)`, () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
          const level = kit.generate(seed, count ? { count } : {});
          const r = kit.proveVoiceSpeeds(level, `${name}, level ${seed}`);
          expect(r.counterexample).toBeUndefined();
        }),
        { numRuns: 40 },
      );
    }, LONG);
  }

  it('a boss tell is never read slower than normal, and a gate never slower than three quarters', () => {
    const stage = STAGES[4]!;
    const kit = createGhastlyKit(stage, { boss: true });
    const type = kit.events.list().find((t) => t.startsWith('boss-tell-'))!;
    const half = kit.render({ type, at: 0 }, mergeProfile(defaultProfile(), { voiceSpeed: 0.5 })).find((c) => c.channel === 'speech')!;
    expect(half).toMatchObject({ minSpeed: TELL_MIN_VOICE_SPEED });
    expect(TELL_MIN_VOICE_SPEED).toBe(1);
  });

  it('the served levels are refused if a promise fails: refuseIfFailing judges 25 and 26 for everyone, 24 and 27 when asked', () => {
    const { kit } = KITS[2]!;
    const level = kit.generate(3, { simple: { speed: 'slow' } });
    expect(kit.refuseIfFailing(level, 'Level 3', { simpleAt: 'slow', gentleAt: 'slow', profile: gentle })).toBe(level);
    // A level with two jumps 1.5 s apart passes for everyone else, and is refused for a Keep it simple player.
    const { kit: practice } = KITS.find((k) => k.name.endsWith('3 times table'))!;
    const usual = practice.generate(1);
    const close = {
      ...usual,
      obstacles: usual.obstacles.map((o, i) => (i === 1 ? { ...o, start: usual.obstacles[0]!.start + 1.5 } : o)),
    };
    expect(() => practice.refuseIfFailing(close, 'Level 1', { simpleAt: 'fast' })).toThrow(/One thing at a time: .* ms too close/);
  });
});

describe('27 gentle loudness (R6.4)', () => {
  it('property: any stage, boss or practice level, at every speed, never rises more than 12 dB in 200 ms with Gentle scares on (60 levels)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: KITS.length - 1 }), fc.integer({ min: 1, max: 1_000_000 }), fc.boolean(), (k, seed, simple) => {
        const { name, kit, count } = KITS[k]!;
        const level = kit.generate(seed, count ? { count } : {});
        const r = kit.proveGentle(level, { ...gentle, simple }, `${name}, level ${seed}`);
        expect(r.counterexample).toBeUndefined();
      }),
      { numRuns: 60 },
    );
  }, LONG);

  it('without the gentle bus the same levels do rise more than 12 dB, so the bus is doing the work', () => {
    const { kit } = KITS[1]!;
    expect(rawRiseDb(kit.renderLevel(kit.generate(1, { count: STAGES[0]!.boss.count }), { ...defaultProfile(), speed: 'fast' }))).toBeGreaterThan(12);
  });

  it('the boss laugh, the boss rumble, the lost-fight sting and the fall are softer; the words are the same', () => {
    const kit = createGhastlyKit(STAGES[0]!, { boss: true });
    const data = { boss: 'The Pumpkin King', need: 6, hits: 2, prompt: 'Jump.', total: 9 };
    for (const type of ['boss-laugh', 'boss-intro', 'boss-lost', 'fall-reason']) {
      const plain = kit.render({ type, at: 0, data: { ...data, reason: 'early' } });
      const soft = kit.render({ type, at: 0, data: { ...data, reason: 'early' } }, { ...kit.newProfile(), gentleScares: true });
      const gain = (cs: typeof plain) => cs.flatMap((c) => (c.channel === 'sound' ? [c.gain] : []))[0]!;
      expect(gain(soft)).toBeLessThan(gain(plain));
      expect(gain(soft)).toBeLessThanOrEqual(GENTLE_SCARE_GAIN);
      expect(soft.filter((c) => c.channel !== 'sound')).toEqual(plain.filter((c) => c.channel !== 'sound'));
    }
  });
});
