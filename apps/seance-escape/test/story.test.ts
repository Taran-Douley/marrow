import { defaultProfile } from '@marrow/skeleton';
import { describe, expect, it } from 'vitest';
import { createSeanceKit } from '../src/kit';
import { ARRIVAL, CAUGHT_LINES, CHASE, CONTROLS, ESCAPED, LETS_GO, OPENING, RELIC_LINES, SECRET, beatPanel, caughtType, controlsVersion, openingLines, relicLineType } from '../src/story';

// "The Inheritance" (docs/story.md), built in word for word, every line a fixed line that can be recorded.

const kit = createSeanceKit();
const script = kit.lineScript();
const mabelLines = [
  ...Object.values(OPENING),
  ...Object.values(CONTROLS),
  ...Object.values(SECRET),
  ...Object.values(RELIC_LINES),
  CHASE,
  ...Object.values(CAUGHT_LINES),
  ESCAPED.said,
  LETS_GO,
];

describe('the story lines', () => {
  it('every line Mabel says, and its plain-words version, is a fixed line in the script, said by Mabel', () => {
    for (const text of mabelLines) {
      for (const words of [text.full, text.plain]) {
        const line = script.find((l) => l.text === words);
        expect(line, words).toBeDefined();
        expect(line!.template, words).toBe(false);
        expect(line!.from, words).toMatch(/said by mabel/);
      }
    }
  });

  it('the narrator says only the neutral lines: the arrival and the escape', () => {
    for (const words of [ESCAPED.told.full, ESCAPED.told.plain, ...Object.values(ARRIVAL).flatMap((t) => [t.full, t.plain])]) {
      const line = script.find((l) => l.text === words);
      expect(line?.template).toBe(false);
      expect(line?.from).not.toMatch(/said by/);
    }
  });

  it('Mabel\'s lines are subtitled with her name', () => {
    const out = kit.render({ type: 'story-open-1', at: 0 });
    expect(out.find((c) => c.channel === 'captions')).toMatchObject({ text: `Mabel: ${OPENING['open-1']!.full}` });
    expect(out.find((c) => c.channel === 'speech')).toMatchObject({ speaker: { id: 'mabel' } });
  });

  it('the escape is told by the narrator, then Mabel says goodbye', () => {
    const speech = kit.render({ type: 'escaped', at: 0 }).filter((c) => c.channel === 'speech');
    expect(speech.map((c) => ('speaker' in c ? c.speaker?.id : ''))).toEqual(['narrator', 'mabel']);
  });

  it('a plain-words line is never longer than the usual one', () => {
    for (const t of mabelLines) expect(t.plain.length).toBeLessThanOrEqual(t.full.length);
  });
});

describe('which line plays when', () => {
  it('the control line follows how you play: by sound with the picture off, one button when scanning, by sight otherwise', () => {
    expect(controlsVersion({ picture: false }, true)).toBe('sound');
    expect(controlsVersion({ picture: true }, false)).toBe('switch');
    expect(controlsVersion({ picture: true }, true)).toBe('sight');
  });

  it('the opening is whole the first time and only the control line after that', () => {
    const p = defaultProfile();
    const first = openingLines(p, true, true);
    expect(first.map((l) => l.type)).toEqual([
      'story-arrive-1', 'story-arrive-2', 'story-open-1', 'story-open-2', 'story-open-3', 'story-open-3b', 'story-open-4', 'story-controls-sight', 'story-secret-1', 'story-secret-2',
    ]);
    // Five illustrated scenes: the door, Mabel by candlelight, the phantom, the relics on a table, the glowing ways out.
    expect(first.map((l) => l.panel)).toEqual(['door', 'door', 'mabel', 'mabel', 'phantom', 'phantom', 'relics', 'halls', 'halls', 'halls']);
    expect(beatPanel('walk-relic', 2)).toBe('locket');
    expect(beatPanel('walk-ritual')).toBe('bell');
    expect(beatPanel('escaped')).toBe('morning');
    expect(openingLines(p, false, false).map((l) => l.type)).toEqual(['story-controls-switch']);
    expect(openingLines(p, false, false, 'A small house.').map((l) => l.type)).toEqual(['story-controls-switch', 'intro']);
  });

  it('the first, second and third relic have their own lines', () => {
    expect([1, 2, 3].map(relicLineType)).toEqual(['walk-relic-1', 'walk-relic-2', 'walk-relic-3']);
    for (const n of [1, 2, 3]) {
      const out = kit.render({ type: `walk-relic-${n}`, at: 0, data: { relic: 'The Locket', found: n, total: 3 } });
      expect(out.find((c) => c.channel === 'speech')).toMatchObject({ text: RELIC_LINES[n]!.full });
      expect(out.some((c) => c.channel === 'sound')).toBe(true);
    }
  });

  it('the chase line is said at the ritual', () => {
    expect(kit.render({ type: 'walk-ritual', at: 0 }).find((c) => c.channel === 'speech')).toMatchObject({ text: CHASE.full });
  });

  it('the catches are told in turn: the first, the last chance, and the house letting you go', () => {
    expect(caughtType(1, true, 3)).toBe('caught-1');
    expect(caughtType(2, true, 3)).toBe('caught-last');
    expect(caughtType(3, true, 3)).toBe('caught-final');
    expect(caughtType(2, false, 3)).toBe('caught-more');
    expect(caughtType(7, false, 3)).toBe('caught-more');
    const said = (type: string): string => String(kit.render({ type, at: 0 }).find((c) => c.channel === 'speech' && 'text' in c)?.['text' as never] ?? '');
    expect(said('caught-1')).toBe(CAUGHT_LINES.first.full);
    expect(said('caught-last')).toBe(CAUGHT_LINES.last.full);
    expect(said('caught-more')).toBe(CAUGHT_LINES.more.full);
    expect(said('caught-final')).toBe(''); // the house lets you go follows it
    expect(said('story-lets-go')).toBe(LETS_GO.full);
    // Every one still reaches two senses.
    for (const type of ['caught-1', 'caught-last', 'caught-more', 'caught-final']) {
      expect(new Set(kit.render({ type, at: 0 }).flatMap((c) => c.senses)).size, type).toBeGreaterThanOrEqual(2);
    }
  });
});
