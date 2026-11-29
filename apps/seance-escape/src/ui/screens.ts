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

function gradient(ctx: CanvasRenderingContext2D, kind: 'linear' | 'radial', args: number[], stops: [number, string][]): CanvasGradient | string {
  const make = kind === 'linear' ? ctx.createLinearGradient : ctx.createRadialGradient;
  const g = (make as ((...a: number[]) => CanvasGradient) | undefined)?.apply(ctx, args);
  if (!g || typeof g.addColorStop !== 'function') return stops[0]![1];
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  return g;
}

// ---- the title backdrop: a haunted manor at night ------------------------------------------------

type Ctx = CanvasRenderingContext2D;

/** Where the moon sits: low on the right, clear of the lettering, the menu and the prompt. */
const MOON = { x: 806, y: 250, r: 50 };
/** The foot of the house. */
const BASE = 402;
/** The fence along the front. */
const FENCE = { top: 428, bottom: 482 };

const NIGHT = {
  skyTop: '#02040a',
  skyMid: '#0a1222',
  skyLow: '#1a2840',
  far: '#0f1a2b',
  farLow: '#0b1422',
  house: '#03050a',
  houseLit: '#070b14',
  front: '#020308',
  rim: 'rgba(178,202,240,0.55)',
  mist: '170,192,222',
  candle: '#ffd27a',
  candleDeep: '#c27a2a',
};

/** A seeded random stream, so the trees and stars are the same every visit. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A canvas to paint a still layer into once, or null where there is no document (tests). */
function offscreen(): { el: HTMLCanvasElement; c: Ctx } | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const el = document.createElement('canvas');
  el.width = WIDTH;
  el.height = HEIGHT;
  const c = el.getContext('2d');
  return c ? { el, c } : null;
}

const layers = new Map<string, HTMLCanvasElement | null>();

/** Paint a still layer once and reuse it; with no offscreen canvas, paint it straight onto the screen. */
function cached(ctx: Ctx, key: string, paint: (c: Ctx) => void): void {
  if (!layers.has(key)) {
    const o = offscreen();
    if (o) paint(o.c);
    layers.set(key, o?.el ?? null);
  }
  const el = layers.get(key);
  if (el) ctx.drawImage(el, 0, 0);
  else paint(ctx);
}

// The sky: stars, the moon with its halo, a bank of cloud across it, and the far hills.
function paintSky(c: Ctx): void {
  c.fillStyle = gradient(c, 'linear', [0, 0, 0, BASE], [[0, NIGHT.skyTop], [0.55, NIGHT.skyMid], [1, NIGHT.skyLow]]);
  c.fillRect(0, 0, WIDTH, HEIGHT);
  const rnd = seeded(7);
  c.fillStyle = '#dfe6f2';
  for (let i = 0; i < 90; i++) {
    const x = rnd() * WIDTH;
    const y = rnd() * 330;
    const big = rnd() > 0.9;
    const a = 0.15 + rnd() * 0.45;
    if (Math.hypot(x - MOON.x, y - MOON.y) < 150) continue; // the moon's glare hides the faint ones
    c.globalAlpha = a * (1 - y / 420);
    c.fillRect(x, y, big ? 2 : 1, big ? 2 : 1);
  }
  c.globalAlpha = 1;
  // The halo, then the moon.
  c.fillStyle = gradient(c, 'radial', [MOON.x, MOON.y, MOON.r * 0.8, MOON.x, MOON.y, MOON.r * 5.5], [[0, 'rgba(190,210,245,0.34)'], [0.35, 'rgba(150,175,225,0.12)'], [1, 'rgba(150,175,225,0)']]);
  c.fillRect(0, 0, WIDTH, BASE + 40);
  c.fillStyle = gradient(c, 'radial', [MOON.x - 16, MOON.y - 18, 4, MOON.x, MOON.y, MOON.r], [[0, '#f6f4ea'], [0.7, '#dde3ee'], [1, '#bcc7da']]);
  c.beginPath();
  c.arc(MOON.x, MOON.y, MOON.r, 0, Math.PI * 2);
  c.fill();
  for (const [dx, dy, r] of [[-0.32, -0.22, 0.18], [0.25, 0.18, 0.13], [0.05, -0.5, 0.08], [-0.12, 0.4, 0.1], [0.45, -0.15, 0.07]] as const) {
    c.fillStyle = 'rgba(130,145,180,0.22)';
    c.beginPath();
    c.arc(MOON.x + MOON.r * dx, MOON.y + MOON.r * dy, MOON.r * r, 0, Math.PI * 2);
    c.fill();
  }
  // Cloud across the lower half of the moon: dark bodies with a cold lit upper edge.
  const cloud = (cx: number, cy: number, w: number, h: number, seed: number, body: string, alpha: number): void => {
    const r = seeded(seed);
    const blobs: [number, number, number, number][] = [];
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      blobs.push([cx - w / 2 + u * w, cy - Math.sin(u * Math.PI) * h * (0.4 + r() * 0.5), (w / 9) * (0.9 + r() * 0.8), h * (0.45 + r() * 0.35)]);
    }
    const shape = (g: Ctx, oy: number): void => {
      g.beginPath();
      for (const [x, y, rx, ry] of blobs) {
        g.moveTo(x + rx, y + oy);
        g.ellipse(x, y + oy, rx, ry, 0, 0, Math.PI * 2);
      }
      g.fill();
    };
    c.globalAlpha = alpha;
    c.fillStyle = 'rgba(160,185,225,0.55)';
    shape(c, -2);
    c.fillStyle = body;
    shape(c, 0);
    c.globalAlpha = 1;
  };
  cloud(MOON.x - 40, MOON.y + 42, 230, 20, 11, '#131d30', 0.92);
  cloud(MOON.x + 100, MOON.y + 64, 200, 16, 12, '#101a2b', 0.85);
  // Far hills with a fringe of bare trees, pale with distance.
  c.fillStyle = NIGHT.far;
  c.beginPath();
  c.moveTo(0, BASE);
  for (let x = 0; x <= WIDTH; x += 10) c.lineTo(x, 356 - Math.sin(x / 140 + 1) * 14 - Math.sin(x / 61) * 5);
  c.lineTo(WIDTH, BASE);
  c.closePath();
  c.fill();
  c.strokeStyle = NIGHT.far;
  c.lineCap = 'round';
  const fr = seeded(21);
  for (let i = 0; i < 26; i++) {
    const x = fr() * WIDTH;
    const ground = 356 - Math.sin(x / 140 + 1) * 14 - Math.sin(x / 61) * 5;
    tree(c, x, ground + 2, -Math.PI / 2 + (fr() - 0.5) * 0.3, 14 + fr() * 12, 2.2, 4, Math.floor(fr() * 1000), NIGHT.far);
  }
  c.fillStyle = NIGHT.farLow;
  c.beginPath();
  c.moveTo(0, BASE);
  for (let x = 0; x <= WIDTH; x += 10) c.lineTo(x, 384 - Math.sin(x / 90 + 2) * 7);
  c.lineTo(WIDTH, BASE);
  c.closePath();
  c.fill();
}

/** A gnarled bare tree: tapered limbs that bend, split and thin out, drawn as round-capped strokes. */
function tree(c: Ctx, x: number, y: number, angle: number, len: number, width: number, depth: number, seed: number, colour: string): void {
  const rnd = seeded(seed);
  c.strokeStyle = colour;
  c.lineCap = 'round';
  const limb = (x0: number, y0: number, a: number, l: number, w: number, d: number): void => {
    const bend = (rnd() - 0.5) * 0.7;
    const x1 = x0 + Math.cos(a) * l;
    const y1 = y0 + Math.sin(a) * l;
    const mx = (x0 + x1) / 2 + Math.cos(a + Math.PI / 2) * l * bend * 0.3;
    const my = (y0 + y1) / 2 + Math.sin(a + Math.PI / 2) * l * bend * 0.3;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(mx, my, x1, y1);
    c.stroke();
    if (d <= 0 || w < 0.7) return;
    const kids = d > depth - 2 ? 2 : 2 + (rnd() > 0.55 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const spread = (k - (kids - 1) / 2) * (0.5 + rnd() * 0.35) + (rnd() - 0.5) * 0.35;
      limb(x1, y1, a + spread + bend * 0.4, l * (0.62 + rnd() * 0.2), w * 0.66, d - 1);
    }
  };
  limb(x, y, angle, len, width, depth);
}

/** A pointed (gothic) window: lit with a candle, with a figure against the light, or dark. */
function gothicWindow(c: Ctx, x: number, y: number, w: number, h: number, kind: 'dark' | 'lit' | 'figure'): void {
  const path = (): void => {
    c.beginPath();
    c.moveTo(x - w / 2, y + h);
    c.lineTo(x - w / 2, y + w * 0.55);
    c.quadraticCurveTo(x - w / 2, y, x, y - w * 0.15);
    c.quadraticCurveTo(x + w / 2, y, x + w / 2, y + w * 0.55);
    c.lineTo(x + w / 2, y + h);
    c.closePath();
  };
  if (kind !== 'dark') {
    // The glow on the wall around it, soft and still: a candle never flickers here.
    c.fillStyle = gradient(c, 'radial', [x, y + h / 2, 2, x, y + h / 2, h * 1.7], [[0, 'rgba(255,196,110,0.26)'], [1, 'rgba(255,196,110,0)']]);
    c.fillRect(x - h * 1.7, y + h / 2 - h * 1.7, h * 3.4, h * 3.4);
  }
  c.fillStyle = kind === 'dark' ? '#0c1524' : gradient(c, 'radial', [x, y + h * 0.65, 1, x, y + h * 0.6, h * 0.9], [[0, NIGHT.candle], [1, NIGHT.candleDeep]]);
  path();
  c.fill();
  if (kind === 'figure') {
    // A still shape against the light: head, shoulders, nothing more.
    c.fillStyle = 'rgba(20,14,22,0.82)';
    c.beginPath();
    c.ellipse(x + 1, y + h * 0.36, w * 0.17, w * 0.21, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(x - w * 0.36, y + h);
    c.quadraticCurveTo(x - w * 0.34, y + h * 0.56, x + 1, y + h * 0.54);
    c.quadraticCurveTo(x + w * 0.36, y + h * 0.56, x + w * 0.38, y + h);
    c.closePath();
    c.fill();
  }
  c.strokeStyle = '#03050a';
  c.lineWidth = 1.6;
  path();
  c.stroke();
  c.beginPath();
  c.moveTo(x, y - w * 0.1);
  c.lineTo(x, y + h);
  c.moveTo(x - w / 2, y + h * 0.52);
  c.lineTo(x + w / 2, y + h * 0.52);
  c.stroke();
}

/** Lines along the edges the moon lights (it is up and to the right). */
function rim(c: Ctx, segs: [number, number, number, number][], alpha = 1): void {
  c.strokeStyle = NIGHT.rim;
  c.globalAlpha = alpha;
  c.lineWidth = 1.4;
  c.lineCap = 'round';
  c.beginPath();
  for (const [x0, y0, x1, y1] of segs) {
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
  }
  c.stroke();
  c.globalAlpha = 1;
}

/** The path from the gate up to the door: its middle at height y, winding a little. */
const pathX = (y: number): number => 334 + Math.sin((y - BASE) / 34) * 22 * ((y - BASE) / 138);
const pathHalf = (y: number): number => 9 + ((y - BASE) / (HEIGHT - BASE)) ** 1.25 * 95;

// The ground, the path, and the manor: a tower with a spire, two steep gables, a lower wing and chimneys.
function paintHouse(c: Ctx): void {
  c.fillStyle = gradient(c, 'linear', [0, BASE - 6, 0, HEIGHT], [[0, '#0b1320'], [0.4, '#070c15'], [1, '#020308']]);
  c.fillRect(0, BASE - 6, WIDTH, HEIGHT - BASE + 6);
  // The path, pale with moonlight at the far end.
  c.fillStyle = gradient(c, 'linear', [0, BASE, 0, HEIGHT], [[0, '#2a3448'], [0.5, '#161d2b'], [1, '#0a0e16']]);
  c.beginPath();
  for (let y = BASE; y <= HEIGHT; y += 6) c.lineTo(pathX(y) - pathHalf(y), y);
  for (let y = HEIGHT; y >= BASE; y -= 6) c.lineTo(pathX(y) + pathHalf(y), y);
  c.closePath();
  c.fill();
  // The house body.
  const wall = gradient(c, 'linear', [0, 220, 0, BASE], [[0, NIGHT.houseLit], [1, NIGHT.house]]);
  c.fillStyle = wall;
  c.beginPath();
  // tower
  c.moveTo(138, BASE);
  c.lineTo(138, 262);
  c.lineTo(132, 262);
  c.lineTo(169, 192);
  c.lineTo(206, 262);
  c.lineTo(200, 262);
  // main block with two gables and a ridge between them
  c.lineTo(200, 300);
  c.lineTo(184, 304);
  c.lineTo(246, 222);
  c.lineTo(292, 270);
  c.lineTo(368, 270);
  c.lineTo(416, 224);
  c.lineTo(480, 304);
  c.lineTo(468, 304);
  // the lower wing
  c.lineTo(468, 330);
  c.lineTo(462, 332);
  c.lineTo(524, 290);
  c.lineTo(588, 332);
  c.lineTo(580, 332);
  c.lineTo(580, BASE);
  c.closePath();
  c.fill();
  // The spire's finial, and the chimneys with their caps.
  c.strokeStyle = NIGHT.house;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(169, 194);
  c.lineTo(169, 178);
  c.stroke();
  c.fillStyle = NIGHT.house;
  c.beginPath();
  c.arc(169, 180, 3, 0, Math.PI * 2);
  c.fill();
  for (const [x, top, bottom, w] of [[318, 236, 272, 14], [446, 240, 266, 12], [548, 276, 312, 11]] as const) {
    c.fillRect(x, top, w, bottom - top);
    c.fillRect(x - 3, top - 4, w + 6, 5);
  }
  // A porch over the door, and the door with a thin line of light under it.
  c.beginPath();
  c.moveTo(304, 368);
  c.lineTo(334, 344);
  c.lineTo(364, 368);
  c.closePath();
  c.fill();
  c.fillRect(310, 368, 4, BASE - 368);
  c.fillRect(354, 368, 4, BASE - 368);
  c.fillStyle = '#03050a';
  c.fillRect(324, 372, 20, BASE - 372);
  c.fillStyle = 'rgba(255,200,120,0.55)';
  c.fillRect(324, BASE - 2, 20, 2);
  // String courses: faint lines across the front where the floors meet.
  c.strokeStyle = 'rgba(120,145,190,0.12)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(200, 342);
  c.lineTo(468, 342);
  c.moveTo(138, 312);
  c.lineTo(200, 312);
  c.stroke();
  // Windows: a few lit by candles, one with a figure; the rest dark. None sits behind the prompt.
  gothicWindow(c, 246, 246, 18, 32, 'figure');
  gothicWindow(c, 416, 250, 16, 28, 'dark');
  gothicWindow(c, 169, 276, 10, 22, 'lit');
  gothicWindow(c, 169, 330, 10, 22, 'dark');
  gothicWindow(c, 220, 306, 15, 26, 'dark');
  gothicWindow(c, 270, 306, 15, 26, 'lit');
  gothicWindow(c, 392, 306, 15, 26, 'dark');
  gothicWindow(c, 442, 306, 15, 26, 'dark');
  gothicWindow(c, 220, 352, 15, 30, 'lit');
  gothicWindow(c, 270, 352, 15, 30, 'dark');
  gothicWindow(c, 392, 352, 15, 30, 'dark');
  gothicWindow(c, 442, 352, 15, 30, 'lit');
  gothicWindow(c, 508, 348, 13, 26, 'dark');
  gothicWindow(c, 552, 348, 13, 26, 'lit');
  // Moonlight on the roof edges that face it.
  rim(c, [
    [169, 192, 206, 262],
    [246, 222, 292, 270],
    [292, 270, 368, 270],
    [416, 224, 480, 304],
    [524, 290, 588, 332],
    [332, 236, 332, 270],
    [458, 240, 458, 262],
    [559, 276, 559, 300],
    [334, 344, 364, 368],
  ]);
  rim(c, [[132, 262, 169, 192], [184, 304, 246, 222], [368, 270, 416, 224]], 0.25);
  // Warm light spilt on the ground under the lit ground-floor windows.
  for (const x of [220, 442]) {
    c.fillStyle = gradient(c, 'radial', [x, BASE + 6, 1, x, BASE + 6, 46], [[0, 'rgba(255,190,110,0.14)'], [1, 'rgba(255,190,110,0)']]);
    c.fillRect(x - 46, BASE - 40, 92, 60);
  }
}

// The fence with spear finials, two stone gate pillars with the gates ajar, and the trees at both sides.
function paintFront(c: Ctx): void {
  const gateL = pathX(FENCE.bottom) - 62;
  const gateR = pathX(FENCE.bottom) + 62;
  const iron = '#04060c';
  c.strokeStyle = iron;
  c.fillStyle = iron;
  c.lineCap = 'butt';
  const finial = (x: number, y: number, s: number): void => {
    c.beginPath();
    c.moveTo(x, y - s * 2.2);
    c.lineTo(x + s, y - s * 0.3);
    c.lineTo(x + s * 0.35, y);
    c.lineTo(x - s * 0.35, y);
    c.lineTo(x - s, y - s * 0.3);
    c.closePath();
    c.fill();
  };
  const bars = (x0: number, x1: number, top: (x: number) => number, step: number): void => {
    for (let x = x0; x <= x1; x += step) {
      const t = top(x);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(x, FENCE.bottom + 4);
      c.lineTo(x, t);
      c.stroke();
      finial(x, t, 3.4);
    }
  };
  // The runs of fence either side of the gate.
  bars(6, gateL - 26, () => FENCE.top, 17);
  bars(gateR + 26, WIDTH - 4, () => FENCE.top, 17);
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, FENCE.top + 10);
  c.lineTo(gateL - 18, FENCE.top + 10);
  c.moveTo(gateR + 18, FENCE.top + 10);
  c.lineTo(WIDTH, FENCE.top + 10);
  c.moveTo(0, FENCE.bottom - 10);
  c.lineTo(gateL - 18, FENCE.bottom - 10);
  c.moveTo(gateR + 18, FENCE.bottom - 10);
  c.lineTo(WIDTH, FENCE.bottom - 10);
  c.stroke();
  // Little scrolls between the finials along the top rail.
  c.lineWidth = 1.4;
  for (const [x0, x1] of [[6, gateL - 26], [gateR + 26, WIDTH - 4]] as const) {
    for (let x = x0 + 8.5; x < x1; x += 17) {
      c.beginPath();
      c.arc(x, FENCE.top + 16, 4, 0, Math.PI * 2);
      c.stroke();
    }
  }
  rim(c, [[0, FENCE.top + 9, gateL - 18, FENCE.top + 9], [gateR + 18, FENCE.top + 9, WIDTH, FENCE.top + 9]], 0.35);
  c.strokeStyle = iron;
  c.fillStyle = iron;
  // The gate leaves, swung inward and so drawn narrow, with an arched top and a scroll in each.
  for (const [hinge, dir] of [[gateL - 14, 1], [gateR + 14, -1]] as const) {
    const w = 34;
    const arch = (x: number): number => FENCE.top - 14 + Math.abs((x - hinge) / w) * 10;
    for (let i = 0; i <= 5; i++) {
      const x = hinge + dir * (i * w) / 5;
      const t = arch(x) - 4;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x, FENCE.bottom + 2);
      c.lineTo(x, t);
      c.stroke();
      finial(x, t, 3);
    }
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(hinge, FENCE.top - 14);
    c.lineTo(hinge + dir * w, FENCE.top - 4);
    c.moveTo(hinge, FENCE.bottom - 8);
    c.lineTo(hinge + dir * w, FENCE.bottom - 8);
    c.stroke();
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(hinge + dir * w * 0.5, FENCE.top + 8, 7, 0, Math.PI * 2);
    c.stroke();
  }
  // The stone pillars, with ball caps lit on the moon side.
  for (const x of [gateL - 24, gateR + 24]) {
    c.fillStyle = '#070b13';
    c.fillRect(x - 10, FENCE.top - 30, 20, FENCE.bottom - FENCE.top + 36);
    c.fillRect(x - 13, FENCE.top - 34, 26, 6);
    c.beginPath();
    c.arc(x, FENCE.top - 44, 9, 0, Math.PI * 2);
    c.fill();
    rim(c, [[x + 10, FENCE.top - 28, x + 10, FENCE.top + 4], [x - 13, FENCE.top - 34, x + 13, FENCE.top - 34]], 0.5);
    c.strokeStyle = NIGHT.rim;
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(x, FENCE.top - 44, 9, -1.4, 0.2);
    c.stroke();
  }
  // Grass in front of the fence.
  const g = seeded(31);
  c.strokeStyle = NIGHT.front;
  c.lineCap = 'round';
  for (let i = 0; i < 140; i++) {
    const x = g() * WIDTH;
    if (Math.abs(x - pathX(HEIGHT - 30)) < pathHalf(HEIGHT - 30) * 0.8) continue;
    const h = 6 + g() * 14;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x, FENCE.bottom + 8);
    c.quadraticCurveTo(x + (g() - 0.5) * 6, FENCE.bottom + 8 - h * 0.6, x + (g() - 0.5) * 10, FENCE.bottom + 8 - h);
    c.stroke();
  }
  // The trees framing the scene, the right one reaching across the moon.
  tree(c, 40, HEIGHT - 20, -Math.PI / 2 + 0.22, 100, 16, 7, 5, NIGHT.front);
  tree(c, -10, HEIGHT - 60, -Math.PI / 2 + 0.55, 90, 12, 6, 9, NIGHT.front);
  tree(c, 935, HEIGHT - 20, -Math.PI / 2 - 0.12, 96, 16, 7, 3, NIGHT.front);
  tree(c, 975, HEIGHT - 70, -Math.PI / 2 - 0.6, 80, 11, 6, 17, NIGHT.front);
}

// A band of mist that tiles across the screen: soft blobs, wrapped at the edges so it scrolls with no seam.
function paintMist(c: Ctx): void {
  c.clearRect(0, 0, WIDTH, HEIGHT);
  const r = seeded(41);
  for (let i = 0; i < 46; i++) {
    const x = r() * WIDTH;
    const y = 60 + (r() - 0.5) * 40;
    const rx = 60 + r() * 110;
    const ry = 12 + r() * 18;
    const a = 0.1 + r() * 0.16;
    for (const ox of [-WIDTH, 0, WIDTH]) {
      c.save();
      c.translate(x + ox, y);
      c.scale(rx / ry, 1);
      c.fillStyle = gradient(c, 'radial', [0, 0, 0, 0, 0, ry], [[0, `rgba(${NIGHT.mist},${a})`], [1, `rgba(${NIGHT.mist},0)`]]);
      c.fillRect(-ry, -ry, ry * 2, ry * 2);
      c.restore();
    }
  }
}

/** One mist band at height y, drifted by `shift` px, with the given opacity. */
function mist(ctx: Ctx, y: number, shift: number, alpha: number): void {
  if (!layers.has('mist')) {
    const o = offscreen();
    if (o) paintMist(o.c);
    layers.set('mist', o?.el ?? null);
  }
  const el = layers.get('mist');
  ctx.save();
  ctx.globalAlpha = alpha;
  if (el) {
    const s = ((shift % WIDTH) + WIDTH) % WIDTH;
    ctx.drawImage(el, -s, y - 60);
    ctx.drawImage(el, WIDTH - s, y - 60);
  } else {
    ctx.fillStyle = gradient(ctx, 'linear', [0, y - 30, 0, y + 30], [[0, `rgba(${NIGHT.mist},0)`], [0.5, `rgba(${NIGHT.mist},0.12)`], [1, `rgba(${NIGHT.mist},0)`]]);
    ctx.fillRect(0, y - 30, WIDTH, 60);
  }
  ctx.restore();
}

// High contrast: black, with the house, the fence and the moon in clear white outline.
function paintFlat(c: Ctx): void {
  c.fillStyle = '#000000';
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.strokeStyle = '#ffffff';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(MOON.x, MOON.y, MOON.r, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  for (const [x, y] of [[138, BASE], [138, 262], [169, 192], [200, 262], [200, 300], [184, 304], [246, 222], [292, 270], [368, 270], [416, 224], [480, 304], [468, 304], [468, 330], [524, 290], [588, 332], [580, 332], [580, BASE]] as const) c.lineTo(x, y);
  c.closePath();
  c.stroke();
  c.fillStyle = '#ffd000';
  for (const [x, y] of [[246, 246], [169, 276], [270, 306], [220, 352], [442, 352], [552, 348]] as const) c.fillRect(x - 6, y, 12, 22);
  c.beginPath();
  c.moveTo(0, BASE);
  c.lineTo(WIDTH, BASE);
  for (let x = 6; x < WIDTH; x += 17) {
    c.moveTo(x, FENCE.bottom);
    c.lineTo(x, FENCE.top);
  }
  c.moveTo(0, FENCE.top + 10);
  c.lineTo(WIDTH, FENCE.top + 10);
  c.stroke();
}

/**
 * The manor at night: a large moon low on the right half behind cloud, faint stars, far hills, a gothic house
 * with a tower, gables and chimneys, a few candle-lit windows (one with a figure in it), moonlight along the
 * roof edges, an iron fence and gate, bare trees framing both sides and banks of mist. The still layers are
 * painted once and reused; only the mist drifts, slowly, and it stands still when motion is reduced.
 */
export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, profile: Profile, nowMs: number): void {
  ctx.save();
  if (profile.theme === 'high-contrast') {
    cached(ctx, 'flat', paintFlat);
    ctx.restore();
    return;
  }
  const t = profile.reducedMotion ? 0 : nowMs / 1000;
  cached(ctx, 'sky', paintSky);
  mist(ctx, 372, t * 5, 0.8);
  cached(ctx, 'house', paintHouse);
  mist(ctx, 404, -t * 7 + 300, 0.75);
  cached(ctx, 'front', paintFront);
  mist(ctx, 474, t * 10 + 600, 0.42);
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
