import { describe, expect, it } from 'vitest';
import { SHAKE_MAX_PX, contrastRatio, defaultProfile, type Profile } from '@marrow/skeleton';
import { BANNER_PANEL, BOSS_LINES, CUT_MAX_MS, CUT_MS, ENTRANCE, LETTER_TINT, cutFrame, cutOver, cutProgress, cutscene, type CutKind } from '../src/cutscene';
import { bannerSize, plainLettering } from '../src/cutscene-draw';
import { createGhastlyKit } from '../src/kit';
import { drawScene } from '../src/scene';
import { STAGES } from '../src/stages';

// The boss cutscenes: an entrance, a turn at half health and a fall for each of the seven keepers. Short, skippable,
// never inside a countdown (the clock holds), no flashing (property 7) and no more shake than property 28 allows.

const KINDS: readonly CutKind[] = ['entrance', 'phase', 'defeat'];
const looks = STAGES.map((s) => s.boss.look);

/** A canvas that records the text drawn on it and does nothing else. */
function recorder(): { ctx: CanvasRenderingContext2D; texts: string[] } {
  const texts: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, k) => {
        if (k === 'canvas') return {};
        if (k === 'fillText') return (s: string) => texts.push(s);
        if (k === 'measureText') return (s: string) => ({ width: s.length * 12 });
        if (typeof k === 'string' && k.startsWith('create')) return () => ({ addColorStop: () => undefined });
        return () => undefined;
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

describe('the keepers\' lines', () => {
  it('every keeper has an arrogant entrance, a frustrated turn and a frustrated fall, each short and its own', () => {
    for (const look of looks) {
      const lines = BOSS_LINES[look];
      for (const kind of KINDS) {
        expect(lines[kind].length, `${look} ${kind}`).toBeGreaterThan(10);
        expect(lines[kind].length, `${look} ${kind}`).toBeLessThanOrEqual(80);
      }
      expect(ENTRANCE[look]).toBeTruthy();
    }
    const all = looks.flatMap((l) => KINDS.map((k) => BOSS_LINES[l][k]));
    expect(new Set(all).size).toBe(all.length);
  });

  it('each keeper\'s lettering is well over 4.5 to 1 on its banner', () => {
    for (const look of looks) expect(contrastRatio(LETTER_TINT[look], BANNER_PANEL), look).toBeGreaterThanOrEqual(7);
  });

  it('the lettering is the plain face with Keep it simple or high contrast, and large enough to read', () => {
    expect(plainLettering(defaultProfile())).toBe(false);
    expect(plainLettering({ ...defaultProfile(), simple: true })).toBe(true);
    expect(plainLettering({ ...defaultProfile(), theme: 'high-contrast' })).toBe(true);
    expect(bannerSize(defaultProfile())).toBeGreaterThanOrEqual(28);
    expect(bannerSize({ ...defaultProfile(), textScale: 2 })).toBeGreaterThan(bannerSize(defaultProfile()));
  });
});

describe('the scenes\' timing', () => {
  it('each scene is 2 to 4 seconds, and waits for a spoken line no longer than its cap', () => {
    for (const kind of KINDS) {
      expect(CUT_MS[kind]).toBeGreaterThanOrEqual(2000);
      expect(CUT_MS[kind]).toBeLessThanOrEqual(4000);
      const c = cutscene(kind, 'pumpkin', 'The Pumpkin King', 'Pumpkin Patch', 1000);
      expect(cutOver(c, 1000 + CUT_MS[kind] - 1, false)).toBe(false);
      expect(cutOver(c, 1000 + CUT_MS[kind], false)).toBe(true);
      expect(cutOver(c, 1000 + CUT_MS[kind], true)).toBe(false); // the line is still being said
      expect(cutOver(c, 1000 + CUT_MAX_MS, true)).toBe(true);
      expect(cutProgress(c, 1000 + CUT_MS[kind] * 2)).toBe(1);
    }
  });
});

describe('the camera and the glow: no flashing, no more shake than allowed (properties 7 and 28)', () => {
  const sample = (kind: CutKind, look: (typeof looks)[number], o: Parameters<typeof cutFrame>[3]) =>
    Array.from({ length: 1001 }, (_, i) => cutFrame(kind, look, i / 1000, o));

  it('the bump never passes SHAKE_MAX_PX, in any setting', () => {
    for (const look of looks) for (const kind of KINDS) for (const shake of ['gentle', 'full'] as const) {
      for (const f of sample(kind, look, { reducedMotion: false, shake })) expect(Math.hypot(f.shakeX, f.shakeY)).toBeLessThanOrEqual(SHAKE_MAX_PX);
    }
  });

  it('with screen shake off nothing bumps; with reduced motion nothing moves at all', () => {
    for (const look of looks) for (const kind of KINDS) {
      for (const f of sample(kind, look, { reducedMotion: false, shake: 'off' })) expect([f.shakeX, f.shakeY]).toEqual([0, 0]);
      for (const f of sample(kind, look, { reducedMotion: true, shake: 'full' })) {
        expect([f.shakeX, f.shakeY, f.zoom, f.arrive]).toEqual([0, 0, 1, 1]);
      }
    }
  });

  it('every glow rises and falls once a scene: never more than 3 times a second, and never a jump', () => {
    for (const look of looks) for (const kind of KINDS) {
      const glows = sample(kind, look, { reducedMotion: false, shake: 'full' }).map((f) => f.glow);
      let peaks = 0;
      for (let i = 1; i < glows.length - 1; i++) if (glows[i]! > glows[i - 1]! && glows[i]! >= glows[i + 1]! && glows[i]! > 0.1) peaks += 1;
      expect(peaks / (CUT_MS[kind] / 1000), `${look} ${kind}`).toBeLessThanOrEqual(3);
      expect(peaks, `${look} ${kind}`).toBeLessThanOrEqual(1);
      // A step of 1/1000 of the scene (2 to 4 ms) never changes the glow by more than a twentieth: no sudden change.
      for (let i = 1; i < glows.length; i++) expect(Math.abs(glows[i]! - glows[i - 1]!)).toBeLessThan(0.05);
    }
  });

  it('the title card and the banner fade in, and everything is gone by the end', () => {
    for (const kind of KINDS) {
      const f = sample(kind, 'witch', { reducedMotion: false, shake: 'gentle' });
      expect(f[0]!.banner).toBe(0);
      expect(f[600]!.banner).toBeGreaterThan(0.9);
      expect(f[1000]!.banner + f[1000]!.bars + f[1000]!.title).toBeCloseTo(0, 5);
    }
  });
});

describe('drawing the scenes', () => {
  // One rig builds a Path2D, which Node does not have: a stand-in that takes any call is enough here.
  const g = globalThis as { Path2D?: unknown };
  if (g.Path2D === undefined) g.Path2D = class { moveTo(): void {} lineTo(): void {} closePath(): void {} arc(): void {} rect(): void {} ellipse(): void {} quadraticCurveTo(): void {} bezierCurveTo(): void {} };
  const profiles: Profile[] = [defaultProfile(), { ...defaultProfile(), reducedMotion: true }, { ...defaultProfile(), simple: true }, { ...defaultProfile(), theme: 'high-contrast' }];

  for (const stage of STAGES) {
    it(`${stage.boss.name}: every scene draws, with its name on the card and its words beside it`, () => {
      const kit = createGhastlyKit(stage, { boss: true });
      const level = kit.generate(3);
      const boss = { look: stage.boss.look, name: stage.boss.name, health: 4, max: 8, throwAt: -1e9, hurtAt: -1e9, laughAt: -1e9 };
      for (const profile of profiles) {
        for (const kind of KINDS) {
          const { ctx, texts } = recorder();
          const cut = cutscene(kind, stage.boss.look, stage.boss.name, stage.name, 0);
          drawScene(ctx, kit, profile, { snapshot: null, level, nowMs: CUT_MS[kind] * 0.7, falling: false, title: 't', boss, cutscene: { cut, u: 0.7 } });
          // The demonic lettering fills letter by letter, the plain face line by line: either way every letter is there, in order.
          const drawn = texts.join('').replace(/\s/g, '');
          expect(drawn, `${kind}`).toContain(cut.line.replace(/\s/g, ''));
          if (kind === 'entrance') expect(drawn, 'title card').toContain(stage.boss.name.toUpperCase().replace(/\s/g, ''));
        }
      }
    });
  }
});
