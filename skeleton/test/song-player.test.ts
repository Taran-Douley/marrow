import { describe, expect, it } from 'vitest';
import { createSongPlayer, songPosition } from '../src/adapters/web/song';

const song = { url: 'a.mp3', at0: 2, loopFrom: 1, loopTo: 11 };

function fixture() {
  const el = {
    currentTime: 0,
    playbackRate: 1,
    paused: true,
    readyState: 4,
    preload: '',
    plays: 0,
    play() {
      this.paused = false;
      this.plays++;
    },
    pause() {
      this.paused = true;
    },
    addEventListener() {},
  };
  const gains: number[] = [];
  const timers: (() => void)[] = [];
  const ctx = {
    currentTime: 0,
    createMediaElementSource: () => ({ connect: () => undefined, disconnect: () => undefined }),
    createGain: () => ({ gain: { value: 0, setTargetAtTime: (v: number) => gains.push(v), cancelScheduledValues: () => undefined }, connect: () => undefined, disconnect: () => undefined }),
  };
  const player = createSongPlayer({ ctx, bus: () => ({}), makeElement: () => el, later: (fn) => timers.push(fn) - 1, cancel: () => undefined });
  return { el, gains, timers, player };
}

describe('a recorded song as a level\'s music', () => {
  it('sits at the recording\'s own clock: level time 0 is at0, and a long level wraps inside the loop', () => {
    expect(songPosition(song, 0)).toBe(2);
    expect(songPosition(song, 3)).toBe(5);
    expect(songPosition(song, 9)).toBeCloseTo(1, 9); // 11 wraps to loopFrom
    expect(songPosition(song, 12)).toBeCloseTo(4, 9);
  });

  it('plays from the level time at the speed rate, fades out and stops while held, then resumes in the right place', () => {
    const { el, gains, timers, player } = fixture();
    player.start(song);
    expect(player.state()).toBe('loading');
    player.sync(0, { held: false, rate: 0.6, volume: 1 });
    expect(player.state()).toBe('playing');
    expect(el.paused).toBe(false);
    expect(el.currentTime).toBe(2);
    expect(el.playbackRate).toBe(0.6);
    expect(gains.at(-1)).toBeGreaterThan(0);
    player.sync(1, { held: true, rate: 0.6, volume: 1 });
    expect(gains.at(-1)).toBe(0);
    timers.forEach((fn) => fn());
    expect(el.paused).toBe(true);
    player.sync(0.5, { held: false, rate: 0.6, volume: 1 });
    expect(el.paused).toBe(false);
    expect(el.currentTime).toBe(2.5); // seeks to the restart point
  });

  it('keeps on the run\'s clock: a small drift is nudged, a big one seeked', () => {
    const { el, player } = fixture();
    player.start(song);
    player.sync(0, { held: false, rate: 1, volume: 1 });
    el.currentTime = 2 + 1 + 0.06; // 60 ms ahead of level time 1
    player.sync(1, { held: false, rate: 1, volume: 1 });
    expect(el.playbackRate).toBeLessThan(1);
    expect(el.currentTime).toBeCloseTo(3.06, 9);
    el.currentTime = 6;
    player.sync(1, { held: false, rate: 1, volume: 1 });
    expect(el.currentTime).toBe(3);
  });

  it('a recording that will not load is failed, so the game plays its coded music', () => {
    const player = createSongPlayer({ ctx: { currentTime: 0 }, bus: () => ({}), makeElement: () => undefined });
    player.start(song);
    expect(player.state()).toBe('failed');
    player.sync(0, { held: false, rate: 1, volume: 1 });
    expect(player.state()).toBe('failed');
  });
});
