import type { OutputCommand, Profile } from '@marrow/skeleton';

// The storybook panels of "The Road to the Above", drawn in code in the game's own style: a deep night sky, layered
// silhouettes, drifting fog, a rim of cold moonlight and warm lantern accents. Each panel moves slowly (a gentle pan
// and zoom over twenty seconds) and is simply still with reduced motion. Each has a sound bed too, so a player who
// cannot see the picture hears the scene: wind, a far bell, the hum of the stones, creaking vines.
//
// The panels are full-screen (960 by 540). The words are the caption line drawn over them, and the live text.

type Ctx = CanvasRenderingContext2D;
/** A gradient; a canvas that cannot make one (a test's stand-in) gets one that does nothing. */
const NO_GRADIENT = { addColorStop: () => undefined } as unknown as CanvasGradient;
const linear = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number): CanvasGradient => ctx.createLinearGradient?.(x0, y0, x1, y1) ?? NO_GRADIENT;
const radial = (ctx: Ctx, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradient =>
  ctx.createRadialGradient?.(x0, y0, r0, x1, y1, r1) ?? NO_GRADIENT;
const W = 960;
const H = 540;

export const STORY_PANELS = ['hollow', 'gate', 'keepers', 'stones', 'lantern', 'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5', 'stage-6', 'stage-7', 'light'] as const;
export type StoryPanel = (typeof STORY_PANELS)[number];

/** How far through its slow move a panel is: 0 to 1 over 20 s, and always 0 with reduced motion. */
export const panelMove = (profile: Pick<Profile, 'reducedMotion'>, sinceMs: number): number =>
  profile.reducedMotion ? 0 : Math.min(1, Math.max(0, sinceMs / 20_000));

/** A seeded random, so a panel's stars and fog are the same every frame. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Palette {
  skyTop: string;
  skyLow: string;
  far: string;
  mid: string;
  near: string;
  rim: string;
  warm: string;
}

const NIGHT: Palette = { skyTop: '#07061a', skyLow: '#2b1d4f', far: '#1d1638', mid: '#120e26', near: '#07050f', rim: '#a9b8ff', warm: '#ffb347' };
const PALETTES: Record<StoryPanel, Palette> = {
  hollow: NIGHT,
  gate: { ...NIGHT, skyLow: '#3a2650' },
  keepers: { ...NIGHT, skyLow: '#3d1f3a', rim: '#d0a8ff' },
  stones: { ...NIGHT, skyLow: '#1f2c4f' },
  lantern: { ...NIGHT, skyLow: '#4a2a3a' },
  'stage-1': { ...NIGHT, skyLow: '#4a2618', warm: '#ff8c1a' },
  'stage-2': { ...NIGHT, skyTop: '#05070d', skyLow: '#1c2433', rim: '#9fd0ff' },
  'stage-3': { ...NIGHT, skyLow: '#16301f', rim: '#a8ffcf' },
  'stage-4': { ...NIGHT, skyLow: '#2a2a3d', rim: '#c8d2ff' },
  'stage-5': { ...NIGHT, skyLow: '#2b3550', rim: '#e6ecff' },
  'stage-6': { ...NIGHT, skyLow: '#1d2a2a', rim: '#9effe8' },
  'stage-7': { ...NIGHT, skyLow: '#4a1020', warm: '#ff4a3a', rim: '#ffb0b0' },
  light: { ...NIGHT, skyTop: '#1a1440', skyLow: '#7a4a3a', warm: '#ffd27a' },
};

const isPanel = (p: string): p is StoryPanel => (STORY_PANELS as readonly string[]).includes(p);

function sky(ctx: Ctx, pal: Palette, seed: number, moon: { x: number; y: number; r: number } | null): void {
  const g = linear(ctx, 0, 0, 0, H);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(-60, -60, W + 120, H + 120);
  const r = rng(seed);
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 90; k++) {
    ctx.globalAlpha = 0.25 + r() * 0.6;
    ctx.fillRect(r() * W, r() * H * 0.55, r() < 0.15 ? 2 : 1, r() < 0.15 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
  if (moon) {
    const halo = radial(ctx, moon.x, moon.y, moon.r * 0.5, moon.x, moon.y, moon.r * 4);
    halo.addColorStop(0, 'rgba(220,230,255,0.35)');
    halo.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(moon.x - moon.r * 4, moon.y - moon.r * 4, moon.r * 8, moon.r * 8);
    ctx.fillStyle = '#eef1ff';
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A rolling line of hills, as one silhouette layer. */
function hills(ctx: Ctx, color: string, base: number, amp: number, seed: number, rim?: string): void {
  const r = rng(seed);
  const phases = [r() * 6, r() * 6, r() * 6];
  ctx.beginPath();
  ctx.moveTo(-60, H + 60);
  for (let x = -60; x <= W + 60; x += 12) {
    const y = base - amp * (0.5 * Math.sin(x / 140 + phases[0]!) + 0.3 * Math.sin(x / 61 + phases[1]!) + 0.2 * Math.sin(x / 23 + phases[2]!));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 60, H + 60);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (rim) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

/** Bands of fog that drift slowly to one side. */
function fog(ctx: Ctx, y: number, u: number, alpha = 0.18): void {
  for (let k = 0; k < 4; k++) {
    const x = ((k * 330 + u * 160) % (W + 400)) - 200;
    const g = radial(ctx, x, y + k * 14, 10, x, y + k * 14, 260);
    g.addColorStop(0, `rgba(200,205,235,${alpha})`);
    g.addColorStop(1, 'rgba(200,205,235,0)');
    ctx.fillStyle = g;
    // The whole circle of the gradient, so no edge of the patch shows.
    ctx.fillRect(x - 270, y + k * 14 - 270, 540, 540);
  }
}

/** A warm glow, for lanterns, windows and stolen light. */
function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 0.8): void {
  const g = radial(ctx, x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** Wick: a small ghost with a lantern, facing right. */
function wick(ctx: Ctx, x: number, y: number, s: number, pal: Palette, lantern = 1): void {
  glow(ctx, x + 22 * s, y + 4 * s, 70 * s * (0.8 + lantern * 0.6), pal.warm, 0.55 + lantern * 0.3);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#eef0ff';
  ctx.beginPath();
  ctx.moveTo(-16, 18);
  ctx.bezierCurveTo(-18, -8, -12, -26, 0, -26);
  ctx.bezierCurveTo(12, -26, 18, -8, 16, 18);
  for (let k = 0; k < 4; k++) ctx.quadraticCurveTo(12 - k * 8, 12, 8 - k * 8, 18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.rim;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1a1530';
  ctx.beginPath();
  ctx.ellipse(-5, -10, 2.6, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(6, -10, 2.6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out.
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(22, -2);
  ctx.stroke();
  ctx.fillStyle = pal.warm;
  ctx.fillRect(18, -1, 8, 10);
  ctx.restore();
}

/** A keeper's silhouette: a tall hooded shape holding a stolen spark. */
function keeper(ctx: Ctx, x: number, base: number, h: number, pal: Palette, seed: number): void {
  const r = rng(seed);
  const w = h * (0.32 + r() * 0.12);
  ctx.fillStyle = pal.near;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base);
  ctx.quadraticCurveTo(x - w * 0.6, base - h * 0.6, x - w * 0.18, base - h);
  ctx.quadraticCurveTo(x, base - h * 1.08, x + w * 0.18, base - h);
  ctx.quadraticCurveTo(x + w * 0.6, base - h * 0.6, x + w / 2, base);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = pal.rim;
  ctx.stroke();
  ctx.restore();
  glow(ctx, x + w * 0.35, base - h * 0.55, h * 0.35, pal.warm, 0.7);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(x + w * 0.35, base - h * 0.55, Math.max(1.5, h * 0.03), 0, Math.PI * 2);
  ctx.fill();
}

/** A stepping stone carved with a number, true (it glows) or a lie (it is cracked). */
function stone(ctx: Ctx, x: number, y: number, s: number, n: number, truth: boolean, pal: Palette): void {
  if (truth) glow(ctx, x, y - 10 * s, 60 * s, pal.warm, 0.35);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = truth ? '#4a4566' : '#2c2940';
  ctx.beginPath();
  ctx.moveTo(-34, 10);
  ctx.quadraticCurveTo(-38, -22, 0, -28);
  ctx.quadraticCurveTo(38, -22, 34, 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = truth ? pal.warm : '#6b6788';
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = truth ? '#ffe2a8' : '#8d89a6';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 0, -8);
  if (!truth) {
    ctx.strokeStyle = '#0d0b18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -26);
    ctx.lineTo(2, -12);
    ctx.lineTo(-4, 0);
    ctx.lineTo(4, 10);
    ctx.stroke();
  }
  ctx.restore();
}

/** A bare tree, branching, as a silhouette. */
function tree(ctx: Ctx, x: number, base: number, h: number, color: string, seed: number): void {
  const r = rng(seed);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const branch = (x0: number, y0: number, len: number, angle: number, width: number, depth: number): void => {
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    if (depth <= 0) return;
    branch(x1, y1, len * (0.62 + r() * 0.15), angle - 0.4 - r() * 0.4, width * 0.62, depth - 1);
    branch(x1, y1, len * (0.62 + r() * 0.15), angle + 0.3 + r() * 0.4, width * 0.62, depth - 1);
  };
  branch(x, base, h * 0.38, -Math.PI / 2 + (r() - 0.5) * 0.2, h * 0.06, 5);
}

/** A little house with dark windows (or lit ones). */
function house(ctx: Ctx, x: number, base: number, w: number, h: number, color: string, lit: string | null): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, base - h, w, h);
  ctx.beginPath();
  ctx.moveTo(x - 6, base - h);
  ctx.lineTo(x + w / 2, base - h - w * 0.55);
  ctx.lineTo(x + w + 6, base - h);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x + w * 0.7, base - h - w * 0.5, w * 0.14, w * 0.3);
  ctx.fillStyle = lit ?? '#1a1630';
  ctx.fillRect(x + w * 0.2, base - h * 0.7, w * 0.2, h * 0.25);
  ctx.fillRect(x + w * 0.6, base - h * 0.7, w * 0.2, h * 0.25);
  if (lit) {
    glow(ctx, x + w * 0.3, base - h * 0.58, w * 0.6, lit, 0.4);
    glow(ctx, x + w * 0.7, base - h * 0.58, w * 0.6, lit, 0.4);
  }
}

/** The gate of the Above: two pillars and an arch of light, high on a hill. */
function aboveGate(ctx: Ctx, x: number, y: number, s: number, pal: Palette, open = 0): void {
  glow(ctx, x, y - 40 * s, 220 * s, '#ffe7a3', 0.65 + open * 0.3);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#fff4cf';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.lineTo(-34, -60);
  ctx.arc(0, -60, 34, Math.PI, 0);
  ctx.lineTo(34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.mid;
  ctx.fillRect(-46, -100, 12, 100);
  ctx.fillRect(34, -100, 12, 100);
  ctx.restore();
  // Rays.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,230,160,0.12)';
  ctx.lineWidth = 10 * s;
  for (let k = -3; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(x, y - 60 * s);
    ctx.lineTo(x + k * 120 * s, y - 360 * s);
    ctx.stroke();
  }
  ctx.restore();
}

/** A winding road from the bottom of the picture to a point on the horizon. */
function road(ctx: Ctx, toX: number, toY: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(W * 0.3, H + 20);
  ctx.bezierCurveTo(W * 0.55, H * 0.85, W * 0.25, H * 0.7, toX - 6, toY);
  ctx.lineTo(toX + 6, toY);
  ctx.bezierCurveTo(W * 0.35, H * 0.7, W * 0.75, H * 0.85, W * 0.62, H + 20);
  ctx.closePath();
  ctx.fill();
}

function pumpkin(ctx: Ctx, x: number, y: number, s: number, pal: Palette): void {
  glow(ctx, x, y, 34 * s, pal.warm, 0.5);
  ctx.fillStyle = '#c8581a';
  ctx.beginPath();
  ctx.ellipse(x, y, 20 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y - 3 * s);
  ctx.lineTo(x - 4 * s, y - 8 * s);
  ctx.lineTo(x - 2 * s, y - 2 * s);
  ctx.moveTo(x + 9 * s, y - 3 * s);
  ctx.lineTo(x + 4 * s, y - 8 * s);
  ctx.lineTo(x + 2 * s, y - 2 * s);
  ctx.fill();
  ctx.fillRect(x - 8 * s, y + 4 * s, 16 * s, 3 * s);
  ctx.fillStyle = '#2d4a1a';
  ctx.fillRect(x - 2 * s, y - 19 * s, 4 * s, 6 * s);
}

/** Draw one panel, as it is `sinceMs` after its scene began. Unknown panels draw nothing and return false. */
export function drawStoryPanel(ctx: Ctx, profile: Pick<Profile, 'reducedMotion' | 'theme'>, panel: string, sinceMs: number, nowMs: number): boolean {
  if (!isPanel(panel)) return false;
  const pal = PALETTES[panel];
  const u = panelMove(profile, sinceMs);
  // Gentle life: a flicker of lanterns and a drift of fog, still with reduced motion.
  const live = profile.reducedMotion ? 0 : nowMs / 1000;
  const flicker = profile.reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(live * 3.1) * Math.sin(live * 1.7);
  ctx.save();
  // The slow move: a little closer, a little across.
  const zoom = 1 + 0.07 * u;
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-W / 2 - 24 * u, -H / 2 + 6 * u);
  const fogU = u * 2 + live * 0.02;
  switch (panel) {
    case 'hollow': {
      sky(ctx, pal, 11, { x: 760, y: 110, r: 30 });
      hills(ctx, pal.far, 330, 40, 3, pal.rim);
      for (let k = 0; k < 7; k++) house(ctx, 90 + k * 115, 420 - (k % 2) * 12, 62, 54 + (k % 3) * 10, pal.mid, null);
      hills(ctx, pal.near, 470, 18, 5);
      fog(ctx, 430, fogU, 0.2);
      wick(ctx, 470, 400, 1.3, pal, flicker * 0.6);
      break;
    }
    case 'gate': {
      sky(ctx, pal, 12, null);
      hills(ctx, pal.far, 250, 30, 7);
      aboveGate(ctx, 640, 205, 0.9, pal, flicker);
      hills(ctx, pal.mid, 360, 60, 9, pal.rim);
      road(ctx, 640, 210, '#241c3c');
      hills(ctx, pal.near, 480, 20, 4);
      fog(ctx, 380, fogU);
      wick(ctx, 300, 410, 1.1, pal, flicker * 0.6);
      break;
    }
    case 'keepers': {
      sky(ctx, pal, 13, { x: 180, y: 100, r: 24 });
      hills(ctx, pal.far, 300, 30, 2, pal.rim);
      road(ctx, 700, 300, '#1f1833');
      // Seven keepers along the road, smaller as they go.
      const spots = [
        [370, 520, 150], [520, 470, 120], [400, 420, 96], [560, 390, 76], [470, 360, 60], [620, 340, 48], [690, 318, 38],
      ] as const;
      [...spots].reverse().forEach(([x, y, h], k) => keeper(ctx, x, y, h, pal, 40 + k));
      fog(ctx, 360, fogU, 0.22);
      break;
    }
    case 'stones': {
      sky(ctx, pal, 14, { x: 820, y: 90, r: 22 });
      hills(ctx, pal.far, 300, 26, 6, pal.rim);
      hills(ctx, pal.mid, 360, 30, 8);
      const row = [
        [140, 430, 6, true], [280, 400, 7, false], [420, 430, 8, true], [560, 400, 9, false], [700, 430, 10, true], [840, 400, 11, false],
      ] as const;
      for (const [x, y, n, truth] of row) stone(ctx, x, y, 1, n, truth, pal);
      hills(ctx, pal.near, 500, 10, 2);
      fog(ctx, 450, fogU, 0.16);
      wick(ctx, 140, 360, 1, pal, flicker * 0.7);
      break;
    }
    case 'lantern': {
      sky(ctx, pal, 15, null);
      hills(ctx, pal.far, 320, 30, 1);
      keeper(ctx, 160, 470, 160, pal, 61);
      keeper(ctx, 820, 470, 170, pal, 62);
      hills(ctx, pal.near, 480, 16, 6);
      glow(ctx, 480, 330, 260, pal.warm, 0.35 * flicker);
      wick(ctx, 470, 340, 2, pal, 1.4 * flicker);
      fog(ctx, 460, fogU, 0.14);
      break;
    }
    case 'stage-1': {
      sky(ctx, pal, 21, { x: 760, y: 90, r: 34 });
      hills(ctx, pal.far, 320, 30, 11, pal.rim);
      ctx.strokeStyle = '#1f3315';
      ctx.lineWidth = 3;
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.moveTo(0, 400 + k * 18);
        for (let x = 0; x <= W; x += 30) ctx.quadraticCurveTo(x + 15, 390 + k * 18 + Math.sin(x + k) * 10, x + 30, 400 + k * 18);
        ctx.stroke();
      }
      const r = rng(5);
      for (let k = 0; k < 14; k++) pumpkin(ctx, 40 + r() * 880, 400 + r() * 110, 0.7 + r() * 0.8, { ...pal, warm: flicker > 0.95 ? '#ffa040' : pal.warm });
      hills(ctx, pal.near, 520, 10, 3);
      fog(ctx, 420, fogU, 0.14);
      break;
    }
    case 'stage-2': {
      ctx.fillStyle = '#0a0b12';
      ctx.fillRect(-60, -60, W + 120, H + 120);
      // Spiral steps going down, lit by candles.
      for (let k = 0; k < 9; k++) {
        const y = 120 + k * 44;
        const x = 480 + Math.sin(k * 0.8) * 160;
        ctx.fillStyle = `rgba(${70 - k * 5},${74 - k * 5},${92 - k * 6},1)`;
        ctx.fillRect(x - 120 + k * 6, y, 240 - k * 12, 30);
        ctx.strokeStyle = pal.rim;
        ctx.globalAlpha = 0.25;
        ctx.strokeRect(x - 120 + k * 6, y, 240 - k * 12, 30);
        ctx.globalAlpha = 1;
        if (k % 2 === 0) {
          glow(ctx, x - 110 + k * 6, y - 8, 46, pal.warm, 0.6 * flicker);
          ctx.fillStyle = '#e8dcc0';
          ctx.fillRect(x - 113 + k * 6, y - 14, 6, 14);
        }
      }
      ctx.fillStyle = '#d8d2c0';
      ctx.beginPath();
      ctx.arc(760, 420, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0a0b12';
      ctx.fillRect(752, 414, 5, 6);
      ctx.fillRect(763, 414, 5, 6);
      fog(ctx, 480, fogU, 0.12);
      break;
    }
    case 'stage-3': {
      sky(ctx, pal, 23, { x: 480, y: 80, r: 20 });
      for (let k = 0; k < 7; k++) tree(ctx, 60 + k * 140, 520, 360 - (k % 3) * 40, k % 2 ? pal.far : pal.mid, 70 + k);
      road(ctx, 480, 300, '#10180f');
      for (let k = 0; k < 4; k++) tree(ctx, k < 2 ? 40 + k * 80 : 820 + (k - 2) * 90, 560, 460, pal.near, 90 + k);
      fog(ctx, 400, fogU, 0.22);
      wick(ctx, 470, 470, 0.9, pal, flicker * 0.7);
      break;
    }
    case 'stage-4': {
      sky(ctx, pal, 24, { x: 200, y: 120, r: 28 });
      hills(ctx, pal.far, 360, 26, 13, pal.rim);
      // The Old Gate: iron bars and spikes, chains hanging.
      ctx.fillStyle = pal.near;
      ctx.fillRect(260, 140, 40, 360);
      ctx.fillRect(660, 140, 40, 360);
      for (let k = 0; k < 11; k++) {
        const x = 304 + k * 32;
        ctx.fillRect(x, 170, 6, 330);
        ctx.beginPath();
        ctx.moveTo(x - 4, 172);
        ctx.lineTo(x + 3, 150);
        ctx.lineTo(x + 10, 172);
        ctx.fill();
      }
      ctx.fillRect(300, 230, 360, 8);
      ctx.strokeStyle = '#5a4a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(320, 260);
      ctx.quadraticCurveTo(480, 330, 640, 260);
      ctx.stroke();
      fog(ctx, 460, fogU, 0.2);
      break;
    }
    case 'stage-5': {
      sky(ctx, pal, 25, { x: 780, y: 110, r: 36 });
      hills(ctx, pal.far, 360, 30, 15);
      // The mill, its wheel, and the river.
      ctx.fillStyle = pal.mid;
      ctx.fillRect(320, 220, 200, 200);
      ctx.beginPath();
      ctx.moveTo(300, 220);
      ctx.lineTo(420, 140);
      ctx.lineTo(540, 220);
      ctx.fill();
      glow(ctx, 380, 300, 50, pal.warm, 0.4 * flicker);
      const turn = profile.reducedMotion ? 0 : live * 0.3;
      ctx.save();
      ctx.translate(560, 380);
      ctx.rotate(turn);
      ctx.strokeStyle = pal.near;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, 90, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 8; k++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = pal.near;
        ctx.fillRect(-4, -96, 8, 96);
      }
      ctx.restore();
      ctx.fillStyle = '#152038';
      ctx.fillRect(-60, 450, W + 120, 120);
      const r = rng(9);
      ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 60; k++) {
        ctx.globalAlpha = 0.3 + r() * 0.4;
        ctx.fillRect(r() * W, (r() * H + live * 12 * (0.5 + r())) % H, 2, 2);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'stage-6': {
      sky(ctx, pal, 26, null);
      hills(ctx, pal.far, 340, 40, 17);
      // The split hollow tree, with eyes of light inside.
      ctx.fillStyle = pal.near;
      ctx.beginPath();
      ctx.moveTo(330, 520);
      ctx.bezierCurveTo(360, 300, 300, 160, 420, 90);
      ctx.lineTo(450, 220);
      ctx.lineTo(500, 90);
      ctx.bezierCurveTo(640, 160, 580, 300, 630, 520);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#04060a';
      ctx.beginPath();
      ctx.ellipse(480, 380, 60, 110, 0, 0, Math.PI * 2);
      ctx.fill();
      const blinkSeed = rng(3);
      for (let k = 0; k < 7; k++) {
        const x = 450 + blinkSeed() * 60;
        const y = 300 + blinkSeed() * 160;
        const on = profile.reducedMotion ? 1 : 0.5 + 0.5 * Math.sin(live * (0.7 + k * 0.13) + k);
        glow(ctx, x, y, 14, pal.rim, 0.8 * on);
      }
      fog(ctx, 470, fogU, 0.2);
      break;
    }
    case 'stage-7': {
      sky(ctx, pal, 27, { x: 160, y: 90, r: 26 });
      hills(ctx, pal.far, 400, 60, 19, pal.rim);
      // The manor on its hill, windows burning red, and the tall clock.
      ctx.fillStyle = pal.near;
      ctx.fillRect(360, 200, 260, 200);
      ctx.fillRect(460, 110, 60, 100);
      ctx.beginPath();
      ctx.moveTo(340, 200);
      ctx.lineTo(490, 130);
      ctx.lineTo(640, 200);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(450, 110);
      ctx.lineTo(490, 60);
      ctx.lineTo(530, 110);
      ctx.fill();
      ctx.fillStyle = '#e8e0d0';
      ctx.beginPath();
      ctx.arc(490, 150, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1a1010';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(490, 150);
      ctx.lineTo(490, 136);
      ctx.moveTo(490, 150);
      ctx.lineTo(489, 138);
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = pal.warm;
        ctx.globalAlpha = 0.85 * flicker;
        ctx.fillRect(385 + k * 60, 260, 22, 34);
        ctx.globalAlpha = 1;
        glow(ctx, 396 + k * 60, 277, 40, pal.warm, 0.45 * flicker);
      }
      hills(ctx, pal.near, 500, 20, 8);
      fog(ctx, 440, fogU, 0.18);
      break;
    }
    case 'light': {
      sky(ctx, pal, 31, null);
      hills(ctx, pal.far, 300, 30, 21, pal.rim);
      aboveGate(ctx, 480, 200, 0.6, pal, 0.5);
      hills(ctx, pal.near, 470, 20, 5);
      // A spark flying home to the lantern.
      const k = profile.reducedMotion ? 1 : Math.min(1, sinceMs / 3000);
      const sx = 760 + (500 - 760) * k;
      const sy = 120 + (390 - 120) * k - Math.sin(k * Math.PI) * 80;
      glow(ctx, sx, sy, 40, '#fff1b8', 0.9);
      wick(ctx, 470, 400, 1.6, pal, 0.6 + 0.8 * k);
      fog(ctx, 450, fogU, 0.14);
      break;
    }
  }
  ctx.restore();
  // A soft vignette, so the subtitle line below reads clearly.
  const v = radial(ctx, W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  if (profile.theme === 'high-contrast') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
  }
  return true;
}

// ---- the sound beds -----------------------------------------------------------

/** One sound of a bed: played every `everyMs`, first at `firstMs` after the scene began. */
interface BedSound {
  firstMs: number;
  everyMs: number;
  sound: Omit<Extract<OutputCommand, { channel: 'sound' }>, 'channel' | 'senses' | 'at'>;
}

const wind = (firstMs: number, pan = 0): BedSound => ({
  firstMs,
  everyMs: 5200,
  sound: { role: 'ambience', hz: 200, wave: 'sine', gain: 0.22, pan, shape: { noise: true, filterHz: 300, filterTo: 900, panTo: -pan, seconds: 4.6 } },
});
const bell = (firstMs: number, everyMs = 9000): BedSound => ({
  firstMs,
  everyMs,
  sound: { role: 'ambience', hz: 523, wave: 'sine', gain: 0.25, pan: 0.3, shape: { seconds: 3.5, echo: 0.6, echoSeconds: 3 } },
});
const hum = (firstMs: number, hz = 110): BedSound => ({
  firstMs,
  everyMs: 3000,
  sound: { role: 'ambience', hz, wave: 'triangle', gain: 0.16, pan: 0, shape: { seconds: 2.8, wobbleHz: 0.8, wobble: 0.02 } },
});
const creak = (firstMs: number, everyMs = 6500, pan = -0.4): BedSound => ({
  firstMs,
  everyMs,
  sound: { role: 'ambience', hz: 180, wave: 'square', gain: 0.07, pan, shape: { hzTo: 120, filterHz: 700, seconds: 0.9 } },
});
const drip = (firstMs: number, everyMs = 2300): BedSound => ({
  firstMs,
  everyMs,
  sound: { role: 'ambience', hz: 1400, wave: 'sine', gain: 0.12, pan: 0.5, shape: { hzTo: 700, seconds: 0.18, echo: 0.7, echoSeconds: 2.5 } },
});
const shimmer = (firstMs: number, everyMs = 4000): BedSound => ({
  firstMs,
  everyMs,
  sound: { role: 'ambience', hz: 988, wave: 'sine', gain: 0.12, pan: -0.2, shape: { hzTo: 1480, seconds: 1.6, echo: 0.5 } },
});
const whisper = (firstMs: number, pan: number): BedSound => ({
  firstMs,
  everyMs: 4300,
  sound: { role: 'ambience', hz: 3000, wave: 'sine', gain: 0.08, pan, shape: { noise: true, filterHz: 2200, filterTo: 3800, panTo: -pan, seconds: 1.4 } },
});

/** What each panel sounds like: what the picture shows, in sound. */
export const STORY_BEDS: Record<StoryPanel, readonly BedSound[]> = {
  hollow: [wind(0, -0.6), creak(2600, 7000, 0.5)],
  gate: [wind(0, 0.4), bell(1800, 10_000), shimmer(4200, 6000)],
  keepers: [wind(0, -0.3), hum(600, 73), whisper(2200, 0.7)],
  stones: [wind(0, 0.2), hum(0, 110), hum(1500, 165)],
  lantern: [shimmer(0, 3200), hum(800, 147)],
  'stage-1': [wind(0, -0.5), creak(1200, 4200, 0.6), creak(3300, 5100, -0.6)],
  'stage-2': [drip(300), drip(1500, 3100), hum(0, 65)],
  'stage-3': [whisper(0, -0.8), whisper(2100, 0.8), wind(900, 0.3)],
  'stage-4': [wind(0, 0.6), creak(800, 3600, -0.2)],
  'stage-5': [wind(0, -0.2), creak(0, 2400, 0.3), drip(700, 1800)],
  'stage-6': [hum(0, 82), whisper(1300, -0.5), shimmer(2600, 5200)],
  'stage-7': [wind(0, -0.4), bell(1000, 7000), hum(500, 55)],
  light: [shimmer(0, 2200), bell(1500, 8000)],
};

/**
 * The sounds of a panel's bed that fall between two moments of its scene (ms since it began): call it each frame with
 * the last moment and this one. They are played at once; the cues and the voice stay on top (they are ambience).
 */
export function storyBed(panel: string, fromMs: number, toMs: number, volume: number): OutputCommand[] {
  if (!isPanel(panel) || toMs <= fromMs || volume <= 0) return [];
  const out: OutputCommand[] = [];
  for (const b of STORY_BEDS[panel]) {
    // Did a play time (firstMs + n * everyMs) fall in (fromMs, toMs]?
    const n = Math.floor((toMs - b.firstMs) / b.everyMs);
    if (n < 0) continue;
    const at = b.firstMs + n * b.everyMs;
    if (at > fromMs && at <= toMs) out.push({ channel: 'sound', senses: ['hearing'], at: 0, ...b.sound, gain: b.sound.gain * volume });
  }
  return out;
}
