import { describe, expect, it } from 'vitest';
import { HOLDING_EVENTS, NAV_EVENTS, createWalk, generateMaze } from '../src';
import type { SemanticEvent } from '../src/types';

// Words before the action, in the house: while Mabel says something the player must act on (a relic found, the ritual, a
// hint, the sealed door, a listen), the house holds still. No step is taken and the phantom does not move.

describe('the house holds still while Mabel explains', () => {
  it('no step, and no phantom move, until a holding line has been said', () => {
    let checked = 0;
    for (const seed of [3, 8, 21, 55]) {
      const maze = generateMaze(seed, { relics: 3 });
      const events: { event: SemanticEvent; real: number }[] = [];
      let real = 0;
      const LINE_MS = 6000;
      const walk = createWalk({
        maze,
        speed: 'medium',
        startMs: 0,
        dwellMs: 1500,
        emit: (event) => events.push({ event, real }),
        speechMs: (event) => (HOLDING_EVENTS.has(event.type) ? LINE_MS : 0),
        direct: true,
      });
      // Walk on, choosing the first way at every stop, until a holding line is said.
      let held: { real: number } | null = null;
      for (let k = 0; k < 20_000 && !held; k++) {
        real += 20;
        walk.advance(real);
        const s = walk.snapshot();
        if (s.phase === 'choosing') {
          const way = s.options.find((o) => o.id.startsWith('dir:'));
          if (way) walk.choose(way.id, real);
        }
        const hold = events.find((e) => HOLDING_EVENTS.has(e.event.type) && e.event.type !== NAV_EVENTS.start && e.real > 0);
        if (hold) held = { real: hold.real };
      }
      if (!held) continue;
      checked += 1;
      const before = walk.snapshot();
      const count = events.length;
      for (let at = held.real + 20; at < held.real + LINE_MS - 100; at += 20) walk.advance(at);
      const after = walk.snapshot();
      expect(after.steps, `house ${seed}`).toBe(before.steps);
      expect(after.ghost, `house ${seed}`).toEqual(before.ghost);
      expect(events.slice(count).filter((e) => e.event.type === NAV_EVENTS.step || e.event.type === NAV_EVENTS.ghostStep)).toEqual([]);
    }
    expect(checked).toBeGreaterThan(0);
  });
});
