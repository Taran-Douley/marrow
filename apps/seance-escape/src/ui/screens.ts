import { SETTING_HELP, type MenuView, type Profile } from '@marrow/skeleton';
import { drawDim, drawFlourish, drawLogo, drawMenuScreen, drawPrompt, drawVignette, resolveLook, rgba, type UiHit, type UiLook } from '@marrow/skeleton/web';

// Séance Escape's own screens, in a cold candle-lit palette: the title with its lettering over the house at
// night, the menu, and the settings and pause menus laid over the game. The drawing is in the skeleton
// (`ui.ts`); this file gives it the game's colours, its backdrop and its words.

const WIDTH = 960;
const HEIGHT = 540;

/** Midnight blue and candle gold. A candle flame is the mark beside the lit entry. */
export const SEANCE_LOOK: UiLook = {
  deep: '#06080e',
  mid: '#0f1622',
  ink: '#eef1f4',
  dim: '#c3cdd9',
  accent: '#ffd27a',
  glow: '#6f95d6',
  line: '#8ea6c2',
  display: '"Cormorant Garamond", "Palatino Linotype", Palatino, "Book Antiqua", "Hoefler Text", Georgia, serif',
  glyph: 'flame',
};

const hash = (i: number, salt = 0): number => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function gradient(ctx: CanvasRenderingContext2D, kind: 'linear' | 'radial', args: number[], stops: [number, string][]): CanvasGradient | string {
  const make = kind === 'linear' ? ctx.createLinearGradient : ctx.createRadialGradient;
  const g = (make as ((...a: number[]) => CanvasGradient) | undefined)?.apply(ctx, args);
  if (!g || typeof g.addColorStop !== 'function') return stops[0]![1];
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  return g;
}

/**
 * The house at night: a cold moon, drifting banks of mist, a gabled house with one candle in a window and a
 * pale shape behind another, and an iron fence in front. The mist drifts slowly; with reduced motion
 * everything stands still, and the candle never flickers.
 */
export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, profile: Profile, nowMs: number): void {
  const still = profile.reducedMotion;
  const t = still ? 0 : nowMs / 1000;
  const flat = profile.theme === 'high-contrast';
  ctx.save();
  ctx.fillStyle = flat ? '#000000' : gradient(ctx, 'linear', [0, 0, 0, HEIGHT], [[0, '#04060c'], [0.62, '#18243a'], [1, '#2a3a52']]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (!flat) {
    // Stars, still.
    ctx.fillStyle = '#dfe6f2';
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = 0.25 + hash(i, 3) * 0.45;
      ctx.fillRect(hash(i, 1) * WIDTH, hash(i, 2) * 250, hash(i, 4) > 0.85 ? 2 : 1, hash(i, 4) > 0.85 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    // The moon, low over the trees and clear of the lettering, behind a thin veil of cloud.
    ctx.fillStyle = gradient(ctx, 'radial', [800, 300, 10, 800, 300, 190], [[0, 'rgba(210,225,255,0.5)'], [1, 'rgba(210,225,255,0)']]);
    ctx.fillRect(600, 110, 360, 300);
    ctx.fillStyle = '#e6edf8';
    ctx.beginPath();
    ctx.arc(800, 300, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,140,175,0.35)';
    ctx.beginPath();
    ctx.arc(790, 293, 7, 0, Math.PI * 2);
    ctx.arc(811, 310, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far trees, slowly drifting.
  const drift = (speed: number, period: number): number => ((t * speed) % period + period) % period;
  ctx.fillStyle = flat ? '#000000' : '#0b121d';
  const treeShift = drift(2.5, 240);
  for (let i = -1; i < 6; i++) {
    const x = i * 240 - treeShift + 60;
    ctx.beginPath();
    ctx.moveTo(x - 70, 392);
    ctx.lineTo(x - 30, 330 + hash(i, 6) * 20);
    ctx.lineTo(x, 300 + hash(i, 7) * 30);
    ctx.lineTo(x + 36, 340);
    ctx.lineTo(x + 80, 392);
    ctx.closePath();
    ctx.fill();
  }
  // The house.
  const hx = 360 - (still ? 0 : Math.sin(t / 40) * 4);
  ctx.fillStyle = flat ? '#000000' : '#070b13';
  ctx.beginPath();
  ctx.moveTo(hx - 190, 400);
  ctx.lineTo(hx - 190, 290);
  ctx.lineTo(hx - 120, 290);
  ctx.lineTo(hx - 120, 250);
  ctx.lineTo(hx - 60, 190);
  ctx.lineTo(hx, 250);
  ctx.lineTo(hx + 20, 250);
  ctx.lineTo(hx + 20, 200);
  ctx.lineTo(hx + 38, 200);
  ctx.lineTo(hx + 38, 260);
  ctx.lineTo(hx + 110, 260);
  ctx.lineTo(hx + 110, 300);
  ctx.lineTo(hx + 190, 300);
  ctx.lineTo(hx + 190, 400);
  ctx.closePath();
  ctx.fill();
  // The windows: one dark, one with a pale shape behind it, one lit by a single candle.
  const window_ = (x: number, y: number, lit: 'none' | 'candle' | 'shape'): void => {
    ctx.fillStyle = lit === 'candle' ? '#ffcf70' : '#101a2b';
    ctx.fillRect(x, y, 22, 34);
    if (lit === 'candle') {
      ctx.fillStyle = gradient(ctx, 'radial', [x + 11, y + 17, 2, x + 11, y + 17, 90], [[0, 'rgba(255,200,110,0.4)'], [1, 'rgba(255,200,110,0)']]);
      ctx.fillRect(x - 80, y - 70, 180, 180);
    }
    if (lit === 'shape') {
      ctx.fillStyle = 'rgba(220,230,245,0.55)';
      ctx.beginPath();
      ctx.ellipse(x + 11, y + 12, 5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + 6, y + 18, 10, 16);
    }
    ctx.strokeStyle = '#05080f';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 22, 34);
    ctx.beginPath();
    ctx.moveTo(x + 11, y);
    ctx.lineTo(x + 11, y + 34);
    ctx.stroke();
  };
  window_(hx - 160, 320, 'none');
  window_(hx - 70, 240, 'shape');
  window_(hx - 100, 320, 'candle');
  window_(hx + 130, 330, 'none');
  window_(hx + 20, 320, 'none');
  // Mist: three low banks drifting at their own speeds. They never move faster than a slow walk.
  if (!flat) {
    for (let i = 0; i < 3; i++) {
      const y = 380 + i * 22;
      const shift = drift(6 + i * 4, WIDTH);
      ctx.fillStyle = gradient(ctx, 'linear', [0, y - 20, 0, y + 24], [[0, 'rgba(170,190,215,0)'], [0.5, `rgba(170,190,215,${0.12 - i * 0.025})`], [1, 'rgba(170,190,215,0)']]);
      ctx.fillRect(-WIDTH + shift, y - 20, WIDTH * 3, 44);
    }
  }
  // Ground and an iron fence in front.
  ctx.fillStyle = flat ? '#000000' : '#04070c';
  ctx.fillRect(0, 410, WIDTH, HEIGHT - 410);
  ctx.strokeStyle = flat ? '#ffffff' : '#0c1320';
  ctx.lineWidth = 3;
  const fence = drift(0, 28);
  for (let x = -28 + fence; x < WIDTH + 28; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 470);
    ctx.lineTo(x, 420);
    ctx.lineTo(x - 4, 414);
    ctx.moveTo(x, 420);
    ctx.lineTo(x + 4, 414);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 436);
  ctx.lineTo(WIDTH, 436);
  ctx.stroke();
  ctx.restore();
}

function drawHeading(ctx: CanvasRenderingContext2D, profile: Profile, look: UiLook, nowMs: number, small: boolean): void {
  const base = small ? 118 : 188;
  drawLogo(ctx, look, 'Séance Escape', WIDTH / 2, base, small ? 76 : 96, nowMs, profile.reducedMotion);
  drawFlourish(ctx, look, WIDTH / 2, base + (small ? 24 : 32), small ? 250 : 300);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${small ? 17 : 20}px "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif`;
  ctx.letterSpacing = '3px';
  ctx.fillStyle = look.dim;
  ctx.fillText('A GAME OF LISTENING IN THE DARK', WIDTH / 2, base + (small ? 52 : 66));
  ctx.restore();
}

const GAME_HELP: Record<string, string> = {
  size: 'How big the house is, and how long a run lasts.',
  fright: 'How hard the scary moments hit. Gentle scares also softens them.',
  catches: 'Three catches end a run, told gently. Turn it off for no limit.',
  voicepick: 'Which voice this browser uses for the lines with no recording.',
  level: 'The house is made from this number: the same number is the same house.',
  'page:gameplay': 'How fast it goes, the house, and how much help you get.',
  'page:audio': 'Music, cues, the voice, and how loud each is.',
  'page:display': 'The picture, the size of the words, colours and motion.',
  'page:accessibility': 'Ways to play, set up in one choice. Scanning speed.',
  'page:data': 'The house you enter.',
  enter: 'Walk into the house.',
  guide: 'Hear every sound that matters, one by one.',
  settings: 'Gameplay, audio, display and accessibility.',
  credits: 'Who made this.',
  resume: 'Carry on where you were.',
  quit: 'Leave the house and go back to the title.',
  'menu:back': 'Go back.',
};

function helpFor(view: MenuView): string {
  const row = view.rows[view.lit];
  return row ? (SETTING_HELP[row.id] ?? GAME_HELP[row.id] ?? '') : '';
}

const shortValue = (value: string): string => value.split(/[.:]/)[0]!.trim();

/** The title, its menu, and the panels over the dimmed title scene. */
export function drawMenuLayer(ctx: CanvasRenderingContext2D, profile: Profile, view: MenuView | null, nowMs: number): UiHit[] {
  const look = resolveLook(SEANCE_LOOK, profile);
  drawTitleBackdrop(ctx, profile, nowMs);
  if (!view) {
    drawVignette(ctx, look, 0.8);
    drawHeading(ctx, profile, look, nowMs, false);
    drawPrompt(ctx, profile, look, 'Press any key to begin', 318, nowMs);
    return [];
  }
  if (view.depth === 0 && !/^Welcome/.test(view.title)) {
    drawVignette(ctx, look, 0.82);
    drawHeading(ctx, profile, look, nowMs, true);
    return drawMenuScreen(ctx, profile, look, view, { mode: 'title', nowMs, rect: { x: 280, y: 192, width: 400, height: 236 } });
  }
  drawDim(ctx, look, 0.64);
  return drawMenuScreen(ctx, profile, look, view, {
    mode: 'panel',
    nowMs,
    rect: { x: 190, y: 14, width: 580, height: 414 },
    crumb: view.depth > 0 ? 'Settings' : 'Welcome',
    help: helpFor(view),
    shorten: (row) => shortValue(row.value ?? ''),
  });
}

/** The pause menu: the house, dimmed and held, under a framed panel. */
export function drawPauseLayer(ctx: CanvasRenderingContext2D, profile: Profile, view: MenuView, nowMs: number): UiHit[] {
  const look = resolveLook(SEANCE_LOOK, profile);
  drawDim(ctx, look, 0.7);
  return drawMenuScreen(ctx, profile, look, view, {
    mode: 'panel',
    nowMs,
    rect: { x: 190, y: 14, width: 580, height: 414 },
    crumb: view.depth > 0 ? 'Paused' : 'The house is held',
    help: helpFor(view),
    shorten: (row) => shortValue(row.value ?? ''),
  });
}

export const CREDITS: readonly string[] = [
  'Séance Escape',
  'A game of listening in the dark, played by ear or by eye.',
  'Built on Marrow, a kit that makes games playable with one switch.',
  'Every picture and every sound is drawn or made in code.',
  'The narrator is a recorded voice. See public/voice/LICENCE.md.',
  'Thank you for playing.',
];

export { rgba };
