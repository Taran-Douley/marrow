import {
  createStory,
  forDirect,
  isDirect,
  HELP_AGAIN,
  HELP_AGAIN_LABEL,
  HELP_WHERE,
  HELP_WHERE_LABEL,
  isHelpId,
  wordsHoldMs,
  speechMs,
  numberWords,
  validVoiceSpeed,
  DEFAULT_WALK_SETTINGS,
  runLengthWords,
  EVENT_TYPES,
  applySetting,
  applySetup,
  bearingFrom,
  createMenuStack,
  PROFILE_SETTINGS,
  createScanner,
  pageId,
  profileEntries,
  settingsPage,
  settingsRoot,
  setupEntries,
  type MenuEntry,
  createWalk,
  distancesFrom,
  indexOf,
  mergeProfile,
  totalSpokenMs,
  walkResult,
  withAcoustics,
  type Acoustics,
  type Kit,
  type Maze,
  type OutputCommand,
  type Profile,
  type ScanOption,
  type Scanner,
  type SemanticEvent,
  type Walk,
  type WalkSnapshot,
} from '@marrow/skeleton';
import { NARRATOR_BROWSER_VOICES, bindMenuInput, clipsBySlug, createShell, createVoiceClips, createWebAdapter, isControl, mirrorSettings, registerOffline, type UiHit } from '@marrow/skeleton/web';
import { CREDITS, SEANCE_LOOK, drawMenuLayer, drawPauseLayer } from './ui/screens';
import { createMenuVoice } from './spoken';
import { MABEL, MABEL_SIMPLE, PASSAGE, RELICS, ROOM_EVENT_STYLES, SEARCH_LINES, WARDROBE, WHISPERS, nameRooms, sideWord, type Floor, type RoomInfo, type RoomKind } from './content';
import { CLOSE_RANGE, heartRate, heartWords } from './dread';
import { GUIDE, type GuideItem } from './guide';
import { createRadar, directRules, optionFor, pickOfKey, pickOfTap, type KeyPick } from './direct';
import { drawDoorways, drawHeart, drawKeyPrompts, drawRadar, keyHints, type DirectColours } from './direct-view';
import { FRIGHTS, createSeanceKit, type Fright } from './kit';
import {
  NO_PERK_ID,
  NO_PERK_LABEL,
  PERK_KEY,
  PERK_PLAY,
  perkChoiceIntro,
  perkChosen,
  perkOffer,
  perkOptionLabel,
  perkStartLine,
  perksFor,
  readPerk,
  type PerkWords,
} from './perks';
import {
  CATCHES_KEY,
  CATCH_LIMIT,
  HOUSE_SIZES,
  RUN_KEY,
  caughtEndCaption,
  caughtEndLine,
  readCatchesEnd,
  readRunCounter,
  runFacts,
  serveHouse,
  type RunEnd,
  type Size,
} from './runs';
import { drawNoiseMeter, gutterDark } from './risk-view';
import { beatPanel, caughtType, openingLines, relicLineType } from './story';
import { drawSeancePanel, seanceBed } from './story-art';
import { HEIGHT, WIDTH, drawScene } from './scene';
import { createView3d, type View3d } from './view3d';

function element<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page is missing #${id}.`);
  return el as T;
}

const canvas = element<HTMLCanvasElement>('game');
const canvas3d = element<HTMLCanvasElement>('view3d');
const viewBox = element<HTMLElement>('view');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('This browser cannot draw the game.');
// The game fills the window. Everything else on the page stays for screen readers (see the shell).
const shell = createShell({ canvas, frame: viewBox, look: SEANCE_LOOK });

const VOICE_KEY = 'seance.voice';
const SIZE_KEY = 'seance.size';
const FRIGHT_KEY = 'seance.fright';
/** Set once the opening has been heard: after that, a new house begins with only the control line. */
const OPENING_KEY = 'seance.opening';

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

const frightSelect = element<HTMLSelectElement>('fright');
const savedFright = saved(FRIGHT_KEY);
frightSelect.value = savedFright && (FRIGHTS as readonly string[]).includes(savedFright) ? savedFright : 'full';
const fright = (): Fright => ((FRIGHTS as readonly string[]).includes(frightSelect.value) ? (frightSelect.value as Fright) : 'full');

let kit: Kit = createSeanceKit({ fright: fright() });
let chaseKit: Kit = createSeanceKit({ fright: fright(), chase: true });
/**
 * The fright in force: the Fright setting, but never more than "gentle" while Gentle scares is on (R5). Gentle
 * scares also softens every scary sound further and limits how fast any sound rises; Fright off still removes the stings.
 */
const frightNow = (): Fright => (profile.gentleScares && fright() === 'full' ? 'gentle' : fright());
let kitsFright: Fright = fright();
function refreshKits(force = false): void {
  if (!force && frightNow() === kitsFright) return;
  kitsFright = frightNow();
  kit = createSeanceKit({ fright: kitsFright });
  chaseKit = createSeanceKit({ fright: kitsFright, chase: true });
}
/** When the player was last caught, for the red wash (it fades in with Gentle scares on). */
let caughtAt = -Infinity;
let lastPhase = '';

// The narrator's recorded voice is a young British woman, so the browser voice that covers the lines with no
// recording is the closest British English female voice the browser has.
const browserVoice: { names: string[]; lang: string } = { names: [...NARRATOR_BROWSER_VOICES], lang: 'en-GB' };
const savedVoice = saved(VOICE_KEY);
if (savedVoice) browserVoice.names = [savedVoice];
// Recordings: voice/manifest.json (made by `npm run voice`) is loaded if it exists; a line with no clip falls
// back to the browser voice. Opening the page with ?clips=voice/ also finds clips by line name. See docs/voices.md.
const clipBase = new URLSearchParams(location.search).get('clips');
const voiceClips = createVoiceClips({ ...(clipBase ? { fallback: clipsBySlug(clipBase) } : {}) });
const adapter = createWebAdapter({
  region: element('announcements'),
  // Story lines are long: each one finishes before the next begins, so nothing is cut off.
  voice: { browser: browserVoice, queue: true, clips: (text) => voiceClips.lookup(text) },
  // R says the last line again and W says where you are. They are not the switch.
  helpKeys: true,
});

let profile: Profile = adapter.withOsPreferences(adapter.loadProfile() ?? kit.newProfile());

// ---- direct controls (R9) ---------------------------------------------------------
// Sighted players play like any game: arrows or WASD to move, a few keys for the rest, no scanning and no option read
// out. The words that describe actions leave the screen; sound shows as radar pulses, ways out as lit doorways. Blind,
// deafblind and one-switch players choose "Play by sound" or "One button" and get everything said and written, as before.
const rules = directRules(kit.events.list());
/** True while direct controls are in force. Before the first-run setup is done the game is scanned and spoken. */
const directNow = (): boolean => isDirect(profile);
/** What an event sends to the player in the controls in force: option labels not said aloud, descriptions not captioned. */
const toPlayer = (type: string, commands: OutputCommand[]): OutputCommand[] => forDirect(type, commands, profile, rules);
/** The sounds of the house, as pulses on the radar. */
const radar = createRadar();
/** When your heart last beat, in game time, for the heart icon. */
let heartAt = -Infinity;
/** The way Mabel or a note pointed to (an angle: 0 ahead, 90 right, -90 left, 180 back), until you choose a way. */
let markedWay: number | null = null;
const WAY_ANGLE: Record<string, number> = { ahead: 0, left: -90, right: 90, back: 180 };
/** True when the walk running now was started with direct controls. */
let walkDirect = false;
const DIRECT_COLOURS: DirectColours = { panel: '#1b1428', line: '#a89bc8', text: '#f4efe6', amber: '#ffd27a' };
/** 'ended' is the moment after a run: one press enters a new house. */
let mode: 'menu' | 'guide' | 'playing' | 'ended' | 'perk' = 'menu';
/** The perks the last run's relics give. The player chooses one by scanning before the next house. */
let pendingPerks: PerkWords[] = [];
let walk: Walk | null = null;
let maze: Maze | null = null;
let rooms: RoomInfo[] = [];
let whisperRooms = new Map<number, string>();
let whispersHeard = 0;
/** The kinds of room Mabel has already talked about. */
const mabelSaid = new Set<RoomKind>();
let snapshot: WalkSnapshot | null = null;
/** When the lights last guttered, in performance time, or -Infinity. */
let gutterAt = -Infinity;
let startedAt = 0;
let nextBarAt = 0;
let bar = 0;
let lockoutUntil = 0;
/** The game is held with the pause menu open. The walk's clock stands still (see `skew`). */
let paused = false;
let pausedAt = 0;
/** Real ms spent paused this run: the walk and everything timed with it run on `performance.now() - skew`. */
let skew = 0;
/** Where each row of the open menu was drawn last frame, for the pointer. */
let menuHits: UiHit[] = [];
let runNumber = 0;
let runSeed = 0;
let runEnded = false;
let escapes = 0;
let games = 0;
let bestScore = 0;

const speedSelect = element<HTMLSelectElement>('speed');
const pictureBox = element<HTMLInputElement>('picture');
const voiceBox = element<HTMLInputElement>('voice');
const voiceSpeedSelect = element<HTMLSelectElement>('voicespeed');
const simpleBox = element<HTMLInputElement>('simple');
const gentleBox = element<HTMLInputElement>('gentle');
const levelInput = element<HTMLInputElement>('level');
const sizeSelect = element<HTMLSelectElement>('size');
const voicePick = element<HTMLSelectElement>('voicepick');
const stats = element<HTMLElement>('stats');

const savedSize = saved(SIZE_KEY);
sizeSelect.value = savedSize && savedSize in HOUSE_SIZES ? savedSize : 'medium';
const selectedSize = (): Size => (sizeSelect.value in HOUSE_SIZES ? (sizeSelect.value as Size) : 'medium');

// Catches end a run (on by default). Turning it off plays with no limit on catches.
const catchesBox = element<HTMLInputElement>('catches');
catchesBox.checked = readCatchesEnd(saved);
const catchesEnd = (): boolean => catchesBox.checked;
function setCatchesEnd(on: boolean): void {
  catchesBox.checked = on;
  save(CATCHES_KEY, on ? 'on' : 'off');
}
catchesBox.addEventListener('change', () => save(CATCHES_KEY, catchesBox.checked ? 'on' : 'off'));
// The house number is the run counter: it moves on by itself after each run.
// ?level= picks the first house of a visit; after that the counter leads.
const urlLevel = Math.floor(Number(new URLSearchParams(location.search).get('level')));
levelInput.value = String(Number.isFinite(urlLevel) && urlLevel >= 1 ? urlLevel : readRunCounter(saved));

// ---- settings --------------------------------------------------------------

// Every setting the menus in the game offer, as a real labelled control for screen readers and keyboards, kept
// in step with the menus. The form already has its own controls for the settings listed in `skip`.
const mirror = mirrorSettings(element('settings'), {
  entries: () => profileEntries(() => profile).filter((e) => e.id !== 'profile:coach'), // the coach is for timed games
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
  viewBox.hidden = !profile.picture;
  mirror.sync();
  refreshKits(); // Gentle scares changes the fright in force
}

function change(patch: Partial<Profile>): void {
  profile = mergeProfile(profile, patch);
  adapter.saveProfile(profile);
  syncForm();
}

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
  announce('menu');
});
if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', fillVoices);
sizeSelect.addEventListener('change', () => save(SIZE_KEY, sizeSelect.value));
frightSelect.addEventListener('change', () => {
  save(FRIGHT_KEY, frightSelect.value);
  refreshKits(true);
});
speedSelect.addEventListener('change', () => change({ speed: speedSelect.value as Profile['speed'] }));
pictureBox.addEventListener('change', () => change({ picture: pictureBox.checked }));
voiceBox.addEventListener('change', () => change({ voice: voiceBox.checked }));
voiceSpeedSelect.addEventListener('change', () => {
  change({ voiceSpeed: validVoiceSpeed(Number(voiceSpeedSelect.value)) });
  say(`Voice speed: ${voiceSpeedSelect.selectedOptions[0]?.text ?? ''}.`); // heard at once, at the new speed
});
// Turning Keep it simple on turns Gentle scares on too (R5.1); either can be turned off on its own afterwards.
simpleBox.addEventListener('change', () => change({ simple: simpleBox.checked, ...(simpleBox.checked ? { gentleScares: true, subtitles: true } : {}) }));
gentleBox.addEventListener('change', () => change({ gentleScares: gentleBox.checked }));
// The Start button goes straight in: a mouse user does not need the scanning menu.
element('start').addEventListener('click', () => {
  adapter.unlock();
  unlocked = true;
  menus.close();
  if (mode === 'menu' || mode === 'guide' || mode === 'ended' || mode === 'perk') {
    guide = null;
    start();
  }
});

// ---- output ----------------------------------------------------------------

/** Send one event to the player. `now` is seconds since the walk began; the walk runs in real time. */
function emit(event: SemanticEvent, now: number): void {
  // Each relic hums in its own voice.
  let shown = event.type === 'relic-sense' && typeof event.data?.relic === 'number' ? { ...event, type: `relic-sense-${event.data.relic}` } : event;
  // Each room event and each band of the noise meter has its own sound, caption and line.
  if (event.type === 'room-event') {
    const id = String(event.data?.id);
    shown = { ...event, type: `room-event-${id}` };
    // The lights gutter: the room dims for a moment (never a flash; see risk-view.ts).
    if (ROOM_EVENT_STYLES[id]?.visual === 'gutter') gutterAt = performance.now() - skew;
  } else if (event.type === 'noise-meter') {
    shown = { ...event, type: `noise-meter-${String(event.data?.band).replace(' ', '-')}` };
  }
  // Once the ritual is done, the music is the chase.
  shown = storyShown(shown);
  const from = shown.type === EVENT_TYPES.atmosphere && snapshot?.chasing ? chaseKit : kit;
  const commands = from.render(stepByFloor(shown), profile);
  // Every sound rings like the place you are in: stone halls echo, carpet hushes, a wardrobe is dead.
  // Sounds inside you (heart, breath) do not echo.
  const inside = shown.type === 'heartbeat' || shown.type === 'heartbeat-dub' || shown.type === 'breath';
  // What a sighted player sees of a sound: a pulse on the radar where it sounded, a heart that beats, a way that glows.
  const real = performance.now();
  radar.ping(shown.type, shown.data, real);
  if (shown.type === 'heartbeat') heartAt = real;
  if ((event.type === 'walk-hint' || event.type === 'walk-search' || event.type === 'room-event') && typeof shown.data?.way === 'string' && shown.data.way in WAY_ANGLE) {
    markedWay = WAY_ANGLE[shown.data.way]!;
  }
  const sent = toPlayer(shown.type, commands);
  adapter.perform(inside ? sent : withAcoustics(sent, placeNow().acoustics), { now, rate: 1 }, profile);
  // A key beat of the story (a relic found, the ritual, the escape): its storybook panel while Mabel tells it.
  const panel = beatPanel(event.type, Number(event.data?.found));
  if (panel) beat = { panel, at: real, until: real + spokenMs(event) + BEAT_LINGER_MS };
  if (shown.type === 'walk-step' && placeNow().floor === 'wood' && Math.random() < 0.18) {
    adapter.perform(withAcoustics(kit.render({ type: 'board-creak', at: shown.at + 0.05 }, profile), PASSAGE.acoustics), { now, rate: 1 }, profile);
  }
}

/** Where you are now, as sound: the floor under you and how the room answers. */
function placeNow(): { floor: Floor; acoustics: Acoustics } {
  const s = walk?.snapshot() ?? snapshot;
  if (s?.phase === 'hidden') return { floor: 'carpet', acoustics: WARDROBE };
  const info = s && s.room !== null ? rooms[s.room] : undefined;
  return info ? { floor: info.style.floor, acoustics: info.style.acoustics } : PASSAGE;
}

/** A footstep sounds like the floor it lands on. */
function stepByFloor(event: SemanticEvent): SemanticEvent {
  return event.type === 'walk-step' ? { ...event, type: `step-${placeNow().floor}` } : event;
}

function announce(type: string, data?: Record<string, unknown>, aloud = true): void {
  const event: SemanticEvent = data ? { type, at: 0, data } : { type, at: 0 };
  adapter.perform(toPlayer(type, kit.render(event, profile)), { now: 0, rate: 1 }, aloud ? profile : { ...profile, voice: false });
}

/**
 * The opening is told one fixed line at a time (story.ts), each said by Mabel, and the next comes when it has been said.
 * One press skips the line being said. "Say that again" says it again. It runs in the quiet before the house begins, never
 * while the phantom can move.
 */
const tale = createStory({
  say: (line) => {
    const event: SemanticEvent = line.data ? { type: line.type, at: 0, data: { ...line.data } } : { type: line.type, at: 0 };
    const commands = toPlayer(line.type, kit.render(event, profile));
    adapter.perform(commands, { now: 0, rate: 1 }, profile);
    return totalSpokenMs(commands);
  },
  speaking: () => adapter.speaking(),
  stop: () => adapter.cancelPending({ silence: true }),
});
/** A key beat's storybook panel, shown over the house while its line is said, and a moment after. */
let beat: { panel: string; at: number; until: number } | null = null;
const BEAT_LINGER_MS = 1200;
/** The sound bed of the panel on screen (story-art.ts): what the picture shows, in sound, for every player. */
let bed: { key: string; ms: number } | null = null;
function storySounds(panel: string | null, sinceMs: number, key: string): void {
  if (!panel || !unlocked) {
    bed = null;
    return;
  }
  if (bed?.key !== key) bed = { key, ms: -1 };
  const sounds = seanceBed(panel, bed.ms, sinceMs, profile.volume.music);
  bed.ms = sinceMs;
  if (sounds.length > 0) adapter.perform(sounds, { now: 0, rate: 1 }, profile);
}
/** The panel on screen now, if any: the opening's scene, or a key beat. */
function panelNow(real: number): { panel: string; since: number; alpha: number; key: string } | null {
  const told = opening ? tale.view() : null;
  if (told?.line.panel) return { panel: told.line.panel, since: real - told.sceneAt, alpha: 1, key: `s${told.sceneAt}` };
  if (beat && real < beat.until) {
    // A beat fades in and out over half a second (it is simply there with reduced motion), never a flash.
    const fade = profile.reducedMotion ? 1 : Math.min(1, (real - beat.at) / 500, (beat.until - real) / 500);
    return { panel: beat.panel, since: real - beat.at, alpha: Math.max(0, fade), key: `b${beat.at}` };
  }
  return null;
}

/** The opening is being told: the walk is made but its clock stands still. */
let opening = false;
let openingFrom = 0;

function say(text: string): void {
  // With direct controls a line like "Voice speed: Normal" is said and written to the live text, not captioned on screen.
  const cmds: OutputCommand[] = [
    { channel: 'speech', senses: ['hearing'], at: 0, text },
    ...(directNow() || !profile.subtitles ? [] : [{ channel: 'captions', senses: ['sight'], at: 0, text } as OutputCommand]),
  ];
  adapter.perform(cmds, { now: 0, rate: 1 }, profile);
}

/**
 * The story's lines are fixed events, so each can be recorded. The walk says "a relic" or "caught"; the story says which one:
 * the first, second or third relic, the first catch, the last chance, a later catch. The same event goes to the player's
 * ears, captions and the walk's wait for speech.
 */
function storyShown(event: SemanticEvent): SemanticEvent {
  if (event.type === 'walk-relic') return { ...event, type: relicLineType(Number(event.data?.found)) };
  if (event.type === 'caught' && event.data?.forgiven !== true) return { ...event, type: caughtType(Number(event.data?.catches) || 1, catchesEnd(), CATCH_LIMIT) };
  return event;
}

/** How long an event takes to say, by its real words. A little extra, because voices differ in speed. */
function spokenMs(event: SemanticEvent): number {
  // Words plus any character's signature sound before them.
  const total = totalSpokenMs(kit.render(storyShown(event), profile));
  return Math.round(total * 1.2);
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Mabel's words: the usual, or the plain ones while Keep it simple is on. */
const words = (): typeof MABEL => (profile.simple ? ({ ...MABEL, ...MABEL_SIMPLE } as typeof MABEL) : MABEL);

/** The game's own words for the walk's events: room names, Mabel, the story. */
function decorate(type: string, data: Readonly<Record<string, unknown>>): Record<string, unknown> | undefined {
  switch (type) {
    case 'walk-room': {
      const index = Number(data.room);
      const info = rooms[index];
      if (!info) return undefined;
      // A room you know gets its name only, so you are not kept waiting; the rest is said the first time.
      const parts = [`${capital(info.name)}.`];
      if (data.relicHere) parts.push('Something glows here.');
      if (data.hide && data.first) parts.push('There is a wardrobe to hide in.');
      const whisper = data.first ? whisperRooms.get(index) : undefined;
      if (whisper) {
        parts.push(`A whisper: ${whisper}`);
        whisperRooms.delete(index);
        whispersHeard += 1;
      }
      // Mabel has something to say about each kind of room, once. Never on top of a whisper.
      const aside = data.first && !whisper && !profile.simple && !mabelSaid.has(info.kind) ? MABEL.rooms[info.kind] : undefined;
      if (aside) {
        parts.push(`Mabel: ${aside}`);
        mabelSaid.add(info.kind);
      }
      // With direct controls the room's name is in the HUD, so only a whisper is captioned.
      const caption = directNow() ? (whisper ? `"${whisper}"` : '') : capital(info.name) + (whisper ? `: "${whisper}"` : '');
      return { name: info.name, line: parts.join(' '), caption };
    }
    case 'walk-relic': {
      // The story names the relics in the order you find them: the candle, the locket, the planchette.
      const relic = RELICS[Math.max(0, Math.min(RELICS.length - 1, Number(data.found) - 1))]?.name ?? 'A relic';
      return { relic: capital(relic) };
    }
    case 'walk-sealed':
      return { line: words().sealed(Number(data.left)) };
    case 'walk-hint': {
      const way = words().hint(data.what === 'exit' ? 'exit' : 'relic', String(data.way), Number(data.rooms));
      // After a few catches Mabel steps in without being asked.
      return { line: data.free ? `${words().offer} ${way}` : data.perk ? `${way} ${PERK_PLAY.freeListen}` : way };
    }
    case 'room-event': {
      const style = ROOM_EVENT_STYLES[String(data.id)];
      if (!style) return undefined;
      // The scary ones are softened with the Fright setting. Their information is never taken away.
      let line = frightNow() !== 'full' && style.soft ? style.soft : style.line;
      if (data.effect === 'hint') line += ' ' + words().hint(data.what === 'exit' ? 'exit' : 'relic', String(data.way), Number(data.rooms));
      if (data.effect === 'ghost-place') line += ` The phantom is ${sideWord(Number(data.angle))}, ${Number(data.rooms)} rooms away.`
      // Heard from somewhere in the room, or from the phantom if the event tells where it is.
      const hash = [...String(data.id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 300, 7);
      const angle = typeof data.angle === 'number' ? data.angle : hash - 150;
      return { line, caption: style.caption, angle, distance: 0.5 };
    }
    case 'walk-search': {
      if (data.result === 'relic') {
        const way = words().hint('relic', String(data.way), Number(data.rooms));
        return { line: SEARCH_LINES.relic(way), caption: 'Search: a note points the way' };
      }
      if (data.result === 'trail') {
        return { line: SEARCH_LINES.trail(Number(data.angle), Number(data.rooms), data.near === true), caption: data.near === true ? 'Search: scuff marks, the phantom is near' : 'Search: old scuff marks' };
      }
      return { line: SEARCH_LINES.nothing, caption: 'Search: only dust' };
    }
    case 'ghost-call': {
      const s = walk?.snapshot();
      const mood = !s ? '' : s.chasing ? ' It knows where you are!' : s.ghostMode === 'hunt' ? ' It is hunting you.' : ' It is wandering.';
      return { mood };
    }
    case 'walk-listen':
      return data.free === true ? { summary: `${String(data.summary)} ${PERK_PLAY.freeListen}` } : undefined;
    case 'caught': {
      // Second chance: the first catch does not count, and Mabel says so.
      if (data.forgiven === true) return { line: PERK_PLAY.forgiven };
      return undefined; // Mabel's lines for a catch are fixed events (story.ts), chosen in storyShown

    }
    default:
      return undefined;
  }
}

// ---- say that again, and where am I ------------------------------------------------------

const HELP_OPTIONS: ScanOption[] = [
  { id: HELP_AGAIN, label: HELP_AGAIN_LABEL },
  { id: HELP_WHERE, label: HELP_WHERE_LABEL },
];

/** One plain line, free: it changes nothing in the house and the phantom does not move. Returns how long it takes, in ms. */
function sayHelp(text: string, again = false): number {
  const cmds: OutputCommand[] = [
    { channel: 'speech', senses: ['hearing'], at: 0, text, mode: 'cut-in', ...(again ? {} : { recall: false }) },
    ...(profile.subtitles ? [{ channel: 'captions', senses: ['sight'], at: 0, text } as OutputCommand] : []),
  ];
  adapter.perform(cmds, { now: 0, rate: 1 }, profile);
  return Math.round(speechMs(text) * 1.2);
}

/** Say the last spoken line again, with its speaker (Mabel's chime and name too). If there is none, say so. */
function helpAgain(): number {
  const said = adapter.repeatLast(profile);
  if (said) return Math.round(speechMs(said.text) * 1.2);
  return sayHelp(profile.simple ? 'There is nothing to say again yet, dear.' : 'Nothing to repeat yet, dear.');
}

/** How far, in words, from a number of rooms. */
const farWords = (rooms: number): string => (rooms <= 3 ? 'close' : rooms <= 7 ? 'near' : 'far');

/** Where you are and what to do next, in one line: the room, the relics, the goal, and the way to the nearest relic or the bell. */
function whereLine(): string {
  if (mode === 'playing' && walk && maze) {
    const s = walk.snapshot();
    const room = s.room !== null ? capital(rooms[s.room]?.name ?? 'a room') : 'a passage';
    const total = maze.relics.length;
    const left = s.relicsLeft;
    const toward = (target: { x: number; y: number }): string => {
      const b = bearingFrom(s.cell, s.facing, target);
      return `${sideWord(b.angle)}, ${farWords(b.rooms)}`;
    };
    if (left.length === 0 || s.chasing) return `You are in ${room}. You have all ${total} relics. Run to the great bell in the Front Hall. It is ${toward(maze.exit)}.`;
    const nearest = [...left].sort((a, b) => bearingFrom(s.cell, s.facing, a).rooms - bearingFrom(s.cell, s.facing, b).rooms)[0]!;
    return `You are in ${room}. You have ${s.relicsFound} of ${total} relics. Find the next one. The nearest is ${toward(nearest)}.`;
  }
  if (mode === 'ended') return 'The run is over, dear. Press any key to enter a new house.';
  if (mode === 'perk') return 'You are choosing a perk for the next house, dear. Press when you hear the one you want.';
  if (mode === 'guide') return 'You are in the sound guide. Choose a sound to hear it, or choose Enter the house.';
  return 'You are at the menu of Séance Escape, dear. Choose Enter the house to begin.';
}

function helpWhere(): number {
  return sayHelp(whereLine(), true);
}

// ---- choosing a perk ------------------------------------------------------------
//
// One switch, no time limit: each perk is lit in turn and said with what it does; the list goes round until one is
// chosen. The last choice is "No perk". Chosen, it is saved for the next run only, and that run starts at once.

/** A scan over some options, at the player's scan speed, that waits for a line still being said. */
const scan = (options: ScanOption[]): Scanner => createScanner({ options, dwellMs: profile.dwellMs, speaking: () => adapter.speaking() });

let perkScan: Scanner | null = null;
let perkResumeAt = 0;
let perkLitAt = -1;
let perkOptions: PerkWords[] = [];

function openPerkChoice(now: number): void {
  mode = 'perk';
  perkOptions = pendingPerks;
  const options: ScanOption[] = [
    ...perkOptions.map((p) => ({ id: p.id, label: perkOptionLabel(p) })),
    { id: NO_PERK_ID, label: NO_PERK_LABEL },
    ...HELP_OPTIONS,
  ];
  const line = perkChoiceIntro(perkOptions.length);
  if (directNow()) {
    // A list like any game's: arrows and Enter, the choices not read out.
    perkScan = null;
    menus.close();
    menus.open(
      {
        title: line,
        entries: [...perkOptions.map((p) => ({ kind: 'action' as const, id: `perk:${p.id}`, label: perkOptionLabel(p) })), { kind: 'action' as const, id: `perk:${NO_PERK_ID}`, label: NO_PERK_LABEL }],
      },
      now,
    );
    return;
  }
  perkScan = scan(options);
  announce('guide-line', { line });
  perkResumeAt = now + spokenMs({ type: 'guide-line', at: 0, data: { line } });
  perkLitAt = -1;
}

function perkTick(now: number): void {
  if (!perkScan || now < perkResumeAt) return;
  const lit = perkLitAt < 0 ? perkScan.start(now) : perkScan.tick(now);
  if (!lit) return;
  perkLitAt = now;
  const count = perkScan.options.length;
  const index = perkScan.options.findIndex((o) => o.id === lit.id);
  announce('guide-option', { label: lit.label, index: index + 1, count });
}

function perkPress(now: number): void {
  if (!perkScan || now < perkResumeAt || perkLitAt < 0) return;
  const chosen = perkScan.press();
  if (!chosen) return;
  if (isHelpId(chosen.id)) {
    // Said at once and free; the list is read again from the top once it has been heard.
    const ms = chosen.id === HELP_AGAIN ? helpAgain() : helpWhere();
    perkScan = scan([...perkScan.options]);
    perkResumeAt = now + ms;
    perkLitAt = -1;
    return;
  }
  const perk = perkOptions.find((p) => p.id === chosen.id) ?? null;
  save(PERK_KEY, perk ? perk.id : '');
  perkScan = null;
  say(perkChosen(perk));
  // The words are said while the house loads; the introduction follows them.
  start();
}

// ---- the sound guide ------------------------------------------------------------

let guide: Scanner | null = null;
let guideResumeAt = 0;
let guideLitAt = -1;

function openGuide(now: number): void {
  mode = 'guide';
  const line = 'The sound guide. Choose a sound to hear it, or choose Enter the house.';
  if (directNow()) {
    guide = null;
    menus.close();
    menus.open({ title: 'Sound guide', entries: GUIDE.map((g) => ({ kind: 'action' as const, id: `guide:${g.id}`, label: g.label })) }, now);
    return;
  }
  guide = scan([...GUIDE.map((g) => ({ id: g.id, label: g.label })), ...HELP_OPTIONS]);
  announce('guide-line', { line });
  guideResumeAt = now + spokenMs({ type: 'guide-line', at: 0, data: { line } });
  guideLitAt = -1;
}

function guideTick(now: number): void {
  if (!guide || now < guideResumeAt) return;
  const lit = guideLitAt < 0 ? guide.start(now) : guide.tick(now);
  if (!lit) return;
  guideLitAt = now;
  const index = guide.options.findIndex((g) => g.id === lit.id);
  announce('guide-option', { label: lit.label, index: index + 1, count: guide.options.length });
}

function guidePress(now: number): void {
  if (!guide || now < guideResumeAt || guideLitAt < 0) return;
  const chosen = guide.press();
  if (chosen && isHelpId(chosen.id)) {
    const ms = chosen.id === HELP_AGAIN ? helpAgain() : helpWhere();
    guide = scan([...guide.options]);
    guideResumeAt = now + ms;
    guideLitAt = -1;
    return;
  }
  const item = GUIDE.find((g) => g.id === chosen?.id);
  if (!item) return;
  if (item.id === 'enter') {
    guide = null;
    start();
    return;
  }
  playGuide(item, now);
}

function playGuide(item: GuideItem, now: number): void {
  announce('guide-line', { line: item.line });
  const delay = spokenMs({ type: 'guide-line', at: 0, data: { line: item.line } }) / 1000;
  item.demo.forEach((d, i) => {
    const type = d.type === 'relic-sense' ? 'relic-sense-0' : d.type;
    const event: SemanticEvent = d.data ? { type, at: delay + d.at, data: d.data } : { type, at: delay + d.at };
    adapter.perform(toPlayer(type, kit.render(event, profile)), { now: 0, rate: 1 }, profile);
    void i;
  });
  const last = Math.max(0, ...item.demo.map((d) => d.at));
  guideResumeAt = now + (delay + last + 1.5) * 1000;
  guideLitAt = -1; // read the list again from the top
  // With direct controls the guide is a menu, which stays as it is while the sound plays.
  if (!directNow()) guide = scan([...GUIDE.map((g): ScanOption => ({ id: g.id, label: g.label })), ...HELP_OPTIONS]);
}

// ---- playing ---------------------------------------------------------------

/** Where this run starts looking for a house: the house number (the run counter), or `?level=` for the first run of a visit. */
function readSeed(): number {
  const n = Math.floor(Number(levelInput.value));
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/** The sizes' lengths: only the standard house is held to 5 to 8 minutes. The others are the player's choice. */
const lengthNote = (size: Size): string => (size === 'small' ? ' This is a small house: a shorter run.' : size === 'large' ? ' This is a large house: a longer run.' : '');

function start(): void {
  const firstSeed = readSeed();
  const size = selectedSize();
  // Every run is a new house. Each is proven before it is served; one that fails is skipped, and the skip is logged.
  const served = serveHouse(firstSeed, size, (skip) => console.info(`Séance Escape: house ${skip.seed} skipped, not served. ${skip.reason}`), {
    simple: profile.simple, // with Keep it simple, the house must also ask one thing at a time (property 24)
  });
  if (!served) {
    say(`No fair house could be found from number ${firstSeed}. Try another house number or size.`);
    mode = 'menu';
    return;
  }
  const house = served.maze;
  // The run counter moves on, so the next run is a new house, even after a reload.
  const next = served.seed + 1;
  levelInput.value = String(next);
  save(RUN_KEY, String(next));
  runNumber += 1;
  runSeed = served.seed;
  refreshKits(true);
  adapter.cancelPending({ silence: true });
  adapter.visual.reset();
  maze = house;
  rooms = nameRooms(house);
  // The whispers are in rooms spread through the house, never the start or the hall.
  const spots = rooms.map((r, i) => ({ r, i })).filter(({ r }) => r.kind !== 'entrance' && r.kind !== 'front-hall');
  whisperRooms = new Map(WHISPERS.map((line, n) => [spots[Math.floor((n * spots.length) / WHISPERS.length)]?.i ?? -1, line] as const).filter(([i]) => i >= 0));
  whispersHeard = 0;
  mabelSaid.clear();
  lastRoom = null;
  nextMoanAt = performance.now() + 4000;
  nextGustAt = performance.now() + 6000;
  nextThunderAt = performance.now() + 20000;
  nextBreathAt = 0;
  gutterAt = -Infinity;
  // The first-person 3D view, if this browser can do it. Otherwise (or with ?view=2d) the flat map, which plays the same.
  closeView();
  if (new URLSearchParams(location.search).get('view') !== '2d') view = createView3d(canvas3d, house, rooms);
  canvas3d.hidden = !view;
  viewBox.classList.toggle('has3d', view !== null);
  mode = 'playing';
  walkDirect = directNow();
  radar.clear();
  markedWay = null;
  beat = null;
  heartAt = -Infinity;
  paused = false;
  skew = 0;
  startedAt = performance.now();
  runEnded = false;
  nextBarAt = startedAt;
  bar = 0;
  distanceKey = '';
  wasClose = false;
  nextHeartAt = startedAt;
  roomSoundAt.clear();
  // A perk chosen at the end of the last run applies to this run only: it is read, then cleared, so it cannot carry on.
  const perk = readPerk(saved);
  if (perk) save(PERK_KEY, '');
  pendingPerks = [];
  // After the opening, a note if the house is small or large, or a perk is in force.
  const note = (lengthNote(size) + (perk ? perkStartLine(perk) : '')).trim();
  const intro = { type: 'intro', at: 0, data: { line: note } };
  walk = createWalk({
    maze: house,
    speed: profile.speed,
    startMs: startedAt,
    dwellMs: profile.dwellMs,
    emit,
    decorate,
    perk,
    settings: { hintLabel: 'Ask Mabel: the phantom moves once', freeHintLabel: 'Ask Mabel: free this once, the phantom does not move' },
    // The walk waits for each spoken line to finish before it reads out the options.
    speechMs: (event) => spokenMs(event),
    // The opening is told before the walk's clock begins (see `opening`), so nothing is under way when it starts.
    quietMs: 0,
    // Say that again, and where am I: the last options of every stop, free, and the phantom does not move.
    help: (id) => (id === HELP_AGAIN ? helpAgain() : helpWhere()),
    simple: profile.simple,
    // Direct controls: arrows and keys choose, nothing is scanned or read out. Otherwise the scan waits for a line being said.
    direct: walkDirect,
    speaking: () => adapter.speaking(),
  });
  snapshot = walk.snapshot();
  // The opening, told by Mabel before the house begins: all of it the first time, only the control line after that.
  // The walk's clock stands still while it is told (like a pause), so it is no part of a run's length. One press skips a line.
  const firstTime = saved(OPENING_KEY) !== 'seen';
  save(OPENING_KEY, 'seen');
  opening = true;
  openingFrom = performance.now();
  tale.start(openingLines(profile, directNow(), firstTime, note), openingFrom, endOpening);
}

/** The opening is over (told, skipped, or Escape): the walk's clock carries on from where it stood. */
function endOpening(): void {
  if (!opening) return;
  opening = false;
  tale.cancel();
  skew += performance.now() - openingFrom;
}

/** What the run was, for its end. */
function runEndFacts(how: RunEnd['how']): RunEnd | null {
  if (!maze || !walk) return null;
  const s = walk.snapshot();
  const rooms = maze.rooms.filter((r) => s.visited[indexOf(maze!, r)]).length;
  return { how, relicsFound: s.relicsFound, relicsTotal: maze.relics.length, rooms, ms: Math.round(performance.now() - skew - startedAt), catches: s.catches };
}

/** Which perks the relics found in this run give: a relic's number in RELICS is its perk's number in the table. */
function earnedPerks(): PerkWords[] {
  if (!maze || !walk) return [];
  const left = walk.snapshot().relicsLeft;
  // The story names the relics in the order you find them (the candle, the locket, the planchette), so the perks follow that order.
  const count = maze.relics.length - left.length;
  return perksFor(Array.from({ length: count }, (_, i) => i));
}

function finish(): void {
  const end = runEndFacts('escaped');
  if (!maze || !walk || !end || runEnded) return;
  runEnded = true;
  pendingPerks = earnedPerks();
  const s = walk.snapshot();
  const result = walkResult(maze, s);
  games += 1;
  escapes += 1;
  bestScore = Math.max(bestScore, result.score);
  stats.textContent = `${games} runs, ${escapes} escapes. Best score ${bestScore}. Last: house ${runSeed}, escaped, rank ${result.rank}, ${runLengthWords(end.ms)}, caught ${s.catches} times, ${whispersHeard} of ${WHISPERS.length} whispers.`;
  walk = null;
  mode = 'ended';
  lockoutUntil = performance.now() + 1500;
  setTimeout(() => {
    if (mode === 'ended') {
      announce('summary', {
        facts: `${runFacts(end)} ${perkOffer(end.relicsFound)}`,
        time: runLengthWords(end.ms),
        rank: result.rank,
        score: result.score,
        scoreWords: numberWords(result.score),
        catches: s.catches,
        whispers: whispersHeard,
        whisperTotal: WHISPERS.length,
      });
    }
  }, 2200);
}

/** Three catches end the run, told gently: the house lets you go. One press enters a new house. */
function endRunCaught(): void {
  const end = runEndFacts('caught');
  if (!maze || !walk || !end || runEnded) return;
  runEnded = true;
  pendingPerks = earnedPerks();
  games += 1;
  stats.textContent = `${games} runs, ${escapes} escapes. Best score ${bestScore}. Last: house ${runSeed}, the house let you go, ${end.relicsFound} of ${end.relicsTotal} relics, ${runLengthWords(end.ms)}.`;
  walk = null;
  mode = 'ended';
  lockoutUntil = performance.now() + 1500;
  // Let the last catch be heard first.
  setTimeout(() => {
    if (mode === 'ended') {
      // Mabel: the house lets you go. Then the facts of the run, said after her line (the voice waits its turn).
      announce('story-lets-go');
      announce('run-end', { line: caughtEndLine(end), caption: caughtEndCaption(end) });
    }
  }, 3200);
}

let view: View3d | null = null;
function closeView(): void {
  view?.dispose();
  view = null;
  canvas3d.hidden = true;
  viewBox.classList.remove('has3d');
}

function toMenu(): void {
  opening = false;
  tale.cancel();
  closeView();
  paused = false;
  mode = 'menu';
  walk = null;
  guide = null;
  perkScan = null;
  pendingPerks = [];
  snapshot = null;
  adapter.cancelPending({ silence: true });
  menus.close();
  if (directNow() || (profile.scanning && unlocked)) openMenus(performance.now());
  else announce('menu');
}

// ---- the one-switch menu ------------------------------------------------------------

/**
 * Everything can be done with one switch: the menu lights each entry in turn and says it, and a press
 * chooses. Settings change with each press and say their new value. The first time, a short setup asks
 * how you like to play. The page's form does the same for mouse and keyboard.
 */
const menuVoice = createMenuVoice();
const menus = createMenuStack({
  dwellMs: () => profile.dwellMs,
  // Only one-button play scans. With direct controls, or with scanning off, only the player moves the highlight
  // (arrows, a pointer, the d-pad), and an option is not read out.
  scanning: () => profile.scanning && !directNow(),
  // The highlight waits for a line still being said (a speech end event), up to twice its estimate.
  speaking: () => adapter.speaking(),
  // "Say that again" and "Where am I? What next?" are the last entries of every menu.
  // With direct controls they are the keys R and E, not entries of a menu.
  help: () => !directNow(),
  // A setting is applied before its new value is said, so a new voice speed is heard at the new speed.
  apply: (r) => {
    if (r.id.startsWith('profile:')) setProfile(applySetting(profile, r.id, r.choice));
  },
  say: (lit, opening) => {
    // The plain label, and Mabel's aside the first time the entry is lit or when its value changes.
    const words = menuVoice(lit, profile.simple);
    announce(EVENT_TYPES.menuOption, { label: opening ? `${opening} ${words}` : words, index: lit.index, count: lit.count });
    // The highlight waits for the whole line, so the aside is never cut off by the next entry.
    if (words !== lit.label) menus.hold(performance.now(), speechMs(words));
  },
});
let unlocked = false;

const SIZE_NAMES: readonly Size[] = ['small', 'medium', 'large'];
/** The title menu: into the house, the sound guide, the settings and who made it. */
function mainEntries(): MenuEntry[] {
  return [
    { kind: 'action', id: 'enter', label: 'Enter the house' },
    { kind: 'action', id: 'guide', label: 'Sound guide' },
    { kind: 'action', id: 'settings', label: 'Settings' },
    { kind: 'action', id: 'credits', label: 'Credits' },
  ];
}

const sizeEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'size',
  name: 'House size',
  choices: [{ label: 'Small: a shorter run' }, { label: 'Medium: 5 to 8 minutes' }, { label: 'Large: a longer run' }],
  current: () => SIZE_NAMES.indexOf(selectedSize()),
});
const frightEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'fright',
  name: 'Fright',
  choices: [{ label: 'Full, jump scares' }, { label: 'Gentle, softer scares' }, { label: 'Off, no jump scares' }],
  current: () => FRIGHTS.indexOf(fright()),
});
const catchesEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'catches',
  name: 'Catches end a run',
  choices: [{ label: 'On: three catches end a run' }, { label: 'Off: no limit' }],
  current: () => (catchesEnd() ? 0 : 1),
});
/** The voices this browser has. Left out when it has none (a setting needs two choices). */
function voiceEntries(): MenuEntry[] {
  const installed = (typeof speechSynthesis !== 'undefined' ? (speechSynthesis.getVoices?.() ?? []) : []).slice(0, 40);
  if (installed.length === 0) return [];
  return [
    {
      kind: 'setting',
      id: 'voicepick',
      name: 'Voice for the lines',
      choices: [{ label: 'Best natural voice, automatic' }, ...installed.map((v) => ({ label: v.name }))],
      current: () => Math.max(0, installed.findIndex((v) => v.name === browserVoice.names[0]) + 1),
    },
  ];
}
/** The house number: 1 to 12 here; any other is typed in the page's number box or the address (?level=). */
const LEVEL_CHOICES = 12;
const levelEntry = (): MenuEntry => ({
  kind: 'setting',
  id: 'level',
  name: 'House number',
  choices: [...Array.from({ length: LEVEL_CHOICES }, (_, i) => ({ label: String(i + 1) })), { label: 'Another, set in the address or the number box' }],
  current: () => {
    const n = Math.floor(Number(levelInput.value));
    return n >= 1 && n <= LEVEL_CHOICES ? n - 1 : LEVEL_CHOICES;
  },
});

/** Settings, in pages. The game's own choices sit on the page they belong to. */
function settingsMenu(id: string): { title: string; entries: MenuEntry[] } {
  const page = pageId(id);
  if (!page) return { title: 'Settings', entries: settingsRoot() };
  return settingsPage(page, {
    profile: () => profile,
    without: ['coach'], // the coach is for timed games
    extras: {
      gameplay: [sizeEntry(), frightEntry(), catchesEntry()],
      audio: voiceEntries(),
      data: [levelEntry()],
    },
  });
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

const MAIN_TITLE = 'Séance Escape.';
function openMenus(now: number): void {
  menus.close();
  if (!profile.setupDone) menus.open({ title: 'Welcome. How would you like to play?', entries: setupEntries(() => profile) }, now);
  else menus.open({ title: MAIN_TITLE, entries: mainEntries() }, now);
}

function setProfile(next: Profile): void {
  profile = next;
  adapter.saveProfile(profile);
  syncForm();
}

function menuPress(now: number): void {
  const r = menus.press(now);
  if (!r) return;
  if (r.kind === 'action') {
    if (isHelpId(r.id)) {
      menus.hold(now, r.id === HELP_AGAIN ? helpAgain() : helpWhere());
    } else if (r.id === 'enter') {
      menus.close();
      start();
    } else if (r.id === 'guide') {
      menus.close();
      openGuide(now);
    } else if (r.id === 'settings') {
      menus.open(settingsMenu(''), now);
    } else if (pageId(r.id)) {
      menus.open(settingsMenu(r.id), now);
    } else if (r.id === 'credits') {
      menus.open(creditsMenu(), now);
    } else if (r.id.startsWith('perk:')) {
      // A perk chosen from the list (direct controls). It is kept for the next house only.
      const perk = perkOptions.find((p) => `perk:${p.id}` === r.id) ?? null;
      save(PERK_KEY, perk ? perk.id : '');
      menus.close();
      say(perkChosen(perk));
      start();
    } else if (r.id.startsWith('guide:')) {
      // A sound from the guide (direct controls): "Enter the house" goes in, anything else plays.
      const item = GUIDE.find((g) => `guide:${g.id}` === r.id);
      if (item?.id === 'enter') {
        menus.close();
        start();
      } else if (item) playGuide(item, now);
    } else if (r.id === 'resume') {
      resume();
    } else if (r.id === 'quit') {
      toMenu();
    } else if (r.id.startsWith('setup:')) {
      const done = applySetup(profile, r.id)!;
      setProfile(done.profile);
      if (menus.depth() > 1) {
        // Chosen from Settings, Accessibility: stay there, and say what changed.
        if (done.says) menus.hold(now, sayWords(done.says));
        return;
      }
      menus.close();
      menus.open({ title: MAIN_TITLE, entries: mainEntries() }, now, undefined, done.says || undefined);
      if (done.more) menus.open(settingsMenu(''), now);
    }
    return;
  }
  if (r.id === 'size') {
    sizeSelect.value = SIZE_NAMES[r.choice]!;
    save(SIZE_KEY, sizeSelect.value);
  } else if (r.id === 'fright') {
    frightSelect.value = FRIGHTS[r.choice]!;
    frightSelect.dispatchEvent(new Event('change'));
  } else if (r.id === 'catches') {
    setCatchesEnd(r.choice === 0);
  } else if (r.id === 'voicepick') {
    const installed = (typeof speechSynthesis !== 'undefined' ? (speechSynthesis.getVoices?.() ?? []) : []).slice(0, 40);
    voicePick.value = r.choice === 0 ? '' : (installed[r.choice - 1]?.name ?? '');
    voicePick.dispatchEvent(new Event('change'));
  } else if (r.id === 'level') {
    if (r.choice < LEVEL_CHOICES) levelInput.value = String(r.choice + 1);
  } else {
    setProfile(applySetting(profile, r.id, r.choice));
  }
}

// ---- pause ---------------------------------------------------------------------------------

/** Say a line and return how long it takes, so a menu can wait for it. */
function sayWords(text: string): number {
  say(text);
  return wordsHoldMs(speechMs(text));
}

/** Hold the house and open the pause menu. The walk's clock stands still: the phantom does not move. */
function pause(): void {
  if (mode !== 'playing' || !walk || paused) return;
  const now = performance.now();
  paused = true;
  pausedAt = now;
  adapter.cancelPending({ silence: true }); // nothing already on its way is told while the house is held
  menus.close();
  menus.open(pauseMenu(), now);
}

function resume(): void {
  if (!paused) return;
  skew += performance.now() - pausedAt; // the walk's clock carries on from where it stopped
  paused = false;
  menus.close();
  say('Back in the house.');
}

/** Escape: out of a sub-menu, off a pause, into a pause, or back to the title. */
function escape(): void {
  const now = performance.now();
  if (menus.top() && menus.depth() > 1) return menus.back(now);
  if (paused) return resume();
  if (opening) return void tale.skipScene(now); // Escape skips the scene being told (its last scene ends the opening)
  if (mode === 'playing' && walk) return pause();
  toMenu();
}

function press(): void {
  const now = performance.now();
  if (now < lockoutUntil) return;
  adapter.unlock();
  unlocked = true;
  // The opening: one press skips the line being said (and a press after the last line is the walk's, once it has begun).
  if (opening && mode === 'playing') {
    tale.skip(now);
    return;
  }
  // An open menu (the title menu, Settings, or the pause menu) takes the press: it chooses what is lit.
  if (menus.top()) menuPress(now);
  else if (mode === 'menu' && (profile.scanning || directNow())) {
    // With scanning (the default), the first press opens the menu and the next ones choose.
    openMenus(now);
  } else if (mode === 'ended') {
    // One press, any key: the next run, in a new house. With relics found, the perk is chosen first.
    guide = null;
    if (pendingPerks.length > 0) openPerkChoice(now);
    else start();
  } else if (mode === 'perk') perkPress(now);
  else if (mode === 'menu') openGuide(now);
  else if (mode === 'guide') guidePress(now);
  else walk?.press(now - skew);
}

// ---- dread ---------------------------------------------------------------------

let distance = Infinity;
let distanceKey = '';
let nextHeartAt = 0;
let wasClose = false;

/** How many rooms away the phantom is, along the passages. Worked out once per move. */
function phantomRooms(s: WalkSnapshot, house: Maze): number {
  const key = `${s.cell.x},${s.cell.y}:${s.ghost.x},${s.ghost.y}`;
  if (key !== distanceKey) {
    distanceKey = key;
    const d = distancesFrom(house, s.cell)[indexOf(house, s.ghost)] ?? -1;
    distance = d < 0 ? Infinity : d;
  }
  return distance;
}

/** Your heartbeat, faster as the phantom nears; and a sting the moment it is right behind you. */
function dread(now: number): void {
  if (!walk || !snapshot || !maze) return;
  const d = snapshot.phase === 'caught' ? Infinity : phantomRooms(snapshot, maze);
  const at = (now - startedAt) / 1000;
  const close = d <= CLOSE_RANGE;
  if (close && !wasClose) emit({ type: 'ghost-close', at }, at);
  wasClose = close;
  const bpm = heartRate(d);
  if (bpm === 0) {
    nextHeartAt = now;
    return;
  }
  if (now < nextHeartAt) return;
  emit({ type: 'heartbeat', at }, at);
  emit({ type: 'heartbeat-dub', at: at + 0.17 }, at);
  nextHeartAt = now + 60_000 / bpm;
}

// ---- the rooms' own sounds ---------------------------------------------------------

/** Rooms are heard from this many rooms away, so you can find your way by ear. */
const ROOM_HEARD = 3;
const roomSoundAt = new Map<number, number>();

function roomSounds(now: number): void {
  if (!walk || !snapshot || !maze) return;
  const from = distancesFrom(maze, snapshot.cell);
  const near = rooms
    .map((info, i) => ({ info, i, d: from[indexOf(maze!, maze!.rooms[i]!)] ?? -1 }))
    .filter((r) => r.info.style.sound && r.d >= 0 && r.d <= ROOM_HEARD)
    .sort((a, b) => a.d - b.d)
    .slice(0, 2); // never more than two at once, so the house stays readable
  const at = (now - startedAt) / 1000;
  for (const r of near) {
    if (now < (roomSoundAt.get(r.i) ?? 0)) continue;
    const b = bearingFrom(snapshot.cell, snapshot.facing, maze.rooms[r.i]!);
    emit({ type: `room-${r.info.kind}`, at, data: { angle: b.angle, distance: Math.min(1, (r.d + 0.5) / (ROOM_HEARD + 1)) } }, at);
    roomSoundAt.set(r.i, now + r.info.style.sound!.every * 1000);
  }
}

/**
 * The house under the walk: wind, a slow music box and a drone, a bar every two seconds. Far from the
 * phantom it plays out. When a cue can sound (the ways are being read, or your heart is beating) the
 * music steps aside, so you hear what matters. In the chase it is the chase.
 */
function atmosphere(now: number): void {
  if (!walk || !snapshot || !maze || now < nextBarAt) return;
  const d = phantomRooms(snapshot, maze);
  const tension = snapshot.chasing ? 0.6 : Math.max(0.1, Math.min(1, 1 - (d - 1) / (DEFAULT_WALK_SETTINGS.hearRange + 3)));
  const at = (now - startedAt) / 1000;
  const cuesMaySound = snapshot.phase !== 'walking' || snapshot.chasing || heartRate(d) > 0;
  const quiet = cuesMaySound ? [[at, at + 2.5]] : [];
  emit({ type: EVENT_TYPES.atmosphere, at, data: { bar, tension, span: 2, quiet, pulse: 0 } }, at);
  bar += 1;
  nextBarAt = now + 2000;
}

// ---- the house is alive ------------------------------------------------------------

let lastRoom: number | null = null;
let nextMoanAt = 0;
let nextGustAt = 0;
let nextThunderAt = 0;
let nextBreathAt = 0;

const between = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

/**
 * The sounds that make the house feel lived in (or died in): a door as you enter a room, the phantom's
 * feet and moan from where it is, wind, far thunder, and your breath while you hide. The phantom's
 * sounds carry where it is; the rest is the house.
 */
function livingHouse(now: number): void {
  if (!walk || !snapshot || !maze) return;
  const s = snapshot;
  const at = (now - startedAt) / 1000;
  if (s.room !== lastRoom) {
    if (s.room !== null && s.phase !== 'caught') emit({ type: 'door', at }, at);
    lastRoom = s.room;
  }
  if (s.phase !== 'caught') {
    const d = phantomRooms(s, maze);
    const b = bearingFrom(s.cell, s.facing, s.ghost);
    // Its feet are sounded by the walk itself, from where it is, each time it moves (see `ghost-step`).
    if (now >= nextMoanAt && d <= DEFAULT_WALK_SETTINGS.hearRange + 1) {
      emit({ type: 'ghost-moan', at, data: { angle: b.angle, distance: Math.min(1, d / (DEFAULT_WALK_SETTINGS.hearRange + 2)) } }, at);
      const hunting = s.chasing || s.ghostMode === 'hunt';
      nextMoanAt = now + (hunting ? between(3500, 5500) : between(7000, 11000));
    }
  }
  if (now >= nextGustAt) {
    emit({ type: 'gust', at, data: { angle: between(-180, 180), distance: between(0.3, 0.8) } }, at);
    nextGustAt = now + between(8000, 15000);
  }
  if (now >= nextThunderAt) {
    emit({ type: 'thunder', at }, at);
    nextThunderAt = now + between(25000, 50000);
  }
  if (s.phase === 'hidden') {
    if (now >= nextBreathAt) {
      emit({ type: 'breath', at }, at);
      nextBreathAt = now + 3200;
    }
  } else {
    nextBreathAt = 0;
  }
}

// ---- the loop --------------------------------------------------------------

function frame(): void {
  adapter.poll();
  const real = performance.now();
  // The walk and all that is timed with it run on a clock that stops while paused.
  const now = mode === 'playing' ? real - skew : real;
  if (mode === 'guide') guideTick(now);
  if (mode === 'perk') perkTick(now);
  if (mode === 'menu' || paused || menus.top()) menus.tick(real);
  if (opening) tale.tick(real);
  const sounding = panelNow(real);
  storySounds(sounding?.panel ?? null, sounding?.since ?? 0, sounding?.key ?? '');
  if (walk && mode === 'playing' && !paused && !opening) {
    walk.advance(now);
    snapshot = walk.snapshot();
    atmosphere(now);
    dread(now);
    roomSounds(now);
    livingHouse(now);
    if (snapshot.phase === 'caught' && lastPhase !== 'caught') caughtAt = now;
    lastPhase = snapshot.phase;
    if (snapshot.phase === 'escaped') finish();
    else if (catchesEnd() && snapshot.catches >= CATCH_LIMIT) endRunCaught();
  }
  if (profile.picture) {
    shell.begin(ctx!); // draw in 960 by 540; the shell scales it to the screen's pixels
    if (view && snapshot) {
      view.update(snapshot, now, { reducedMotion: profile.reducedMotion, stepMs: DEFAULT_WALK_SETTINGS.stepMs[profile.speed] });
      view.render();
    }
    // With direct controls the heart is an icon that beats, not words.
    const heart = walk && snapshot && maze && !walkDirect ? heartWords(heartRate(phantomRooms(snapshot, maze))) : '';
    const room = snapshot && snapshot.room !== null ? capital(rooms[snapshot.room]?.name ?? '') : '';
    // A list of the game's own (the title, and with direct controls the guide and the perk choice) has its own screen.
    const onList = mode === 'menu' || ((mode === 'guide' || mode === 'perk') && menus.top() !== null);
    if (!onList) drawScene(ctx!, profile, { maze, snapshot, nowMs: now, sight: 2, title: 'Séance Escape', heart, room, caughtSinceMs: now - caughtAt, direct: walkDirect && mode === 'playing' }, view !== null);
    // The noise you are making, in bars and words; and the room dimming when the lights gutter (still when motion is reduced).
    if (walk && snapshot && mode === 'playing') {
      // With Gentle scares the lights only sink and recover, half as far, with no wavering (R5.2).
      const dark = gutterDark(now - gutterAt, profile.reducedMotion || profile.gentleScares) * (profile.gentleScares ? 0.5 : 1);
      if (dark > 0) {
        ctx!.fillStyle = `rgba(4, 2, 8, ${dark.toFixed(3)})`
        ctx!.fillRect(0, 0, WIDTH, HEIGHT);
      }
      drawNoiseMeter(ctx!, snapshot.noise, WIDTH - 232 - 40, HEIGHT - 110 - 34 - 8);
    }
    // With direct controls: the ways out as lit doorways, the sounds of the house on a radar, the heart, and the keys.
    if (walkDirect && walk && snapshot && mode === 'playing' && !paused) {
      const choosing = snapshot.phase === 'choosing' || snapshot.phase === 'hidden';
      const here = choosing ? snapshot.options : [];
      drawDoorways(ctx!, snapshot.phase === 'choosing' ? here : [], markedWay, real, profile.reducedMotion, DIRECT_COLOURS);
      drawRadar(ctx!, radar.live(real), 92, HEIGHT - 150, real, profile.reducedMotion, DIRECT_COLOURS);
      drawHeart(ctx!, 172, HEIGHT - 196, real - heartAt, profile.reducedMotion, DIRECT_COLOURS);
      drawKeyPrompts(ctx!, keyHints(here, snapshot.phase === 'hidden'), WIDTH - 16 - 196, 190, DIRECT_COLOURS);
    }
    // A story scene or a key beat: its storybook panel over the house, the words as the subtitle line below.
    const shownPanel = !onList && !paused ? panelNow(real) : null;
    if (shownPanel) drawSeancePanel(ctx!, profile, shownPanel.panel, shownPanel.since, real, shownPanel.alpha);
    // The title and its menus have their own scene; the pause menu is laid over the held house.
    if (onList) menuHits = drawMenuLayer(ctx!, profile, menus.view(), real);
    else if (paused && menus.view()) menuHits = drawPauseLayer(ctx!, profile, menus.view()!, real);
    else menuHits = [];
    // The full caption box is for play; the title, its menus, pause and the end of a run have a slim subtitle line.
    // With direct controls the caption has no words of its own: a subtitle only for what a character says, and an icon for a sound.
    const captionMode = directNow() ? 'icons' : mode === 'menu' || mode === 'ended' || paused ? 'line' : 'box';
    adapter.drawCaptionBox(ctx!, profile, { x: 40, y: HEIGHT - 110, width: WIDTH - 80, height: 90 }, captionMode);
  }
  requestAnimationFrame(frame);
}

// Arrows, the pointer, touch and the d-pad choose from an open menu directly; any key still presses what is lit.
const menuInput = bindMenuInput({ canvas, menus, hits: () => menuHits, active: () => menus.top() !== null, choose: press, now: () => performance.now() });
adapter.bind({ onPress: press, onEscape: escape, onAgain: () => void tale.hold(performance.now(), helpAgain()), onWhere: () => void helpWhere(), onNav: (direction) => menuInput.nav(direction) || directNav(direction) });

// ---- direct controls: the keys, a tap and the d-pad ---------------------------------------------------

/** Take what a key, a tap or the d-pad chose at a stop. Only while a house is being played with direct controls. */
function chooseDirect(pick: KeyPick): boolean {
  if (!walkDirect || mode !== 'playing' || !walk || !snapshot || paused || opening || menus.top()) return false;
  const now = performance.now() - skew;
  if (pick.kind === 'where') {
    void helpWhere();
    return true;
  }
  if (pick.kind === 'choice' && pick.id === 'listen' && snapshot.phase === 'walking') return walk.choose('listen', now);
  const id = optionFor(pick, snapshot.options);
  if (!id) return false;
  if (id.startsWith('dir:')) markedWay = null; // you have gone the way that was pointed to, or not
  return walk.choose(id, now);
}
function directNav(direction: 'up' | 'down' | 'left' | 'right'): boolean {
  return walkDirect && mode === 'playing' && !paused && !menus.top() && (chooseDirect({ kind: 'way', direction }) || true);
}
// Capture phase, before the page's one-switch listener, so an arrow or a letter is only ever one thing.
window.addEventListener(
  'keydown',
  (event) => {
    if (!walkDirect || mode !== 'playing' || paused || opening || menus.top() || event.ctrlKey || event.altKey || event.metaKey || isControl(event.target)) return;
    const pick = pickOfKey(event.code, event.key);
    if (!pick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) chooseDirect(pick);
  },
  true,
);
// A tap or click on the picture points the way: left, right, ahead or back from the middle; near the middle listens.
canvas.addEventListener(
  'pointerdown',
  (event) => {
    if (!walkDirect || mode !== 'playing' || paused || opening || menus.top()) return;
    const box = canvas.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    event.stopPropagation();
    chooseDirect(pickOfTap(event.clientX - box.left, event.clientY - box.top, box.width, box.height));
  },
  true,
);
syncForm();
fillVoices();
announce('menu', undefined, false);
// With direct controls the title menu is simply there, like any game's. One-button play opens it with the first press.
if (directNow()) openMenus(performance.now());
requestAnimationFrame(frame);

// Keep the built game in the browser, so it works with no network after the first visit.
void voiceClips.load(); // recordings, if voice/manifest.json exists
if (import.meta.env.PROD) void registerOffline();
