import type { ScanOption } from '@marrow/skeleton';
import { BLIP_MS, type Blip, type BlipKind } from './direct';

// The picture of direct controls in Séance Escape: a doorway that glows where you can go, a radar of the house's sounds
// at the edge of the screen (an icon for each), a heart that beats, and the keys, shown the way games show them. No
// sentence describes an action here. All of it is still, or a slow fade, when motion is reduced.

const WIDTH = 960;
const HEIGHT = 540;
const FONT = '"Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif';

export interface DirectColours {
  panel: string;
  line: string;
  text: string;
  amber: string;
}

const ICON_COLOUR: Record<BlipKind, string> = { phantom: '#d9c9ff', bell: '#ffd27a', relic: '#7fe3c4', event: '#ff9d7a' };

/** The glow of a way out, 0 to 1: a slow breath, or steady when motion is reduced. */
const glow = (nowMs: number, reduced: boolean): number => (reduced ? 0.8 : 0.65 + 0.2 * Math.sin(nowMs / 520));

function chevron(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 'up' | 'down' | 'left' | 'right', size: number): void {
  const a = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[dir];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(size * 0.55, 0);
  ctx.lineTo(-size * 0.35, -size * 0.6);
  ctx.lineTo(-size * 0.1, 0);
  ctx.lineTo(-size * 0.35, size * 0.6);
  ctx.closePath();
  ctx.restore();
}

/**
 * The ways out, as light in the world: a lit doorway ahead, an arrow at the edge for left and right, and a small one
 * below for turning back. A way Mabel or a note pointed to glows gold, with a star, so it is not colour alone.
 */
export function drawDoorways(ctx: CanvasRenderingContext2D, options: readonly ScanOption[], marked: number | null, nowMs: number, reduced: boolean, c: DirectColours): void {
  const g = glow(nowMs, reduced);
  ctx.save();
  for (const o of options) {
    if (!o.id.startsWith('dir:') || o.angle === undefined) continue;
    const gold = marked !== null && o.angle === marked;
    const colour = gold ? c.amber : '#f4e6c4';
    ctx.shadowColor = colour;
    ctx.shadowBlur = 26 * g;
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = 4;
    if (o.angle === 0) {
      // A lit doorway: an arch of light, soft inside.
      const w = 128;
      const h = 210;
      const x = WIDTH / 2 - w / 2;
      const y = HEIGHT / 2 - h / 2 - 10;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + w / 2);
      ctx.arc(WIDTH / 2, y + w / 2, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.globalAlpha = 0.9 * g;
      ctx.stroke();
      ctx.globalAlpha = 0.04 + 0.05 * g;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      chevron(ctx, WIDTH / 2, y - 16, 'up', 22);
      ctx.fill();
    } else {
      const dir = o.angle === -90 ? 'left' : o.angle === 90 ? 'right' : o.angle === 180 ? 'down' : null;
      if (!dir) continue;
      const x = dir === 'left' ? 64 : dir === 'right' ? WIDTH - 64 : WIDTH / 2;
      const y = dir === 'down' ? HEIGHT - 140 : HEIGHT / 2 - 10;
      ctx.globalAlpha = 0.45 + 0.4 * g;
      chevron(ctx, x, y, dir, dir === 'down' ? 24 : 40);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (gold) {
      // A star over the way she pointed to, so gold is never the only sign.
      const sx = o.angle === 0 ? WIDTH / 2 : o.angle === -90 ? 64 : o.angle === 90 ? WIDTH - 64 : WIDTH / 2;
      const sy = o.angle === 0 ? HEIGHT / 2 - 150 : o.angle === 180 ? HEIGHT - 176 : HEIGHT / 2 - 62;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 11 : 4.5;
        const t = (Math.PI / 5) * i - Math.PI / 2;
        ctx.lineTo(sx + Math.cos(t) * r, sy + Math.sin(t) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function icon(ctx: CanvasRenderingContext2D, kind: BlipKind, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (kind === 'phantom') {
    ctx.moveTo(x - r * 0.7, y + r * 0.8);
    ctx.lineTo(x - r * 0.7, y - r * 0.1);
    ctx.arc(x, y - r * 0.1, r * 0.7, Math.PI, 0);
    ctx.lineTo(x + r * 0.7, y + r * 0.8);
    ctx.lineTo(x + r * 0.3, y + r * 0.45);
    ctx.lineTo(x, y + r * 0.8);
    ctx.lineTo(x - r * 0.3, y + r * 0.45);
  } else if (kind === 'bell') {
    ctx.arc(x, y - r * 0.1, r * 0.7, Math.PI, 0);
    ctx.lineTo(x + r * 0.85, y + r * 0.6);
    ctx.lineTo(x - r * 0.85, y + r * 0.6);
  } else if (kind === 'relic') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.8, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.8, y);
  } else {
    for (let i = 0; i < 12; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const t = (Math.PI / 6) * i;
      ctx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr);
    }
  }
  ctx.closePath();
}

/**
 * The sound radar: a ring at the screen's edge, ahead at the top. Each sound with a place pulses an icon there, nearer the
 * middle the closer it is: a ghost for the phantom, a bell, a gem for a relic, a burst for something in the house.
 */
export function drawRadar(ctx: CanvasRenderingContext2D, blips: readonly Blip[], cx: number, cy: number, nowMs: number, reduced: boolean, c: DirectColours): void {
  const R = 58;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 5, 14, 0.62)';
  ctx.beginPath();
  ctx.arc(cx, cy, R + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(cx, cy, R / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // You, at the middle, facing up.
  ctx.fillStyle = c.amber;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx + 5, cy + 5);
  ctx.lineTo(cx - 5, cy + 5);
  ctx.closePath();
  ctx.fill();
  for (const b of blips) {
    const age = (nowMs - b.at) / BLIP_MS;
    if (age < 0 || age >= 1) continue;
    const rad = (b.angle * Math.PI) / 180;
    const d = 0.35 + 0.65 * b.distance;
    const x = cx + Math.sin(rad) * R * d;
    const y = cy - Math.cos(rad) * R * d;
    const colour = ICON_COLOUR[b.kind];
    ctx.globalAlpha = 1 - age * 0.75;
    if (!reduced) {
      // A ring spreads from the sound: a slow fade, never a flash.
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 7 + age * 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#14101f';
    ctx.lineWidth = 1.5;
    icon(ctx, b.kind, x, y, 7.5);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Your heart: a small heart icon that swells with each beat, and is still when motion is reduced. */
export function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, sinceBeatMs: number, reduced: boolean, c: DirectColours): void {
  const swell = reduced ? 0 : Math.max(0, 1 - sinceBeatMs / 220) * 0.25;
  const s = 9 * (1 + swell);
  ctx.save();
  ctx.fillStyle = sinceBeatMs < 400 ? '#ff6b7d' : '#a8434f';
  ctx.strokeStyle = c.text;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + s);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.2, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.6, y - s * 0.2, x, y + s);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export interface KeyHint {
  keys: string;
  action: string;
  /** False when it is not on offer right now: shown dimmer. */
  on: boolean;
}

/** The keys, in a small panel in the corner, the way games show their controls. */
export function drawKeyPrompts(ctx: CanvasRenderingContext2D, hints: readonly KeyHint[], x: number, y: number, c: DirectColours): void {
  const w = 196;
  const rowH = 24;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 5, 14, 0.66)';
  ctx.fillRect(x, y, w, hints.length * rowH + 12);
  ctx.textBaseline = 'middle';
  hints.forEach((h, i) => {
    const cy = y + 6 + i * rowH + rowH / 2;
    ctx.globalAlpha = h.on ? 1 : 0.4;
    ctx.font = `bold 13px ${FONT}`;
    const kw = Math.max(26, ctx.measureText(h.keys).width + 14);
    ctx.fillStyle = c.panel;
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x + 8, cy - 10, kw, 20);
    ctx.strokeRect(x + 8, cy - 10, kw, 20);
    ctx.fillStyle = c.text;
    ctx.textAlign = 'center';
    ctx.fillText(h.keys, x + 8 + kw / 2, cy + 1);
    ctx.textAlign = 'left';
    ctx.font = `14px ${FONT}`;
    ctx.fillText(h.action, x + 8 + kw + 8, cy + 1);
  });
  ctx.restore();
}

/** The keys this game shows, given what is on offer now. */
export function keyHints(options: readonly ScanOption[], hiding: boolean): KeyHint[] {
  const has = (id: string): boolean => options.some((o) => o.id === id);
  return [
    { keys: 'W A S D', action: 'Move', on: options.some((o) => o.id.startsWith('dir:')) },
    { keys: 'L', action: 'Listen', on: has('listen') },
    { keys: 'H', action: hiding ? 'Come out' : 'Hide', on: has('hide') || has('come-out') },
    { keys: 'F', action: 'Search', on: has('search') },
    { keys: 'Q', action: 'Hint', on: has('hint') },
    { keys: 'E', action: 'Where?', on: true },
    { keys: 'R', action: 'Repeat', on: true },
  ];
}
