import { defaultProfile } from '@marrow/skeleton';
import { describe, expect, it } from 'vitest';
import { createGhastlyKit } from '../src/kit';
import { STAGES } from '../src/stages';
import { AFTER_BOSS, BOSS_ARRIVES, BOSS_RULES, BOSS_THROWS, CONTROLS, ENDING, OPENING, SECRET, STAGE_LINES, afterBossLines, bossLines, controlsVersion, endingLines, openingLines, stageLines } from '../src/story';
import { ENDING_MS, drawEnding, endingLight } from '../src/ui/ending';

// "The Road to the Above" (docs/story.md), built in word for word, every line a fixed line that can be recorded.

const kit = createGhastlyKit(STAGES[0]!);
const script = kit.lineScript();
const everyLine = [
  ...Object.values(OPENING),
  ...Object.values(CONTROLS),
  ...Object.values(SECRET),
  ...Object.values(STAGE_LINES),
  ...Object.values(BOSS_ARRIVES),
  ...Object.values(BOSS_THROWS),
  BOSS_RULES,
  AFTER_BOSS,
  ...Object.values(ENDING),
];

describe('the story lines', () => {
  it('every story line, and its plain-words version, is in the line script as a fixed line said by the narrator', () => {
    for (const text of everyLine) {
      for (const words of [text.full, text.plain]) {
        const line = script.find((l) => l.text === words);
        expect(line, words).toBeDefined();
        expect(line!.template, words).toBe(false);
        expect(line!.from, words).not.toMatch(/said by/);
      }
    }
  });

  it('every boss taunt is a fixed line, so it can be recorded in the boss\'s voice', () => {
    for (const s of STAGES) expect(s.boss.taunt).not.toMatch(/\{\w+\}/);
    expect(STAGES[0]!.boss.taunt).toBe('No little ghost leaves my patch!');
    expect(STAGES[6]!.boss.taunt).toBe('The light of the Above is mine. Take it from me, if you can.');
  });

  it('the stage lines are the stages\' own story text', () => {
    for (const s of STAGES) expect(s.story).toBe(STAGE_LINES[s.id]!.full);
  });

  it('the hero is called Wick in the story', () => {
    expect(OPENING['open-2']!.full).toContain('You are Wick');
    expect(ENDING['end-2']!.full).toContain('Welcome home, Wick.');
  });

  it('a plain-words line is never longer than the usual one', () => {
    for (const t of everyLine) expect(t.plain.length).toBeLessThanOrEqual(t.full.length);
  });
});

describe('which control line you hear', () => {
  it('by sound with the picture off, with one button when scanning, by sight otherwise', () => {
    expect(controlsVersion({ picture: false }, true)).toBe('sound');
    expect(controlsVersion({ picture: false }, false)).toBe('sound');
    expect(controlsVersion({ picture: true }, false)).toBe('switch');
    expect(controlsVersion({ picture: true }, true)).toBe('sight');
    expect(CONTROLS.sight.full).toMatch(/press Space, click, or tap/);
    expect(CONTROLS.switch.full).toMatch(/press your switch/);
    expect(CONTROLS.sound.full).toMatch(/low hum for a grave and a high chime for a fence/);
  });
});

describe('where each part plays', () => {
  it('the opening is the whole story the first time and only the control line after that', () => {
    const profile = defaultProfile();
    const first = openingLines(profile, true, true).map((l) => l.type);
    expect(first).toEqual(['story-open-1', 'story-open-2', 'story-open-3', 'story-open-4', 'story-controls-sight', 'story-secret-1', 'story-secret-2']);
    expect(openingLines(profile, true, false).map((l) => l.type)).toEqual(['story-controls-sight']);
    expect(openingLines({ picture: false }, false, false).map((l) => l.type)).toEqual(['story-controls-sound']);
  });

  it('a stage says its own line, then the invitation', () => {
    expect(stageLines(3, 'Multiples of 3').map((l) => l.type)).toEqual(['story-stage-3', 'story-card']);
  });

  it('after a stage: the result, the boss arrives and speaks, the first boss shows his throws, the rules once, the invitation', () => {
    const result = { place: 'Pumpkin Patch', right: 10, total: 10, rank: 'S' };
    const boss = { name: STAGES[0]!.boss.name, taunt: STAGES[0]!.boss.taunt };
    expect(bossLines(1, result, boss, false).map((l) => l.type)).toEqual(['stage-clear', 'story-boss-1', 'story-taunt', 'story-throws-1', 'story-rules', 'story-fight']);
    expect(bossLines(1, result, boss, true).map((l) => l.type)).toEqual(['stage-clear', 'story-boss-1', 'story-taunt', 'story-throws-1', 'story-fight']);
    expect(bossLines(2, result, boss, true).map((l) => l.type)).toEqual(['stage-clear', 'story-boss-2', 'story-taunt', 'story-fight']);
  });

  it('after a boss: the keeper falls, then the item; the ending is two lines', () => {
    expect(afterBossLines({ boss: 'B', item: 'I', blurb: 'b' }).map((l) => l.type)).toEqual(['story-after', 'boss-won']);
    expect(endingLines().map((l) => l.type)).toEqual(['story-end-1', 'story-end-2']);
  });

  it('every line event renders speech and a caption, in the usual and the plain words', () => {
    for (const type of [...openingLines(defaultProfile(), true, true), ...endingLines(), { type: 'story-after' }].map((l) => l.type)) {
      for (const simple of [false, true]) {
        const out = kit.render({ type, at: 0 }, { ...defaultProfile(), simple });
        expect(out.some((c) => c.channel === 'speech'), type).toBe(true);
        expect(out.some((c) => c.channel === 'captions'), type).toBe(true);
      }
    }
  });

  it('a boss speaks its taunt under its own name', () => {
    const out = createGhastlyKit(STAGES[1]!, { boss: true }).render({ type: 'story-taunt', at: 0, data: { taunt: STAGES[1]!.boss.taunt, boss: STAGES[1]!.boss.name } });
    expect(out.find((c) => c.channel === 'speech')).toMatchObject({ speaker: { id: 'The Bone Warden' } });
  });
});

describe('the ending', () => {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (obj, prop: string) => (prop === 'measureText' ? () => ({ width: 10 }) : prop in obj ? obj[prop] : () => undefined),
    set: (obj, prop: string, v) => ((obj[prop] = v), true),
  }) as unknown as CanvasRenderingContext2D;

  it('the light comes up slowly and once, and is simply there with reduced motion', () => {
    const p = defaultProfile();
    expect(endingLight({ reducedMotion: false }, 0)).toBe(0);
    expect(endingLight({ reducedMotion: false }, ENDING_MS)).toBe(1);
    expect(endingLight({ reducedMotion: true }, 0)).toBe(1);
    // No step between two frames 16 ms apart is larger than a gentle ramp (nothing flashes).
    for (let t = 0; t < ENDING_MS; t += 16) expect(Math.abs(endingLight(p, t + 16) - endingLight(p, t))).toBeLessThan(0.01);
  });

  it('draws at every moment, in both themes, without error', () => {
    for (const theme of ['default', 'high-contrast'] as const) {
      for (const sinceMs of [0, 3000, 9000, ENDING_MS, ENDING_MS * 3]) {
        expect(() => drawEnding(ctx, { ...defaultProfile(), theme }, { sinceMs, nowMs: sinceMs })).not.toThrow();
      }
    }
  });
});
