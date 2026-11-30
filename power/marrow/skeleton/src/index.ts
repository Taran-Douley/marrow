// Marrow public API. Apps import only from here (see structure.md).
// The surface grows task by task; design.md section 4 is the target.
export { createKit } from './kit';
export { EASE_SHARES, EASE_START, adaptEase, easePool } from './lesson';
export {
  SIMPLE_GAP_MS,
  SIMPLE_MUSIC_DUCK,
  SIMPLE_QUIET_SHARE,
  SIMPLE_SPEECH_SHARE,
  SIMPLE_STOP_GAP_MS,
  decisionTimesMs,
  decisionsTooClose,
  simpleLevelOptions,
  simplePressGap,
} from './simple';
export { SIMPLE_PHRASES, createSimpleStrings } from './channels';
export { generateLevel, resolveTiming, takeoffWindow, idealPress, windowMs, isSolid, cueTimes, MOVES } from './level';
export { defaultProfile } from './profile';
export { defineObstacle, createRegistry } from './registry';
export { prove, refuseIfFailing, proofResult, LevelRefused } from './proof';
export { createSessionLog } from './log';
export { EVENT_TYPES } from './channels';
export { themeFor, contrastRatio } from './theme';
export { mergeProfile } from './profile';
export { OPTION_GAP_MS, createScanner, dwellFor, mayMoveOn, scanningAudible, setClipDurations, setVoiceSpeed, speechMs, spokenLabelMs, voiceSpeedNow, waitCapMs, withVoiceSpeed } from './scanning';
export { controlsOf, directionOfKey, forDirect, isDialogue, isDirect, withoutSubtitles } from './direct';
export { NUMBER_WORD_PIECES, numberWords, pieceKey, segment, splitTemplate, wordsOf } from './speech/pieces';
export type { PieceIndex, TemplatePart } from './speech/pieces';
export { STORY_DOUBLE_PRESS_MS, STORY_GAP_MS, STORY_PATIENCE, STORY_SCENE_GAP_MS, STORY_STUCK_MS, createStory } from './story';
export type { StoryLine, StoryOptions, StoryPlayer, StoryView } from './story';
export type { ControlsProfile, Direction, DirectRules } from './direct';
export { VOICE_SPEEDS, VOICE_SPEED_RANGE, validVoiceSpeed } from './profile';
export {
  NARRATOR,
  SIGNATURE_GAP_MS,
  SIGNATURE_LIMIT_MS,
  charactersTooAlike,
  differences,
  labelled,
  signatureLeadMs,
  signaturesOutsideWindows,
  spokenMs,
  totalSpokenMs,
  validateCharacters,
} from './speech';
export type { Difference } from './speech';
export type { Scanner, ScanOption, ScannerOptions } from './scanning';
export {
  generateMaze,
  proveMaze,
  createWalk,
  walkResult,
  resolveWalkSettings,
  DEFAULT_WALK_SETTINGS,
  DEFAULT_MAZE,
  HOLDING_EVENTS,
  NAV_EVENTS,
  fewestSteps,
  indexOf,
  openings,
  distancesFrom,
  bearingFrom,
  pathBetween,
  phantomStart,
  phantomTurn,
  phantomHears,
  simulateRitual,
  NOISE,
  hearRadius,
  noiseBand,
  INVESTIGATE_EXTRA,
  NOISE_MEMORY,
  ROOM_EVENTS,
  EVENT_CHANCE,
  EVENT_FLICKER_MAX_HZ,
  rollRoomEvent,
  proveRunLength,
  oneThingInHouse,
  exploreHouse,
  estimateRunMs,
  runLengthWords,
  lineMs,
  DEFAULT_RUN_LINES,
  RUN_BAND,
  RUN_SPEECH_SHARE,
  runBandAt,
  RUN_PROFILES,
  RUN_SPEEDS,
  RUN_DWELLS,
  PERK_IDS,
  PHANTOM_PERKS,
  isPerkId,
  perkNoise,
} from './navigation';
export type { PerkId } from './navigation';
export type { OneThingOptions, RoomEventDef, RoomEventEffect, NoiseBand, PhantomState, PhantomNews, ProveMazeOptions, RunLengthOptions, Exploration, ExploreOptions, RunLines, RunProfile } from './navigation';
export type { Maze, MazeOptions, HouseLayout, Cell, Dir, Walk, WalkOptions, WalkSnapshot, WalkSettings, WalkSettingsInput } from './navigation';
export {
  aimTimes,
  normalCdf,
  obstacleChances,
  personaName,
  personaReport,
  playOnce,
  simulatePersona,
} from './personas';
export type { ObstacleChance, PersonaReport, PersonaSpec } from './personas';
export { DEFAULT_REVIEWERS, reviewLevel, reviewLevels } from './reviewer';
export type { Finding, Repair, Review, ReviewOptions, ReviewerSpec } from './reviewer';
export { ESA_TAGS, accessibilityReport, factsFromKit, mergeProof } from './report';
export type { AccessibilityFacts, AccessibilityReport, EsaTag, TagEntry, TagStatus } from './report';
export type { ClipPiece, ClipScript, KitConfig, Kit, ScriptLine, ServeHow } from './kit';
export {
  GENTLE_FLOOR_DB,
  GENTLE_MAX_CUT_DB,
  GENTLE_RISE_DB,
  GENTLE_SCARE_FILTER_HZ,
  GENTLE_SCARE_GAIN,
  GENTLE_WINDOW_S,
  GENTLE_BUS_RISE_DB,
  GENTLE_FADE_MS,
  GENTLE_STEP_S,
  screenChangeShare,
  GentleBus,
  envelopeOf,
  gentleLoudness,
  maxRiseDb,
  plannedSounds,
  rawRiseDb,
  softSound,
} from './gentle';
export type { Curve, PlannedSound } from './gentle';
export { GATE_MIN_VOICE_SPEED, GATE_SHORT_BELOW_SPEED, gateReading } from './speech';
export { VOICE_PROOF_SPEEDS, charactersApart, oneThingAtATime, timingAtEveryVoiceSpeed } from './proof';
export type { Lesson } from './lesson';
export type { AudioOptions } from './channels';
export { directEventsKeepTwoSenses, formBesidesSubtitle, noOptionReadAloud, subtitlesOffKeepSight } from './proof';
export { cuesAudible, eventsReachTwoSenses, trackClearOfCues, linesInScript, noHoldOrChord, noUnsafeFlashing, repairsKeepTheLevel, themesHaveContrast } from './proof';
export { validateTrack, trackCeilingHz, trackNotes, TRACK_SHARE, TRACK_LEVELS } from './channels';
export type { DoomSpec, TrackSpec } from './channels';
export type { Acoustics, SoundRecipe } from './channels/audio';
export { withAcoustics } from './channels/audio';
export { coachInTime } from './proof';
export { DEFAULT_SPEECH_PACE, nearest, speechPace } from './scale';
export { DEFAULT_PACE, coachTimes, wordsHoldMs } from './run';
export { MAX_PULSES_PER_SECOND, PULSE_MAX_ALPHA, pulseAt, pulsesPerSecond } from './pulse';
export { SHAKE_MAX_PX, SHAKE_MAX_SCALE, SHAKE_SPAN, SHAKE_VIGNETTE_ALPHA, shakeAt, type Shake, type ShakeOptions } from './pulse/shake';
export { RETRY_LIMIT_MS, lockedToTheSong, pulsesGentle, retryDelays, shakeGentle, retryInTime } from './proof';
export type { CoachLine, PaceSettings } from './run';
export { HELP_AGAIN, HELP_AGAIN_LABEL, HELP_WHERE, HELP_WHERE_LABEL, helpEntries, isHelpId } from './menu';
export { BACK_ID, PROFILE_SETTINGS, SETUP_CHOICES, createMenuStack, applySetting, applySetup, createMenu, entryLabel, menuAudible, profileEntries, setupEntries } from './menu';
export type { Menu, MenuStack, MenuStackOptions, MenuChoice, MenuEntry, MenuLit, MenuOptions, MenuResult, MenuRow, MenuView } from './menu';
export { MANUAL_IDLE_MS } from './menu';
export { PAGE_PREFIX, SETTINGS_PAGES, SETTING_HELP, pageId, pagedSettingIds, settingsPage, settingsRoot } from './menu/pages';
export type { SettingsPage, SettingsPagesOptions } from './menu/pages';
export { barSeconds, generateSong, moveAt, sectionAt, sideBefore, validateSong } from './song';
export type { Song, SongSection, SongOptions } from './song';
export { gateWordsInTime, gatesHaveOneRightLane, portalsGiveWarning, restsAreRests, songProperties } from './proof';
export type { Feel, Level, LevelSection, Move, Obstacle, Portal, Timing } from './level';
export type { ProofResult, ProofProperty } from './proof';
export type { Attempt, SessionLog } from './log';
export type { Run, RunSnapshot } from './run';
export type { ThemeTokens } from './theme';
export type { Character, Signature, SpeakerView } from './types';
export { SCREEN_SHAKES } from './types';
export type { ScreenShake } from './types';
export type { ChannelId, Controls, Profile, ProfilePatch, SemanticEvent, OutputCommand, EventPresentation, Speed, SoundShape, Instrument, SpeechMode, SpeechTone, AnnounceLevel, Priority, Wave } from './types';
