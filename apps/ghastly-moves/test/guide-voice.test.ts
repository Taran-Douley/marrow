import { describe, expect, it } from 'vitest';
import { numberWords, pieceKey, segment, type OutputCommand, type SemanticEvent } from '@marrow/skeleton';
import { createGhastlyKit } from '../src/kit';
import { createMenuVoice } from '../src/spoken';
import { STAGES } from '../src/stages';
import { BOSS_LORE } from '../src/guide';

/** Every piece and whole line the game records for a kit, as the voice script would find them. */
function recorded(kit: ReturnType<typeof createGhastlyKit>): Map<string, string> {
  const script = kit.clipScript();
  return new Map([...script.lines.map((l) => l.text), ...script.pieces.map((p) => p.text)].map((t) => [pieceKey(t), t]));
}
const speech = (kit: ReturnType<typeof createGhastlyKit>, event: SemanticEvent, simple = false): string[] =>
  kit.render(event, { ...kit.newProfile(), simple }).flatMap((c: OutputCommand) => (c.channel === 'speech' ? [c.text] : []));

describe('the guide speaks to Wick', () => {
  it('a fall says the reason first, then what to learn, in the guide\u2019s words', () => {
    const kit = createGhastlyKit(3);
    const say = (data: Record<string, unknown>) => speech(kit, { type: 'fall-reason', at: 0, data } as SemanticEvent)[0];
    expect(say({ reason: 'early', explain: 'Wait for the fourth hum.' })).toBe('Too early, Wick. Wait for the fourth hum.');
    expect(say({ reason: 'early', again: true, attempt: 3 })).toBe('Too early, Wick. Attempt 3.');
    expect(say({ reason: 'wrong', explain: kit.lesson!.explainWrong!(7) })).toMatch(/^Not that one, Wick\. 7 is not a multiple of 3\./);
  });

  it('a boss intro tells what the guide heard about the keeper, then the rule, then how many hits', () => {
    for (const stage of STAGES) {
      const kit = createGhastlyKit(stage, { boss: true });
      const [line] = speech(kit, { type: 'boss-intro', at: 0, data: { boss: stage.boss.name, need: 9, prompt: kit.lesson!.prompt } } as SemanticEvent);
      expect(line, stage.boss.name).toContain(BOSS_LORE[stage.boss.name]!);
      expect(line).toMatch(/Hit 9 times to win\.$/);
    }
  });
});

describe('menu asides', () => {
  const lit = (id: string, label: string, kind: 'action' | 'setting' = 'action') => ({ id, label, kind });

  it('play the first time an entry is lit, and not again', () => {
    const voice = createMenuVoice();
    expect(voice(lit('play', 'Play'), false)).toBe('Play The road is waiting, Wick.');
    expect(voice(lit('play', 'Play'), false)).toBe('Play');
  });

  it('play again when a setting\u2019s value changes, once for each value', () => {
    const voice = createMenuVoice();
    const music = (v: string) => lit('profile:music', `Music: ${v}`, 'setting');
    expect(voice(music('Full'), false)).toBe('Music: Full The keepers will hear us coming.');
    expect(voice(music('Full'), false)).toBe('Music: Full');
    expect(voice(music('Quiet'), false)).toBe('Music: Quiet Softly now.');
    expect(voice(music('Full'), false)).toBe('Music: Full');
  });

  it('are left out entirely with Keep it simple on', () => {
    const voice = createMenuVoice();
    expect(voice(lit('play', 'Play'), true)).toBe('Play');
  });
});

describe('every line can be recorded', () => {
  it('no line is left on the browser voice, except none: every slot has its values or its pieces', () => {
    for (const stage of STAGES) for (const boss of [false, true]) expect(createGhastlyKit(stage, { boss }).clipScript().browserVoice, `${stage.name} ${boss}`).toEqual([]);
  });

  it('every lesson sentence, for every number, is stitched from recorded pieces', () => {
    for (const stage of STAGES) {
      for (const boss of [false, true]) {
        const kit = createGhastlyKit(stage, { boss });
        const have = recorded(kit);
        const [lo, hi] = kit.lesson!.values;
        for (let v = lo; v <= hi; v++) {
          // A wrong press is on a number that is not in the rule, a miss on one that is.
          const text = kit.lesson!.isTarget(v) ? `It slipped by, Wick. ${kit.lesson!.explainMiss?.(v)}` : `Not that one, Wick. ${kit.lesson!.explainWrong?.(v)}`;
          expect(segment(text, have), `${stage.name}: ${text}`).not.toBeNull();
        }
      }
    }
  });

  it('the stage, boss and result lines are stitched from recorded pieces', () => {
    for (const stage of STAGES) {
      const kit = createGhastlyKit(stage, { boss: true });
      const have = recorded(kit);
      const events: [string, Record<string, unknown>][] = [
        ['summary', { rank: 'S', score: 1460, scoreWords: numberWords(1460), right: 12, total: 12 }],
        ['stage-clear', { place: stage.name, right: 11, total: 12, rank: 'A', boss: stage.boss.name }],
        ['boss-intro', { boss: stage.boss.name, need: 9, prompt: kit.lesson!.prompt }],
        ['boss-won', { boss: stage.boss.name, item: stage.boss.item.name, blurb: stage.boss.item.blurb }],
        ['boss-lost', { boss: stage.boss.name, hits: 4, need: 9 }],
        ['run-stats', { attempt: 12, percent: 63, best: 88 }],
        ['story-menu', { where: 'No items yet, Wick. Next: stage 1, Pumpkin Patch.' }],
      ];
      for (const [type, data] of events) {
        for (const simple of [false, true]) {
          for (const text of speech(kit, { type, at: 0, data } as SemanticEvent, simple)) {
            expect(segment(text, have), `${type}: ${text}`).not.toBeNull();
          }
        }
      }
    }
  });
});
