import { describe, expect, it } from 'vitest';
import { SHAKE_MAX_PX, SHAKE_MAX_SCALE, shakeAt, shakeGentle, trackNotes, validateTrack, type TrackSpec } from '../src';
import { cuesAudible, trackClearOfCues } from '../src';
import type { OutputCommand } from '../src/types';

const beats = [0.36, 0.4, 0.42];

describe('screen shake (property 28)', () => {
  it('passes its proof at every tempo', () => {
    expect(shakeGentle(beats).pass).toBe(true);
  });

  it('never moves more than the cap, in any setting, boss fight or drop', () => {
    for (const shake of ['gentle', 'full'] as const) {
      for (let t = 0; t < 12; t += 0.01) {
        const s = shakeAt(t, 0.4, { shake, reducedMotion: false, boss: true, drop: true, dropHit: true });
        expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(SHAKE_MAX_PX);
        expect(s.scale).toBeLessThanOrEqual(1 + SHAKE_MAX_SCALE);
      }
    }
  });

  it('is zero with reduced motion or the setting off, and a boss fight is clearly stronger', () => {
    const peak = (o: Parameters<typeof shakeAt>[2]) => Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(shakeAt(i * 0.01, 0.4, o).y)));
    expect(peak({ shake: 'full', reducedMotion: true })).toBe(0);
    expect(peak({ shake: 'off', reducedMotion: false })).toBe(0);
    expect(peak({ shake: 'gentle', reducedMotion: false, boss: true })).toBeGreaterThan(peak({ shake: 'gentle', reducedMotion: false }) * 1.4);
  });

  it('bumps once a beat, on the beat, and stands still at a take-off', () => {
    let rises = 0;
    let before = 0;
    for (let i = 0; i < 800; i++) {
      const y = shakeAt(i * 0.01, 0.4, { shake: 'full', reducedMotion: false }).y;
      if (before < 0.5 && y >= 0.5) rises++;
      before = y;
    }
    expect(rises).toBe(20); // 8 s at 0.4 s a beat
    expect(shakeAt(0.4 * 5 + 0.02, 0.4, { shake: 'full', reducedMotion: false, presses: [2] }).y).toBe(0);
  });
});

describe('an electronic track', () => {
  const spec: TrackSpec = {
    name: 'test edm',
    rootHz: 110,
    scale: [0, 3, 5, 7, 10, 12],
    bass: ['0-0-0-0-'],
    melody: ['2-3-4-3-'],
    kick: ['X.x.X.x.'],
    snare: ['..X...X.'],
    clap: ['..x...x.'],
    ohat: ['.x.x.x.x'],
    hat: ['x.x.x.x.'],
    arp: ['01230123'],
    chords: ['024'],
    chordGate: ['.x.x.x.x'],
    chordVoice: 'supersaw',
    melodyVoice: 'supersaw',
    leadUnison: 7,
    bassVoice: 'wobble',
    bassWobbleSlots: 2,
    kickVoice: 'kick808',
    snareVoice: 'snap',
    pump: 0.5,
    drums: true,
    bed: true,
    build: { bars: 2 },
  };
  const sounds = (cmds: readonly OutputCommand[]) => cmds.filter((c): c is Extract<OutputCommand, { channel: 'sound' }> => c.channel === 'sound');
  const bar = (extra: object, from = 0) => sounds(trackNotes(spec, { from, to: from + 1.6, tension: 0.1, level: 1, mono: false, slot: 0.2, quiet: [], ...extra }));

  it('is valid, with a pump on the kick and a wobble on the bass', () => {
    expect(() => validateTrack(spec)).not.toThrow();
    const notes = bar({ energy: 1 });
    expect(notes.find((n) => n.shape?.voice === 'kick808')?.shape?.pump).toBe(0.5);
    expect(notes.find((n) => n.shape?.voice === 'wobble')?.shape?.wobbleHz).toBeCloseTo(1 / 0.4);
    expect(notes.some((n) => n.shape?.voice === 'supersaw' && n.shape.unison === 7)).toBe(true);
  });

  it('rises into a drop and hits on it', () => {
    const build = bar({ energy: 0.15, partBar: 1, partBars: 2, nextEnergy: 1, prevEnergy: 0.5 });
    expect(build.some((n) => n.shape?.voice === 'riser')).toBe(true);
    expect(build.some((n) => n.shape?.voice === 'sawriser')).toBe(true);
    const drop = bar({ energy: 1, partBar: 0, partBars: 8, nextEnergy: 0.15, prevEnergy: 0.15 });
    expect(drop.some((n) => n.shape?.voice === 'impact')).toBe(true);
    expect(drop.some((n) => n.shape?.voice === 'downlifter')).toBe(true);
    const later = bar({ energy: 1, partBar: 3, partBars: 8, nextEnergy: 0.15, prevEnergy: 0.15 });
    expect(later.some((n) => n.shape?.voice === 'impact')).toBe(false);
  });

  it('stays under the beeps', () => {
    const cue: OutputCommand = { channel: 'sound', senses: ['hearing'], at: 0.2, role: 'cue', hz: 330, wave: 'square', gain: 0.35, pan: 0 };
    const all = [cue, ...trackNotes(spec, { from: 0, to: 6, tension: 0.9, level: 1, mono: false, slot: 0.2, quiet: [[0, 0.5]], energy: 1, partBar: 0, partBars: 8, nextEnergy: 1, prevEnergy: 0.15 })];
    expect(trackClearOfCues(all).counterexamples ?? []).toEqual([]);
    expect(cuesAudible(all).counterexamples ?? []).toEqual([]);
  });
});
