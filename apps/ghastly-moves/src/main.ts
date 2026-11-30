import {
  EASE_START,
  EVENT_TYPES,
  HELP_AGAIN,
  HELP_AGAIN_LABEL,
  HELP_WHERE,
  HELP_WHERE_LABEL,
  LevelRefused,
  adaptEase,
  applySetting,
  applySetup,
  createMenuStack,
  createScanner,
  forDirect,
  isDirect,
  isHelpId,
  moveAt,
  pageId,
  profileEntries,
  sectionAt,
  settingsPage,
  settingsRoot,
  setupEntries,
  speechMs,
  validVoiceSpeed,
  type MenuEntry,
  createSessionLog,
  createStory,
  mergeProfile,
  totalSpokenMs,
  wordsHoldMs,
  type ScanOption,
  type Scanner,
  type Attempt,
  type Kit,
  type Level,
  type OutputCommand,
  type Profile,
  type Run,
  type RunSnapshot,
  type SemanticEvent,
} from '@marrow/skeleton';
import { NARRATOR_BROWSER_VOICES, bindMenuInput, clipsBySlug, createShell, createVoiceClips, createWebAdapter, mirrorSettings, registerOffline, type UiHit } from '@marrow/skeleton/web';
import { createGhastlyKit, songTrackOf } from './kit';
import { SAYS, WHERE_AM_I, fill, numberWords } from './guide';
import { createMenuVoice } from './spoken';
import { afterBossLines, bossLines, endingLines, openingLines, stageLines } from './story';
import { drawStoryPanel, storyBed } from './story-art';
import { drawEnding } from './ui/ending';
import { directRules } from './direct';
import { CREDITS, GHASTLY_LOOK, drawMenuLayer, drawPauseLayer } from './ui/screens';
import { TABLES } from './lessons';
import { MAP_MENU_AREA, drawMap, hitMap } from './map';
import { bossTells, throwByName, THROW_LEAD, type Tell } from './pattern';
import {
  describeNext,
  bestWords,
  bestWordsSpoken,
  farKey,
  itemsWon,
  mapLines,
  nextStage,
  parseFar,
  parseProgress,
  percentPassed,
  withBoss,
  withFar,
  withRank,
  type Far,
  type Progress,
} from './progress';
import { HEIGHT, WIDTH, bumpAt, drawScene, type BossState } from './scene';
import { CUT_SKIP_AFTER_MS, cutOver, cutProgress, cutscene, type CutKind, type Cutscene } from './cutscene';
import { STAGES, needed, stageById, type Stage } from './stages';

function element<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page is missing #${id}.`);
  return el as T;
}

const canvas = element<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('This browser cannot draw the game.');
// The game fills the window. Everything else on the page stays for screen readers (see the shell).
const shell = createShell({ canvas, look: GHASTLY_LOOK });

const DEFAULT_TABLE = 3;
const VOICE_KEY = 'ghastly.voice';
const TABLE_KEY = 'ghastly.table';
const STAGE_KEY = 'ghastly.stage';
const PROGRESS_KEY = 'ghastly.progress';
const FAR_KEY = 'ghastly.far';
const EASE_KEY = 'ghastly.ease';
/** Set once the opening of the story has been heard in full: after that, a return to the first stage plays only the control line. */
const OPENING_KEY = 'ghastly.opening';
/** Set once the rules of a boss fight have been told: they are told once, before the first boss. */
const RULES_KEY = 'ghastly.rules';

/** Read a saved choice, if storage lets us. A blocked or empty store just means the default. */
function saved(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not saved: it still applies for this visit.
  }
}

const tableSelect = element<HTMLSelectElement>('table');
tableSelect.replaceChildren(...TABLES.map((n) => new Option(`${n} times table`, String(n))));
const savedTable = Number(saved(TABLE_KEY));
tableSelect.value = String((TABLES as readonly number[]).includes(savedTable) ? savedTable : DEFAULT_TABLE);
const selectedTable = (): number => Number(tableSelect.value) || DEFAULT_TABLE;

// ---- the story -------------------------------------------------------------

let progress: Progress = parseProgress(saved(PROGRESS_KEY));
// The furthest share passed in one clean stretch, per stage and boss. Shown on the map and in the lists.
let far: Far = parseFar(saved(FAR_KEY));
const persist = (): void => save(PROGRESS_KEY, JSON.stringify(progress));

const stageSelect = element<HTMLSelectElement>('stage');
const mapList = element<HTMLElement>('map');

function fillStages(): void {
  const keep = stageSelect.value;
  stageSelect.replaceChildren(
    new Option('Free practice (use the times table below)', ''),
    ...STAGES.map((s) => {
      const rank = progress.best[String(s.id)];
      const done = progress.cleared.includes(s.id) ? ', boss beaten' : '';
      const furthest = bestWords(far, s.id);
      return new Option(`Stage ${s.id}: ${s.name}, ${s.rule}${done}${rank ? `, best rank ${rank}` : ''}${furthest ? `, ${furthest.replace(/\.$/, '').replace(/\. /g, ', ')}` : ''}`, String(s.id));
    }),
  );
  stageSelect.value = keep;
  mapList.replaceChildren(...mapLines(progress, far).map((line) => Object.assign(document.createElement('li'), { textContent: line })));
}
fillStages();
// A saved choice wins, including "free practice" (empty). Otherwise the story picks up at the next stage.
const savedStage = saved(STAGE_KEY);
stageSelect.value = savedStage !== null ? (savedStage === '' || stageById(Number(savedStage)) ? savedStage : '') : String(nextStage(progress)?.id ?? 1);
const selectedStage = (): Stage | undefined => stageById(Number(stageSelect.value));

type Kind = 'practice' | 'stage' | 'boss';

let kit: Kit = createGhastlyKit(selectedStage() ?? selectedTable());
let stage: Stage | undefined;
let kind: Kind = 'practice';
let upNext: Kind = 'stage';
let bossTries = 0;
let popup: { text: string; at: number } | null = null;
let hud = '';
const log = createSessionLog();
/**
 * Keep it simple: how easy the numbers are, 0 (the stage's whole range), 1 or 2 (its lower end). It moves
 * after each level by how that level went (`adaptEase`), and is kept between visits.
 */
const savedEase = Number(saved(EASE_KEY));
let ease = Number.isFinite(savedEase) && savedEase >= 0 && savedEase <= 2 ? Math.round(savedEase) : EASE_START;

// Which browser voice speaks. Empty means "pick the most natural one". A game could instead plug in
// its own AI voice or recordings with `voice: { provider }` or `voice: { clips }`; see docs/voices.md.
// The narrator's recorded voice is a young British woman, so the browser voice that covers the lines with no
// recording (the numbers) is the closest British English female voice the browser has.
const browserVoice: { names: string[]; lang: string } = { names: [...NARRATOR_BROWSER_VOICES], lang: 'en-GB' };
const savedVoice = saved(VOICE_KEY);
if (savedVoice) browserVoice.names = [savedVoice];
// Recordings: voice/manifest.json (made by `npm run voice`) is loaded if it exists; a line with no clip falls
// back to the browser voice. Opening the page with ?clips=voice/ also finds clips by line name. See docs/voices.md.
const clipBase = new URLSearchParams(location.search).get('clips');
const voiceClips = createVoiceClips({ ...(clipBase ? { fallback: clipsBySlug(clipBase) } : {}) });
const adapter = createWebAdapter({
  region: element('announcements'),
  voice: { browser: browserVoice, clips: (text) => voiceClips.lookup(text) },
  // The band is several notes at once (string, keys, pad, bass, drums, bed), so it needs more voices than the default.
  sound: { maxVoices: 40 },
  // R says the last line again and W says where you are. They are not the switch.
  helpKeys: true,
});

let profile: Profile = adapter.withOsPreferences(adapter.loadProfile() ?? kit.newProfile());

// ---- direct controls (R9) ---------------------------------------------------------
// Sighted players play like any game: Space, a click, a tap or any gamepad button jumps, and the menus are lists moved
// through with the arrows. The words that describe what happens leave the screen: the four countdown pips count, the ghost
// and the boss show the rest, and only a character's own lines are subtitled. Blind, deafblind and one-switch players
// choose "Play by sound" or "One button" and get everything said and written, as before.
const rules = directRules([]);
/** True while direct controls are in force. Before the first-run setup is done the game is scanned and spoken. */
const directNow = (): boolean => isDirect(profile);
/** What an event sends to the player in the controls in force: option labels not said aloud, descriptions not captioned. */
const toPlayer = (type: string, commands: OutputCommand[]): OutputCommand[] => forDirect(type, commands, profile, rules);
let mode: 'menu' | 'card' | 'playing' | 'ending' = 'menu';
let run: Run | null = null;
let level: Level | null = null;
let lastSnapshot: RunSnapshot | null = null;
let falling = false;
let lockoutUntil = 0;
let attemptsAtStart = 0;
/** The game is held with the pause menu open. The level's clock stands still; never begun inside a countdown. */
let paused = false;
/** Escape was pressed inside a countdown: the pause comes at the next quiet moment. */
let pauseQueued = false;
/** Where each row of the open menu was drawn last frame, for the pointer. */
let menuHits: UiHit[] = [];
// The story map: what the mouse is over, whether the items view is open, and whose item is on its card.
let mapHover: string | null = null;
let mapView: 'map' | 'items' = 'map';
let mapItem = 1;

// How the run is going: progress, attempt and best, for the canvas, the live region and the new-best sound.
let farNow = 't3';
let newBestPlayed = false;
/** The best saved when this attempt began, so "new best" means beating what was there. */
let bestAtAttempt = 0;
let lastFalls = 0;
let tells: Tell[] = [];
let tellIndex = 0;

const bestNow = (): number => far[farNow] ?? 0;
const totalObstacles = (): number => level?.obstacles.length ?? 0;
const passedNow = (snap: RunSnapshot): number => (snap.phase === 'done' ? totalObstacles() : snap.obstacle + (snap.jumpedAt !== null ? 1 : 0));
const percentNow = (snap: RunSnapshot | null): number => (snap ? percentPassed(passedNow(snap), totalObstacles()) : 0);

/** The numbers at a fall, said to the live region only: the short reason is what is spoken. */
function announceStats(snap: RunSnapshot): void {
  announce('run-stats', { attempt: snap.falls + 1, percent: percentNow(snap), best: bestNow() }, false);
}

/** Keep the best, and play the new-best sound once an attempt when the clean stretch beats the old one. */
function trackBest(snap: RunSnapshot): void {
  if (snap.falls !== lastFalls) {
    lastFalls = snap.falls;
    newBestPlayed = false;
    bestAtAttempt = bestNow();
    announceStats(snap);
  }
  if (falling) return;
  const pct = percentNow(snap);
  if (pct > bestNow()) {
    // Only a best that was there before is beaten: the very first run has nothing to beat.
    if (!newBestPlayed && bestAtAttempt > 0 && pct > bestAtAttempt) {
      newBestPlayed = true;
      announce('new-best', { percent: pct });
    }
    far = withFar(far, farNow, pct);
    save(FAR_KEY, JSON.stringify(far));
  }
}

const speedSelect = element<HTMLSelectElement>('speed');
const pictureBox = element<HTMLInputElement>('picture');
const voiceBox = element<HTMLInputElement>('voice');
const voiceSpeedSelect = element<HTMLSelectElement>('voicespeed');
const simpleBox = element<HTMLInputElement>('simple');
const gentleBox = element<HTMLInputElement>('gentle');
// Timing help: a press any time in the countdown counts, and the move is made on the beat. The maths is still yours.
const ASSIST_KEY = 'ghastly.assist';
const assistBox = element<HTMLInputElement>('assist');
assistBox.checked = saved(ASSIST_KEY) === 'on';
assistBox.addEventListener('change', () => save(ASSIST_KEY, assistBox.checked ? 'on' : 'off'));
const levelInput = element<HTMLInputElement>('level');
const voicePick = element<HTMLSelectElement>('voicepick');
const stats = element<HTMLElement>('stats');

// ---- settings --------------------------------------------------------------

// Every setting the menus in the game offer, as a real labelled control for screen readers and keyboards, kept
// in step with the menus. The form already has its own controls for the settings listed in `skip`.
const mirror = mirrorSettings(element('settings'), {
  entries: () => profileEntries(() => profile),
  skip: ['profile:speed', 'profile:voice', 'profile:picture', 'profile:voicespeed', 'profile:simple', 'profile:gentle'],
  apply: (id, choice) => setProfile(applySetting(profile, id, choice)),
  say: (text) => say(text),
});

function syncForm(): void {
  speedSelect.value = profile.speed;
  pictureBox.checked = profile.picture;
  voiceBox.checked = profile.voice;
  voiceSpeedSelect.value = String(profile.voiceSpeed);
  simpleBox.checked = profile.simple;
  gentleBox.checked = profile.gentleScares;
  canvas.hidden = !profile.picture;
  mirror.sync();
}

function change(patch: Partial<Profile>): void {
  profile = mergeProfile(profile, patch);
  adapter.saveProfile(profile);
  syncForm();
}

/** List the voices this browser has. They often arrive a moment after the page loads. */
function fillVoices(): void {
  const installed = typeof speechSynthesis !== 'undefined' ? (speechSynthesis.getVoices?.() ?? []) : [];
  const chosen = browserVoice.names[0] ?? '';
  voicePick.replaceChildren(
    new Option('Best natural voice (automatic)', ''),
    ...installed.map((v) => new Option(`${v.name} (${v.lang})`, v.name)),
  );
  voicePick.value = installed.some((v) => v.name === chosen) ? chosen : '';
}

voicePick.addEventListener('change', () => {
  browserVoice.names = voicePick.value ? [voicePick.value] : [];
  save(VOICE_KEY, voicePick.value);
  announceMenu(); // say something at once, so you can hear the voice you just chose
});
if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', fillVoices);

tableSelect.addEventListener('change', () => save(TABLE_KEY, tableSelect.value));
stageSelect.addEventListener('change', () => {
  save(STAGE_KEY, stageSelect.value);
  bossTries = 0;
});
speedSelect.addEventListener('change', () => change({ speed: speedSelect.value as Profile['speed'] }));
pictureBox.addEventListener('change', () => change({ picture: pictureBox.checked }));
voiceBox.addEventListener('change', () => change({ voice: voiceBox.checked }));
voiceSpeedSelect.addEventListener('change', () => {
  change({ voiceSpeed: validVoiceSpeed(Number(voiceSpeedSelect.value)) });
  say(fill(SAYS.voiceSpeed, { speed: voiceSpeedSelect.selectedOptions[0]?.text ?? '' })); // heard at once, at the new speed
});
// Turning Keep it simple on turns Gentle scares on too (R5.1); either can be turned off on its own afterwards.
simpleBox.addEventListener('change', () => change({ simple: simpleBox.checked, ...(simpleBox.checked ? { gentleScares: true, subtitles: true } : {}) }));
gentleBox.addEventListener('change', () => change({ gentleScares: gentleBox.checked }));
// The Start button plays at once: a mouse user does not need the scanning menu.
element('start').addEventListener('click', () => {
  adapter.unlock();
  soundUnlocked = true;
  menus.close();
  play();
});
element('download').addEventListener('click', downloadCsv);

// ---- output ----------------------------------------------------------------

const rate = (): number => kit.timing.rates[profile.speed];

/** Send one event through the channels to the player. `now` is level time in running seconds. */
function emit(event: SemanticEvent, now: number): void {
  // While the clock slows for words, the coded music's bars give way to the calm breakdown on real time (holdMusic).
  if (event.type === EVENT_TYPES.atmosphere && paceNow() < 1 && adapter.songState() !== 'playing') return;
  adapter.perform(toPlayer(event.type, kit.render(withBand(event), profile)), { now, rate: rate() * paceNow() }, profile);
  if (event.type === EVENT_TYPES.fallReason) {
    falling = true;
    // A fall muffles the music for a moment: it opens up again when play resumes (onRestart).
    adapter.muffleMusic(true);
    // The first fall at an obstacle: the reason and the lesson are heard in full before the countdown
    // comes back, so that retry may wait for the words. A repeat fall says only the short reason and the
    // attempt, and play does not wait for them (property 20).
    if (event.data?.again !== true) run?.holdForWords(performance.now(), wordsMs(event));
  }
  // A new move, a gate's choice and the coach: the run itself makes sure their words end before the countdown (actMs).
  if (boss && stage) bossReacts(event, now);
  // A word above the ghost, so the judgement is seen as well as heard. It is shown still, never flashed.
  if (event.type === EVENT_TYPES.judged) {
    const grade = String(event.data?.grade ?? '');
    popup = { text: grade === 'perfect' ? 'Perfect!' : grade === 'good' ? 'Good' : 'Ok', at: performance.now() };
  }
}

/**
 * Tell the band how the run is going on each bar's atmosphere event: the streak (the music builds with it)
 * and, in a boss fight, the phase (1 once the boss is down to half: the key lifts and the drums get busier,
 * on the same grid, so no press moves).
 */
function withBand(event: SemanticEvent): SemanticEvent {
  if (event.type !== EVENT_TYPES.atmosphere) return event;
  const phase = boss && boss.max > 0 && boss.health * 2 <= boss.max ? 1 : 0;
  // Bars since phase 2 began, so the boss track can riser into it and strike on the next bar.
  const bar = typeof event.data?.bar === 'number' ? event.data.bar : 0;
  if (phase === 0 || (phase2FromBar !== null && bar < phase2FromBar)) phase2FromBar = null;
  if (phase === 1 && phase2FromBar === null) phase2FromBar = bar;
  const phaseBar = phase === 1 ? bar - (phase2FromBar ?? bar) : 0;
  return { ...event, data: { ...event.data, streak: lastSnapshot?.streak ?? 0, phase, phaseBar } };
}

/** The bar on which the boss first went below half health, or null while it has not. */
let phase2FromBar: number | null = null;

// ---- the boss fight ----------------------------------------------------------

/** The boss's state while a fight is on. Every right move is a hit. At zero the boss falls. */
let boss: BossState | null = null;
let bossDown = false;
/** The last hit lands, then the keeper's fall is played as a short scene, then the fight ends. */
const BOSS_FALL_AFTER_MS = 250;

// ---- the boss cutscenes ------------------------------------------------------------

/** The scene playing now, if any: the keeper's entrance, its turn at half health, or its fall. The level's clock holds. */
let cut: Cutscene | null = null;
/** What comes when the scene ends (or is skipped): the introduction, the second phase, the result. */
let cutAfter: (() => void) | null = null;
/** The keeper is down to half: its turn plays at the next quiet moment, never inside a countdown. */
let phaseQueued = false;
let phaseShown = false;
let defeatShown = false;

/**
 * The keeper's own words. On screen they are the banner beside it (cutscene-draw.ts), not a caption. Every line goes to
 * the live text; with scanning, or with the picture off, the voice reads it in the keeper's own voice too.
 */
function sayBossLine(line: string): void {
  if (!stage) return;
  const voiced = !directNow() || !profile.picture;
  const commands = kit
    .render({ type: 'story-taunt', at: 0, data: { taunt: line, boss: stage.boss.name } }, profile)
    .flatMap((c): OutputCommand[] => (c.channel === 'captions' ? [] : c.channel === 'speech' && !voiced ? [{ ...c, aloud: false, recall: false }] : [c]));
  adapter.perform(commands, { now: 0, rate: 1 }, profile);
}

function beginCut(kind: CutKind, now: number, after: () => void): void {
  if (!stage) return after();
  cut = cutscene(kind, stage.boss.look, stage.boss.name, stage.name, now);
  cutAfter = after;
  helpScan = null;
  run?.holdUntil(now + 300);
  sayBossLine(cut.line);
}

/** End the scene, played out or skipped, and go on. */
function endCut(skipped: boolean): void {
  const after = cutAfter;
  if (skipped) adapter.cancelPending({ silence: true }); // the keeper's line stops with its scene
  cut = null;
  cutAfter = null;
  after?.();
}

function resetCuts(): void {
  cut = null;
  cutAfter = null;
  phaseQueued = false;
  phaseShown = false;
  defeatShown = false;
}

/** Play a boss's recorded grunt after `delayMs`, at the player's speech volume. A file that will not play is simply silent. */
function playGrunt(url: string, delayMs: number): void {
  if (profile.volume.speech <= 0) return;
  const volume = Math.min(1, profile.volume.speech);
  setTimeout(() => {
    try {
      const audio = new Audio(url);
      audio.volume = volume;
      void audio.play().catch(() => undefined);
    } catch {
      // No audio here: the caption and the picture still tell what happened.
    }
  }, delayMs);
}

/** The boss reacts to the fight: it throws as each projectile comes, groans when hit, laughs at a mistake. */
function bossReacts(event: SemanticEvent, now: number): void {
  if (!boss || !stage || bossDown) return;
  const realNow = performance.now();
  const say = (type: string, at: number, data?: Record<string, unknown>): void => {
    const e: SemanticEvent = data ? { type, at, data } : { type, at };
    let commands = toPlayer(type, kit.render(e, profile));
    // A recorded grunt (after a hit) or laugh (after a fall) replaces the synthesised sound at the same moment.
    // The caption and the rest stay as they are. Both come after a press or a fall, never inside a countdown.
    const kind = type === 'boss-hurt' ? 'hurt' : type === 'boss-laugh' ? 'laugh' : '';
    const clip = kind && stage ? voiceClips.grunt(stage.boss.name, kind) : undefined;
    if (clip) {
      commands = commands.filter((c) => c.channel !== 'sound');
      playGrunt(clip, Math.max(0, ((at - now) / rate()) * 1000));
    }
    adapter.perform(commands, { now, rate: rate() }, profile);
  };
  if (event.type === EVENT_TYPES.approaching) {
    const at = Math.max(now, event.at - THROW_LEAD);
    // A pattern boss has a throw sound for each kind; the others have one.
    const kind = stage.boss.pattern ? throwByName(stage.boss.pattern, String(event.data?.object ?? '')) : undefined;
    say(kind ? `boss-throw-${kind.id}` : 'boss-throw', at);
    boss.throwAt = realNow + ((at - now) / rate()) * 1000;
  } else if (event.type === EVENT_TYPES.judged || event.type === EVENT_TYPES.passed) {
    boss.health = Math.max(0, boss.health - 1);
    boss.hurtAt = realNow;
    say('boss-hurt', event.at, { boss: boss.name, left: boss.health });
    if (boss.health === 0) bossDown = true; // the frame loop ends the fight once the hit has landed
    // Down to half: the keeper's turn plays at the next quiet moment (the frame loop waits for one).
    else if (!phaseShown && boss.health * 2 <= boss.max) phaseQueued = true;
  } else if (event.type === EVENT_TYPES.fallReason) {
    boss.laughAt = realNow;
    say('boss-laugh', event.at);
  }
}

/** How long an event's words take to say, with a little to spare, because voices differ in speed. */
function wordsMs(event: SemanticEvent): number {
  // Words plus any boss's signature sound before them.
  const ms = totalSpokenMs(kit.render(event, profile));
  return wordsHoldMs(ms);
}

/**
 * The time to react after words the player must act on, by how they play: Keep it simple the longest, then by sound
 * (picture off) and one button (scanning), who hear every word; direct controls, who also see the numbers, the least.
 */
function reactMs(): number {
  if (profile.simple) return 1400;
  if (!profile.picture || !directNow()) return 900;
  return 600;
}

/** Words the player must act on (a gate, a portal, the coach, the rule): said in full, then the time to react. */
function actMs(event: SemanticEvent): number {
  const ms = totalSpokenMs(toPlayer(event.type, kit.render(event, profile)));
  return ms <= 0 ? 0 : wordsHoldMs(ms) + reactMs();
}

/** How fast the level's clock runs now, as a share of its usual rate (1, or lower while it slows for words). */
const paceNow = (): number => run?.snapshot().pace ?? 1;

/** Say something that is not part of a level, such as the menu or a result. */
function announce(type: string, data?: Record<string, unknown>, aloud = true): void {
  const event: SemanticEvent = data ? { type, at: 0, data } : { type, at: 0 };
  adapter.perform(toPlayer(type, kit.render(event, profile)), { now: 0, rate: 1 }, aloud ? profile : { ...profile, voice: false });
}

/**
 * The story is told one fixed line at a time (story.ts). Each line is said through the channels, and the next one
 * comes when it has been said. One press skips the line being said; "Say that again" says it again. It only runs
 * in the quiet: a stage card, a result, the ending. Never inside a countdown.
 */
const tale = createStory({
  say: (line) => {
    const event: SemanticEvent = line.data ? { type: line.type, at: 0, data: { ...line.data } } : { type: line.type, at: 0 };
    const commands = toPlayer(line.type, kit.render(event, profile));
    adapter.perform(commands, { now: 0, rate: 1 }, profile);
    // How long it takes at the player's voice speed, with any boss's signature before it.
    return totalSpokenMs(commands);
  },
  speaking: () => adapter.speaking(),
  stop: () => adapter.cancelPending({ silence: true }),
});
/** The sound bed of the story scene being told (story-art.ts): what the picture shows, in sound, for every player. */
let bedScene: { at: number; ms: number } | null = null;
function storySounds(now: number): void {
  const told = tale.view();
  if (!told?.line.panel || !soundUnlocked) {
    bedScene = null;
    return;
  }
  if (bedScene?.at !== told.sceneAt) bedScene = { at: told.sceneAt, ms: -1 };
  const ms = now - told.sceneAt;
  const sounds = storyBed(told.line.panel, bedScene.ms, ms, profile.volume.music);
  bedScene.ms = ms;
  if (sounds.length > 0) adapter.perform(sounds, { now: 0, rate: 1 }, profile);
}

/** The ending: set when the last boss is beaten, and the next press begins it. */
let endingNext = false;
let endingAt = 0;
let endingDone = false;

/** The menu line: the story says where you are; free practice just says to start. */
function announceMenu(aloud = true): void {
  if (selectedStage()) announce('story-menu', { where: describeNext(progress) }, aloud);
  else announce('menu', undefined, aloud);
}

/** Plain text to speech, captions and the log, for messages the kit has no event for. */
function say(text: string): void {
  // With direct controls a line like "Voice speed: Normal" is said and written to the live text, not captioned on screen.
  const cmds: OutputCommand[] = [
    { channel: 'speech', senses: ['hearing'], at: 0, text },
    ...(directNow() || !profile.subtitles ? [] : [{ channel: 'captions', senses: ['sight'], at: 0, text } as OutputCommand]),
  ];
  adapter.perform(cmds, { now: 0, rate: 1 }, profile);
}

// ---- playing ---------------------------------------------------------------

function readSeed(): number {
  const fromUrl = new URLSearchParams(location.search).get('level');
  const n = Math.floor(Number(fromUrl ?? levelInput.value));
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

const isRight = (a: Attempt): boolean => a.result === 'cleared' || a.result === 'passed';

/** "Right" counts a question once: a stone you got wrong at first is not right, even if you got it on the retry. */
function rightCount(total: number): number {
  const mine = log.entries().slice(attemptsAtStart);
  const missed = new Set(mine.filter((a) => !isRight(a)).map((a) => a.obstacle));
  return total - missed.size;
}

function start(what: Kind): void {
  const story = selectedStage();
  kind = what !== 'practice' && story ? what : 'practice';
  stage = kind === 'practice' ? undefined : story;
  kit = createGhastlyKit(stage ?? selectedTable(), { boss: kind === 'boss' });
  popup = null;
  hud = '';
  const seed = readSeed() + (kind === 'boss' ? 7919 + bossTries : 0);
  const count = stage ? (kind === 'boss' ? stage.boss.count : stage.count) : undefined;
  try {
    // The game never serves a level the proof refuses (Requirement 8.9).
    // Keep it simple: this player's level is spaced so no two decisions are within 2.5 s at their speed, with
    // easier numbers. The seed gives everyone else the same level as ever.
    const keep = profile.simple ? { simple: { speed: profile.speed, ease } } : {};
    // The promises for this player are proved too: one thing at a time (Keep it simple), gentle loudness (Gentle scares).
    level = kit.refuseIfFailing(kit.generate(seed, { ...(count ? { count } : {}), ...keep }), `Level ${seed}`, {
      ...(profile.simple ? { simpleAt: profile.speed } : {}),
      ...(profile.gentleScares ? { gentleAt: profile.speed, profile } : {}),
    });
  } catch (error) {
    if (error instanceof LevelRefused) {
      say(error.message);
      return;
    }
    throw error;
  }
  adapter.cancelPending({ silence: true });
  adapter.muffleMusic(false);
  adapter.visual.reset();
  paused = false;
  pauseQueued = false;
  musicKit = null; // the level brings its own music; the map's tune starts again afterwards
  falling = false;
  farNow = farKey(stage?.id, kind === 'boss', selectedTable());
  newBestPlayed = false;
  bestAtAttempt = bestNow();
  lastFalls = 0;
  tells = kind === 'boss' && stage?.boss.pattern ? bossTells(level) : [];
  tellIndex = 0;
  lastSnapshot = null;
  attemptsAtStart = log.entries().length;
  // A stage plays over its recorded song (the boss fight over its most intense stretch). Practice, and the
  // setting Music source: Made in code, keep the coded music. A song that fails to load falls back to it.
  const songTrack = stage && kind !== 'practice' && profile.musicSource !== 'code' ? songTrackOf(stage, kind === 'boss') : undefined;
  if (songTrack) adapter.startSong({ url: songTrack.url, at0: songTrack.at0, loopFrom: songTrack.loopFrom, loopTo: songTrack.loopTo, duck: songTrack.duck });
  else adapter.stopSong();
  mode = 'playing';
  const total = level.obstacles.length;
  run = kit.run({
    level,
    speed: profile.speed,
    picture: profile.picture,
    assist: assistBox.checked,
    coachLeadMs: profile.coachLeadMs,
    startReal: performance.now(),
    // Words before the action: gates are asked before their countdowns, and the clock slows if the words need it.
    askAhead: true,
    // By sight the gate's numbers are on screen too, so the short form is said; Keep it simple keeps the plainest whole words.
    askShort: directNow() && profile.picture && !profile.simple,
    wordsMs: actMs,
    emit,
    onAttempt: (attempt: Attempt) => {
      log.record(attempt);
      showStats();

    },
    onRestart: (levelTime: number) => {
      adapter.cancelPending(); // sounds scheduled for the old try no longer apply
      adapter.muffleMusic(false); // play resumes: the music opens up again
      falling = false;
      // A tell already heard is not told again: the next one is the first that is still ahead.
      const ahead = tells.findIndex((x) => x.at >= levelTime - 1e-9);
      tellIndex = ahead < 0 ? tells.length : ahead;
    },
  });
  if (kind === 'boss' && stage) {
    // A pattern boss is a song, so how many throws there are comes from the song.
    const need = needed(stage.boss, total);
    boss = { look: stage.boss.look, name: stage.boss.name, health: need, max: need, throwAt: -1e9, hurtAt: -1e9, laughAt: -1e9 };
    bossDown = false;
    resetCuts();
    const intro = { boss: stage.boss.name, need, total, prompt: kit.lesson?.prompt ?? '' };
    const introMs = actMs({ type: 'boss-intro', at: 0, data: intro });
    const pattern = stage.boss.pattern !== undefined;
    // The keeper arrives first (a short scene, one press skips it), then the introduction; the clock holds for both.
    beginCut('entrance', performance.now(), () => {
      if (!run || mode !== 'playing') return;
      announce('boss-intro', intro);
      // With a pattern, the first tell comes soon after the start, so the whole introduction is heard first.
      if (pattern) run.holdUntil(performance.now() + introMs);
      else run.holdForWords(performance.now(), introMs);
    });
  } else {
    resetCuts();
    boss = null;
    announce('intro', { prompt: kit.lesson?.prompt ?? '' });
    // The first countdown waits until the rule has been said.
    // At the very start nothing is moving yet, so the clock simply waits (no slowing needed); then the time to react.
    run.holdForWords(performance.now(), actMs({ type: 'intro', at: 0, data: { prompt: kit.lesson?.prompt ?? '' } }));
  }
}

/** The level was finished: let its last chime and "Level complete" play, then give the result. */
function finish(): void {
  const score = run?.snapshot().score ?? 0;
  const total = level?.obstacles.length ?? 0;
  const right = rightCount(total);
  const rank = level ? kit.rank(level, score).rank : 'C';
  const played = stage;
  const was = kind;
  // Keep it simple: the numbers get easier after misses and harder after a clean run, never past the stage's own range.
  if (profile.simple) {
    ease = adaptEase(ease, log.entries().slice(attemptsAtStart).map(isRight));
    save(EASE_KEY, String(ease));
  }
  lastSnapshot = run?.snapshot() ?? null;
  mode = 'menu';
  run = null;
  resetCuts();
  falling = false;
  hud = '';
  lockoutUntil = performance.now() + 1500; // a stray press must not restart at once
  fillStages(); // the furthest run is in the stage list and the map text

  if (was === 'stage' && played) {
    progress = withRank(progress, played.id, rank);
    persist();
    fillStages();
    mode = 'card';
    upNext = 'boss';
    setTimeout(() => {
      if (mode === 'card') {
        // The result, the boss arriving and speaking in its own voice, the rules of a boss fight (once), the invitation.
        const rulesHeard = saved(RULES_KEY) === 'seen';
        if (!rulesHeard) save(RULES_KEY, 'seen');
        tale.start(bossLines(played.id, { place: played.name, right, total, rank }, { name: played.boss.name, taunt: played.boss.taunt }, rulesHeard), performance.now());
      }
    }, 1200);
  } else if (was === 'boss' && played) {
    const need = boss?.max ?? needed(played.boss);
    const hits = boss ? boss.max - boss.health : right;
    const won = hits >= need;
    boss = null;
    bossDown = false;
    if (won) {
      progress = withBoss(withRank(progress, played.id, rank), played.id);
      persist();
      bossTries = 0;
      const next = nextStage(progress);
      if (next) {
        stageSelect.value = String(next.id);
        save(STAGE_KEY, stageSelect.value);
      }
      fillStages();
    } else {
      bossTries += 1;
      mode = 'card';
      upNext = 'boss';
    }
    setTimeout(() => {
      if (mode === 'playing') return;
      if (won) {
        // The keeper falls and the light comes home; then the item. After the last keeper, the next press tells the ending.
        tale.start(afterBossLines({ boss: played.boss.name, item: played.boss.item.name, blurb: played.boss.item.blurb }), performance.now());
        endingNext = played.id === STAGES[STAGES.length - 1]!.id;
      } else {
        announce('boss-lost', { boss: played.boss.name, hits, need });
      }
    }, 1200);
  } else {
    setTimeout(() => {
      if (mode === 'menu') announce('summary', { rank, score, scoreWords: numberWords(score), right, total });
    }, 1200);
  }
}

/** Stop everything and come back to the start. */
function toMenu(): void {
  tale.cancel();
  endingNext = false;
  helpScan = null;
  paused = false;
  pauseQueued = false;
  mode = 'menu';
  run = null;
  resetCuts();
  lastSnapshot = null;
  falling = false;
  hud = '';
  fillStages();
  adapter.cancelPending({ silence: true });
  menus.close();
  if (directNow() || (profile.scanning && soundUnlocked)) openMenus(performance.now());
  else announceMenu();
}

/** The ending: the lit Above, and the last lines of the story over it. The next press after them goes back to the title. */
function beginEnding(now: number): void {
  endingNext = false;
  endingDone = false;
  endingAt = now;
  mode = 'ending';
  helpScan = null;
  tale.start(endingLines(), now, () => {
    endingDone = true;
    say(SAYS.endingDone);
  });
}

// ---- the one-switch menu ------------------------------------------------------------

/**
 * Everything on the page can be done with one switch: the menu lights each entry in turn and says
 * it, and a press chooses. Settings change with each press and say their new value. The first time,
 * a short setup asks how you like to play. The page's form does the same for mouse and keyboard.
 */
const menuVoice = createMenuVoice();
const menus = createMenuStack({
  dwellMs: () => profile.dwellMs,
  // With scanning off, only the player moves the highlight (arrows, a pointer, the d-pad).
  scanning: () => profile.scanning && !directNow(),
  // The highlight waits for a line still being said (a speech end event), up to twice its estimate.
  speaking: () => adapter.speaking(),
  // "Say that again" and "Where am I? What next?" are the last entries of every menu.
  // With direct controls they are the keys R and W, not entries of a menu.
  help: () => !directNow(),
  // A setting is applied before its new value is said, so a new voice speed is heard at the new speed.
  apply: (r) => {
    if (r.id.startsWith('profile:')) setProfile(applySetting(profile, r.id, r.choice));
  },
  say: (lit, opening) => {
    // The plain label, and the guide's aside the first time the entry is lit or when its value changes.
    const words = menuVoice(lit, profile.simple);
    announce(EVENT_TYPES.menuOption, { label: opening ? `${opening} ${words}` : words, index: lit.index, count: lit.count });
    // The highlight waits for the whole line, so the aside is never cut off by the next entry.
    if (words !== lit.label) menus.hold(performance.now(), speechMs(words));
  },
});

/** The title menu: where the story goes on, the map, free practice, the settings and who made it. */
function mainEntries(): MenuEntry[] {
  return [
    { kind: 'action', id: 'play', label: 'Play' },
    { kind: 'action', id: 'map', label: 'Story map' },
    { kind: 'action', id: 'practice', label: 'Free practice' },
    { kind: 'action', id: 'settings', label: 'Settings' },
    { kind: 'action', id: 'credits', label: 'Credits' },
  ];
}

const stageEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'stage',
  name: 'Stage',
  choices: [{ label: 'Free practice' }, ...STAGES.map((st) => ({ label: `${st.id}, ${st.name}, ${st.rule}${bestWordsSpoken(far, st.id) ? `. ${bestWordsSpoken(far, st.id)}` : ''}` }))],
  current: () => (selectedStage() ? STAGES.indexOf(selectedStage()!) + 1 : 0),
});
const tableEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'table',
  name: 'Practice table',
  choices: TABLES.map((t) => ({ label: `${t} times` })),
  current: () => Math.max(0, (TABLES as readonly number[]).indexOf(selectedTable())),
});
const assistEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'assist',
  name: 'Timing help',
  choices: [{ label: 'Off' }, { label: 'On, press any time in the countdown' }],
  current: () => (assistBox.checked ? 1 : 0),
});
/** The voices this browser has. Left out when it has none (a setting needs two choices). */
function voiceEntries(): MenuEntry[] {
  const installed = (typeof speechSynthesis !== 'undefined' ? (speechSynthesis.getVoices?.() ?? []) : []).slice(0, 40);
  if (installed.length === 0) return [];
  return [
    {
      kind: 'setting',
      id: 'voicepick',
      name: 'Voice for the numbers',
      choices: [{ label: 'Best natural voice, automatic' }, ...installed.map((v) => ({ label: v.name }))],
      current: () => Math.max(0, installed.findIndex((v) => v.name === browserVoice.names[0]) + 1),
    },
  ];
}
/** The level number: 1 to 12 here; any other is typed in the page's number box or the address (?level=). */
const LEVEL_CHOICES = 12;
const levelEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'level',
  name: 'Level number',
  choices: [...Array.from({ length: LEVEL_CHOICES }, (_, i) => ({ label: String(i + 1) })), { label: 'Another, set in the address or the number box' }],
  current: () => (readSeed() <= LEVEL_CHOICES ? readSeed() - 1 : LEVEL_CHOICES),
});

/** Settings, in pages. The game's own choices sit on the page they belong to. */
function settingsMenu(id: string): { title: string; entries: MenuEntry[] } {
  const page = pageId(id);
  if (!page) return { title: 'Settings', entries: settingsRoot() };
  return settingsPage(page, {
    profile: () => profile,
    extras: {
      gameplay: [assistEntry(), stageEntry(), tableEntry()],
      audio: voiceEntries(),
      data: [{ kind: 'action', id: 'download', label: 'Download results (CSV)' }, levelEntry()],
    },
  });
}

function storyMapMenu(): { title: string; entries: MenuEntry[] } {
  return { title: 'Story map', entries: [{ kind: 'action', id: 'play', label: 'Play this stage' }, stageEntry(), itemEntry()] };
}
/** The items, one per boss. While this entry is lit, the map shows the items view with this one on its card. */
const itemEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'item',
  name: 'Items',
  choices: STAGES.map((st) => ({
    label: progress.cleared.includes(st.id) ? `${st.boss.item.name}, won from ${st.boss.name}` : `${st.boss.item.name}, not won yet. Beat ${st.boss.name} to win it`,
  })),
  current: () => Math.max(0, mapItem - 1),
});
function practiceMenu(): { title: string; entries: MenuEntry[] } {
  return { title: 'Free practice', entries: [{ kind: 'action', id: 'practice-go', label: 'Begin practice' }, tableEntry()] };
}
function creditsMenu(): { title: string; entries: MenuEntry[] } {
  return { title: 'Credits', entries: CREDITS.map((line, i) => ({ kind: 'action' as const, id: `credit:${i}`, label: line })) };
}
function pauseMenu(): { title: string; entries: MenuEntry[] } {
  return {
    title: 'Paused',
    entries: [
      { kind: 'action', id: 'resume', label: 'Resume' },
      { kind: 'action', id: 'settings', label: 'Settings' },
      { kind: 'action', id: 'quit', label: 'Quit to the title' },
    ],
  };
}

/** The main menu's title: where the story is. Said once, as the menu opens. */
const mainTitle = (): string => `Ghastly Moves. ${describeNext(progress)}`;

function openMenus(now: number): void {
  menus.close();
  if (!profile.setupDone) menus.open({ title: 'Welcome. How would you like to play?', entries: setupEntries(() => profile) }, now);
  else menus.open({ title: mainTitle(), entries: mainEntries() }, now);
}

function menuPress(now: number): void {
  const r = menus.press(now);
  if (!r) return;
  if (r.kind === 'action') {
    if (isHelpId(r.id)) {
      // Said at once, free, and the highlight waits for it before it moves on.
      menus.hold(now, r.id === HELP_AGAIN ? helpAgain() : helpWhere());
    } else if (r.id === 'play') {
      menus.close();
      play();
    } else if (r.id === 'map') {
      menus.open(storyMapMenu(), now);
    } else if (r.id === 'practice') {
      menus.open(practiceMenu(), now);
    } else if (r.id === 'practice-go') {
      stageSelect.value = '';
      save(STAGE_KEY, '');
      menus.close();
      play();
    } else if (r.id === 'credits') {
      menus.open(creditsMenu(), now);
    } else if (r.id === 'settings') {
      menus.open(settingsMenu(''), now);
    } else if (pageId(r.id)) {
      menus.open(settingsMenu(r.id), now);
    } else if (r.id === 'resume') {
      resume();
    } else if (r.id === 'quit') {
      toMenu();
    } else if (r.id === 'download') {
      downloadCsv();
      say(log.entries().length > 0 ? SAYS.saved : SAYS.nothingSaved);
    } else if (r.id.startsWith('setup:')) {
      const done = applySetup(profile, r.id)!;
      setProfile(done.profile);
      if (menus.depth() > 1) {
        // Chosen from Settings, Accessibility: stay there, and say what changed.
        if (done.says) menus.hold(now, sayHelp(done.says));
        return;
      }
      menus.close();
      // What the choice did is said first, in the same line as the menu, so nothing cuts it off.
      menus.open({ title: mainTitle(), entries: mainEntries() }, now, undefined, done.says || undefined);
      if (done.more) menus.open(settingsMenu(''), now);
    }
    return;
  }
  if (r.id === 'stage') {
    stageSelect.value = r.choice === 0 ? '' : String(STAGES[r.choice - 1]!.id);
    save(STAGE_KEY, stageSelect.value);
    bossTries = 0;
  } else if (r.id === 'table') {
    tableSelect.value = String(TABLES[r.choice]);
    save(TABLE_KEY, tableSelect.value);
  } else if (r.id === 'assist') {
    assistBox.checked = r.choice === 1;
    save(ASSIST_KEY, assistBox.checked ? 'on' : 'off');
  } else if (r.id === 'voicepick') {
    const installed = (typeof speechSynthesis !== 'undefined' ? (speechSynthesis.getVoices?.() ?? []) : []).slice(0, 40);
    voicePick.value = r.choice === 0 ? '' : (installed[r.choice - 1]?.name ?? '');
    voicePick.dispatchEvent(new Event('change'));
  } else if (r.id === 'level') {
    if (r.choice < LEVEL_CHOICES) levelInput.value = String(r.choice + 1);
  } else if (r.id === 'item') {
    mapItem = r.choice + 1;
  } else {
    setProfile(applySetting(profile, r.id, r.choice));
  }
}

// ---- pause ---------------------------------------------------------------------------------

/** Hold the game and open the pause menu. The level's clock stands still; sound that is already playing rings out. */
function pause(): void {
  if (mode !== 'playing' || !run || paused || bossDown || cut) return;
  const now = performance.now();
  helpScan = null;
  pauseQueued = false;
  paused = true;
  run.holdUntil(now + 300); // from this very frame
  menus.close();
  menus.open(pauseMenu(), now);
}

function resume(): void {
  if (!paused) return;
  paused = false;
  menus.close();
  // A short breath before level time runs again, so the first thing back is never a surprise.
  run?.holdUntil(performance.now() + 600);
  say(SAYS.back);
}

/** A pause may begin when no countdown or line is due for this long (real ms): the hold and the lookahead fit inside it. */
const PAUSE_KEEP_MS = 800;

/** Escape: out of a sub-menu, off a pause, into a pause, or back to the title. */
function escape(): void {
  const now = performance.now();
  if (menus.top() && menus.depth() > 1) return menus.back(now);
  if (paused) return resume();
  // Escape skips a cutscene, as a press does.
  if (cut && mode === 'playing') return endCut(true);
  // Escape skips the story scene being told (a press skips only the sentence).
  if (mode !== 'playing' && tale.skipScene(now)) return;
  if (mode === 'playing' && run) {
    // Held at once in the quiet; inside a countdown it waits for the next quiet moment and says so.
    if (calmNow(now) >= PAUSE_KEEP_MS) return pause();
    pauseQueued = true;
    say(SAYS.pausing);
    return;
  }
  toMenu();
}

function setProfile(next: Profile): void {
  profile = next;
  adapter.saveProfile(profile);
  syncForm();
}

/** Play: a story stage opens with a card that tells where you are, then the next press begins. */
function play(): void {
  const story = selectedStage();
  if (story) {
    kit = createGhastlyKit(story);
    mode = 'card';
    upNext = 'stage';
    // The story: the opening before the first stage (all of it the first time, only the control line after that),
    // then the stage's own line, then the invitation to begin.
    const opening = story.id === 1 ? openingLines(profile, directNow(), saved(OPENING_KEY) !== 'seen') : [];
    if (story.id === 1) save(OPENING_KEY, 'seen');
    tale.start([...opening, ...stageLines(story.id, story.rule)], performance.now());
  } else {
    start('practice');
  }
}

// ---- say that again, and where am I ------------------------------------------------------

/**
 * Both lines are free: they change nothing in the game, and cost nothing. Say one at once, as the
 * narrator, and return how long it takes, so a menu can wait for it. A help line is not itself
 * something "Say that again" repeats, unless it is an answer worth hearing twice.
 */
function sayHelp(text: string, again = false): number {
  const cmds: OutputCommand[] = [
    { channel: 'speech', senses: ['hearing'], at: 0, text, mode: 'cut-in', ...(again ? {} : { recall: false }) },
    ...(profile.subtitles ? [{ channel: 'captions', senses: ['sight'], at: 0, text } as OutputCommand] : []),
  ];
  adapter.perform(cmds, { now: 0, rate: 1 }, profile);
  return wordsHoldMs(speechMs(text));
}

/** Say the last spoken line again, with its speaker. If there is none yet, say so in one short line. */
function helpAgain(): number {
  const said = adapter.repeatLast(profile);
  if (said) return wordsHoldMs(speechMs(said.text));
  return sayHelp(profile.simple ? SAYS.nothingAgainPlain : SAYS.nothingAgain);
}

/** One plain line: where you are, how far, and what to press on. */
function whereLine(): string {
  if (mode === 'playing' && level && run) {
    const snap = lastSnapshot ?? run.snapshot();
    const place = stage ? fill(WHERE_AM_I.stage, { id: stage.id, name: stage.name }) : fill(WHERE_AM_I.practice, { table: selectedTable() });
    const fight = kind === 'boss' && stage ? ` ${boss ? fill(WHERE_AM_I.fightHits, { boss: stage.boss.name, hits: boss.health }) : fill(WHERE_AM_I.fight, { boss: stage.boss.name })}` : '';
    const part = sectionAt(level, snap.t)?.name;
    const move = moveAt(level, snap.t);
    const press = move === 'flip' ? ` ${WHERE_AM_I.flip}` : move === 'switch' ? ` ${WHERE_AM_I.switch}` : ` ${WHERE_AM_I.press}`;
    const goal = kit.lesson?.prompt ?? WHERE_AM_I.press;
    return `${place}${fight} ${part ? `${fill(WHERE_AM_I.part, { part })} ` : ''}${fill(WHERE_AM_I.done, { percent: percentNow(snap) })} ${goal}${move === 'jump' ? '' : press}`.replace(/\s+/g, ' ');
  }
  if (mode === 'card') {
    const s = upNext === 'boss' ? stage : selectedStage();
    if (s) {
      return upNext === 'boss'
        ? `${fill(WHERE_AM_I.nextBoss, { boss: s.boss.name })} ${bossTries > 0 ? `${fill(WHERE_AM_I.tried, { n: bossTries })} ` : ''}${WHERE_AM_I.fightKey}`
        : fill(WHERE_AM_I.card, { id: s.id, name: s.name, rule: s.rule });
    }
  }
  const chosen = selectedStage();
  const goal = chosen ? fill(WHERE_AM_I.chosenStage, { id: chosen.id, name: chosen.name, rule: chosen.rule }) : fill(WHERE_AM_I.chosenPractice, { table: selectedTable() });
  return `${WHERE_AM_I.menu} ${describeNext(progress)} ${goal} ${WHERE_AM_I.choose}`;
}

function helpWhere(): number {
  return sayHelp(whereLine(), true);
}

/** Keep it simple, and every player: the help scan during play. It is offered only in the quiet. */
const HELP_OPEN_MS = 3000;
const HELP_KEEP_MS = 1800;
const HELP_OPTIONS: ScanOption[] = [
  { id: HELP_AGAIN, label: HELP_AGAIN_LABEL },
  { id: HELP_WHERE, label: HELP_WHERE_LABEL },
  { id: 'help:pause', label: 'Pause' },
  { id: 'help:carry-on', label: 'Carry on' },
];
let helpScan: Scanner | null = null;

/**
 * Real ms until anything in the level will be heard or ask for a press: the next line, countdown or boss
 * tell. Zero while a countdown is running; large in a rest, after a fall, and while the introduction is said.
 * Help is offered only while this is long, so it never sits on a countdown and never moves one.
 */
function calmNow(now: number): number {
  if (!run || mode !== 'playing') return 0;
  const snap = lastSnapshot ?? run.snapshot();
  // A pattern boss's tell comes before its countdown: it is a sound to be heard too.
  const nextTell = boss && tellIndex < tells.length ? Math.max(0, ((tells[tellIndex]!.at - TELL_LOOKAHEAD - snap.t) / rate()) * 1000) : Infinity;
  // After a fall in a fight with tells, the tells come back with the restart: no help until play is under way.
  if (snap.phase === 'recover' && stage?.boss.pattern && kind === 'boss') return 0;
  return Math.min(run.calmMs(now), nextTell);
}

function announceHelpOption(lit: ScanOption): void {
  announce(EVENT_TYPES.menuOption, { label: lit.label, index: HELP_OPTIONS.findIndex((o) => o.id === lit.id) + 1, count: HELP_OPTIONS.length });
}

function openHelp(now: number): void {
  helpScan = createScanner({ options: HELP_OPTIONS, dwellMs: profile.dwellMs, speaking: () => adapter.speaking() });
  const lit = helpScan.start(now);
  if (lit) announceHelpOption(lit);
}

function chooseHelp(): void {
  const chosen = helpScan?.press();
  helpScan = null;
  if (chosen?.id === HELP_AGAIN) helpAgain();
  else if (chosen?.id === HELP_WHERE) helpWhere();
  else if (chosen?.id === 'help:pause') pause();
}

/** The keys R and W: any time except inside a countdown. They are not the switch. */
function helpKey(which: 'again' | 'where'): void {
  const now = performance.now();
  if (mode === 'playing' && calmNow(now) < HELP_KEEP_MS) return; // never inside a countdown
  helpScan = null;
  const ms = which === 'again' ? helpAgain() : helpWhere();
  menus.hold(now, ms);
  tale.hold(now, ms); // a story line said again is heard before the next one
}

function helpTick(now: number): void {
  if (!helpScan) return;
  if (mode !== 'playing' || calmNow(now) < HELP_KEEP_MS) {
    helpScan = null; // a countdown is near: the switch is the jump again
    return;
  }
  const lit = helpScan.tick(now);
  if (!lit) return;
  if (calmNow(now) < HELP_OPEN_MS) helpScan = null;
  else announceHelpOption(lit);
}

function press(): void {
  const now = performance.now();
  if (now < lockoutUntil) return;
  adapter.unlock();
  soundUnlocked = true;
  // A story line being said: one press skips it and goes on to the next. Never inside a level, so never a countdown.
  if (mode !== 'playing' && tale.skip(now)) return;
  if (mode === 'ending') {
    if (endingDone) toMenu();
    return;
  }
  // After the last keeper, the next press tells the ending.
  if (endingNext && mode === 'menu' && !menus.top()) return beginEnding(now);
  // An open menu (the title menu, Settings, or the pause menu) takes the press: it chooses what is lit.
  if (menus.top()) return menuPress(now);
  if (mode === 'playing') {
    // One press skips a cutscene. It is never a jump: the clock is held, and no countdown runs in a scene.
    if (cut) {
      if (now - cut.startMs >= CUT_SKIP_AFTER_MS) endCut(true);
      return;
    }
    if (helpScan) {
      // A press chooses what is lit. It is never a jump: the scan closes before any countdown.
      if (calmNow(now) >= HELP_KEEP_MS) {
        chooseHelp();
        return;
      }
      helpScan = null;
    } else if (!directNow() && calmNow(now) >= HELP_OPEN_MS) {
      // In a rest, after a fall, or while the introduction is said, a press offers help. Before a
      // countdown a press does nothing anyway (the run treats it as a harmless hop).
      openHelp(now);
      return;
    }
    run?.press(now);
    return;
  }
  if (mode === 'card') {
    start(upNext);
    return;
  }
  // From the menu: with scanning (the default), the first press opens the menu and the next ones choose.
  if (profile.scanning || directNow()) {
    if (menus.top()) menuPress(now);
    else openMenus(now);
    return;
  }
  play();
}

function showStats(): void {
  const s = log.summary();
  const offset = s.meanAbsOffsetMs === null ? 'n/a' : `${Math.round(s.meanAbsOffsetMs)} ms`;
  stats.textContent = `${s.attempts} attempts, ${s.cleared} right, ${s.falls} mistakes. Average distance from the beat: ${offset}.`;
}

function downloadCsv(): void {
  const blob = new Blob([log.toCsv()], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ghastly-moves-results-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// ---- the loop --------------------------------------------------------------

// ---- music between levels -------------------------------------------------------

/**
 * On the map and the story cards, the next place's tune plays, so the mood is there before the level.
 * Nothing is timed here, so there are no cues for it to cover; it waits until the player's first
 * press, because browsers allow sound only after one.
 */
let musicKit: { id: number; kit: Kit } | null = null;
let musicStartReal = 0;
let nextBarReal = 0;
let musicBar = 0;
let soundUnlocked = false;

function menuMusic(nowReal: number): void {
  if (!soundUnlocked) return;
  const place = (mode === 'card' && stage) || selectedStage() || nextStage(progress);
  if (!place) return;
  const wanted = upNext === 'boss' && mode === 'card' ? -place.id : place.id; // the boss card plays the boss's tune
  if (musicKit?.id !== wanted) {
    musicKit = { id: wanted, kit: createGhastlyKit(place, { boss: wanted < 0 }) };
    musicStartReal = nowReal;
    nextBarReal = nowReal;
    musicBar = 0;
  }
  if (nowReal < nextBarReal) return;
  const r = musicKit.kit.timing.rates[profile.speed];
  const at = ((nowReal - musicStartReal) / 1000) * r;
  const bar = { type: EVENT_TYPES.atmosphere, at, data: { bar: musicBar, tension: 0.15, span: 2, quiet: [], pulse: 0 } };
  adapter.perform(musicKit.kit.render(bar, profile), { now: at, rate: r }, profile);
  musicBar += 1;
  nextBarReal += (2 / r) * 1000;
}

/**
 * While the level stands still (resting after a fall, or waiting for words to finish), its own music
 * would stop with it. So the band plays on, on the real clock, in a calm breakdown: no drums, and no
 * countdown is running, so there is nothing for it to cover.
 */
let holdBarReal = 0;
let holdBar = 0;
let holding = false;
function holdMusic(nowReal: number, held: boolean): void {
  // A recorded song waits for the level by itself (it fades out and resumes); only the coded music needs its own breakdown.
  if (adapter.songState() === 'loading' || adapter.songState() === 'playing') {
    holding = false;
    return;
  }
  if (!held) {
    holding = false;
    return;
  }
  if (!holding) {
    holding = true;
    holdBarReal = nowReal + 400; // let the level's last bar ring out first
    holdBar = 0;
  }
  if (nowReal < holdBarReal) return;
  const r = rate();
  const at = (nowReal / 1000) * r; // any steady clock will do: nothing else is on it
  const bar = { type: EVENT_TYPES.atmosphere, at, data: { bar: holdBar, tension: 0.2, span: 2, quiet: [], pulse: at % kit.timing.beat, energy: 0.15 } };
  adapter.perform(kit.render(bar, profile), { now: at, rate: r }, profile);
  holdBar += 1;
  holdBarReal += (2 / r) * 1000;
}

/**
 * The boss's tells: one in the rest before each volley, sent a quarter of a second early (as the run
 * sends its own cues) so the sound lands on time. The event's time is the tell's own, on level time.
 */
const TELL_LOOKAHEAD = 0.25;
function sendTells(t: number): void {
  while (boss && tellIndex < tells.length && tells[tellIndex]!.at <= t + TELL_LOOKAHEAD) {
    const tell = tells[tellIndex++]!;
    adapter.perform(kit.render({ type: `boss-tell-${tell.id}`, at: tell.at }, profile), { now: t, rate: rate() }, profile);
  }
}

/** A light rumble on a connected gamepad on the first beat of each bar. Off by default; it follows the screen shake setting. */
let rumbled = false;
function rumbleOnBar(now: number): void {
  if (!profile.rumble || profile.screenShake === 'off' || profile.reducedMotion || mode !== 'playing' || paused || !lastSnapshot) return;
  const bump = bumpAt(kit, profile, { snapshot: lastSnapshot, level, nowMs: now, falling, title: '', boss }, lastSnapshot.t);
  const hit = bump.barStart && bump.y > 0.5;
  if (hit && !rumbled) {
    const strength = boss ? 0.35 : 0.18;
    for (const pad of navigator.getGamepads?.() ?? []) {
      const actuator = (pad as (Gamepad & { vibrationActuator?: { playEffect(kind: string, params: object): unknown } }) | null)?.vibrationActuator;
      void actuator?.playEffect('dual-rumble', { duration: 90, strongMagnitude: strength, weakMagnitude: strength / 2 });
    }
  }
  rumbled = hit;
}

function frame(): void {
  adapter.poll();
  adapter.duckMusic(adapter.speaking()); // the music steps back while a line is spoken
  const now = performance.now();
  tale.tick(now);
  storySounds(now);
  if (run && mode === 'playing') {
    if (paused) {
      run.holdUntil(now + 300); // the level's clock stands still while the pause menu is open
      menus.tick(now);
    } else if (pauseQueued && calmNow(now) >= PAUSE_KEEP_MS) pause();
    // A cutscene holds the level's clock. It ends when played out and its line heard, or at a press.
    if (cut) {
      run.holdUntil(now + 300);
      if (cutOver(cut, now, adapter.speaking())) endCut(false);
    } else if (phaseQueued && !bossDown && !paused && calmNow(now) >= PAUSE_KEEP_MS) {
      // The keeper's turn at half health, in the quiet between countdowns. Then a short breath before the second phase.
      phaseQueued = false;
      phaseShown = true;
      beginCut('phase', now, () => run?.holdUntil(performance.now() + 600));
    }
  }
  if (run && mode === 'playing') {
    run.advance(now);
    lastSnapshot = run.snapshot();
    // The song follows the run's clock; while the level is held (words, a fall, the pause menu) it fades out and waits.
    // While the clock slows for words, a song slows with it (its pitch kept) under the ducked voice, so the beat never
    // jumps; the coded music steps into its calm breakdown on real time instead, as for a hold.
    adapter.syncSong(lastSnapshot.t, { held: lastSnapshot.held || paused, rate: rate() * lastSnapshot.pace }, profile);
    holdMusic(now, lastSnapshot.held || lastSnapshot.pace < 1);
    trackBest(lastSnapshot);
    sendTells(lastSnapshot.t);
    // The boss falls as soon as its last hit has landed, in a short scene, and then the fight ends; otherwise it ends with the level.
    if (bossDown && boss && !defeatShown && now - boss.hurtAt > BOSS_FALL_AFTER_MS) {
      defeatShown = true;
      phaseQueued = false;
      beginCut('defeat', now, () => {
        adapter.cancelPending();
        finish();
      });
    } else if (!cut && !bossDown && lastSnapshot.phase === 'done') finish();
  } else {
    if (adapter.songState() === 'loading' || adapter.songState() === 'playing') adapter.stopSong();
    menuMusic(now);
    if (mode === 'menu') menus.tick(now);
  }
  helpTick(now);
  rumbleOnBar(now);
  if (profile.picture) {
    shell.begin(ctx!); // draw in 960 by 540; the shell scales it to the screen's pixels
    if (mode === 'playing') {
      drawScene(ctx!, kit, profile, {
        snapshot: lastSnapshot,
        level,
        nowMs: now,
        falling,
        title: kit.lesson?.title ?? '',
        scenery: stage?.scenery ?? 'moon',
        popup,
        hud,
        items: itemsWon(progress).map((i) => i.id),
        boss,
        pattern: boss ? stage?.boss.pattern : undefined,
        stats: lastSnapshot ? { percent: percentNow(lastSnapshot), attempt: lastSnapshot.falls + 1, best: Math.max(bestNow(), percentNow(lastSnapshot)) } : null,
        cutscene: cut ? { cut, u: cutProgress(cut, now) } : null,
      });
      const pauseView = paused ? menus.view() : null;
      menuHits = pauseView ? drawPauseLayer(ctx!, profile, pauseView, now) : [];
    } else {
      const theMap = (): void => {
        const v = onStoryMap() ? menus.view() : null;
        if (!v) mapView = 'map';
        const items = mapView === 'items' || v?.rows[v.lit]?.id === 'item';
        drawMap(ctx!, profile, { progress, selected: selectedStage()?.id ?? 0, nowMs: now, far, hover: v ? mapHover : null, view: items ? 'items' : 'map', itemFocus: mapItem, menu: v ? MAP_MENU_AREA : null, hint: mode === 'card' ? (directNow() ? 'Space' : 'Press any key to begin.') : undefined });
      };
      // A story scene being told: its storybook panel fills the screen, the words are the subtitle line over it.
      const told = mode !== 'ending' ? tale.view() : null;
      if (told?.line.panel && drawStoryPanel(ctx!, profile, told.line.panel, now - told.sceneAt, now)) menuHits = [];
      // The title and its menus have their own scene; the map shows for the story card and under the map menu.
      else if (mode === 'menu') menuHits = drawMenuLayer(ctx!, profile, { nowMs: now, view: menus.view(), map: theMap, scanning: profile.scanning && !directNow() });
      else if (mode === 'ending') {
        drawEnding(ctx!, profile, { sinceMs: now - endingAt, nowMs: now });
        menuHits = [];
      } else {
        theMap();
        menuHits = [];
      }
    }
    // The full caption box with its countdown pips is for play; the title, menus, map and pause have a slim subtitle line.
    // In a cutscene there is no countdown, so the narrator's words are the slim subtitle line too.
    const inPlay = mode === 'playing' && !paused && !cut;
    adapter.drawCaptionBox(ctx!, profile, { x: 40, y: HEIGHT - 110, width: WIDTH - 80, height: 90 }, directNow() ? (inPlay ? 'pips' : 'icons') : inPlay ? 'box' : 'line');
  }
  requestAnimationFrame(frame);
}

// ---- the story map under the pointer -------------------------------------------------------------

/** The story map menu is open, so the map is on screen and its places can be pointed at. */
const onStoryMap = (): boolean => mode === 'menu' && menus.view()?.title === 'Story map';
const mapPoint = (e: PointerEvent): { x: number; y: number } => {
  const r = canvas.getBoundingClientRect();
  return r.width < 2 ? { x: e.clientX, y: e.clientY } : { x: ((e.clientX - r.left) / r.width) * WIDTH, y: ((e.clientY - r.top) / r.height) * HEIGHT };
};
const mapTarget = (e: PointerEvent): string | null => {
  if (!onStoryMap()) return null;
  const { x, y } = mapPoint(e);
  return hitMap({ menu: MAP_MENU_AREA, view: mapView === 'items' || menus.view()?.rows[menus.view()!.lit]?.id === 'item' ? 'items' : 'map' }, x, y);
};
canvas.addEventListener('pointermove', (e) => {
  mapHover = mapTarget(e);
  canvas.style.cursor = mapHover ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => {
  mapHover = null;
  canvas.style.cursor = '';
});
// A click or tap on a place chooses it and says it; on the chosen place again, it plays. The items tab opens
// the items view; a socket puts its item on the card. Such a click is not also the switch.
canvas.addEventListener('pointerdown', (e) => {
  const hit = mapTarget(e);
  if (!hit) return;
  e.stopPropagation();
  adapter.unlock();
  soundUnlocked = true;
  const now = performance.now();
  if (hit.startsWith('stage:')) {
    const id = Number(hit.slice(6));
    if (selectedStage()?.id === id) {
      menus.close();
      play();
      return;
    }
    stageSelect.value = String(id);
    save(STAGE_KEY, stageSelect.value);
    bossTries = 0;
    menus.hold(now, sayHelp(`${mapLines(progress, far)[id - 1]} Chosen. Click it again to play.`));
  } else if (hit === 'items') {
    mapView = 'items';
    const won = itemsWon(progress).length;
    menus.hold(now, sayHelp(`Items. ${won} of ${STAGES.length} won.`));
  } else if (hit === 'back') {
    mapView = 'map';
    if (menus.view()?.rows[menus.view()!.lit]?.id === 'item') menus.select(now, 0);
    menus.hold(now, sayHelp('The story map.'));
  } else if (hit.startsWith('socket:')) {
    mapItem = Number(hit.slice(7));
    const st = STAGES[mapItem - 1]!;
    const owned = progress.cleared.includes(st.id);
    menus.hold(now, sayHelp(`${st.boss.item.name}. ${st.boss.item.blurb} ${owned ? `Won from ${st.boss.name}.` : `Not won yet. Beat ${st.boss.name} at ${st.name} to win it.`}`));
  }
});

// Arrows, the pointer, touch and the d-pad choose from an open menu directly; any key still presses what is lit.
const menuInput = bindMenuInput({
  canvas,
  menus,
  hits: () => menuHits,
  active: () => menus.top() !== null,
  choose: press,
  now: () => performance.now(),
});
adapter.bind({ onPress: press, onEscape: escape, onAgain: () => helpKey('again'), onWhere: () => helpKey('where'), onNav: (direction) => menuInput.nav(direction) });
syncForm();
fillVoices();
announceMenu(false); // written, not spoken: browsers allow speech only after a press
// With direct controls the title menu is simply there, like any game's. One-button play opens it with the first press.
if (directNow()) openMenus(performance.now());
requestAnimationFrame(frame);

// Keep the built game in the browser, so it works with no network after the first visit.
void voiceClips.load(); // recordings, if voice/manifest.json exists
if (import.meta.env.PROD) void registerOffline();
