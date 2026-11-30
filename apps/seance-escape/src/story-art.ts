import type { OutputCommand, Profile } from '@marrow/skeleton';

// The storybook panels of "The Inheritance", drawn in code in the house's own style: deep shadow, candlelight, cold
// moonlight through tall windows, layered silhouettes and slow-drifting dust. Each panel moves slowly (a gentle pan and
// zoom over twenty seconds) and is still with reduced motion. Each has a sound bed, so a player who cannot see the
// picture hears the scene: rain on the roof, the door slamming, a candle, a draught, the relics humming, the great bell.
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

export const SEANCE_PANELS = ['door', 'mabel', 'phantom', 'relics', 'halls', 'candle', 'locket', 'planchette', 'bell', 'morning'] as const;
export type SeancePanel = (typeof SEANCE_PANELS)[number];
const isPanel = (p: string): p is SeancePanel => (SEANCE_PANELS as readonly string[]).includes(p);

/** How far through its slow move a panel is: 0 to 1 over 20 s, and always 0 with reduced motion. */
export const panelMove = (profile: Pick<Profile, 'reducedMotion'>, sinceMs: number): number =>
  profile.reducedMotion ? 0 : Math.min(1, Math.max(0, sinceMs / 20_000));

const WARM = '#ffc36b';
const COLD = '#9fb6ff';
const WALL = '#1b1424';
const DEEP = '#0b0810';
const WOOD = '#3a2418';

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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

/** A dark room: wall, floorboards, and a tall window of cold moonlight. */
function room(ctx: Ctx, seed: number, window: { x: number; w: number } | null): void {
  const g = linear(ctx, 0, 0, 0, H);
  g.addColorStop(0, DEEP);
  g.addColorStop(0.7, WALL);
  g.addColorStop(1, DEEP);
  ctx.fillStyle = g;
  ctx.fillRect(-60, -60, W + 120, H + 120);
  // Wallpaper stripes, faint.
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let x = -60; x < W + 60; x += 36) ctx.fillRect(x, -60, 14, 470);
  // Floorboards.
  ctx.fillStyle = '#140d12';
  ctx.fillRect(-60, 410, W + 120, 200);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.moveTo(-60, 420 + k * 22);
    ctx.lineTo(W + 60, 420 + k * 22);
    ctx.stroke();
  }
  if (window) {
    const { x, w } = window;
    ctx.fillStyle = '#26305a';
    ctx.fillRect(x, 70, w, 240);
    glow(ctx, x + w / 2, 180, 260, 'rgba(150,175,255,0.35)', 0.8);
    ctx.fillStyle = DEEP;
    ctx.fillRect(x + w / 2 - 3, 70, 6, 240);
    ctx.fillRect(x, 185, w, 6);
    // The moonbeam on the floor.
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = COLD;
    ctx.beginPath();
    ctx.moveTo(x, 310);
    ctx.lineTo(x + w, 310);
    ctx.lineTo(x + w + 140, 540);
    ctx.lineTo(x + 40, 540);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const r = rng(seed);
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 40; k++) {
    ctx.globalAlpha = 0.08 + r() * 0.15;
    ctx.fillRect(r() * W, r() * H, 2, 2);
  }
  ctx.globalAlpha = 1;
}

/** A candle on a holder, with its flame and its warm light. */
function candle(ctx: Ctx, x: number, y: number, s: number, flicker: number, silver = false): void {
  glow(ctx, x, y - 34 * s, 170 * s * flicker, 'rgba(255,190,100,0.9)', 0.55);
  ctx.fillStyle = silver ? '#c8ccd8' : '#e8dcc0';
  ctx.fillRect(x - 6 * s, y - 30 * s, 12 * s, 30 * s);
  ctx.fillStyle = silver ? '#9aa0b4' : '#6a5030';
  ctx.beginPath();
  ctx.ellipse(x, y, 20 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff2c0';
  ctx.beginPath();
  ctx.ellipse(x, y - 38 * s, 4 * s, 9 * s * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Mabel: a maid in a long dress and cap, faintly see-through, lit from the candle she holds. */
function mabel(ctx: Ctx, x: number, base: number, s: number, flicker: number): void {
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = '#c9d2f0';
  ctx.beginPath();
  ctx.moveTo(x - 50 * s, base);
  ctx.quadraticCurveTo(x - 40 * s, base - 120 * s, x - 22 * s, base - 160 * s);
  ctx.lineTo(x + 22 * s, base - 160 * s);
  ctx.quadraticCurveTo(x + 40 * s, base - 120 * s, x + 50 * s, base);
  ctx.closePath();
  ctx.fill();
  // The apron.
  ctx.fillStyle = '#eef2ff';
  ctx.fillRect(x - 18 * s, base - 140 * s, 36 * s, 110 * s);
  // The head and cap.
  ctx.fillStyle = '#dfe5fa';
  ctx.beginPath();
  ctx.arc(x, base - 182 * s, 22 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(x, base - 202 * s, 26 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2440';
  ctx.beginPath();
  ctx.arc(x - 7 * s, base - 184 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.arc(x + 7 * s, base - 184 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a2440';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.arc(x, base - 176 * s, 6 * s, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.restore();
  candle(ctx, x + 34 * s, base - 96 * s, 0.8 * s, flicker);
}

/** The phantom: a tall drifting shape of smoke with two pale eyes. */
function phantom(ctx: Ctx, x: number, y: number, s: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = linear(ctx, x, y - 200 * s, x, y + 120 * s);
  g.addColorStop(0, 'rgba(180,190,230,0.85)');
  g.addColorStop(1, 'rgba(180,190,230,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 70 * s, y + 120 * s);
  ctx.bezierCurveTo(x - 90 * s, y - 60 * s, x - 50 * s, y - 210 * s, x, y - 210 * s);
  ctx.bezierCurveTo(x + 50 * s, y - 210 * s, x + 90 * s, y - 60 * s, x + 70 * s, y + 120 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#eaf0ff';
  ctx.beginPath();
  ctx.ellipse(x - 18 * s, y - 140 * s, 7 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 18 * s, y - 140 * s, 7 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  glow(ctx, x - 18 * s, y - 140 * s, 30 * s, 'rgba(200,220,255,0.8)', 0.5 * alpha);
  glow(ctx, x + 18 * s, y - 140 * s, 30 * s, 'rgba(200,220,255,0.8)', 0.5 * alpha);
}

function door(ctx: Ctx, x: number, y: number, w: number, h: number, open: number): void {
  ctx.fillStyle = '#05040a';
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 - open * 0.7, 1);
  ctx.fillStyle = WOOD;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#241408';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 14, w - 24, h * 0.42);
  ctx.strokeRect(12, h * 0.52, w - 24, h * 0.42);
  ctx.fillStyle = '#c9a24a';
  ctx.beginPath();
  ctx.arc(w - 22, h * 0.52, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The arch above it.
  ctx.strokeStyle = '#2a2030';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + h);
  ctx.lineTo(x - 10, y);
  ctx.arc(x + w / 2, y, w / 2 + 10, Math.PI, 0);
  ctx.lineTo(x + w + 10, y + h);
  ctx.stroke();
}

function table(ctx: Ctx, x: number, y: number, w: number): void {
  ctx.fillStyle = WOOD;
  ctx.fillRect(x, y, w, 16);
  ctx.fillStyle = '#2a180f';
  ctx.fillRect(x + 20, y + 16, 14, 120);
  ctx.fillRect(x + w - 34, y + 16, 14, 120);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(x, y, w, 3);
}

function locket(ctx: Ctx, x: number, y: number, s: number): void {
  glow(ctx, x, y, 70 * s, 'rgba(255,215,140,0.8)', 0.4);
  ctx.strokeStyle = '#d8b25a';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y - 40 * s);
  ctx.quadraticCurveTo(x, y - 10 * s, x + 30 * s, y - 40 * s);
  ctx.stroke();
  ctx.fillStyle = '#e8c46a';
  ctx.beginPath();
  ctx.moveTo(x, y + 22 * s);
  ctx.bezierCurveTo(x - 30 * s, y, x - 18 * s, y - 24 * s, x, y - 12 * s);
  ctx.bezierCurveTo(x + 18 * s, y - 24 * s, x + 30 * s, y, x, y + 22 * s);
  ctx.fill();
}

function planchette(ctx: Ctx, x: number, y: number, s: number): void {
  glow(ctx, x, y, 80 * s, 'rgba(255,200,140,0.7)', 0.35);
  ctx.fillStyle = '#7a5434';
  ctx.beginPath();
  ctx.moveTo(x, y - 34 * s);
  ctx.bezierCurveTo(x + 46 * s, y - 20 * s, x + 40 * s, y + 26 * s, x, y + 30 * s);
  ctx.bezierCurveTo(x - 40 * s, y + 26 * s, x - 46 * s, y - 20 * s, x, y - 34 * s);
  ctx.fill();
  ctx.fillStyle = '#05040a';
  ctx.beginPath();
  ctx.arc(x, y - 4 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8d0a0';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.arc(x, y - 4 * s, 9 * s, 0, Math.PI * 2);
  ctx.stroke();
}

/** The great bell, in its frame, ringing. */
function bell(ctx: Ctx, x: number, y: number, s: number, swing: number): void {
  glow(ctx, x, y, 240 * s, 'rgba(255,210,140,0.6)', 0.5);
  ctx.fillStyle = WOOD;
  ctx.fillRect(x - 130 * s, y - 150 * s, 260 * s, 18 * s);
  ctx.fillRect(x - 130 * s, y - 150 * s, 18 * s, 300 * s);
  ctx.fillRect(x + 112 * s, y - 150 * s, 18 * s, 300 * s);
  ctx.save();
  ctx.translate(x, y - 132 * s);
  ctx.rotate(swing);
  ctx.fillStyle = '#b8892e';
  ctx.beginPath();
  ctx.moveTo(-26 * s, 10 * s);
  ctx.bezierCurveTo(-34 * s, 60 * s, -50 * s, 110 * s, -80 * s, 140 * s);
  ctx.lineTo(80 * s, 140 * s);
  ctx.bezierCurveTo(50 * s, 110 * s, 34 * s, 60 * s, 26 * s, 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  ctx.fillRect(-60 * s, 120 * s, 30 * s, 10 * s);
  ctx.fillStyle = '#6a4a14';
  ctx.beginPath();
  ctx.arc(0, 150 * s, 12 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Rings of sound.
  ctx.strokeStyle = 'rgba(255,220,160,0.25)';
  ctx.lineWidth = 3;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    ctx.arc(x, y, 150 * s + k * 50 * s, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
  }
}

/** Draw one panel, as it is `sinceMs` after its scene began. Unknown panels draw nothing and return false. */
export function drawSeancePanel(ctx: Ctx, profile: Pick<Profile, 'reducedMotion' | 'theme'>, panel: string, sinceMs: number, nowMs: number, alpha = 1): boolean {
  if (!isPanel(panel)) return false;
  const u = panelMove(profile, sinceMs);
  const live = profile.reducedMotion ? 0 : nowMs / 1000;
  const flicker = profile.reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(live * 5.3) * Math.sin(live * 2.1);
  ctx.save();
  ctx.globalAlpha = alpha;
  const zoom = 1 + 0.07 * u;
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-W / 2 + 20 * u, -H / 2 - 4 * u);
  switch (panel) {
    case 'door': {
      // Rain on a dark manor front, the door shutting.
      const g = linear(ctx, 0, 0, 0, H);
      g.addColorStop(0, '#07070f');
      g.addColorStop(1, '#1b1830');
      ctx.fillStyle = g;
      ctx.fillRect(-60, -60, W + 120, H + 120);
      ctx.fillStyle = '#100c18';
      ctx.fillRect(180, 120, 600, 420);
      ctx.beginPath();
      ctx.moveTo(150, 120);
      ctx.lineTo(480, 20);
      ctx.lineTo(810, 120);
      ctx.fill();
      for (const wx of [230, 330, 630, 730]) {
        ctx.fillStyle = '#1a2040';
        ctx.fillRect(wx, 180, 50, 90);
      }
      const shut = profile.reducedMotion ? 1 : Math.min(1, sinceMs / 6000);
      door(ctx, 420, 240, 120, 220, 1 - shut);
      glow(ctx, 600, 170, 40, 'rgba(255,190,100,0.9)', 0.5 * flicker);
      ctx.strokeStyle = 'rgba(170,190,255,0.25)';
      ctx.lineWidth = 1;
      const r = rng(4);
      for (let k = 0; k < 120; k++) {
        const x = r() * (W + 100) - 50;
        const y = (r() * H + live * 420 * (0.8 + r() * 0.4)) % (H + 40);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + 18);
        ctx.stroke();
      }
      break;
    }
    case 'mabel': {
      room(ctx, 2, { x: 680, w: 140 });
      // The staircase behind her.
      ctx.fillStyle = '#120c16';
      for (let k = 0; k < 8; k++) ctx.fillRect(40 + k * 34, 410 - k * 34, 240, 34);
      mabel(ctx, 470, 470, 1.25, flicker);
      break;
    }
    case 'phantom': {
      room(ctx, 3, { x: 120, w: 120 });
      // A long hall: doorways going back into the dark.
      for (let k = 0; k < 4; k++) {
        const s = 1 - k * 0.2;
        ctx.strokeStyle = `rgba(60,50,80,${0.9 - k * 0.2})`;
        ctx.lineWidth = 8 * s;
        ctx.strokeRect(480 - 120 * s, 400 - 300 * s, 240 * s, 300 * s);
      }
      const drift = profile.reducedMotion ? 0 : Math.sin(live * 0.6) * 20;
      phantom(ctx, 560 + drift, 340, 1.1, 0.75);
      // Cold mist on the floor.
      for (let k = 0; k < 5; k++) glow(ctx, 200 + k * 160 + u * 60, 470, 160, 'rgba(160,180,230,0.35)', 0.35);
      break;
    }
    case 'relics': {
      room(ctx, 5, null);
      glow(ctx, 480, 330, 300, 'rgba(255,190,110,0.5)', 0.6 * flicker);
      table(ctx, 250, 360, 460);
      candle(ctx, 340, 360, 1.1, flicker, true);
      locket(ctx, 480, 330, 1);
      planchette(ctx, 620, 340, 0.9);
      break;
    }
    case 'halls': {
      room(ctx, 6, null);
      // Three ways out, glowing: left, ahead, right.
      for (const [x, w, h] of [[110, 140, 260], [400, 160, 300], [710, 140, 260]] as const) {
        ctx.fillStyle = '#0a0710';
        ctx.fillRect(x, 410 - h, w, h);
        glow(ctx, x + w / 2, 410 - h / 2, h * 0.75, 'rgba(255,200,120,0.7)', 0.4 * flicker);
        ctx.strokeStyle = WARM;
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, 410 - h, w, h);
        ctx.globalAlpha = 1;
      }
      mabel(ctx, 300, 480, 0.6, flicker);
      phantom(ctx, 780, 300, 0.5, 0.35);
      break;
    }
    case 'candle': {
      room(ctx, 7, null);
      table(ctx, 330, 380, 300);
      candle(ctx, 480, 380, 2.4, flicker, true);
      break;
    }
    case 'locket': {
      room(ctx, 8, { x: 720, w: 110 });
      table(ctx, 330, 380, 300);
      locket(ctx, 480, 320, 2.6);
      break;
    }
    case 'planchette': {
      room(ctx, 9, null);
      // A spirit board under it.
      ctx.fillStyle = '#5a3c24';
      ctx.fillRect(250, 300, 460, 140);
      ctx.fillStyle = '#e8d0a0';
      ctx.font = '22px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('A B C D E F G H I J K L M', 480, 340);
      ctx.fillText('N O P Q R S T U V W X Y Z', 480, 372);
      ctx.fillText('YES          GOODBYE          NO', 480, 420);
      planchette(ctx, 480, 360, 2.2);
      break;
    }
    case 'bell': {
      room(ctx, 10, { x: 100, w: 120 });
      const swing = profile.reducedMotion ? 0.12 : Math.sin(live * 2.2) * 0.18;
      bell(ctx, 520, 300, 1, swing);
      phantom(ctx, 830, 330, 0.7, 0.4);
      break;
    }
    case 'morning': {
      // The door open on a pale dawn.
      ctx.fillStyle = WALL;
      ctx.fillRect(-60, -60, W + 120, H + 120);
      const g = linear(ctx, 0, 120, 0, 520);
      g.addColorStop(0, '#ffd9a0');
      g.addColorStop(1, '#ff9f7a');
      ctx.fillStyle = g;
      ctx.fillRect(380, 120, 200, 400);
      glow(ctx, 480, 300, 420, 'rgba(255,220,170,0.9)', 0.55);
      ctx.fillStyle = '#5a8a5a';
      ctx.fillRect(380, 440, 200, 80);
      mabel(ctx, 280, 500, 0.8, 1);
      break;
    }
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha;
  const v = radial(ctx, W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  if (profile.theme === 'high-contrast') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
  }
  ctx.restore();
  return true;
}

// ---- the sound beds -----------------------------------------------------------

interface BedSound {
  firstMs: number;
  everyMs: number;
  sound: Omit<Extract<OutputCommand, { channel: 'sound' }>, 'channel' | 'senses' | 'at'>;
}

const rain = (firstMs: number): BedSound => ({
  firstMs,
  everyMs: 3800,
  sound: { role: 'ambience', hz: 200, wave: 'sine', gain: 0.2, pan: 0, shape: { noise: true, filterHz: 2400, filterTo: 1800, seconds: 4 } },
});
const slam = (firstMs: number): BedSound => ({
  firstMs,
  everyMs: 600_000,
  sound: { role: 'effect', hz: 70, wave: 'triangle', gain: 0.5, pan: 0, shape: { hzTo: 40, seconds: 0.5, echo: 0.6, echoSeconds: 2 } },
});
const draught = (firstMs: number, pan: number): BedSound => ({
  firstMs,
  everyMs: 5200,
  sound: { role: 'ambience', hz: 200, wave: 'sine', gain: 0.16, pan, shape: { noise: true, filterHz: 350, filterTo: 800, panTo: -pan, seconds: 4.4 } },
});
const whisper = (firstMs: number, pan: number): BedSound => ({
  firstMs,
  everyMs: 4600,
  sound: { role: 'ambience', hz: 3000, wave: 'sine', gain: 0.07, pan, shape: { noise: true, filterHz: 2400, filterTo: 3800, panTo: -pan, seconds: 1.3 } },
});
const flame = (firstMs: number): BedSound => ({
  firstMs,
  everyMs: 2100,
  sound: { role: 'ambience', hz: 200, wave: 'sine', gain: 0.06, pan: 0.2, shape: { noise: true, filterHz: 600, filterTo: 300, seconds: 0.5 } },
});
const hum = (firstMs: number, hz: number, pan = 0): BedSound => ({
  firstMs,
  everyMs: 3200,
  sound: { role: 'ambience', hz, wave: 'sine', gain: 0.14, pan, shape: { seconds: 3, wobbleHz: 0.6, wobble: 0.015 } },
});
const toll = (firstMs: number, everyMs = 4000): BedSound => ({
  firstMs,
  everyMs,
  sound: { role: 'ambience', hz: 196, wave: 'sine', gain: 0.3, pan: 0, shape: { seconds: 4, echo: 0.7, echoSeconds: 3 } },
});
const bird = (firstMs: number, pan: number): BedSound => ({
  firstMs,
  everyMs: 2700,
  sound: { role: 'ambience', hz: 2600, wave: 'sine', gain: 0.08, pan, shape: { hzTo: 3400, seconds: 0.15 } },
});
const creak = (firstMs: number, pan: number): BedSound => ({
  firstMs,
  everyMs: 6100,
  sound: { role: 'ambience', hz: 170, wave: 'square', gain: 0.06, pan, shape: { hzTo: 120, filterHz: 700, seconds: 0.9 } },
});

/** What each panel sounds like: what the picture shows, in sound. */
export const SEANCE_BEDS: Record<SeancePanel, readonly BedSound[]> = {
  door: [rain(0), creak(1500, 0), slam(5600)],
  mabel: [flame(0), creak(2500, -0.5), rain(800)],
  phantom: [draught(0, -0.7), whisper(1200, 0.6)],
  relics: [flame(0), hum(300, 330, -0.5), hum(1100, 392), hum(1900, 494, 0.5)],
  halls: [draught(0, -0.3), whisper(2400, 0.8), flame(600)],
  candle: [flame(0), hum(200, 330)],
  locket: [hum(0, 392), flame(500)],
  planchette: [hum(0, 494), whisper(900, -0.4)],
  bell: [toll(0)],
  morning: [bird(300, -0.6), bird(1500, 0.5), bird(2100, 0.1)],
};

/** The sounds of a panel's bed that fall between two moments of its scene (ms since it began). Played at once. */
export function seanceBed(panel: string, fromMs: number, toMs: number, volume: number): OutputCommand[] {
  if (!isPanel(panel) || toMs <= fromMs || volume <= 0) return [];
  const out: OutputCommand[] = [];
  for (const b of SEANCE_BEDS[panel]) {
    const n = Math.floor((toMs - b.firstMs) / b.everyMs);
    if (n < 0) continue;
    const at = b.firstMs + n * b.everyMs;
    if (at > fromMs && at <= toMs) out.push({ channel: 'sound', senses: ['hearing'], at: 0, ...b.sound, gain: b.sound.gain * volume });
  }
  return out;
}
