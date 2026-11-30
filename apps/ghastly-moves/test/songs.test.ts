import { describe, expect, it } from 'vitest';
import { BEAT_MAPS, SONGS, SOURCES, bossTrack, countdownMultiple } from '../src/songs';

describe('recorded songs and their beat maps', () => {
  it('every stage has its own recording, with a beat map, and the seven are all different', () => {
    expect(SONGS).toHaveLength(7);
    expect(new Set(SOURCES.map((s) => s.file)).size).toBe(7);
    for (const s of SOURCES) expect(BEAT_MAPS.some((m) => m.file === s.file), s.file).toBe(true);
  });

  it('the countdown beat is a multiple of the music beat and the first downbeat is level time 0', () => {
    for (const s of SONGS) {
      expect([0.5, 1, 2, 4], s.song.name).toContain(s.track.k);
      expect(s.beat).toBeCloseTo(s.track.k * s.track.musicBeat, 5);
      expect(s.track.musicBeat * s.track.bpm).toBeCloseTo(60, 3);
      expect(s.track.at0).toBeGreaterThanOrEqual(s.track.loopFrom - 1e-9);
    }
  });

  it('picks the multiple nearest 0.4 s, never under 0.34 s', () => {
    expect(countdownMultiple(0.5)).toBe(1);
    expect(countdownMultiple(0.7)).toBe(0.5);
    expect(countdownMultiple(0.2)).toBe(2);
    expect(countdownMultiple(0.12)).toBe(4);
  });

  it('a boss fight plays the same recording from its most intense stretch, inside the recording', () => {
    SONGS.forEach((s, i) => {
      const t = bossTrack(i, 30);
      expect(t.file).toBe(s.track.file);
      expect(t.k).toBe(s.track.k);
      expect(t.at0).toBeGreaterThanOrEqual(t.loopFrom - 1e-9);
      expect(t.at0).toBeLessThan(t.loopTo);
    });
  });
});
