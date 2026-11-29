import { defaultProfile } from '@marrow/skeleton';
import { describe, expect, it } from 'vitest';
import { MAP_MENU_AREA, drawItem, drawMap, hitMap, mapTargets } from '../src/map';
import { STAGES } from '../src/stages';

// The story map and the items: every state is written in words as well as drawn, and every place and
// socket can be pointed at.

/** A canvas that records the text drawn on it. */
function recorder(): { ctx: CanvasRenderingContext2D; texts: string[] } {
  const texts: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => {
        if (k === 'canvas') return {};
        if (k === 'measureText') return (t: string) => ({ width: t.length * 7 });
        if (k === 'fillText') return (t: string) => texts.push(t);
        return () => undefined;
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

const progress = (n: number) => ({ cleared: STAGES.slice(0, n).map((s) => s.id), best: {} });

describe('the story map', () => {
  it('writes every place with its state in words: cleared, open, not reached yet', () => {
    const { ctx, texts } = recorder();
    drawMap(ctx, defaultProfile(), { progress: progress(3), selected: 4, nowMs: 0, far: { '4': 62 } });
    for (const s of STAGES) expect(texts).toContain(s.name);
    expect(texts.filter((t) => t === 'Cleared')).toHaveLength(3);
    expect(texts).toContain('Open, chosen');
    expect(texts.filter((t) => t === 'Not reached yet')).toHaveLength(3);
    // The card: the rule, the best run and the item it gives.
    expect(texts).toContain('Multiples of 4 or 6');
    expect(texts).toContain('62%');
    expect(texts).toContain('Silver Bell');
    expect(texts).toContain('Items: 3 of 7');
  });

  it('keeps clear of the menu, and still writes the rule under the chosen place', () => {
    const { ctx, texts } = recorder();
    drawMap(ctx, defaultProfile(), { progress: progress(0), selected: 2, nowMs: 0, menu: MAP_MENU_AREA });
    expect(texts).toContain('Multiples of 5');
    for (const t of mapTargets({ menu: MAP_MENU_AREA })) expect(t.x + t.w).toBeLessThanOrEqual(MAP_MENU_AREA.x);
  });

  it('finds the place, the items tab and the sockets under the pointer', () => {
    for (const menu of [null, MAP_MENU_AREA]) {
      const targets = mapTargets({ menu });
      for (const s of STAGES) {
        const t = targets.find((x) => x.key === `stage:${s.id}`)!;
        expect(hitMap({ menu }, t.x + t.w / 2, t.y + t.h / 2)).toBe(`stage:${s.id}`);
      }
      const items = targets.find((x) => x.key === 'items')!;
      expect(hitMap({ menu }, items.x + 4, items.y + 4)).toBe('items');
      const sockets = mapTargets({ menu, view: 'items' });
      expect(sockets.filter((x) => x.key.startsWith('socket:'))).toHaveLength(7);
    }
    expect(hitMap({ menu: MAP_MENU_AREA }, MAP_MENU_AREA.x + 10, MAP_MENU_AREA.y + 10)).toBeNull();
  });

  it('the items view says which are won and which are empty, and who gives the one on the card', () => {
    const { ctx, texts } = recorder();
    drawMap(ctx, defaultProfile(), { progress: progress(2), selected: 3, nowMs: 0, view: 'items', itemFocus: 3 });
    expect(texts.filter((t) => t === 'Won')).toHaveLength(2);
    expect(texts.filter((t) => t === 'Empty')).toHaveLength(5);
    expect(texts).toContain('Witch\u2019s Broom');
    expect(texts.some((t) => /Beat The Moss Witch/.test(t))).toBe(true);
  });

  it('draws every item, owned and empty, in both themes, at HUD and card sizes', () => {
    const { ctx } = recorder();
    for (const s of STAGES) {
      for (const r of [15, 60]) {
        expect(() => drawItem(ctx, s.boss.item.id, 0, 0, r)).not.toThrow();
        expect(() => drawItem(ctx, s.boss.item.id, 0, 0, r, '#14101f', { owned: false, flat: true })).not.toThrow();
      }
    }
  });
});
