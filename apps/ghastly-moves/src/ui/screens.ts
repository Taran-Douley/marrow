import {
  SETTING_HELP,
  type MenuView,
  type Profile,
} from '@marrow/skeleton';
import {
  drawDim,
  drawFlourish,
  drawLogo,
  drawMenuScreen,
  drawPrompt,
  drawVignette,
  resolveLook,
  rgba,
  type UiHit,
  type UiLook,
} from '@marrow/skeleton/web';
import { drawGhost, drawGround, drawLayers, drawSky, type ArtState } from '../art';
import { drawPatchFront } from '../patch';

// Ghastly's own screens: the title with its lettering over the Pumpkin Patch at night, the menu, and the
// settings and pause menus laid over the game or the map. The drawing is in the skeleton (`ui.ts`); this file
// gives it the game's colours, its backdrop and its words.

const WIDTH = 960;
const HEIGHT = 540;
const GROUND_Y = 400;

/** Plum night, lantern amber. The lantern is the mark beside the lit entry. */
export const GHASTLY_LOOK: UiLook = {
  deep: '#0d0817',
  mid: '#1d1230',
  ink: '#f6efe3',
  dim: '#d2c8de',
  accent: '#ffc15a',
  glow: '#ff8f2e',
  line: '#bda47a',
  display: '"Cormorant Garamond", "Palatino Linotype", Palatino, "Book Antiqua", "Hoefler Text", Georgia, serif',
  glyph: 'lantern',
};

/**
 * The game's own scene behind the title: the Pumpkin Patch at night, the ghost and its lantern hovering,
 * the layers drifting past at three slow speeds. It stands still when motion is reduced.
 */
export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, profile: Profile, nowMs: number): void {
  const still = profile.reducedMotion;
  const art: ArtState = {
    scenery: 'patch',
    t: still ? 0 : nowMs / 1000,
    pxPerSec: 16,
    nowMs,
    reducedMotion: still,
    pulse: 0,
    flat: profile.theme === 'high-contrast',
    background: '#000000',
    groundY: GROUND_Y,
    // The moon rises low on the left here, clear of the lettering: behind a letter it cut the contrast.
    moon: { x: 104, y: 228 },
  };
  drawSky(ctx, art);
  drawLayers(ctx, art);
  drawGround(ctx, art, { panel: '#241c36', line: '#9d94b5' });
  const bob = still ? 0 : Math.sin(nowMs / 1100) * 5;
  drawGhost(ctx, {
    x: 250,
    y: 318 + bob,
    halfWidth: 22,
    nowMs,
    reducedMotion: still,
    faded: false,
    streak: 4,
    pulse: 0,
    lantern: '#ffb84a',
    line: '#f4efe6',
    groundY: GROUND_Y,
  });
  if (!art.flat) drawPatchFront(ctx, art, { frame: false }); // no edge posts on the title: cut by the screen edge they read as a glitch
}

/** The lettering, its flourish and the line under it. `top` moves it up when a menu is under it. */
function drawHeading(ctx: CanvasRenderingContext2D, profile: Profile, look: UiLook, nowMs: number, small: boolean): void {
  const base = small ? 118 : 188;
  drawLogo(ctx, look, 'Ghastly Moves', WIDTH / 2, base, small ? 76 : 96, nowMs, profile.reducedMotion);
  drawFlourish(ctx, look, WIDTH / 2, base + (small ? 24 : 32), small ? 250 : 300);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${small ? 17 : 20}px "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif`;
  ctx.letterSpacing = '3px';
  ctx.fillStyle = look.dim;
  ctx.fillText('A HALLOWEEN STORY IN SEVEN PLACES', WIDTH / 2, base + (small ? 52 : 66));
  ctx.restore();
}

/** What lit entries do, for the line at the foot of a menu. */
function helpFor(view: MenuView): string {
  const row = view.rows[view.lit];
  if (!row) return '';
  return SETTING_HELP[row.id] ?? GAME_HELP[row.id] ?? '';
}

const GAME_HELP: Record<string, string> = {
  assist: 'Press any time in the countdown, and the move is made on the beat. The maths is still yours.',
  stage: 'Which place in the story to play next.',
  table: 'Which times table to practise.',
  voicepick: 'Which voice this browser uses for the lines with no recording.',
  level: 'The level is made from this number: the same number is the same level. ?level= in the address does the same.',
  download: 'Save every attempt as a spreadsheet file.',
  'page:gameplay': 'How fast it goes, and how much help you get.',
  'page:audio': 'Music, cues, the voice, and how loud each is.',
  'page:display': 'The picture, the size of the words, colours and motion.',
  'page:accessibility': 'Ways to play, set up in one choice. Scanning speed.',
  'page:data': 'Your results, and the level you play.',
  play: 'Begin the next place in the story.',
  map: 'See the seven places and choose one.',
  practice: 'Practise one times table with no story.',
  settings: 'Gameplay, audio, display and accessibility.',
  credits: 'Who made this.',
  resume: 'Carry on where you were.',
  quit: 'Leave this level and go back to the title.',
  'menu:back': 'Go back.',
};

/** Cut a stage's long spoken line to its short name for the screen: "1, Pumpkin Patch". */
const shortValue = (value: string): string => {
  const parts = value.split(', ');
  return /^\d+$/.test(parts[0] ?? '') && parts.length > 2 ? `${parts[0]}, ${parts[1]}` : value.split('. ')[0]!;
};

export interface MenuLayerArgs {
  nowMs: number;
  view: MenuView | null;
  /** Draw the story map (the other worker's screen) as the backdrop of the story map menu. */
  map(): void;
  /** True once any key has been pressed this visit: the title says "press any key" before that. */
  scanning: boolean;
}

/**
 * The menu screens, outside play. No menu open is the title with "Press any key to begin". The first menu is
 * the title menu, a column under the lettering. The story map menu sits on the map. Everything else is a framed
 * panel over the dimmed title scene.
 */
export function drawMenuLayer(ctx: CanvasRenderingContext2D, profile: Profile, args: MenuLayerArgs): UiHit[] {
  const look = resolveLook(GHASTLY_LOOK, profile);
  const { view, nowMs } = args;
  if (!view) {
    drawTitleBackdrop(ctx, profile, nowMs);
    drawVignette(ctx, look, 0.78);
    drawHeading(ctx, profile, look, nowMs, false);
    drawPrompt(ctx, profile, look, 'Press any key to begin', 318, nowMs);
    return [];
  }
  const isMap = view.title === 'Story map';
  const isTitle = view.depth === 0 && !/^Welcome/.test(view.title);
  if (isMap) {
    args.map();
    return drawMenuScreen(ctx, profile, look, view, {
      mode: 'panel',
      nowMs,
      rect: { x: 500, y: 14, width: 450, height: 400 },
      crumb: 'The story',
      help: helpFor(view),
      shorten: (row) => shortValue(row.value ?? ''),
    });
  }
  drawTitleBackdrop(ctx, profile, nowMs);
  if (isTitle) {
    drawVignette(ctx, look, 0.8);
    drawHeading(ctx, profile, look, nowMs, true);
    return drawMenuScreen(ctx, profile, look, view, { mode: 'title', nowMs, rect: { x: 280, y: 192, width: 400, height: 236 } });
  }
  drawDim(ctx, resolveLook(look, profile), 0.62);
  return drawMenuScreen(ctx, profile, look, view, {
    mode: 'panel',
    nowMs,
    rect: { x: 190, y: 14, width: 580, height: 414 },
    crumb: view.depth > 0 ? 'Settings' : 'Welcome',
    help: helpFor(view),
    shorten: (row) => shortValue(row.value ?? ''),
  });
}

/** The pause menu: the game, dimmed and held, under a framed panel. */
export function drawPauseLayer(ctx: CanvasRenderingContext2D, profile: Profile, view: MenuView, nowMs: number): UiHit[] {
  const look = resolveLook(GHASTLY_LOOK, profile);
  drawDim(ctx, look, 0.66);
  return drawMenuScreen(ctx, profile, look, view, {
    mode: 'panel',
    nowMs,
    rect: { x: 190, y: 14, width: 580, height: 414 },
    crumb: view.depth > 0 ? 'Paused' : 'The game is held',
    help: helpFor(view),
    shorten: (row) => shortValue(row.value ?? ''),
  });
}

/** A soft ring of lantern light, used to light the credits. */
export function lanternLight(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const g = ctx.createRadialGradient?.(x, y, 2, x, y, r);
  if (!g?.addColorStop) return;
  g.addColorStop(0, rgba('#ffb84a', 0.35));
  g.addColorStop(1, rgba('#ffb84a', 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export const CREDITS: readonly string[] = [
  'Ghastly Moves',
  'A rhythm game where a ghost dances to your times tables.',
  'Built on Marrow, a kit that makes games playable with one switch.',
  'Every picture is drawn in code, and so are the sounds and the music you can switch to.',
  'The narrator is a recorded voice. See public/voice/LICENCE.md.',
  'Songs from Pixabay (Pixabay Content Licence), see public/music/LICENCE.md:',
  'Haunted Halloween by Nastelbom. Satan\'s Claws by MelodyayresGriffiths.',
  'Game Music by ArpMedia. Against Villainous Robot by 8059346.',
  '8-Bit Warriors by Echobrainz. Synthwave Arcade Retro Nights by Alex Morgan.',
  'Vocaloid Electroswing Noir by ChrisDjYogi.',
  'Thank you for playing.',
];
