import {
  EVENT_TYPES,
  createChannels,
  createSimpleStrings,
  createStrings,
  phrase,
  renderEvent,
  type AudioOptions,
  type PhraseKey,
} from '../channels';
import { createEventRegistry, type EventRegistry } from '../events';
import { generateLevel, resolveTiming, type Level, type Timing } from '../level';
import { EASE_START, lessonPools, type Lesson } from '../lesson';
import { simpleLevelOptions } from '../simple';
import { gentleLoudness } from '../gentle';
import { SPEEDS } from '../types';
import {
  charactersApart,
  coachInTime,
  oneThingAtATime,
  proofResult,
  timingAtEveryVoiceSpeed,
  LevelRefused,
  eventsReachTwoSenses,
  lessonProperty,
  linesInScript,
  noHoldOrChord,
  noUnsafeFlashing,
  prove,
  themesHaveContrast,
  songProperties,
  pulsesGentle,
  shakeGentle,
  retryInTime,
  type ProofProperty,
  type ProofResult,
} from '../proof';
import { defaultProfile, mergeProfile } from '../profile';
import { validateCharacters } from '../speech';
import { pieceKey, splitTemplate } from '../speech/pieces';
import {
  createRegistry,
  type ObjectDef,
  type ObjectOptions,
  type ObstacleOptions,
  type Registry,
  type Voice,
} from '../registry';
import type { Attempt } from '../log';
import { createRun, maxScore, rankOf, resolveRunSettings, type PaceSettings, type Run, type RunSettingsInput } from '../run';
import { levelEvents } from '../schedule';
import { generateSong, validateSong, type Song } from '../song';
import type {
  Channel,
  ChannelId,
  Character,
  EventPresentation,
  OutputCommand,
  Profile,
  ProfilePatch,
  SemanticEvent,
  Speed,
} from '../types';

/**
 * Every choice the game's developer can make, in one place. Leave out anything
 * you do not want to change. The player's own choices live in the Profile.
 */
export interface KitConfig {
  /** Your jump, beat, gaps and speeds. Default: the values in tech.md. */
  timing?: Partial<Timing>;
  /** Your wording or a translation, by line name. */
  strings?: Partial<Record<PhraseKey, string>>;
  /**
   * Your wording in plain words, by line name, for a player with Keep it simple on. The skeleton's own
   * plain-words column is the starting point; your `strings` win over it for the lines you changed, and
   * these win over both. Events give theirs with `simple` in their presentation.
   */
  simpleStrings?: Partial<Record<PhraseKey, string>>;
  /** Your own sounds for objects that do not set one. */
  voices?: readonly Voice[];
  /** Your own vibration patterns, in the same order as the voices. */
  haptics?: readonly (readonly number[])[];
  /** The profile a new player starts with. */
  defaults?: ProfilePatch;
  /** Your own game events, and how each is presented. */
  events?: Record<string, EventPresentation>;
  /**
   * Your speaking characters, by id: `{ narrator: {}, mabel: { name: 'Mabel', pitch: 1.3, signature: {...} } }`.
   * Name one on an event with `speaker: 'mabel'`. Lines that name no speaker are the narrator's, which
   * is the character called 'narrator'. Each character is refused if its signature is 300 ms or longer.
   */
  characters?: Readonly<Record<string, Character>>;
  /** Swap a built-in channel for yours, or leave one out. */
  channels?: { omit?: readonly ChannelId[]; replace?: Partial<Record<ChannelId, Channel>> };
  /** Your own minimum take-off window per speed, in ms. */
  floorsMs?: Partial<Record<Speed, number>>;
  /** Your own proof properties, run after the built-in ones. */
  properties?: readonly ProofProperty[];
  /** How a fall plays out, and how timing is scored: restart point, rest time, grace, points, ranks. */
  run?: RunSettingsInput;
  /**
   * Make the game a lesson: obstacles carry numbers, some are targets to jump on
   * the beat and the rest are to be let pass, and mistakes are explained.
   */
  lesson?: Lesson;
  /** The sound world: switch wind, pad, approach tone or effects off, or change the key. */
  audio?: AudioOptions;
  /**
   * Build levels from a song: busy parts close together, calm parts spaced out, rests with nothing to
   * press, and portals where a press changes from jump to flip or to switching lanes at number gates.
   * Adds proofs 15, 16 and 103.
   */
  song?: Song;
  /**
   * Offer the coach: a short spoken heads-up before each countdown, for players who need more time
   * (Requirement 21). Off by default; the player then turns it on, and picks the lead, in their profile.
   */
  coach?: boolean;
  /**
   * What is said after the short reason the first time the player falls at an obstacle by pressing too early or too
   * late (a lesson's wrong and missed presses have their own words). Spoken before the countdown comes back, so keep it short.
   */
  explainTiming?: { early?: string; late?: string };
  /**
   * What each {slot} of a spoken line can be, so every line with slots can be recorded by stitching: the fixed
   * words are recorded once and so is a clip for each value. Give every value the game can say, for example
   * `{ value: [0, 1, 2], rank: ['S', 'A'] }`. A slot with no list leaves its lines on the browser voice (see `clipScript().browserVoice`).
   */
  clipValues?: Readonly<Record<string, readonly (string | number)[]>>;
  /**
   * Fixed phrases the game speaks that no event or phrase holds: menu names, setting values, parts of lines the game
   * puts together itself. Each is recorded once, and lines are built from them. `speaker` defaults to the narrator.
   */
  clipPieces?: readonly { text: string; speaker?: string; from?: string; kind?: 'phrase' | 'value' }[];
}

/** What a game knows about the player when it serves a level: it asks for the promises that apply to them. */
export interface ServeHow {
  /** The player has Keep it simple on and plays at this speed: the level must ask one thing at a time (property 24). */
  simpleAt?: Speed;
  /** The player has Gentle scares on and plays at this speed: nothing may rise more than 12 dB in 200 ms (property 27). */
  gentleAt?: Speed;
  /** The player's profile, for property 27 (Keep it simple turns the music down, which only helps). */
  profile?: Profile;
}

/** One line the game can speak, so a creator knows exactly what to record or generate. */
export interface ScriptLine {
  text: string;
  /** True when the line has {slots} filled in at play time, so it cannot be a fixed recording. */
  template: boolean;
  /** Where it comes from, for the person recording. */
  from: string;
}

/** One recording a stitched line is built from: a fixed phrase, or a value a slot can take. */
export interface ClipPiece {
  text: string;
  /** Who says it: a character id, 'narrator' when none is named. */
  speaker: string;
  kind: 'phrase' | 'value';
  /** Where it comes from, for the person recording. */
  from: string;
}

/** Everything to record so that every spoken line has a recording. See `Kit.clipScript`. */
export interface ClipScript {
  /** Lines recorded whole (no slots). */
  lines: ScriptLine[];
  /** Pieces recorded once and played back to back to make the lines that have slots. */
  pieces: ClipPiece[];
  /** Lines with a slot whose values are not listed: they stay on the browser voice. */
  browserVoice: { text: string; slots: string[]; from: string }[];
  /** Pieces two speakers both need (the first speaker records it, the other plays that recording). */
  shared: { text: string; speakers: string[] }[];
}

/** What `kit.run` needs from your game. */
export interface KitRunOptions {
  level: Level;
  speed: Speed;
  picture?: boolean;
  startReal: number;
  emit(event: SemanticEvent, now: number): void;
  onAttempt?(attempt: Attempt): void;
  onRestart?(levelTime: number): void;
  /** Timing help: a press any time in the countdown counts, and the move is made on the fourth beat. */
  assist?: boolean;
  /** The player's coach lead in real ms (profile.coachLeadMs). Used only when the kit offers the coach. */
  coachLeadMs?: number;
  /** How long the run's own lines take, margin included: each is then heard before its countdown (RunOptions.wordsMs). */
  wordsMs?(event: SemanticEvent): number;
  /** Ask each number gate before its countdown (RunOptions.askAhead). */
  askAhead?: boolean;
  /** Ask gates in the short form (RunOptions.askShort). */
  askShort?: boolean;
  /** How the clock slows for words (RunOptions.pace). */
  pace?: Partial<PaceSettings>;
}

export interface Kit {
  readonly lesson: Lesson | undefined;
  readonly song: Song | undefined;
  /** True when this game offers the coach. */
  readonly coach: boolean;
  readonly timing: Timing;
  readonly registry: Registry;
  readonly events: EventRegistry;
  /** The speaking characters the game declared, by id. Empty when it declared none. */
  readonly characters: Readonly<Record<string, Character>>;
  readonly channels: readonly Channel[];
  /** A fresh profile for a new player, with your defaults applied. */
  newProfile(): Profile;
  /** Something the player must get past. It has a width. */
  defineObstacle(name: string, options: ObstacleOptions): ObjectDef;
  /** Anything else that should be seen, heard and felt: an enemy, a coin, a landmark. */
  defineObject(name: string, options?: ObjectOptions): ObjectDef;
  /**
   * Check that every event this game can emit reaches at least two senses under
   * a profile (proof property 8). Works for any genre.
   */
  proveEvents(profile?: Profile): ProofResult;
  /**
   * A level from your obstacles. Define at least one first. With `simple`, the level is spaced for a Keep
   * it simple player at their speed: no two presses within 2.5 s of real time, and numbers from the
   * lower end of the lesson's range by `ease` (0 the whole range, 1 or 2 easier). The same seed gives
   * everyone else the same level as before.
   */
  generate(seed: number, options?: { count?: number; simple?: { speed: Speed; ease?: number } }): Level;
  /** The countdown events for a level, on level time. */
  levelEvents(level: Level): SemanticEvent[];
  /** What the player should perceive for one event, under a profile. */
  render(event: SemanticEvent, profile?: Profile): OutputCommand[];
  /** The proof of a level. `voiceSpeed` (0.5 to 2, default 1) is the voice speed its speech estimates use. */
  prove(level: Level, label?: string, voiceSpeed?: number): ProofResult[];
  /**
   * The level if it passes, otherwise throws LevelRefused. Besides the level's own properties it judges the
   * promises that apply to this player (Requirement 6): 25 characters apart, 26 timing at voice speeds 0.5x, 1x and
   * 2x, and, when `how` asks, 24 one thing at a time at the player's speed (Keep it simple) and 27 gentle loudness
   * (Gentle scares).
   */
  refuseIfFailing(level: Level, label?: string, how?: ServeHow): Level;
  /** Property 24, one thing at a time: no two decisions in the level within 2.5 s of real time at `speed`. */
  proveSimple(level: Level, speed: Speed, label?: string): ProofResult;
  /** Property 25, characters apart: every pair of the game's speaking characters differs in at least two ways. */
  proveCharacters(label?: string): ProofResult;
  /**
   * Property 26, timing at every voice speed: the level's properties (and the coach, at every game speed) pass with
   * speech judged at voice speeds 0.5x, 1x and 2x.
   */
  proveVoiceSpeeds(level: Level, label?: string): ProofResult;
  /**
   * Property 27, gentle loudness: with Gentle scares on, nothing the level plays (at every speed, or at `speed` when
   * given) and nothing any event plays rises more than 12 dB within 200 ms.
   */
  proveGentle(level?: Level, profile?: Profile, label?: string, speed?: Speed): ProofResult;
  /** Play a level: one press jumps, a fall is explained, play restarts just before the obstacle. */
  run(options: KitRunOptions): Run;
  /** How well a score did: S, A, B or C, as a share of the best possible score for this level. */
  rank(level: Level, score: number): { rank: 'S' | 'A' | 'B' | 'C'; fraction: number; best: number };
  /** Everything a level would show, say and sound under a profile, in time order. Useful for tests and proofs. */
  renderLevel(level: Level, profile?: Profile): OutputCommand[];
  /** Every line the game can speak. Record these, or send them to a voice service, then plug the audio in. */
  lineScript(): ScriptLine[];
  /**
   * Every recording the game needs: the whole lines, and the pieces (fixed phrases and slot values) the lines with
   * slots are stitched from. `npm run voice` records these. Lines whose slots have no listed values are named, so
   * nothing is left to silence: they are spoken by the browser voice.
   */
  clipScript(): ClipScript;
  /**
   * The properties about how the game is presented, for a sample level (or yours): 7 no unsafe flashing
   * at every speed and with reduced motion, 8 every event reaches two senses, 9 contrast, 10 no hold
   * or chord, 11 every spoken line is in the line script.
   */
  provePresentation(level?: Level): ProofResult[];
}

export function createKit(config: KitConfig = {}): Kit {
  const timing = resolveTiming(config.timing);
  const strings = createStrings(config.strings);
  const simpleStrings = createSimpleStrings(config.strings, config.simpleStrings);
  const registry = createRegistry({
    ...(config.voices ? { voices: config.voices } : {}),
    ...(config.haptics ? { haptics: config.haptics } : {}),
  });

  const characters = config.characters ?? {};
  validateCharacters(characters);
  const events = createEventRegistry();
  for (const [type, presentation] of Object.entries(config.events ?? {})) {
    // A speaker that is not declared is a mistake to hear about now, not a silent narrator later.
    for (const who of [presentation.speaker, ...(presentation.also ?? []).map((p) => p.speaker)]) {
      if (who !== undefined && !who.includes('{') && !characters[who]) {
        throw new Error(`Event '${type}' names the speaker '${who}', but no character has that id. Add it to \`characters\`.`);
      }
    }
    events.define(type, presentation);
  }

  const channels = createChannels(registry, {
    strings,
    simpleStrings,
    events,
    characters,
    ...(config.channels?.omit ? { omit: config.channels.omit } : {}),
    ...(config.channels?.replace ? { replace: config.channels.replace } : {}),
    // A track keeps time with the countdown: one slot is half a beat, unless the game says otherwise.
    audio: { trackSlot: timing.beat / 2, ...config.audio },
  });

  const newProfile = (): Profile => mergeProfile(defaultProfile(), config.defaults ?? {});
  const lesson = config.lesson;
  if (lesson) lessonPools(lesson); // refuse a lesson that cannot work, now, in plain words
  if (config.song) validateSong(config.song, [], lesson, { kindsLater: true });
  const runSettings = resolveRunSettings(config.run);
  // A lesson adds its own check: every number is in range and is solid exactly when it is a target.
  const song = config.song;
  // With `explainOnce`, a repeat fall is a short line that the game does not wait for: level time moves
  // again after the fall pause alone, and the proof checks that is under a second at every speed.
  const retryWordsMs = 0;
  const extra: readonly ProofProperty[] = [
    ...(lesson ? [lessonProperty(lesson)] : []),
    ...(song ? songProperties(lesson) : []),
    ...(runSettings.explainOnce ? [retryInTime(runSettings, retryWordsMs)] : []),
    ...(config.properties ?? []),
  ];
  const proofInput = (label?: string, voiceSpeed?: number) => ({
    objects: registry,
    timing,
    ...(voiceSpeed !== undefined ? { voiceSpeed } : {}),
    ...(label !== undefined ? { label } : {}),
    ...(config.floorsMs ? { floorsMs: config.floorsMs } : {}),
    ...(extra.length > 0 ? { extra } : {}),
  });

  /** Example data for each event the game can emit, so every {slot} and every position has something to work with. */
  const sampleEvents = (): { all: SemanticEvent[]; decorative: string[] } => {
    const object = registry.names()[0] ?? 'object';
    const where = { x: 0.5, distance: 0.5 };
    const builtIn: SemanticEvent[] = [
      { type: EVENT_TYPES.approaching, at: 0, data: { object, first: true, span: 1.2 } },
      ...[1, 2, 3, 4].map((beat) => ({ type: EVENT_TYPES.beat, at: 0, data: { object, beat } })),
      { type: EVENT_TYPES.cleared, at: 0, data: { object } },
      { type: EVENT_TYPES.jumped, at: 0 },
      { type: EVENT_TYPES.landed, at: 0 },
      { type: EVENT_TYPES.fallReason, at: 0, data: { reason: 'early' } },
      { type: EVENT_TYPES.fallReason, at: 0, data: { reason: 'wrong', explain: 'Example.' } },
      { type: EVENT_TYPES.judged, at: 0, data: { grade: 'perfect', streak: 5, score: 100, points: 100 } },
      { type: EVENT_TYPES.judged, at: 0, data: { grade: 'ok', streak: 1, score: 30, points: 30 } },
      { type: EVENT_TYPES.passed, at: 0, data: { object, streak: 1, score: 50, points: 50 } },
      { type: EVENT_TYPES.hurt, at: 0 },
      { type: EVENT_TYPES.levelComplete, at: 0 },
      ...(song ? (['jump', 'flip', 'switch'] as const).map((move) => ({ type: EVENT_TYPES.portal, at: 0, data: { move } })) : []),
      ...(config.coach ? [{ type: EVENT_TYPES.coach, at: 0, data: { object, move: 'jump' } }] : []),
    ];
    const own: SemanticEvent[] = events
      .list()
      .map((type) => ({ type, at: 0, data: { object, ...where, angle: 45, label: 'Example', summary: 'Example.' } }));
    // Atmosphere carries no information, so there is nothing to miss: skip what the developer marks that way.
    const decorative = [EVENT_TYPES.atmosphere, ...events.list().filter((t) => events.presentation(t)?.decorative)];
    return { all: [...builtIn, ...own], decorative };
  };

  return {
    lesson,
    song,
    coach: config.coach === true,
    timing,
    registry,
    events,
    characters,
    channels,
    newProfile,
    defineObstacle: (name, options) => registry.define(name, options),
    defineObject: (name, options) => registry.define(name, options),
    proveEvents(profile = newProfile()) {
      const { all, decorative } = sampleEvents();
      return eventsReachTwoSenses(all, (event) => renderEvent(event, profile, channels), decorative);
    },
    proveSimple: (level, speed, label) => oneThingAtATime(level, speed, timing, label),
    proveCharacters: (label = 'Characters') => charactersApart(characters, label),
    proveVoiceSpeeds(level, label) {
      return timingAtEveryVoiceSpeed((voiceSpeed) => [
        ...prove(level, proofInput(label, voiceSpeed)),
        // The coach, at the longest lead a player can ask for, at every game speed.
        ...SPEEDS.map((speed) => coachInTime(level, { timing, label: label ?? `Level ${level.seed}` }, speed, 3000)),
      ]);
    },
    proveGentle(level, profile, label = level ? `Level ${level.seed}` : 'Events', speed) {
      const gentle: Profile = { ...(profile ?? newProfile()), gentleScares: true };
      const problems: string[] = [];
      const note = (r: ProofResult): void => void problems.push(...(r.counterexamples ?? []));
      // The whole level: its beeps, its beds, its music, at every speed (or the one the player plays at).
      if (level) {
        for (const s of speed ? [speed] : SPEEDS) {
          note(gentleLoudness(this.renderLevel(level, { ...gentle, speed: s }), timing.rates[s], `${label} at ${s}`, { simple: gentle.simple }));
        }
      }
      // And each event on its own, wherever the game could say it: a scare is a single event.
      for (const event of sampleEvents().all) {
        note(gentleLoudness(renderEvent(event, gentle, channels), 1, `${label}, event '${event.type}'`, { simple: gentle.simple }));
      }
      return proofResult(27, 'Gentle loudness', problems);
    },
    generate(seed, options = {}) {
      const kinds = registry.kinds();
      if (kinds.length === 0) throw new Error('Define at least one obstacle before generating a level.');
      const keep = options.simple ? simpleLevelOptions(timing, options.simple.speed, options.simple.ease ?? EASE_START) : {};
      // A song decides how many obstacles there are and where: it fills the song.
      if (song) return generateSong(seed, song, { kinds, timing, ...(lesson ? { lesson } : {}), ...keep });
      return generateLevel(seed, {
        kinds,
        timing,
        ...(options.count !== undefined ? { count: options.count } : {}),
        ...(lesson ? { lesson } : {}),
        ...keep,
      });
    },
    levelEvents: (level) => levelEvents(level, timing),
    render: (event, profile = newProfile()) => renderEvent(event, profile, channels),
    prove: (level, label, voiceSpeed) => prove(level, proofInput(label, voiceSpeed)),
    refuseIfFailing(level, label, how = {}) {
      const results = [
        ...prove(level, proofInput(label)),
        // The promises that apply to every player: who speaks is clear, and the timing holds at every voice speed.
        this.proveCharacters(label ?? `Level ${level.seed}`),
        this.proveVoiceSpeeds(level, label),
        // And the ones that apply to this player: one thing at a time with Keep it simple, gentle loudness with Gentle scares.
        ...(how.simpleAt ? [this.proveSimple(level, how.simpleAt, label)] : []),
        ...(how.gentleAt ? [this.proveGentle(level, how.profile, label, how.gentleAt)] : []),
      ];
      const failures = results.filter((r) => !r.pass);
      if (failures.length > 0) throw new LevelRefused(failures);
      return level;
    },
    run: ({ assist, coachLeadMs, ...options }) =>
      createRun({
        ...options,
        ...(config.coach && coachLeadMs ? { coachLeadMs } : {}),
        timing,
        events: levelEvents(options.level, timing),
        ...(config.run || assist !== undefined ? { settings: { ...config.run, ...(assist !== undefined ? { assist } : {}) } } : {}),
        // Mistakes teach: a wrong press and a missed target each get the lesson's own words.
        ...(lesson
          ? {
              explain: ({ value, solid }, reason) =>
                reason === 'wrong'
                  ? lesson.explainWrong?.(value)
                  : reason === 'none' && solid
                    ? lesson.explainMiss?.(value)
                    : reason === 'early'
                      ? config.explainTiming?.early
                      : reason === 'late'
                        ? config.explainTiming?.late
                        : undefined,
            }
          : {}),
      }),
    rank(level, score) {
      const best = maxScore(level, runSettings);
      const fraction = best <= 0 ? 0 : Math.min(1, score / best);
      return { rank: rankOf(fraction, runSettings), fraction, best };
    },
    renderLevel: (level, profile = newProfile()) =>
      levelEvents(level, timing).flatMap((event) => renderEvent(event, profile, channels)),
    provePresentation(level) {
      const sample = level ?? (registry.kinds().length > 0 ? this.generate(1) : undefined);
      const profile = newProfile();
      const results: ProofResult[] = [];
      if (sample) {
        // Flashing at the fastest speed is the worst case; reduced motion must not flash at all.
        const worst = (['slow', 'medium', 'fast'] as const)
          .map((speed) => noUnsafeFlashing(this.renderLevel(sample, { ...profile, speed }), timing.rates[speed], false, `Level ${sample.seed} at ${speed}`))
          .find((r) => !r.pass);
        const still = noUnsafeFlashing(this.renderLevel(sample, { ...profile, reducedMotion: true }), timing.rates.fast, true, `Level ${sample.seed}, reduced motion`);
        results.push(worst ?? still);
      }
      // A song gives the picture a beat to pulse on: gently, once a beat, never when motion is reduced.
      if (song) results.push(pulsesGentle([timing.beat], timing, `Tempo ${timing.beat} s`), shakeGentle([timing.beat], timing, `Tempo ${timing.beat} s`));
      results.push(this.proveEvents(profile), themesHaveContrast(), noHoldOrChord());
      // Who speaks is clear (25), and what a scare does is gentle (27).
      results.push(this.proveCharacters(), this.proveGentle(sample, profile, undefined, 'fast'));
      // Both ways of speaking: the usual words and the plain words of Keep it simple (R1.7).
      const spoken = (sample ? [...this.renderLevel(sample, profile), ...this.renderLevel(sample, { ...profile, simple: true })] : []).flatMap((c) =>
        c.channel === 'speech' ? [c.text] : [],
      );
      results.push(linesInScript(spoken, this.lineScript()));
      return results;
    },
    clipScript() {
      const script = this.lineScript();
      const speakerOf = (from: string): string => /said by (\w[\w ]*)/.exec(from)?.[1]?.trim().toLowerCase() ?? 'narrator';
      const pieces = new Map<string, ClipPiece>();
      const clashes = new Map<string, Set<string>>();
      const addPiece = (piece: ClipPiece): void => {
        const key = pieceKey(piece.text);
        if (key === '') return;
        const known = pieces.get(key);
        if (!known) pieces.set(key, piece);
        else if (known.speaker !== piece.speaker) {
          const who = clashes.get(key) ?? new Set([known.speaker]);
          who.add(piece.speaker);
          clashes.set(key, who);
        }
      };
      const browserVoice: ClipScript['browserVoice'] = [];
      for (const line of script) {
        if (!line.template) continue;
        const parts = splitTemplate(line.text);
        const slots = parts.flatMap((p) => (p.kind === 'slot' ? [p.name] : []));
        const missing = slots.filter((s) => !config.clipValues?.[s]);
        if (missing.length > 0) {
          browserVoice.push({ text: line.text, slots: missing, from: line.from });
          continue;
        }
        const speaker = speakerOf(line.from);
        for (const part of parts) {
          if (part.kind === 'text') addPiece({ text: part.text.charAt(0).toUpperCase() + part.text.slice(1), speaker, kind: 'phrase', from: line.from });
          else for (const v of config.clipValues![part.name]!) addPiece({ text: String(v), speaker, kind: 'value', from: `{${part.name}} in: ${line.text}` });
        }
      }
      for (const extra of config.clipPieces ?? []) addPiece({ text: extra.text, speaker: extra.speaker ?? 'narrator', kind: extra.kind ?? 'phrase', from: extra.from ?? 'the game' });
      return {
        lines: script.filter((l) => !l.template),
        pieces: [...pieces.values()],
        browserVoice,
        shared: [...clashes].map(([key, who]) => ({ text: pieces.get(key)!.text, speakers: [...who] })),
      };
    },
    lineScript() {
      const lines = new Map<string, ScriptLine>();
      const add = (text: string, from: string): void => {
        if (!lines.has(text)) lines.set(text, { text, template: /\{\w+\}/.test(text), from });
      };
      // The same lines twice: in the usual words, and in plain words for Keep it simple (R1.7).
      for (const [strs, how] of [[strings, ''], [simpleStrings, ' (plain words)']] as const) {
        // "Grave ahead." is said only for obstacles; other objects are spoken through your own events.
        for (const kind of registry.kinds()) {
          add(phrase('approaching', { name: registry.get(kind.name)!.say }, strs), `${kind.name}, the first time it appears${how}`);
        }
        for (const key of ['fallEarly', 'fallLate', 'fallNone', 'hurt', 'levelComplete', 'perfect'] as const) {
          add(phrase(key, {}, strs), `${key}${how}`);
        }
        if (runSettings.explainOnce) {
          // A repeat fall: the short reason, then the try number.
          for (const key of ['fallEarly', 'fallLate', 'fallNone', 'fallWrong'] as const) {
            add(`${phrase(key, {}, strs)} ${strs.fallAttempt}`, `a repeat fall at the same obstacle${how}`);
          }
        }
        if (lesson) {
          // The number, the wrong-press line and the streak call-out are said while playing a lesson.
          add(phrase('fallWrong', {}, strs), `fallWrong${how}`);
          add(strs.number, `the number on each obstacle${how}`);
          add(strs.streak, `a streak of five or ten${how}`);
        }
        if (config.coach) add(strs.coach, `the coach, before each countdown${how}`);
        if (song) {
          const moves = new Set(song.sections.map((s) => s.move).filter((m) => m !== undefined));
          if (moves.has('jump') || moves.size > 0) add(phrase('portalJump', {}, strs), `a portal back to jump mode${how}`);
          if (moves.has('flip')) add(phrase('portalFlip', {}, strs), `a portal to flip mode${how}`);
          if (moves.has('switch')) {
            add(phrase('portalSwitch', {}, strs), `a portal to gate mode${how}`);
            add(strs.gate, `each number gate${how}`);
            add(strs.gateShort, `each number gate, when the voice is slower than normal${how}`);
            add(strs.gateAsk, `each number gate, asked before its countdown${how}`);
          }
        }
      }
      for (const [type, presentation] of Object.entries(config.events ?? {})) {
        // A character who always says the line (not a {slot}) is named, so a recording is made in their voice.
        const who = presentation.speaker && !presentation.speaker.includes('{') ? `, said by ${presentation.speaker}` : '';
        if (presentation.say) add(presentation.say.charAt(0).toUpperCase() + presentation.say.slice(1), `event '${type}'${who}`);
        for (const part of presentation.also ?? []) add(part.say.charAt(0).toUpperCase() + part.say.slice(1), `event '${type}', said by ${part.speaker ?? 'the narrator'}`);
        // Plain words for Keep it simple (R1.7).
        const plain = presentation.simple;
        if (plain?.say) add(plain.say.charAt(0).toUpperCase() + plain.say.slice(1), `event '${type}' (plain words)${who}`);
        for (const [i, part] of (plain?.also ?? []).entries()) {
          // The same part by the same speaker as in the usual words.
          const speaker = presentation.also?.[i]?.speaker;
          const by = speaker && !speaker.includes('{') ? `, said by ${speaker}` : '';
          add(part.say.charAt(0).toUpperCase() + part.say.slice(1), `event '${type}', later part (plain words)${by}`);
        }
      }
      return [...lines.values()];
    },
  };
}
