import { describe, expect, it } from 'vitest';
import { GENTLE_SCARE_GAIN, RUN_DWELLS, RUN_SPEEDS, defaultProfile, mergeProfile, oneThingInHouse, screenChangeShare } from '@marrow/skeleton';
import { SCARE_EVENTS, SEANCE_CHARACTERS, createSeanceKit } from '../src/kit';
import { housePromises, serveHouse, STANDARD_SIZE } from '../src/runs';

// Tasks 5 and 6 in Séance Escape: Gentle scares, and the promises proved over the houses the game serves.
// Proof ids 24 one thing at a time, 25 characters apart, 26 timing at every voice speed, 27 gentle loudness.

/** The next `n` houses the game would serve, from seed 1, as the run counter does. */
function served(n: number, simple = false) {
  const out = [];
  let seed = 1;
  for (let i = 0; i < n; i++) {
    const house = serveHouse(seed, STANDARD_SIZE, undefined, { simple })!;
    out.push(house);
    seed = house.seed + 1;
  }
  return out;
}

describe('24 one thing at a time and 26 timing at every voice speed, for 200 served houses', () => {
  const houses = served(200, true);

  it('every house is served with both promises proved, and each was really judged', () => {
    expect(houses).toHaveLength(200);
    for (const h of houses) {
      const results = housePromises(h.maze, `House ${h.seed}`, { lengthProven: true, simple: true });
      expect(results.map((r) => r.id)).toEqual([26, 24]);
      expect(results.filter((r) => !r.pass).map((r) => r.counterexample)).toEqual([]);
    }
  }, 300_000);

  it('R1.2 at every speed and every dwell (1500, 2200, 4000 ms) the quickest player is never asked twice within 2.5 s', () => {
    let closest = Infinity;
    for (const h of houses.slice(0, 40)) {
      for (const speed of RUN_SPEEDS) {
        for (const dwellMs of RUN_DWELLS) {
          const r = oneThingInHouse(h.maze, { speed, dwellMs }, `House ${h.seed}`);
          expect(r.counterexample).toBeUndefined();
          expect(r.choices).toBeGreaterThan(5);
          closest = Math.min(closest, r.shortestGapMs);
        }
      }
    }
    expect(closest).toBeGreaterThanOrEqual(2500 - 1e-6);
    expect(closest).toBeLessThan(2600);
  }, 300_000);
});

describe('25 characters apart (R6.2)', () => {
  it('the narrator and Mabel differ in two ways or more', () => {
    expect(Object.keys(SEANCE_CHARACTERS)).toEqual(['narrator', 'mabel']);
    expect(createSeanceKit().proveCharacters('Séance Escape')).toMatchObject({ id: 25, pass: true });
  });
});

describe('27 gentle loudness and R5 in Séance Escape', () => {
  it('no event, at any Fright, rises more than 12 dB in 200 ms with Gentle scares on, music included', () => {
    for (const fright of ['full', 'gentle', 'off'] as const) {
      for (const chase of [false, true]) {
        const kit = createSeanceKit({ fright, chase });
        const profile = mergeProfile(defaultProfile(), { gentleScares: true });
        expect(kit.proveGentle(undefined, profile, `Fright ${fright}`).counterexample).toBeUndefined();
        expect(kit.proveGentle(undefined, { ...profile, simple: true }, `Fright ${fright}`).counterexample).toBeUndefined();
      }
    }
  }, 300_000);

  it('every scary sound is softer with Gentle scares on, and its words and caption are kept', () => {
    const kit = createSeanceKit({ fright: 'full' });
    const data = { line: 'A door slams.', caption: 'A door slams!', angle: 30, distance: 0.4 };
    expect(SCARE_EVENTS).toEqual(expect.arrayContaining(['caught', 'ghost-hunts', 'ghost-close', 'walk-ritual']));
    for (const type of SCARE_EVENTS) {
      const plain = kit.render({ type, at: 0, data });
      const soft = kit.render({ type, at: 0, data }, { ...kit.newProfile(), gentleScares: true });
      for (const c of soft) if (c.channel === 'sound') expect(c.gain).toBeLessThanOrEqual(GENTLE_SCARE_GAIN);
      expect(soft.filter((c) => c.channel !== 'sound')).toEqual(plain.filter((c) => c.channel !== 'sound'));
    }
  });

  it('the red wash when caught fades in with Gentle scares on instead of appearing at once', () => {
    expect(screenChangeShare(16, true)).toBeLessThan(0.01);
    expect(screenChangeShare(16, false)).toBe(1);
  });
});
