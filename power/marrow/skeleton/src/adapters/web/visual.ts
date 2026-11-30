import { themeFor, type ThemeTokens } from '../../theme';
import type { Profile } from '../../types';

// What the player sees from the kit: a caption box with four countdown pips
// and a marker that lights with every sound (Requirements 3a.6, 5).
// Nothing is conveyed by colour alone: pip 4 is a diamond, not a circle, every
// pip has a label, and the sound marker has a word beside it.

export interface VisualState {
  caption: string;
  /** How many pips are lit: 0 to 4. */
  pip: number;
  /** The sound marker is lit until this time on the adapter's clock (ms). */
  indicatorUntil: number;
  /** True: a quick flash. False: a steady marker, for reduced motion. */
  indicatorFlash: boolean;
}

export interface Visual {
  readonly state: VisualState;
  /** A caption. With a pip number it lights that pip; without one it starts afresh. */
  caption(text: string, pip?: 1 | 2 | 3 | 4): void;
  indicator(flash: boolean, nowMs: number, holdMs?: number): void;
  reset(): void;
}

export function createVisual(): Visual {
  const state: VisualState = { caption: '', pip: 0, indicatorUntil: 0, indicatorFlash: true };
  return {
    state,
    caption(text, pip) {
      state.caption = text;
      state.pip = pip ?? 0;
    },
    indicator(flash, nowMs, holdMs = 220) {
      state.indicatorFlash = flash;
      state.indicatorUntil = nowMs + holdMs;
    },
    reset() {
      state.caption = '';
      state.pip = 0;
      state.indicatorUntil = 0;
    },
  };
}

export interface WebStyle {
  /** Font stack. Atkinson Hyperlegible first, with real fallbacks. */
  fontFamily: string;
  /** Override any colour token. The contrast check judges the result. */
  tokens?: Partial<ThemeTokens>;
}

export const DEFAULT_FONT =
  '"Atkinson Hyperlegible", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PIP_LABELS = ['1', '2', '3', 'NOW'] as const;

/**
 * How the caption is shown. `box`: the full panel with the four countdown pips and the sound marker, for
 * play. `line`: a slim subtitle line at the foot of `rect` (the title, menus, settings, the map and pause),
 * with the speaker's name, no pips, and the sound marker only while a sound is playing. For direct controls (R9) there
 * are two more, with no words of their own: `icons` is the subtitle line with a small speaker icon where `line` has the
 * word "sound", and `pips` is `icons` with the four countdown pips above it, no numbers or words. Only what a character
 * says is ever written.
 */
export type CaptionMode = 'box' | 'line' | 'icons' | 'pips';

/** "Name: words" when a caption is labelled with its speaker (`labelled` in speech), else no name. */
export function splitSpeaker(text: string): { name: string; words: string } {
  const m = /^([A-Z\u00C0-\u00DE][\w\u00C0-\u017F'’.-]*(?: [\w\u00C0-\u017F'’.-]+){0,2}): (\S[\s\S]*)$/.exec(text);
  return m ? { name: m[1]!, words: m[2]! } : { name: '', words: text };
}

/** Draw the caption box, the four pips and the sound marker; or, as a `line`, the subtitle only. */
export function drawCaptionBox(
  ctx: CanvasRenderingContext2D,
  state: VisualState,
  profile: Profile,
  rect: Rect,
  nowMs: number,
  style: Partial<WebStyle> = {},
  mode: CaptionMode = 'box',
): void {
  // Subtitles off: no words, whatever reached the caption (a line said again, for instance). The pips and the sound marker stay.
  if (profile.subtitles === false && state.caption !== '') state = { ...state, caption: '' };
  if (mode === 'line' || mode === 'icons' || mode === 'pips') {
    drawCaptionLine(ctx, state, profile, rect, nowMs, style, mode !== 'line');
    if (mode === 'pips') drawPips(ctx, state, profile, rect, nowMs, style);
    return;
  }
  const t: ThemeTokens = { ...themeFor(profile.theme, profile.palette), ...style.tokens };
  const font = style.fontFamily ?? DEFAULT_FONT;
  const scale = Math.max(1, Math.min(3, profile.textScale));

  ctx.save();
  ctx.fillStyle = t.panel;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2);

  // The sound marker, on the left, with a word so it is not only a colour.
  const lit = nowMs < state.indicatorUntil;
  const cx = rect.x + 28;
  const cy = rect.y + rect.height / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  if (lit && state.indicatorFlash) {
    ctx.fillStyle = t.amber;
    ctx.fill();
  } else if (lit) {
    ctx.lineWidth = 6; // steady ring, no flashing, when motion is reduced
    ctx.strokeStyle = t.amber;
    ctx.stroke();
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = t.line;
    ctx.stroke();
  }
  ctx.fillStyle = t.mutedText;
  ctx.font = `${Math.round(12 * scale)}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('sound', cx, cy + 16);

  // The four pips on the right: three circles, then a diamond for the press.
  const slot = Math.min(72 * Math.min(scale, 1.5), rect.width / 7);
  const pipsLeft = rect.x + rect.width - slot * 4 - 12;
  for (let i = 0; i < 4; i++) {
    const px = pipsLeft + slot * i + slot / 2;
    const py = cy - 6;
    const on = state.pip >= i + 1;
    ctx.beginPath();
    if (i < 3) {
      ctx.arc(px, py, 13, 0, Math.PI * 2);
    } else {
      ctx.moveTo(px, py - 17);
      ctx.lineTo(px + 17, py);
      ctx.lineTo(px, py + 17);
      ctx.lineTo(px - 17, py);
      ctx.closePath();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = on ? (i < 3 ? t.amber : t.green) : t.line;
    ctx.fillStyle = on ? (i < 3 ? t.amber : t.green) : t.panel;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = t.text;
    ctx.font = `bold ${Math.round(14 * Math.min(scale, 1.5))}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(PIP_LABELS[i]!, px, py + 20);
  }

  // The caption text, shrunk to fit between the marker and the pips.
  const left = rect.x + 64;
  const room = pipsLeft - left - 8;
  let size = Math.round(30 * scale);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = t.text;
  // A long caption wraps onto more lines before it shrinks, so story lines stay readable.
  let lines: string[] = [state.caption];
  for (; size > 12; size -= 2) {
    ctx.font = `${size}px ${font}`;
    const lineH = size * 1.2;
    const most = Math.max(1, Math.floor((rect.height - 12) / lineH));
    lines = wrapWords(state.caption, (s) => ctx.measureText(s).width, room);
    if (lines.length <= most && lines.every((l) => ctx.measureText(l).width <= room)) break;
  }
  const lineH = size * 1.2;
  const most = Math.max(1, Math.floor((rect.height - 12) / lineH));
  if (lines.length > most) lines = [...lines.slice(0, most - 1), lines.slice(most - 1).join(' ')];
  const top = cy - 4 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, i) => ctx.fillText(line, left, top + i * lineH, room));
  ctx.restore();
}

/** `#rrggbb` at an alpha, for the canvas. */
function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * The subtitle line: the words centred near the foot of `rect` on a soft dark strip, the speaker's name in the
 * accent colour, and the sound marker beside them only while a sound is playing. Nothing is drawn above
 * `rect.y`, so a menu kept clear of the rect is never covered. The strip is dark enough (at least 84% of the
 * background colour) that the words are well over 4.5 to 1 against any scene behind it.
 */
function drawCaptionLine(
  ctx: CanvasRenderingContext2D,
  state: VisualState,
  profile: Profile,
  rect: Rect,
  nowMs: number,
  style: Partial<WebStyle>,
  wordless = false,
): void {
  const lit = nowMs < state.indicatorUntil;
  if (!state.caption.trim() && !lit) return;
  const t: ThemeTokens = { ...themeFor(profile.theme, profile.palette), ...style.tokens };
  const font = style.fontFamily ?? DEFAULT_FONT;
  const scale = Math.max(1, Math.min(3, profile.textScale));
  const flat = profile.theme === 'high-contrast';
  const cx = rect.x + rect.width / 2;
  const room = rect.width - 120; // clear of the sound marker on either side
  const most = 3;

  ctx.save();
  let size = Math.round(22 * scale);
  let lines: string[] = [state.caption];
  for (; size > 12; size -= 1) {
    ctx.font = `${size}px ${font}`;
    const fit = Math.min(most, Math.max(1, Math.floor((rect.height - 10) / (size * 1.25))));
    lines = wrapWords(state.caption, (s) => ctx.measureText(s).width, room);
    if (lines.length <= fit && lines.every((l) => ctx.measureText(l).width <= room)) break;
  }
  const lineH = size * 1.25;
  const fit = Math.min(most, Math.max(1, Math.floor((rect.height - 10) / lineH)));
  if (lines.length > fit) lines = [...lines.slice(0, fit - 1), lines.slice(fit - 1).join(' ')];
  ctx.font = `${size}px ${font}`;
  const widths = lines.map((l) => Math.min(room, ctx.measureText(l).width));
  const widest = Math.max(0, ...widths);
  const bottom = rect.y + rect.height - 4;
  const top = bottom - lines.length * lineH;

  // Never draw above the rect: whatever is over it (a menu, its lit row) stays uncovered.
  ctx.beginPath();
  ctx.rect(rect.x - 40, rect.y, rect.width + 80, rect.height + 40);
  ctx.clip();

  // The strip: a soft-edged dark band, made as the blurred shadow of a rectangle drawn off to one side.
  const half = Math.max(200, widest / 2 + 70);
  const off = 4000;
  const shade = withAlpha(t.background, flat ? 1 : 0.84);
  ctx.fillStyle = t.background; // opaque: the shadow's own colour sets how dark the strip is
  ctx.shadowColor = shade;
  ctx.shadowBlur = flat ? 0 : 28;
  ctx.shadowOffsetX = off;
  ctx.fillRect(cx - half - off, top - 6, half * 2, bottom - top + 30);
  ctx.shadowColor = 'rgba(0,0,0,0)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;

  // A fine rule over the words that fades out at both ends.
  const ruleY = Math.max(rect.y + 1, top - 8);
  const rule = (ctx.createLinearGradient as ((...a: number[]) => CanvasGradient) | undefined)?.call(ctx, cx - half, 0, cx + half, 0);
  if (rule && typeof rule.addColorStop === 'function') {
    rule.addColorStop(0, withAlpha(t.line, 0));
    rule.addColorStop(0.5, withAlpha(t.line, flat ? 1 : 0.55));
    rule.addColorStop(1, withAlpha(t.line, 0));
    ctx.strokeStyle = rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - half, ruleY);
    ctx.lineTo(cx + half, ruleY);
    ctx.stroke();
  }

  // The words, centred, the speaker's name (if any) in the accent colour.
  const { name } = splitSpeaker(state.caption);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = flat ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = flat ? 0 : 4;
  lines.forEach((line, i) => {
    const y = top + lineH * (i + 0.5);
    let x = cx - widths[i]! / 2;
    if (i === 0 && name && line.startsWith(`${name}:`)) {
      const label = `${name}:`;
      ctx.fillStyle = t.amber;
      ctx.font = `bold ${size}px ${font}`;
      ctx.fillText(label, x, y);
      const labelW = ctx.measureText(`${label} `).width;
      ctx.font = `${size}px ${font}`;
      const rest = line.slice(label.length).trimStart();
      x += labelW;
      ctx.fillStyle = t.text;
      ctx.fillText(rest, x, y, Math.max(1, room - labelW));
      return;
    }
    ctx.fillStyle = t.text;
    ctx.fillText(line, x, y, room);
  });
  ctx.shadowColor = 'rgba(0,0,0,0)';
  ctx.shadowBlur = 0;

  // The sound marker, only while a sound plays: a dot (a steady ring when motion is reduced) and its word, or, with
  // direct controls, a small speaker icon and no word.
  if (lit && wordless) {
    drawSpeakerIcon(ctx, t, cx - Math.max(widest / 2, 40) - 30, top + lineH * 0.5 - 2, 12, state.indicatorFlash);
  } else if (lit) {
    const mx = cx - Math.max(widest / 2, 40) - 30;
    const my = top + lineH * 0.5 - 4;
    ctx.beginPath();
    ctx.arc(mx, my, 7, 0, Math.PI * 2);
    if (state.indicatorFlash) {
      ctx.fillStyle = t.amber;
      ctx.fill();
    } else {
      ctx.lineWidth = 4;
      ctx.strokeStyle = t.amber;
      ctx.stroke();
    }
    ctx.fillStyle = t.mutedText;
    ctx.font = `${Math.round(11 * Math.min(scale, 1.5))}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('sound', mx, my + 10);
  }
  ctx.restore();
}

/** A small speaker with sound waves: the sound marker for players who are not told in words. A steady outline, not a flash, when motion is reduced. */
export function drawSpeakerIcon(ctx: CanvasRenderingContext2D, t: ThemeTokens, x: number, y: number, size: number, filled: boolean): void {
  ctx.save();
  ctx.fillStyle = t.amber;
  ctx.strokeStyle = t.amber;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.9, y - size * 0.3);
  ctx.lineTo(x - size * 0.4, y - size * 0.3);
  ctx.lineTo(x + size * 0.2, y - size * 0.8);
  ctx.lineTo(x + size * 0.2, y + size * 0.8);
  ctx.lineTo(x - size * 0.4, y + size * 0.3);
  ctx.lineTo(x - size * 0.9, y + size * 0.3);
  ctx.closePath();
  if (filled) ctx.fill();
  else ctx.stroke();
  for (const r of [0.55, 1]) {
    ctx.beginPath();
    ctx.arc(x + size * 0.2, y, size * r, -Math.PI / 3, Math.PI / 3);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The four countdown pips, with no numbers and no words: three rings that fill, then a diamond for the press. The shapes
 * differ, so it is never colour alone. Drawn at the top of `rect`, over the middle, clear of the subtitle at its foot.
 */
function drawPips(ctx: CanvasRenderingContext2D, state: VisualState, profile: Profile, rect: Rect, _nowMs: number, style: Partial<WebStyle>): void {
  if (state.pip <= 0) return;
  const t: ThemeTokens = { ...themeFor(profile.theme, profile.palette), ...style.tokens };
  const slot = 46;
  const left = rect.x + rect.width / 2 - slot * 2;
  const py = rect.y + 14;
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const px = left + slot * i + slot / 2;
    const on = state.pip >= i + 1;
    ctx.beginPath();
    if (i < 3) ctx.arc(px, py, 11, 0, Math.PI * 2);
    else {
      ctx.moveTo(px, py - 15);
      ctx.lineTo(px + 15, py);
      ctx.lineTo(px, py + 15);
      ctx.lineTo(px - 15, py);
      ctx.closePath();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = on ? (i < 3 ? t.amber : t.green) : t.line;
    ctx.fillStyle = on ? (i < 3 ? t.amber : t.green) : 'rgba(0,0,0,0.55)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Break text into lines no wider than `max`, at spaces. A single word wider than `max` keeps its own line. */
export function wrapWords(text: string, width: (s: string) => number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const tryLine = line ? `${line} ${word}` : word;
    if (line && width(tryLine) > max) {
      lines.push(line);
      line = word;
    } else {
      line = tryLine;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

/**
 * Draw a scanning menu: a title, then every entry, the lit one marked with an arrow, a thick box and
 * the highlight colour, so it is never colour alone. The text shrinks to fit the box; it never spills.
 */
export function drawMenu(
  ctx: CanvasRenderingContext2D,
  profile: Profile,
  rect: Rect,
  menu: { title: string; labels: readonly string[]; lit: number },
  style: Partial<WebStyle> = {},
): void {
  const t: ThemeTokens = { ...themeFor(profile.theme, profile.palette), ...style.tokens };
  const font = style.fontFamily ?? DEFAULT_FONT;
  const pad = 14;
  const rows = menu.labels.length + 1;
  let size = Math.round(22 * Math.max(1, Math.min(2, profile.textScale)));
  const widest = (px: number): number => {
    ctx.font = `bold ${px}px ${font}`;
    return Math.max(...[menu.title, ...menu.labels.map((l) => `▶ ${l}`)].map((l) => ctx.measureText(l).width));
  };
  while (size > 12 && (rows * size * 1.5 + pad * 2 > rect.height || widest(size) + pad * 2 > rect.width)) size -= 1;
  const lineH = Math.round(size * 1.5);
  const height = Math.min(rect.height, rows * lineH + pad * 2);

  ctx.save();
  ctx.fillStyle = t.panel;
  ctx.fillRect(rect.x, rect.y, rect.width, height);
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x + 1, rect.y + 1, rect.width - 2, height - 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = t.mutedText;
  ctx.font = `bold ${size}px ${font}`;
  ctx.fillText(menu.title, rect.x + pad, rect.y + pad, rect.width - pad * 2);
  menu.labels.forEach((label, i) => {
    const y = rect.y + pad + (i + 1) * lineH;
    const lit = i === menu.lit;
    if (lit) {
      ctx.strokeStyle = t.amber;
      ctx.lineWidth = 4;
      ctx.strokeRect(rect.x + 6, y - 4, rect.width - 12, lineH);
    }
    ctx.fillStyle = lit ? t.amber : t.text;
    ctx.font = `${lit ? 'bold ' : ''}${size}px ${font}`;
    ctx.fillText(lit ? `▶ ${label}` : `   ${label}`, rect.x + pad, y, rect.width - pad * 2);
  });
  ctx.restore();
}
