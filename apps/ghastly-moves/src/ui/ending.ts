import type { Profile } from '@marrow/skeleton';
import { drawGhost } from '../art';
import { clamp01, ease, hash, lerp, linear, radial, withAlpha, type Ctx } from '../gfx';

// The ending: the Above, lit. Original art in code. A night sky eases to a warm dawn behind a city of light on a hill
// top; the gate swings open; the lanterns of Grimsby Hollow come on, a few at a time, and Wick's lantern shines
// like a small sun. Everything eases slowly and once, and nothing flashes: it takes about 14 seconds to arrive, and with
// reduced motion it is simply there.

const WIDTH = 960;
const HEIGHT = 540;
const GROUND_Y = 440;
/** How long the ending takes to come into full light, in ms. */
export const ENDING_MS = 14_000;

export interface EndingState {
  /** Real ms since the ending began. */
  sinceMs: number;
  /** The clock, for the small drift of the stars. */
  nowMs: number;
}

/** The share of the light that has come on, 0 to 1: all at once with reduced motion. */
export function endingLight(profile: Pick<Profile, 'reducedMotion'>, sinceMs: number): number {
  return profile.reducedMotion ? 1 : ease(clamp01(sinceMs / ENDING_MS));
}

/** The lanterns of the Hollow, spread along the foot of the hills. Each has its own place and its own moment to light. */
const LANTERNS = Array.from({ length: 22 }, (_, i) => ({
  x: 40 + (i / 21) * (WIDTH - 80) + (hash(i, 3) - 0.5) * 18,
  y: GROUND_Y - 6 - hash(i, 5) * 34,
  after: 0.28 + hash(i, 7) * 0.5,
}));

/** The towers of the Above: x, width, height. A city on the hilltop. */
const TOWERS = [
  [-150, 38, 96],
  [-112, 30, 128],
  [-76, 44, 80],
  [-38, 26, 152],
  [38, 26, 152],
  [64, 30, 118],
  [96, 44, 86],
  [140, 34, 110],
] as const;

/** Draw the whole ending screen. The caption box is the caller's. */
export function drawEnding(ctx: Ctx, profile: Profile, state: EndingState): void {
  const light = endingLight(profile, state.sinceMs);
  const flat = profile.theme === 'high-contrast';
  ctx.save();
  // The sky: deep plum at first, a warm gold at the horizon as the light arrives.
  ctx.fillStyle = linear(ctx, 0, 0, 0, HEIGHT, [
    { at: 0, colour: flat ? '#000000' : '#0d0817' },
    { at: 0.55, colour: flat ? '#000000' : mix('#1d1230', '#5b3a6e', light) },
    { at: 1, colour: flat ? '#000000' : mix('#2a1a3a', '#f0a84a', light) },
  ]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (!flat) {
    // A few stars, steady (they only fade out as the dawn comes).
    for (let i = 0; i < 46; i++) {
      const x = hash(i, 11) * WIDTH;
      const y = hash(i, 13) * 250;
      ctx.fillStyle = withAlpha('#f6efe3', (0.35 + hash(i, 17) * 0.4) * (1 - light * 0.7));
      ctx.fillRect(x, y, 2, 2);
    }
    // The glow of the Above behind its hill.
    ctx.fillStyle = radial(ctx, WIDTH / 2, 170, 10, 420, [
      { at: 0, colour: withAlpha('#ffe9b0', 0.85 * light) },
      { at: 0.5, colour: withAlpha('#ffb24a', 0.35 * light) },
      { at: 1, colour: withAlpha('#ffb24a', 0) },
    ]);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // The hill of the Above, with its city, high over the road.
  const cx = WIDTH / 2;
  ctx.fillStyle = flat ? '#111111' : '#1a1126';
  ctx.beginPath();
  ctx.moveTo(cx - 330, 300);
  ctx.quadraticCurveTo(cx, 130, cx + 330, 300);
  ctx.lineTo(cx + 330, 320);
  ctx.lineTo(cx - 330, 320);
  ctx.closePath();
  ctx.fill();
  for (const [dx, w, h] of TOWERS) {
    const x = cx + dx;
    const top = 262 - h;
    ctx.fillStyle = flat ? '#222222' : '#2a1d3a';
    ctx.fillRect(x, top, w, 262 - top);
    ctx.beginPath();
    ctx.moveTo(x - 3, top);
    ctx.lineTo(x + w / 2, top - 22);
    ctx.lineTo(x + w + 3, top);
    ctx.closePath();
    ctx.fill();
    // Windows light up as the Above does: gold, steady.
    for (let r = 0; r < Math.floor(h / 22); r++) {
      for (let c = 0; c < Math.max(1, Math.floor(w / 14)); c++) {
        const on = hash(r * 9 + c + dx, 19) < 0.35 + 0.65 * light;
        ctx.fillStyle = on ? withAlpha('#ffe08a', 0.25 + 0.75 * light) : 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(x + 6 + c * 14, top + 10 + r * 22, 6, 10);
      }
    }
  }

  // The gate of the Above: an arch whose two doors swing open and let the light out.
  const open = ease(clamp01((light - 0.15) / 0.5));
  const gateW = 78;
  const gateH = 104;
  const gx = cx - gateW / 2;
  const gy = 262 - gateH;
  ctx.fillStyle = flat ? '#ffffff' : withAlpha('#fff2c4', 0.35 + 0.65 * open);
  ctx.beginPath();
  ctx.moveTo(gx, 262);
  ctx.lineTo(gx, gy + gateW / 2);
  ctx.arc(cx, gy + gateW / 2, gateW / 2, Math.PI, 0);
  ctx.lineTo(gx + gateW, 262);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = flat ? '#444444' : '#3a2a4e';
  const door = (gateW / 2) * (1 - open * 0.85);
  ctx.fillRect(gx, gy + gateW / 2, door, 262 - gy - gateW / 2);
  ctx.fillRect(gx + gateW - door, gy + gateW / 2, door, 262 - gy - gateW / 2);
  ctx.strokeStyle = flat ? '#ffffff' : '#bda47a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gx, 262);
  ctx.lineTo(gx, gy + gateW / 2);
  ctx.arc(cx, gy + gateW / 2, gateW / 2, Math.PI, 0);
  ctx.lineTo(gx + gateW, 262);
  ctx.stroke();
  if (!flat && open > 0) {
    // A soft road of light down from the gate.
    ctx.fillStyle = linear(ctx, 0, 262, 0, GROUND_Y, [
      { at: 0, colour: withAlpha('#ffe9b0', 0.5 * open) },
      { at: 1, colour: withAlpha('#ffe9b0', 0) },
    ]);
    ctx.beginPath();
    ctx.moveTo(cx - 22, 262);
    ctx.lineTo(cx + 22, 262);
    ctx.lineTo(cx + 150, GROUND_Y);
    ctx.lineTo(cx - 150, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  // The ground and the road, with the lanterns of Grimsby Hollow lighting one by one.
  ctx.fillStyle = flat ? '#111111' : '#1a1226';
  ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);
  ctx.fillStyle = flat ? '#333333' : '#241c36';
  ctx.beginPath();
  ctx.moveTo(cx - 40, 320);
  ctx.lineTo(cx + 40, 320);
  ctx.lineTo(cx + 330, HEIGHT);
  ctx.lineTo(cx - 330, HEIGHT);
  ctx.closePath();
  ctx.fill();
  for (const lamp of LANTERNS) {
    const on = clamp01((light - lamp.after) / 0.2);
    ctx.fillStyle = flat ? '#444444' : '#3a2e50';
    ctx.fillRect(lamp.x - 1, lamp.y, 2, GROUND_Y - lamp.y + 10);
    if (on > 0) {
      ctx.fillStyle = radial(ctx, lamp.x, lamp.y, 1, 26, [
        { at: 0, colour: withAlpha('#ffe08a', 0.95 * on) },
        { at: 1, colour: withAlpha('#ffb24a', 0) },
      ]);
      ctx.fillRect(lamp.x - 28, lamp.y - 28, 56, 56);
    }
    ctx.fillStyle = on > 0 ? '#ffe08a' : '#6a5a80';
    ctx.fillRect(lamp.x - 3, lamp.y - 3, 6, 6);
  }

  // Wick, with a lantern like a small sun.
  const bob = profile.reducedMotion ? 0 : Math.sin(state.nowMs / 1200) * 4;
  if (!flat) {
    ctx.fillStyle = radial(ctx, cx, 392 + bob, 4, lerp(40, 150, light), [
      { at: 0, colour: withAlpha('#fff2c4', 0.9) },
      { at: 0.4, colour: withAlpha('#ffc15a', 0.45 * light + 0.15) },
      { at: 1, colour: withAlpha('#ffb24a', 0) },
    ]);
    ctx.fillRect(cx - 160, 230, 320, 320);
  }
  drawGhost(ctx, {
    x: cx,
    y: 388 + bob,
    halfWidth: 24,
    nowMs: state.nowMs,
    reducedMotion: profile.reducedMotion,
    faded: false,
    streak: 8,
    pulse: 0,
    lantern: '#ffd27a',
    line: '#f6efe3',
    groundY: GROUND_Y,
  });
  ctx.restore();
}

/** '#rrggbb' mixed between two colours: 0 is `a`, 1 is `b`. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number): number => Math.round(lerp((pa >> shift) & 255, (pb >> shift) & 255, clamp01(t)));
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}
