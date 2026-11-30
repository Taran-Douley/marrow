import { describe, expect, it } from 'vitest';
import { pieceKey, segment, type OutputCommand, type SemanticEvent } from '@marrow/skeleton';
import { FRIGHTS, createSeanceKit } from '../src/kit';
import { MABEL, MABEL_SIMPLE, SEARCH_LINES, WHISPERS } from '../src/content';
import { createMenuVoice } from '../src/spoken';

const speech = (kit: ReturnType<typeof createSeanceKit>, event: SemanticEvent, simple = false): string[] =>
  kit.render(event, { ...kit.newProfile(), simple }).flatMap((c: OutputCommand) => (c.channel === 'speech' ? [c.text] : []));

describe('Mabel guides the heir', () => {
  it('menu asides play the first time and when a value changes, never with Keep it simple', () => {
    const voice = createMenuVoice();
    const lit = (id: string, label: string, kind: 'action' | 'setting' = 'action') => ({ id, label, kind });
    expect(voice(lit('enter', 'Enter the house'), false)).toBe('Enter the house Come along, dear. The house is waiting.');
    expect(voice(lit('enter', 'Enter the house'), false)).toBe('Enter the house');
    expect(voice(lit('fright', 'Fright: Gentle, softer scares', 'setting'), false)).toBe('Fright: Gentle, softer scares The house will be kinder.');
    expect(voice(lit('fright', 'Fright: Off, no jump scares', 'setting'), false)).toBe('Fright: Off, no jump scares No jump scares at all.');
    expect(voice(lit('guide', 'Sound guide'), true)).toBe('Sound guide');
  });

  it('speaks to the heir as "dear"', () => {
    const kit = createSeanceKit();
    expect(speech(kit, { type: 'walk-hide', at: 0 } as SemanticEvent)[0]).toBe('You hide in the wardrobe, dear. Hold your breath.');
    expect(speech(kit, { type: 'ghost-heard', at: 0 } as SemanticEvent)[0]).toBe('It heard that, dear. It is coming to look.');
  });

  it('records every lit line it can, and names the rest', () => {
    for (const fright of FRIGHTS) {
      const script = createSeanceKit({ fright }).clipScript();
      expect(script.browserVoice, fright).toEqual([]);
    }
  });

  it('builds hints, searches and whispers from recorded pieces', () => {
    const script = createSeanceKit().clipScript();
    const have = new Map([...script.lines.map((l) => l.text), ...script.pieces.map((p) => p.text)].map((t) => [pieceKey(t), t]));
    const texts = [
      MABEL.sealed(2),
      MABEL.hint('relic', 'here', 3),
      MABEL.hint('exit', 'back', 1),
      MABEL_SIMPLE.sealed(1),
      MABEL_SIMPLE.hint('relic', 'here', 4),
      MABEL.relic('The Locket', 1, 3),
      SEARCH_LINES.nothing,
      ...WHISPERS,
    ];
    for (const t of texts) expect(segment(t, have), t).not.toBeNull();
  });
});
