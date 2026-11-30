import { createInput } from '../../input';
import { withOsPreferences, type OsPreferences } from '../../profile';
import { SIMPLE_MUSIC_DUCK, SIMPLE_QUIET_SHARE, SIMPLE_SPEECH_SHARE } from '../../simple';
import { setVoiceSpeed } from '../../scanning';
import { SIGNATURE_GAP_MS, labelled } from '../../speech';
import type { OutputCommand, Profile, SpeakerView, SpeechTone } from '../../types';

/** Browsers accept pitch and rate from 0.1 to 2 or so; stay well inside. */
const clampTone = (v: number): number => Math.max(0.5, Math.min(2, v));
/** The voice rate a browser gets: the character's pace times the player's voice speed. Browsers accept 0.1 to 10. */
const clampRate = (v: number): number => Math.max(0.25, Math.min(4, v));
import { createHaptics, type Haptics, type RumblePadLike } from './haptics';
import { bindInput, createGamepadPoller, type EventTargetLike, type GamepadLike, type InputHandlers } from './input';
import type { SongStart, SongState } from './song';
import { createSoundPlayer, type AudioContextLike, type SoundOptions, type SoundPlayer } from './sound';
import {
  chooseVoice,
  createSpeaker,
  regionFromElement,
  type BrowserVoiceOptions,
  type ClipHandle,
  type Clips,
  type PlayClip,
  type Speaker,
  type SynthLike,
  type VoiceProvider,
} from './speech';
import { STITCH_OVERLAP_MS } from './voice-manifest';
import { createProfileStore, type ProfileStore, type StorageLike } from './storage';
import { createVisual, drawCaptionBox, type CaptionMode, type Rect, type Visual, type WebStyle } from './visual';

export { createSoundPlayer } from './sound';
export { createSongPlayer, songPosition, SONG_FADE_SECONDS } from './song';
export type { SongStart, SongState } from './song';
export { createGame } from './game';
export type { Game, GameOptions } from './game';
export { fingerprint, registerOffline, serviceWorkerSource } from './offline';
export type { ServiceWorkerOptions } from './offline';
export { chooseVoice, clipsBySlug, createSpeaker, playStitched, regionFromElement, slugOf } from './speech';
export { NARRATOR_BROWSER_VOICES, STITCH_OVERLAP_MS, createVoiceClips, parseManifest } from './voice-manifest';
export type { ManifestClip, VoiceClips, VoiceManifest } from './voice-manifest';
export type { BrowserVoiceOptions, ClipHandle, ClipUrls, Clips, PlayClip, SayHow, SpeakerOptions, VoiceInfo, VoiceProvider } from './speech';
export { createProfileStore } from './storage';
export { bindInput, createGamepadPoller, isControl } from './input';
export { createHaptics } from './haptics';
export { createVisual, drawCaptionBox, drawMenu, DEFAULT_FONT } from './visual';
export {
  DEFAULT_LOOK,
  SERIF,
  clamp,
  drawDefaultBackdrop,
  drawDim,
  drawFlourish,
  drawFrame,
  drawGlyph,
  drawLogo,
  drawMenuScreen,
  drawPrompt,
  drawVignette,
  resolveLook,
  rgba,
} from './ui';
export type { MenuDrawOptions, UiHit, UiLook } from './ui';
export { bindMenuInput, createShell, mirrorSettings } from './shell';
export type { MenuInput, MenuInputOptions, MirrorOptions, Shell, ShellOptions } from './shell';
export type { AudioContextLike, SoundOptions } from './sound';
export type { RegionLike, SynthLike } from './speech';
export type { StorageLike } from './storage';
export type { CaptionMode, WebStyle, Rect, VisualState } from './visual';

interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

/** Everything is injectable, so the adapter can be tested without a browser. */
export interface WebAdapterOptions {
  /** The aria-live region. A screen reader reads whatever is added to it. */
  region: HTMLElement;
  /** Where key and pointer events come from. Default: the window. */
  target?: EventTargetLike;
  /**
   * Keep the keys R ("Say that again") and W ("Where am I? What next?") for those two lines, so a keyboard
   * player can ask at any time. They are then not the switch; every other key still is. Default false.
   */
  helpKeys?: boolean;
  audioContext?: AudioContextLike;
  synth?: SynthLike;
  makeUtterance?: (text: string, volume: number, tone?: SpeechTone, voices?: readonly string[], speed?: number) => unknown;
  storage?: StorageLike;
  storageKey?: string;
  getPads?: () => readonly (GamepadLike & RumblePadLike | null)[];
  vibrate?: (pattern: number[]) => unknown;
  now?: () => number;
  timers?: Timers;
  sound?: SoundOptions;
  /** Fonts and colour overrides for what the kit draws. */
  style?: Partial<WebStyle>;
  /**
   * Who speaks aloud. Leave it out for the best voice the browser has. Plug in
   * your own AI voice (`provider`), your own recordings (`clips`), or choose a
   * browser voice by name (`browser`). The text log is written whichever you pick.
   */
  voice?: {
    provider?: VoiceProvider;
    clips?: Clips;
    /** How a recording is played. Default: a plain audio element. */
    playClip?: PlayClip;
    browser?: BrowserVoiceOptions;
    /**
     * Let each line finish before the next starts. Off by default (the newest line cuts in, best for
     * fast games). Turn it on for story games with long lines. Events choose 'wait', 'cut-in' or
     * 'latest' with `speech` in their presentation.
     */
    queue?: boolean;
    /** Most lines that may wait at once when queueing. Default 3. */
    maxWaiting?: number;
  };
}

/** Play a recording with an audio element. `done` rejects if the file cannot play. */
const playClipWithAudioElement: PlayClip = (url, volume, _pan, speed): ClipHandle => {
  const audio = new Audio(url);
  audio.volume = volume;
  // The player's voice speed: faster or slower, at the same pitch.
  if (speed !== undefined && speed !== 1) {
    audio.playbackRate = speed;
    (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
  }
  let near!: () => void;
  const nearEnd = new Promise<void>((resolve) => (near = resolve));
  // A moment before the end, so the next piece of a stitched line starts with no gap.
  audio.addEventListener('timeupdate', () => {
    if (Number.isFinite(audio.duration) && audio.duration - audio.currentTime <= (STITCH_OVERLAP_MS / 1000) * (audio.playbackRate || 1) + 0.12) near();
  });
  const done = new Promise<void>((resolve, reject) => {
    audio.addEventListener('ended', () => resolve());
    audio.addEventListener('error', () => reject(new Error(`Could not play ${url}`)));
    audio.play().catch(reject);
  });
  return {
    done,
    nearEnd,
    stop() {
      audio.pause();
      audio.currentTime = 0;
    },
  };
};

export interface PerformTiming {
  /** Level time now, in running seconds. */
  now: number;
  /** Running seconds per real second (the speed rate). */
  rate: number;
}

export interface WebAdapter {
  /** Play, say, show and buzz what the channels produced, each at its own moment. */
  perform(commands: readonly OutputCommand[], timing: PerformTiming, profile: Profile): void;
  /** True while the voice is saying a line or has lines waiting. */
  speaking(): boolean;
  /**
   * Say the last spoken line again, with its speaker (signature, voice and name), and show it as a caption.
   * Returns what was said, or null if nothing has been said yet. It changes nothing in the game.
   */
  repeatLast(profile: Profile): { text: string; name?: string | undefined } | null;
  /** Drop everything scheduled but not yet played. Pass `silence` to also stop speech. */
  cancelPending(options?: { silence?: boolean }): void;
  /** Start listening for key, pointer and gamepad presses. Returns a function that stops. */
  bind(handlers: InputHandlers): () => void;
  /** Call once per frame so gamepad buttons count as the switch. */
  poll(): void;
  /** Browsers allow sound only after a gesture: call this from the first press. */
  unlock(): void;
  /** Muffle the music with a low-pass (after a fall), or open it up again. Only the music: cues and speech stay clear. */
  muffleMusic(on: boolean): void;
  /** Duck the music while a line is spoken (call each frame with `speaking()`; it only acts when the answer changes). */
  duckMusic(on: boolean): void;
  /**
   * Play a recorded song as the music of a level. While it plays (or loads), the coded music is left out, except a boss's
   * doom layer, which plays on top. If it cannot load, `songState()` says 'failed' and the coded music plays as before.
   * `duck` is the share the music drops to while a line is spoken.
   */
  startSong(song: SongStart & { duck?: number }): void;
  /** Fade the song out and stop it. */
  stopSong(): void;
  /** Call each frame with the level time: keeps the song on the run's clock, and holds it while the level is held. */
  syncSong(t: number, o: { held: boolean; rate: number }, profile: Profile): void;
  songState(): SongState;
  loadProfile(): Profile | null;
  saveProfile(profile: Profile): void;
  osPreferences(): OsPreferences;
  /** Merge OS preferences (reduced motion, contrast) into a profile. */
  withOsPreferences(profile: Profile): Profile;
  readonly visual: Visual;
  /** The caption: the full `box` with countdown pips (play, the default), or a slim subtitle `line` (title, menus, map, pause). */
  drawCaptionBox(ctx: CanvasRenderingContext2D, profile: Profile, rect: Rect, mode?: CaptionMode): void;
  now(): number;
  dispose(): void;
}

export function createWebAdapter(options: WebAdapterOptions): WebAdapter {
  const now = options.now ?? (() => performance.now());
  const timers: Timers = options.timers ?? {
    set: (fn, ms) => setTimeout(fn, ms),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };

  // Browser pieces are created only when first needed, and only if they exist.
  let audio: SoundPlayer | undefined;
  const getAudio = (): SoundPlayer | undefined => {
    if (audio) return audio;
    const ctx = options.audioContext ?? (typeof AudioContext !== 'undefined' ? new AudioContext({ latencyHint: 'playback' }) : undefined);
    if (ctx) {
      audio = createSoundPlayer(ctx, options.sound);
      audio.gentle(gentleNow);
    }
    return audio;
  };

  const synth: SynthLike | undefined =
    options.synth ?? (typeof speechSynthesis !== 'undefined' ? speechSynthesis : undefined);
  const speaker: Speaker = createSpeaker({
    region: regionFromElement(options.region),
    synth,
    makeUtterance:
      options.makeUtterance ??
      ((text, volume, tone, voices, speed) => {
        const u = new SpeechSynthesisUtterance(text);
        u.volume = volume;
        const own = options.voice?.browser ?? {};
        // A character's preferred voices come first; the game's choice and the best voice follow.
        const prefs: BrowserVoiceOptions = voices ? { ...own, names: [...voices, ...(own.names ?? [])] } : own;
        // Most browsers ship a plain robotic voice and a natural one. Take the natural one.
        const installed = speechSynthesis.getVoices?.() ?? [];
        const best = chooseVoice(installed, prefs, typeof navigator !== 'undefined' ? navigator.language : 'en');
        const real = best && installed.find((v) => v.name === best.name && v.lang === best.lang);
        if (real) {
          u.voice = real;
          u.lang = real.lang;
        }
        if (prefs.rate !== undefined) u.rate = prefs.rate;
        if (prefs.pitch !== undefined) u.pitch = prefs.pitch;
        // A character's voice is relative to the player's chosen voice.
        if (tone?.rate !== undefined) u.rate = clampTone((own.rate ?? 1) * tone.rate);
        if (tone?.pitch !== undefined) u.pitch = clampTone((own.pitch ?? 1) * tone.pitch);
        // The player's voice speed, on top of the character's pace (Requirement 3.2).
        if (speed !== undefined && speed !== 1) u.rate = clampRate((u.rate || 1) * speed);
        return u;
      }),
    provider: options.voice?.provider,
    clips: options.voice?.clips,
    playClip: options.voice?.playClip ?? (typeof Audio !== 'undefined' ? playClipWithAudioElement : undefined),
    queue: options.voice?.queue,
    maxWaiting: options.voice?.maxWaiting,
    timers,
  });

  const storage: StorageLike | undefined = options.storage ?? safeLocalStorage();
  const store: ProfileStore = createProfileStore(storage, options.storageKey);
  const visual = createVisual();
  const getPads = options.getPads ?? (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : []));
  const haptics: Haptics = createHaptics({
    vibrate: options.vibrate ?? (typeof navigator !== 'undefined' && navigator.vibrate ? (p) => navigator.vibrate(p) : undefined),
    getPads,
    schedule: (fn, ms) => (ms <= 0 ? fn() : timers.set(fn, ms)),
  });

  const machine = createInput({ helpKeys: options.helpKeys === true });
  let handlers: InputHandlers | undefined;
  const poller = createGamepadPoller(getPads, machine, {
    onPress: () => handlers?.onPress(),
    onEscape: () => handlers?.onEscape(),
    onNav: (direction) => handlers?.onNav?.(direction) ?? false,
  });

  const pending = new Set<unknown>();
  const later = (delayMs: number, fn: () => void): void => {
    if (delayMs < 1) return fn();
    const handle = timers.set(() => {
      pending.delete(handle);
      fn();
    }, delayMs);
    pending.add(handle);
  };

  /** The sound a character makes before a line, played when it is the line's turn, through Web Audio so it can be placed. */
  const signatureOf = (who: SpeakerView, profile: Profile, rate: number): (() => number) | undefined => {
    const sig = who.signature;
    if (!sig) return undefined;
    return () => {
      getAudio()?.play(
        {
          channel: 'sound',
          senses: ['hearing'],
          at: 0,
          role: 'effect',
          hz: sig.hz,
          wave: sig.wave,
          gain: (sig.gain ?? 0.5) * profile.volume.speech,
          pan: profile.mono ? 0 : who.pan,
          shape: { seconds: sig.ms / 1000, ...(sig.hzTo !== undefined ? { hzTo: sig.hzTo } : {}) },
        },
        0,
        profile.mono,
        rate,
      );
      return Math.round(sig.ms) + SIGNATURE_GAP_MS;
    };
  };

  let unbind: (() => void) | undefined;
  let ducking = false;
  let songDuck: number | undefined;
  let simpleNow = false;
  /** Gentle scares: told to the sound player when it is made, and again whenever the profile changes. */
  let gentleNow = false;

  /** Tell the estimates and the sound how the player plays: their voice speed and Keep it simple. */
  const follow = (profile: Profile): Profile => {
    setVoiceSpeed(profile.voiceSpeed);
    simpleNow = profile.simple;
    gentleNow = profile.gentleScares;
    audio?.gentle(gentleNow);
    return profile;
  };

  /**
   * Keep it simple, in sound (Requirement 1.8): music and ambience play quieter, and while a line is
   * spoken the softer sounds step back too. Cues, rewards and the approach tone are never touched.
   */
  const quieter = <C extends OutputCommand>(cmd: C, profile: Profile): C => {
    if (!profile.simple || cmd.channel !== 'sound') return cmd;
    if (cmd.role === 'music' || cmd.role === 'ambience') return { ...cmd, gain: cmd.gain * SIMPLE_QUIET_SHARE };
    if (cmd.role === 'effect' && speaker.busy()) return { ...cmd, gain: cmd.gain * SIMPLE_SPEECH_SHARE };
    return cmd;
  };

  return {
    perform(commands, timing, profile) {
      follow(profile);
      for (const cmd of commands) {
        const delayMs = Math.max(0, ((cmd.at - timing.now) / timing.rate) * 1000);
        switch (cmd.channel) {
          case 'sound':
            // A recorded song is the music: the coded music steps aside, but a boss's doom layer plays on top of it.
            if (cmd.role === 'music' && cmd.shape?.layer !== 'doom' && (audio?.song.state() === 'loading' || audio?.song.state() === 'playing')) break;
            getAudio()?.play(quieter(cmd, profile), delayMs / 1000, profile.mono, timing.rate);
            break;
          case 'speech':
            later(delayMs, () =>
              speaker.say(cmd.text, {
                // A line the game marks aloud: false (an option label in direct mode) is only written to the live text.
                aloud: profile.voice && cmd.aloud !== false,
                volume: profile.volume.speech,
                mode: cmd.mode,
                key: cmd.key,
                tone: cmd.tone,
                // A line may set the slowest it is read at (a gate's numbers), whatever the player's voice speed.
                speed: cmd.minSpeed !== undefined ? Math.max(profile.voiceSpeed, cmd.minSpeed) : profile.voiceSpeed,
                ...(cmd.recall === false ? { recall: false } : {}),
                ...(cmd.speaker
                  ? {
                      voices: cmd.speaker.voices,
                      pan: profile.mono ? 0 : cmd.speaker.pan,
                      name: cmd.speaker.name,
                      before: signatureOf(cmd.speaker, profile, timing.rate),
                    }
                  : {}),
              }),
            );
            break;
          case 'captions':
            later(delayMs, () => visual.caption(cmd.text, cmd.pip));
            break;
          case 'indicator':
            later(delayMs, () => visual.indicator(cmd.flash, now()));
            break;
          case 'haptics':
            later(delayMs, () => haptics.buzz(cmd.pattern));
            break;
        }
      }
    },
    speaking: () => speaker.busy(),
    repeatLast(profile) {
      follow(profile);
      const said = speaker.repeat();
      if (said) visual.caption(labelled(said.text, said), undefined);
      return said;
    },
    cancelPending({ silence = false } = {}) {
      for (const handle of pending) timers.clear(handle);
      pending.clear();
      audio?.cancelAll();
      if (silence) speaker.silence();
    },
    bind(h) {
      handlers = h;
      const target: EventTargetLike | undefined =
        options.target ?? (typeof window !== 'undefined' ? (window as unknown as EventTargetLike) : undefined);
      if (!target) return () => undefined;
      unbind?.();
      unbind = bindInput(target, machine, h);
      return () => {
        unbind?.();
        unbind = undefined;
      };
    },
    poll: () => poller.poll(),
    unlock: () => getAudio()?.unlock(),
    muffleMusic: (on) => getAudio()?.muffle(on),
    duckMusic(on) {
      if (on === ducking) return;
      ducking = on;
      audio?.duck(on, simpleNow ? SIMPLE_MUSIC_DUCK : songDuck);
    },
    startSong(song) {
      songDuck = song.duck;
      getAudio()?.song.start(song);
    },
    stopSong: () => audio?.song.stop(),
    syncSong(t, o, profile) {
      audio?.song.sync(t, { ...o, volume: profile.volume.music * (profile.simple ? SIMPLE_QUIET_SHARE : 1) });
    },
    songState: () => audio?.song.state() ?? 'off',
    loadProfile() {
      const loaded = store.load();
      if (loaded) follow(loaded);
      return loaded;
    },
    saveProfile(profile) {
      follow(profile);
      store.save(profile);
    },
    osPreferences() {
      if (typeof matchMedia === 'undefined') return {};
      return {
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        highContrast: matchMedia('(prefers-contrast: more)').matches,
      };
    },
    withOsPreferences(profile) {
      return follow(withOsPreferences(profile, this.osPreferences()));
    },
    visual,
    drawCaptionBox: (ctx, profile, rect, mode) => drawCaptionBox(ctx, visual.state, profile, rect, now(), options.style, mode),
    now,
    dispose() {
      for (const handle of pending) timers.clear(handle);
      pending.clear();
      audio?.cancelAll();
      speaker.silence();
      unbind?.();
    },
  };
}

function safeLocalStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined; // some browsers throw just for looking at it
  }
}

