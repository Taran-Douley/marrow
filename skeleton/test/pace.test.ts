import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EVENT_TYPES } from '../src/channels';
import { createKit } from '../src/kit';
import { cueTimes, takeoffWindow, type Level } from '../src/level';
import { DEFAULT_PACE } from '../src/run';
import type { SemanticEvent, Speed } from '../src/types';

// Property 110, words before the action: time dilation. When a line the player must act on would not be heard in
// full before the countdown it is about, the level's clock slows smoothly (to DEFAULT_PACE.floor at the lowest, and
// stands still at the countdown's edge only if even that is not enough) and comes back once the words end.
// (1) No countdown begins before the words it waits for have ended.
// (2) Inside every countdown and take-off window the clock runs at its usual pace, so no real-time window is ever
//     shorter than without dilation (it is the same length, or longer where a hold falls inside it).
// (3) The pace eases: it never changes faster than the configured slopes.

function makeKit() {
  const kit = createKit();
  kit.defineObstacle('grave', { width: [0.16, 0.3] });
  kit.defineObstacle('fence', { width: [0.12, 0.24] });
  return kit;
}

/** Every other obstacle becomes a number gate, so there are choices to ask before their countdowns. */
function gated(level: Level): Level {
  return { ...level, obstacles: level.obstacles.map((o, k) => (k % 2 === 1 ? { ...o, value: 30 + k, gate: { here: 10 + k } } : o)) };
}

interface Sample {
  real: number;
  t: number;
  pace: number;
}

function play(seed: number, speed: Speed, wordsMs: number, requests: { at: number; ms: number }[]) {
  const kit = makeKit();
  const level = gated(kit.generate(seed));
  const emitted: { event: SemanticEvent; real: number }[] = [];
  let real = 1000;
  const asked: { real: number; until: number; index: number }[] = [];
  const run = kit.run({
    level,
    speed,
    startReal: real,
    emit: (event) => emitted.push({ event, real }),
    askAhead: true,
    wordsMs: (event) => {
      if (event.type === EVENT_TYPES.ask) asked.push({ real, until: real + wordsMs, index: Number(event.data?.index) });
      return wordsMs;
    },
  });
  const samples: Sample[] = [{ real, t: 0, pace: 1 }];
  const pending = [...requests].sort((a, b) => a.at - b.at);
  const said: { from: number; until: number; t: number }[] = [];
  let frame = 0;
  while (run.snapshot().phase !== 'done' && real < 600_000) {
    // Uneven frames, as a browser gives them.
    real += 8 + ((frame++ * 7) % 11);
    while (pending.length > 0 && pending[0]!.at + 1000 <= real) {
      const r = pending.shift()!;
      said.push({ from: real, until: real + r.ms, t: run.snapshot().t });
      run.slowForWords(real, r.ms);
    }
    run.advance(real);
    // Press at the ideal moment of a target (a gate: always switch), so the level plays through.
    const snap = run.snapshot();
    const o = level.obstacles[snap.obstacle];
    if (o && snap.jumpedAt === null && snap.phase === 'play') {
      const { a, b } = takeoffWindow(o, kit.timing);
      if (snap.t >= (a + b) / 2) run.press(real);
    }
    samples.push({ real, t: run.snapshot().t, pace: run.snapshot().pace });
  }
  return { level, kit, samples, emitted, asked, said, run };
}

/** The first real time at which level time reached `at`. */
const reached = (samples: Sample[], at: number): number => samples.find((s) => s.t >= at)?.real ?? Infinity;

describe('property 110: time dilation for words', () => {
  it('a gate is asked before its countdown, and the countdown waits until the words have ended', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.constantFrom<Speed>('slow', 'medium', 'fast'), fc.integer({ min: 200, max: 4000 }), (seed, speed, ms) => {
        const { level, kit, samples, asked } = play(seed, speed, ms, []);
        const gates = level.obstacles.filter((o) => o.gate).length;
        expect(asked.length).toBeGreaterThanOrEqual(gates);
        for (const ask of asked) {
          const cue1 = cueTimes(level.obstacles[ask.index]!, kit.timing)[0];
          // Sent with the lookahead, the first beep is sent no sooner than lookahead before cue1.
          expect(reached(samples, cue1 - 0.25)).toBeGreaterThanOrEqual(ask.until - 1e-6);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('never slows inside a countdown or a take-off window, so no window is ever shorter in real time', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4000 }),
        fc.constantFrom<Speed>('slow', 'medium', 'fast'),
        fc.integer({ min: 200, max: 3000 }),
        fc.array(fc.record({ at: fc.integer({ min: 0, max: 30_000 }), ms: fc.integer({ min: 100, max: 5000 }) }), { maxLength: 6 }),
        (seed, speed, ms, requests) => {
          const { level, kit, samples } = play(seed, speed, ms, requests);
          const rate = kit.timing.rates[speed];
          for (const o of level.obstacles) {
            const cue1 = cueTimes(o, kit.timing)[0];
            const { b } = takeoffWindow(o, kit.timing);
            for (let k = 1; k < samples.length; k++) {
              const s = samples[k]!;
              const p = samples[k - 1]!;
              // A frame that moved level time inside [first beep's lookahead, window close] ran at the usual pace.
              if (p.t >= cue1 - 0.25 && s.t <= b && s.t > p.t) {
                expect(p.pace).toBe(1);
                expect(s.pace).toBe(1);
                expect(s.t - p.t).toBeLessThanOrEqual(((s.real - p.real) / 1000) * rate + 1e-9);
              }
            }
            // The whole window in real time is never shorter than without dilation.
            const span = reached(samples, b) - reached(samples, cue1);
            if (Number.isFinite(span)) expect(span + 40).toBeGreaterThanOrEqual(((b - cue1) / rate) * 1000);
          }
        },
      ),
      { numRuns: 30 },
    );
  });

  it('words asked for from outside are always heard before the next countdown begins', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4000 }),
        fc.array(fc.record({ at: fc.integer({ min: 0, max: 20_000 }), ms: fc.integer({ min: 100, max: 6000 }) }), { minLength: 1, maxLength: 5 }),
        (seed, requests) => {
          const { level, kit, samples, said } = play(seed, 'medium', 300, requests);
          for (const w of said) {
            // The next countdown that had not begun when the words started.
            const next = level.obstacles.map((o) => cueTimes(o, kit.timing)[0]).find((c) => c - 0.25 - 0.02 > w.t);
            if (next === undefined) continue;
            expect(reached(samples, next - 0.25)).toBeGreaterThanOrEqual(w.until - 1e-6);
          }
        },
      ),
      { numRuns: 30 },
    );
  });

  it('eases: the pace changes no faster than from 1 to the floor in 250 ms, and back in 400 ms', () => {
    const { samples } = play(7, 'medium', 3500, [{ at: 0, ms: 4000 }]);
    const lowest = Math.min(...samples.map((s) => s.pace));
    expect(lowest).toBeLessThan(1);
    expect(lowest).toBeGreaterThanOrEqual(DEFAULT_PACE.floor - 1e-9);
    const down = (1 - DEFAULT_PACE.floor) / DEFAULT_PACE.downMs;
    const up = (1 - DEFAULT_PACE.floor) / DEFAULT_PACE.upMs;
    for (let k = 1; k < samples.length; k++) {
      const dt = samples[k]!.real - samples[k - 1]!.real;
      const change = samples[k]!.pace - samples[k - 1]!.pace;
      expect(change).toBeGreaterThanOrEqual(-down * dt - 1e-9);
      expect(change).toBeLessThanOrEqual(up * dt + 1e-9);
    }
  });

  it('a gate asked ahead is not asked again inside its countdown', () => {
    const { emitted } = play(11, 'medium', 1500, []);
    const kit = makeKit();
    for (const { event } of emitted.filter((e) => e.event.type === EVENT_TYPES.approaching && e.event.data?.here !== undefined)) {
      expect(event.data?.asked).toBe(true);
      const speech = kit.render(event, kit.newProfile()).filter((c) => c.channel === 'speech');
      expect(speech).toEqual([]);
    }
    const ask = emitted.find((e) => e.event.type === EVENT_TYPES.ask)!.event;
    const words = kit.render(ask, kit.newProfile()).find((c) => c.channel === 'speech');
    expect(words && 'text' in words ? words.text : '').toMatch(/^Switch \d+, or stay \d+\.$/);
  });
});
