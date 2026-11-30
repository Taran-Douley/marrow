// A recorded song as the music of a level. An audio element plays the file, routed through Web Audio into
// the music bus, so the duck under speech, the muffle after a fall and the limiter all apply to it.
//
// The run's clock is the master: each frame, `sync` is told the level time, and the song is kept on
// `at0 + t` (the recording's own clock). The playback rate is the speed rate with the pitch kept, so
// running seconds are recording seconds at every speed and every proof stands as it is. A small drift is
// corrected by nudging the rate a few per cent; a large one by a seek. While the level is held (words,
// a fall, the pause menu) the song fades out over 150 ms and stops, and resumes at the right place.

export interface SongStart {
  /** Where the recording is served from. */
  url: string;
  /** Where in the recording (seconds) level time 0 falls. */
  at0: number;
  /** The recording loops over [loopFrom, loopTo) if the level outlasts it. */
  loopFrom: number;
  loopTo: number;
}

export interface SongSync {
  /** The level stands still: fade the song out and stop it. */
  held: boolean;
  /** Running seconds per real second. */
  rate: number;
  /** 0 to 1, the player's music volume. */
  volume: number;
}

export type SongState = 'off' | 'loading' | 'playing' | 'failed';

export interface SongPlayer {
  /** Begin loading a song for a level. Any song before it is stopped. */
  start(song: SongStart): void;
  /** Fade out and stop. */
  stop(): void;
  /** Call each frame with the level time. It acts on what changed. */
  sync(t: number, o: SongSync): void;
  /** 'failed' means the recording would not load or play: the game falls back to its coded music. */
  state(): SongState;
}

/** The fade in and out when the level holds and resumes. */
export const SONG_FADE_SECONDS = 0.15;
/** A drift under this is left alone, over it the rate is nudged, over SEEK_OVER the song is seeked. */
const NUDGE_OVER = 0.025;
const SEEK_OVER = 0.15;
const NUDGE_MAX = 0.05;
/** The loudest the recording plays at, as a share of the bus: the recordings are mastered loud. */
export const SONG_BASE_GAIN = 0.6;
/** If the recording is not ready in this long, give up on it. */
const LOAD_GIVE_UP_MS = 3500;

/** Where the recording should be, in its own seconds, for a level time. Wraps inside the loop. */
export function songPosition(song: Pick<SongStart, 'at0' | 'loopFrom' | 'loopTo'>, t: number): number {
  const at = song.at0 + t;
  const span = song.loopTo - song.loopFrom;
  if (!(span > 0) || at < song.loopTo) return at;
  return song.loopFrom + ((at - song.loopFrom) % span);
}

interface ElementLike {
  currentTime: number;
  playbackRate: number;
  preservesPitch?: boolean;
  paused: boolean;
  readyState: number;
  preload: string;
  play(): Promise<void> | void;
  pause(): void;
  load?(): void;
  addEventListener(type: string, fn: () => void): void;
  removeAttribute?(name: string): void;
}

interface CtxLike {
  currentTime: number;
  createMediaElementSource?(el: unknown): { connect(node: unknown): unknown; disconnect(): void };
  createGain?(): { gain: { value: number; setTargetAtTime?(v: number, at: number, tc: number): void; cancelScheduledValues?(at: number): void; setValueAtTime?(v: number, at: number): void }; connect(node: unknown): unknown; disconnect(): void };
}

export interface SongPlayerDeps {
  ctx: CtxLike;
  /** The music bus input: where the song joins the rest of the music. */
  bus(): unknown;
  /** Make an audio element (default: `new Audio(url)`). */
  makeElement?(url: string): ElementLike | undefined;
  /** Real-time timers (default: setTimeout). */
  later?(fn: () => void, ms: number): unknown;
  cancel?(handle: unknown): void;
}

export function createSongPlayer(deps: SongPlayerDeps): SongPlayer {
  const { ctx } = deps;
  const later = deps.later ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const make =
    deps.makeElement ??
    ((url: string): ElementLike | undefined => (typeof Audio === 'undefined' ? undefined : (new Audio(url) as unknown as ElementLike)));

  let state: SongState = 'off';
  let song: SongStart | undefined;
  let el: ElementLike | undefined;
  let source: { disconnect(): void } | undefined;
  let gain: ReturnType<NonNullable<CtxLike['createGain']>> | undefined;
  let ready = false;
  let running = false; // the element is playing (or about to)
  let volume = -1;
  let giveUp: unknown;
  let pauseTimer: unknown;

  const fail = (): void => {
    if (state === 'failed') return;
    state = 'failed';
    teardown();
    state = 'failed';
  };

  function teardown(): void {
    if (giveUp !== undefined) cancel(giveUp);
    if (pauseTimer !== undefined) cancel(pauseTimer);
    giveUp = pauseTimer = undefined;
    try {
      el?.pause();
    } catch {
      // Already stopped.
    }
    try {
      source?.disconnect();
      gain?.disconnect();
    } catch {
      // Already disconnected.
    }
    el = undefined;
    source = undefined;
    gain = undefined;
    song = undefined;
    ready = false;
    running = false;
    volume = -1;
    state = 'off';
  }

  const fadeTo = (to: number): void => {
    const g = gain?.gain;
    if (!g) return;
    const now = ctx.currentTime;
    g.cancelScheduledValues?.(now);
    g.setTargetAtTime?.(to, now, SONG_FADE_SECONDS / 3);
    if (!g.setTargetAtTime) g.value = to;
  };

  return {
    start(next) {
      teardown();
      song = next;
      state = 'loading';
      try {
        const element = make(next.url);
        if (!element || !ctx.createMediaElementSource || !ctx.createGain) throw new Error('no song player here');
        element.preload = 'auto';
        element.preservesPitch = true;
        const src = ctx.createMediaElementSource(element);
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(g);
        g.connect(deps.bus());
        el = element;
        source = src;
        gain = g;
        const ok = (): void => {
          if (el === element) ready = true;
        };
        element.addEventListener('canplay', ok);
        element.addEventListener('loadeddata', ok);
        element.addEventListener('error', () => {
          if (el === element) fail();
        });
        if (element.readyState >= 3) ready = true;
        giveUp = later(() => {
          if (el === element && !ready) fail();
        }, LOAD_GIVE_UP_MS);
      } catch {
        fail();
      }
    },
    stop() {
      const element = el;
      if (!element) {
        if (state !== 'failed') state = 'off';
        return;
      }
      fadeTo(0);
      const g = gain;
      const s = source;
      if (giveUp !== undefined) cancel(giveUp);
      giveUp = undefined;
      el = undefined; // the next song gets its own element
      song = undefined;
      ready = false;
      running = false;
      state = 'off';
      later(() => {
        try {
          element.pause();
          s?.disconnect();
          g?.disconnect();
        } catch {
          // Already gone.
        }
      }, SONG_FADE_SECONDS * 1000 + 60);
    },
    sync(t, o) {
      const element = el;
      if (!element || !song || state === 'failed') return;
      if (!ready) return;
      state = 'playing';
      if (o.held) {
        if (running && pauseTimer === undefined) {
          fadeTo(0);
          pauseTimer = later(() => {
            pauseTimer = undefined;
            if (!running) element.pause();
          }, SONG_FADE_SECONDS * 1000 + 30);
          running = false;
        }
        return;
      }
      const want = songPosition(song, t);
      const rate = Math.max(0.25, Math.min(4, o.rate));
      if (!running) {
        // Play, or play again after a hold, from where the level is.
        if (pauseTimer !== undefined) {
          cancel(pauseTimer);
          pauseTimer = undefined;
        }
        try {
          element.currentTime = want;
          element.playbackRate = rate;
          const p = element.play();
          if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => fail());
        } catch {
          fail();
          return;
        }
        running = true;
        volume = -1;
      } else {
        let drift = element.currentTime - want;
        const span = song.loopTo - song.loopFrom;
        if (span > 0) {
          if (drift > span / 2) drift -= span;
          else if (drift < -span / 2) drift += span;
        }
        const size = Math.abs(drift);
        if (size > SEEK_OVER) {
          element.currentTime = want;
          element.playbackRate = rate;
        } else if (size > NUDGE_OVER) {
          element.playbackRate = rate * (1 - Math.max(-NUDGE_MAX, Math.min(NUDGE_MAX, drift * 0.8)));
        } else if (element.playbackRate !== rate) {
          element.playbackRate = rate;
        }
      }
      const v = Math.max(0, Math.min(1, o.volume)) * SONG_BASE_GAIN;
      if (Math.abs(v - volume) > 0.005) {
        volume = v;
        fadeTo(v);
      }
    },
    state: () => state,
  };
}
