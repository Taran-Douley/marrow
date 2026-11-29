import type { MenuRow, MenuView } from '../../menu';
import type { Profile } from '../../types';
import { DEFAULT_FONT, wrapWords, type Rect } from './visual';

// How a game's own screens look: the title with its lettering, the menu in a calm column, and the
// settings and pause menus laid over the game in a thin ornate frame. Everything is drawn in code, on
// the 960 by 540 canvas the game already has, so it is crisp at any size and needs no image files.
//
// Rules the drawing keeps:
//  - The lit entry is marked by a shape (a small lantern, flame or fleuron on both sides) AND a brighter
//    colour AND an underline, never colour alone.
//  - Text is at least 4.5 to 1 against what is behind it; lines and shapes at least 3 to 1.
//  - Nothing flashes. The only movement is a slow glow, and that holds still when motion is reduced.
//  - Body text stays Atkinson Hyperlegible. The serif is for the big lettering and the page titles only.

export const WIDTH = 960;
export const HEIGHT = 540;

export interface UiLook {
  /** The darkest tone: behind panels and at the edge of the screen. */
  deep: string;
  /** The panel colour. */
  mid: string;
  /** Main text. */
  ink: string;
  /** Quieter text: help lines and values that are not lit. */
  dim: string;
  /** The lit entry. */
  accent: string;
  /** The soft glow behind the lettering. */
  glow: string;
  /** Frame and divider lines. */
  line: string;
  /** Serif stack for the big lettering and titles. */
  display: string;
  /** The small mark each side of the lit entry. */
  glyph: 'lantern' | 'flame' | 'fleuron';
}

export const SERIF = '"Cormorant Garamond", "Palatino Linotype", Palatino, "Book Antiqua", "Hoefler Text", Georgia, "Times New Roman", serif';

/** A neutral dark look for a game that has not chosen its own. */
export const DEFAULT_LOOK: UiLook = {
  deep: '#0b0814',
  mid: '#17112a',
  ink: '#f4efe6',
  dim: '#c9c0d8',
  accent: '#ffd98a',
  glow: '#8f78d8',
  line: '#a89bc8',
  display: SERIF,
  glyph: 'fleuron',
};

/** The look for this player: high contrast is black and white with a bright accent, whatever the game chose. */
export function resolveLook(look: UiLook, profile: Profile): UiLook {
  if (profile.theme === 'high-contrast') {
    return { ...look, deep: '#000000', mid: '#000000', ink: '#ffffff', dim: '#ffffff', accent: '#ffff00', glow: '#ffffff', line: '#ffffff' };
  }
  if (profile.palette === 'colourblind') return { ...look, accent: '#f0e442', glow: '#56b4e9' };
  return look;
}

export function rgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

type Ctx = CanvasRenderingContext2D;
interface Stop {
  at: number;
  color: string;
}

/** A gradient, or the first colour when the canvas cannot make one (a test double, an old browser). */
function gradient(ctx: Ctx, kind: 'linear' | 'radial', args: number[], stops: Stop[]): CanvasGradient | string {
  const g = (kind === 'linear' ? (ctx.createLinearGradient as ((...a: number[]) => CanvasGradient) | undefined)?.apply(ctx, args) : (ctx.createRadialGradient as ((...a: number[]) => CanvasGradient) | undefined)?.apply(ctx, args)) as
    | CanvasGradient
    | undefined;
  if (!g || typeof g.addColorStop !== 'function') return stops[Math.floor(stops.length / 2)]!.color;
  for (const s of stops) g.addColorStop(s.at, s.color);
  return g;
}

export const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/** The text size scale a menu honours (the player's setting, at most twice normal: more would not fit a screen). */
const scaleOf = (profile: Profile): number => clamp(profile.textScale, 1, 2);

// ---- pieces ----------------------------------------------------------------------

/** Darken the corners of the screen, so the eye rests in the middle. */
export function drawVignette(ctx: Ctx, look: UiLook, strength = 0.7): void {
  ctx.save();
  ctx.fillStyle = gradient(ctx, 'radial', [WIDTH / 2, HEIGHT * 0.46, HEIGHT * 0.25, WIDTH / 2, HEIGHT * 0.5, WIDTH * 0.62], [
    { at: 0, color: rgba(look.deep, 0) },
    { at: 1, color: rgba(look.deep, strength) },
  ]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();
}

/** Dim everything drawn so far, to put a menu on top of it. */
export function drawDim(ctx: Ctx, look: UiLook, alpha: number): void {
  ctx.save();
  ctx.fillStyle = rgba(look.deep, alpha);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();
}

/** A divider: a fine line that fades at both ends, with a small diamond and a curl each side of it. */
export function drawFlourish(ctx: Ctx, look: UiLook, cx: number, cy: number, half: number): void {
  ctx.save();
  const line = (x0: number, x1: number): void => {
    ctx.strokeStyle = gradient(ctx, 'linear', [x0, 0, x1, 0], [
      { at: 0, color: rgba(look.line, x0 < cx ? 0 : 0.9) },
      { at: 1, color: rgba(look.line, x0 < cx ? 0.9 : 0) },
    ]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x1, cy);
    ctx.stroke();
  };
  line(cx - half, cx - 34);
  line(cx + 34, cx + half);
  ctx.strokeStyle = look.line;
  ctx.fillStyle = look.line;
  ctx.lineWidth = 1.4;
  for (const s of [-1, 1]) {
    // A small curl each side of the middle.
    ctx.beginPath();
    ctx.moveTo(cx + s * 34, cy);
    ctx.bezierCurveTo(cx + s * 28, cy - 7, cx + s * 20, cy - 6, cx + s * 18, cy);
    ctx.bezierCurveTo(cx + s * 16, cy + 4, cx + s * 21, cy + 6, cx + s * 22, cy + 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy - 5);
  ctx.lineTo(cx + 5, cy);
  ctx.lineTo(cx, cy + 5);
  ctx.lineTo(cx - 5, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The mark each side of the lit entry. `size` is its height in pixels. */
export function drawGlyph(ctx: Ctx, look: UiLook, x: number, y: number, size: number, colour: string, flip = false): void {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  const u = size / 20;
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(1.4, u * 1.4);
  ctx.lineJoin = 'round';
  if (look.glyph === 'lantern') {
    // A small lantern: a ring to carry it, a cap, a glass body with a flame in it, a foot.
    ctx.beginPath();
    ctx.arc(0, -8.5 * u, 2.6 * u, Math.PI, 0);
    ctx.stroke();
    ctx.fillRect(-4.5 * u, -7 * u, 9 * u, 2 * u);
    ctx.beginPath();
    ctx.moveTo(-4 * u, -5 * u);
    ctx.lineTo(4 * u, -5 * u);
    ctx.lineTo(5 * u, 5 * u);
    ctx.lineTo(-5 * u, 5 * u);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -3 * u);
    ctx.bezierCurveTo(3 * u, 0, 2.4 * u, 3.6 * u, 0, 3.8 * u);
    ctx.bezierCurveTo(-2.4 * u, 3.6 * u, -3 * u, 0, 0, -3 * u);
    ctx.fill();
    ctx.fillRect(-5.5 * u, 6 * u, 11 * u, 2 * u);
  } else if (look.glyph === 'flame') {
    // A candle flame on a short stem.
    ctx.beginPath();
    ctx.moveTo(0, -9 * u);
    ctx.bezierCurveTo(6 * u, -2 * u, 5 * u, 5 * u, 0, 5 * u);
    ctx.bezierCurveTo(-5 * u, 5 * u, -6 * u, -2 * u, 0, -9 * u);
    ctx.fill();
    ctx.fillRect(-1 * u, 6 * u, 2 * u, 4 * u);
    ctx.beginPath();
    ctx.moveTo(-5 * u, 10 * u);
    ctx.lineTo(5 * u, 10 * u);
    ctx.stroke();
  } else {
    // A fleuron: a diamond with a petal each side.
    ctx.beginPath();
    ctx.moveTo(0, -7 * u);
    ctx.lineTo(4 * u, 0);
    ctx.lineTo(0, 7 * u);
    ctx.lineTo(-4 * u, 0);
    ctx.closePath();
    ctx.fill();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 5 * u, 0);
      ctx.bezierCurveTo(s * 9 * u, -6 * u, s * 13 * u, -4 * u, s * 14 * u, 0);
      ctx.bezierCurveTo(s * 13 * u, 4 * u, s * 9 * u, 6 * u, s * 5 * u, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A thin double frame with a small diamond at each corner, in the way of an engraved plate. */
export function drawFrame(ctx: Ctx, look: UiLook, r: Rect): void {
  ctx.save();
  ctx.strokeStyle = look.line;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
  ctx.strokeStyle = rgba(look.line, 0.6);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 6.5, r.y + 6.5, r.width - 13, r.height - 13);
  ctx.fillStyle = look.line;
  for (const [x, y] of [
    [r.x + 6, r.y + 6],
    [r.x + r.width - 6, r.y + 6],
    [r.x + 6, r.y + r.height - 6],
    [r.x + r.width - 6, r.y + r.height - 6],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * The game's name in big lettering: serif capitals, spaced out, engraved (a dark edge below and a pale one
 * above), with a soft glow that breathes slowly. It holds still when motion is reduced. Returns the y of its
 * baseline, so a flourish can go under it.
 */
export function drawLogo(ctx: Ctx, look: UiLook, text: string, cx: number, baseline: number, size: number, nowMs: number, reduced: boolean): number {
  ctx.save();
  const word = text.toUpperCase();
  const set = (px: number): void => {
    ctx.font = `600 ${px}px ${look.display}`;
  };
  const chars = [...word];
  let px = size;
  let track = px * 0.14;
  const widthAt = (): number => {
    set(px);
    return chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + track * Math.max(0, chars.length - 1);
  };
  let total = widthAt();
  if (total > WIDTH - 90) {
    px = Math.floor((px * (WIDTH - 90)) / total);
    track = px * 0.14;
    total = widthAt();
  }
  set(px);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const breathe = reduced ? 1 : 0.88 + 0.12 * Math.sin(nowMs / 1900);
  const draw = (dy: number, paint: () => void): void => {
    paint();
    let x = cx - total / 2;
    for (const c of chars) {
      ctx.fillText(c, x, baseline + dy);
      x += ctx.measureText(c).width + track;
    }
  };
  // A soft dark bed under the lettering, so a bright moon or a lit window behind it never lowers its contrast.
  ctx.save();
  ctx.translate(cx, baseline - px * 0.36);
  ctx.scale(1, (px * 0.95) / (total / 2 + px));
  ctx.fillStyle = gradient(ctx, 'radial', [0, 0, 0, 0, 0, total / 2 + px], [
    { at: 0, color: rgba(look.deep, 0.62) },
    { at: 0.7, color: rgba(look.deep, 0.35) },
    { at: 1, color: rgba(look.deep, 0) },
  ]);
  ctx.beginPath();
  ctx.arc(0, 0, total / 2 + px, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The glow, behind the letters.
  ctx.shadowColor = rgba(look.glow, 0.85 * breathe);
  ctx.shadowBlur = px * 0.55;
  draw(0, () => (ctx.fillStyle = rgba(look.glow, 0.5)));
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(0,0,0,0)';
  // The engraved edge: a dark edge below, then the letters lit from above.
  draw(px * 0.035, () => (ctx.fillStyle = rgba(look.deep, 0.95)));
  draw(0, () => {
    ctx.fillStyle = gradient(ctx, 'linear', [0, baseline - px * 0.75, 0, baseline], [
      { at: 0, color: '#ffffff' },
      { at: 0.55, color: look.ink },
      { at: 1, color: look.accent },
    ]);
  });
  ctx.restore();
  return baseline;
}

/** "Press any key to begin", held steady (it breathes a little unless motion is reduced). */
export function drawPrompt(ctx: Ctx, profile: Profile, look: UiLook, text: string, y: number, nowMs: number): void {
  const sc = scaleOf(profile);
  const a = profile.reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(nowMs / 700);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(22 * sc)}px ${DEFAULT_FONT}`;
  ctx.letterSpacing = '2px';
  ctx.fillStyle = rgba(look.ink, a);
  ctx.fillText(text, WIDTH / 2, y);
  const w = ctx.measureText(text).width;
  ctx.strokeStyle = rgba(look.line, 0.9);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(WIDTH / 2 - w / 2, y + 18 * sc);
  ctx.lineTo(WIDTH / 2 + w / 2, y + 18 * sc);
  ctx.stroke();
  ctx.restore();
}

// ---- the menu ----------------------------------------------------------------------------

/** Where a row was drawn, for the pointer. `index` is the row's place in the view. */
export interface UiHit {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** For a setting: the pointer is on its left arrow when x is less than this. */
  backTo?: number;
}

export interface MenuDrawOptions {
  /** 'panel': a framed panel with a title (settings, pause). 'title': a bare centred column under the lettering. */
  mode: 'panel' | 'title';
  nowMs: number;
  /** Where the panel goes (panel mode), or the column's area (title mode). */
  rect?: Rect;
  /** One line under the list: what the lit entry does. */
  help?: string;
  /** The page's trail, above the title, such as "Settings". */
  crumb?: string;
  /** Shorten a value for the screen (the words said aloud can be longer than fit). */
  shorten?: (row: MenuRow) => string;
}

const isHelpRow = (r: MenuRow): boolean => r.id.startsWith('help:');

/** Cut text to fit a width, with an ellipsis. */
function fit(ctx: Ctx, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/**
 * Draw an open menu and return where each row went. Panel mode draws the frame, the serif page title and a
 * divider, the rows (a setting is its name on the left and its value, between arrows, on the right), the
 * help line and the keys. Title mode draws only the column, centred.
 */
export function drawMenuScreen(ctx: Ctx, profile: Profile, rawLook: UiLook, view: MenuView, options: MenuDrawOptions): UiHit[] {
  const look = resolveLook(rawLook, profile);
  const sc = scaleOf(profile);
  const hits: UiHit[] = [];
  const panel = options.mode === 'panel';
  const given: Rect = options.rect ?? (panel ? { x: 190, y: 28, width: 580, height: 440 } : { x: 280, y: 270, width: 400, height: 250 });
  // A short menu gets a short panel, centred where the tall one would be: no empty frame.
  let area = given;
  if (panel) {
    const helpRows = view.rows.filter(isHelpRow).length > 0 ? Math.round(30 * Math.min(sc, 1.4)) : 0;
    const need = (options.crumb ? 96 : 86) + 6 + view.rows.filter((r) => !isHelpRow(r)).length * Math.round(34 * sc) + 80 * Math.min(sc, 1.3) + helpRows + 12;
    if (need < given.height) area = { ...given, y: given.y + Math.round((given.height - need) / 2), height: Math.round(need) };
  }

  ctx.save();
  if (panel) {
    ctx.fillStyle = rgba(look.mid, 0.93);
    ctx.fillRect(area.x, area.y, area.width, area.height);
    ctx.fillStyle = gradient(ctx, 'linear', [0, area.y, 0, area.y + area.height], [
      { at: 0, color: rgba(look.ink, 0.07) },
      { at: 0.4, color: rgba(look.ink, 0) },
      { at: 1, color: rgba(look.deep, 0.35) },
    ]);
    ctx.fillRect(area.x, area.y, area.width, area.height);
    drawFrame(ctx, look, area);
  }

  // The header (panel mode only).
  let top = area.y;
  if (panel) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (options.crumb) {
      ctx.font = `${Math.round(14 * Math.min(sc, 1.4))}px ${DEFAULT_FONT}`;
      ctx.letterSpacing = '2px';
      ctx.fillStyle = look.dim;
      ctx.fillText(options.crumb.toUpperCase(), area.x + area.width / 2, area.y + 30);
    }
    ctx.letterSpacing = '1px';
    ctx.font = `600 ${Math.round(32 * Math.min(sc, 1.25))}px ${look.display}`;
    ctx.fillStyle = look.ink;
    ctx.fillText(fit(ctx, view.title.replace(/[.]$/, ''), area.width - 80), area.x + area.width / 2, area.y + (options.crumb ? 66 : 56));
    drawFlourish(ctx, look, area.x + area.width / 2, area.y + (options.crumb ? 80 : 70), area.width * 0.36);
    top = area.y + (options.crumb ? 96 : 86);
  }

  // Which rows are the list, and which are the quiet footer ("Say that again", "Where am I").
  const main = view.rows.map((row, index) => ({ row, index })).filter((e) => !isHelpRow(e.row));
  const foot = view.rows.map((row, index) => ({ row, index })).filter((e) => isHelpRow(e.row));
  const footH = foot.length > 0 ? Math.round(30 * Math.min(sc, 1.4)) : 0;
  const bottomPad = panel ? 80 * Math.min(sc, 1.3) + footH : footH + 4;
  const listTop = top + (panel ? 6 : 0);
  const listH = area.y + area.height - bottomPad - listTop;
  const rowH = Math.round((panel ? 34 : 40) * sc);
  const visible = Math.max(3, Math.floor(listH / rowH));
  const litPos = Math.max(0, main.findIndex((e) => e.index === view.lit));
  const first = main.length <= visible ? 0 : clamp(litPos - Math.floor(visible / 2), 0, main.length - visible);
  const shown = main.slice(first, first + visible);
  const font = Math.round((panel ? 20 : 24) * Math.min(sc, 1.6));
  const pad = 22;
  const cx = area.x + area.width / 2;

  const row = (e: { row: MenuRow; index: number }, y: number, h: number, small = false): void => {
    const r = e.row;
    const lit = e.index === view.lit;
    const px = small ? Math.round(font * 0.72) : font;
    const colour = lit ? look.accent : small ? look.dim : look.ink;
    ctx.font = `${lit ? '700' : '400'} ${px}px ${DEFAULT_FONT}`;
    ctx.letterSpacing = panel ? '0.4px' : '1.5px';
    ctx.textBaseline = 'middle';
    const mid = y + h / 2;
    const left = area.x + pad + 26;
    const right = area.x + area.width - pad - 26;
    let hitX = area.x + 8;
    let hitW = area.width - 16;
    let backTo: number | undefined;
    let textLeft = left;
    let textRight = right;

    if (r.kind === 'setting' && r.name !== undefined) {
      const value = options.shorten ? options.shorten(r) : (r.value ?? '');
      const arrows = lit ? 22 : 0;
      ctx.textAlign = 'left';
      ctx.fillStyle = colour;
      const nameW = Math.min(ctx.measureText(r.name).width, (right - left) * 0.56);
      ctx.fillText(fit(ctx, r.name, (right - left) * 0.56), left, mid);
      ctx.textAlign = 'right';
      ctx.fillStyle = lit ? look.accent : look.dim;
      const room = right - left - nameW - 24 - arrows * 2;
      const shownValue = fit(ctx, value, Math.max(60, room));
      ctx.fillText(shownValue, right - arrows, mid);
      const vw = ctx.measureText(shownValue).width;
      if (lit) {
        // Arrows say "this can change": ‹ and › in a small stroke, a shape and not only a colour.
        ctx.strokeStyle = look.accent;
        ctx.lineWidth = 2;
        const ax = right - arrows - vw - 12;
        const bx = right - 6;
        const s = px * 0.28;
        ctx.beginPath();
        ctx.moveTo(ax + s, mid - s * 1.4);
        ctx.lineTo(ax - s * 0.4, mid);
        ctx.lineTo(ax + s, mid + s * 1.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx - s, mid - s * 1.4);
        ctx.lineTo(bx + s * 0.4, mid);
        ctx.lineTo(bx - s, mid + s * 1.4);
        ctx.stroke();
        backTo = ax + 14;
      }
      textLeft = left;
      textRight = right;
    } else if (panel) {
      ctx.textAlign = small ? 'center' : 'left';
      ctx.fillStyle = colour;
      const text = fit(ctx, r.label, right - left);
      ctx.fillText(text, small ? cx : left, mid);
      textLeft = small ? cx - ctx.measureText(text).width / 2 : left;
      textRight = small ? cx + ctx.measureText(text).width / 2 : left + ctx.measureText(text).width;
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = colour;
      const text = fit(ctx, r.label, area.width - 90);
      ctx.fillText(text, cx, mid);
      const w = ctx.measureText(text).width;
      textLeft = cx - w / 2;
      textRight = cx + w / 2;
    }

    if (lit) {
      // The shape each side, a brighter colour (above), and an underline: three ways to tell, none of them colour alone.
      const g = Math.round(px * 1.05);
      const gx = panel && !small ? area.x + pad + 8 : textLeft - 24;
      const gy = panel && !small ? area.x + area.width - pad - 8 : textRight + 24;
      drawGlyph(ctx, look, Math.max(area.x + 14, gx), mid, g, look.accent, false);
      drawGlyph(ctx, look, Math.min(area.x + area.width - 14, gy), mid, g, look.accent, true);
      ctx.strokeStyle = look.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const ux0 = panel ? area.x + pad + 20 : textLeft;
      const ux1 = panel ? area.x + area.width - pad - 20 : textRight;
      ctx.moveTo(ux0, y + h - 3);
      ctx.lineTo(ux1, y + h - 3);
      ctx.stroke();
    }
    hits.push({ index: e.index, x: hitX, y, w: hitW, h, ...(backTo !== undefined ? { backTo } : {}) });
  };

  shown.forEach((e, i) => row(e, listTop + i * rowH, rowH));
  // More above, or below: a small chevron, so a long page is never mistaken for a short one.
  if (first > 0 || first + visible < main.length) {
    ctx.fillStyle = look.dim;
    const chev = (y: number, up: boolean): void => {
      ctx.beginPath();
      ctx.moveTo(area.x + area.width - 26, y + (up ? 5 : -5));
      ctx.lineTo(area.x + area.width - 20, y + (up ? -1 : 1));
      ctx.lineTo(area.x + area.width - 14, y + (up ? 5 : -5));
      ctx.closePath();
      ctx.fill();
    };
    if (first > 0) chev(listTop + 8, true);
    if (first + visible < main.length) chev(listTop + visible * rowH - 8, false);
  }

  // The quiet footer: the two spoken helps. Under a bare title column it spreads wider than the column.
  if (foot.length > 0) {
    const y = area.y + area.height - bottomPad + (panel ? 6 : 0);
    const spread = panel ? 0 : Math.max(0, 640 - area.width) / 2;
    const fx = area.x - spread;
    const slot = (area.width + spread * 2 - 16) / foot.length;
    foot.forEach((e, i) => {
      const lit = e.index === view.lit;
      ctx.save();
      ctx.font = `${lit ? '700' : '400'} ${Math.round(font * 0.72)}px ${DEFAULT_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.letterSpacing = '0.4px';
      ctx.fillStyle = lit ? look.accent : look.dim;
      const text = fit(ctx, e.row.label, slot - 40);
      const mx = fx + 8 + slot * i + slot / 2;
      ctx.fillText(text, mx, y + footH / 2);
      if (lit) {
        const w = ctx.measureText(text).width;
        ctx.strokeStyle = look.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx - w / 2, y + footH - 4);
        ctx.lineTo(mx + w / 2, y + footH - 4);
        ctx.stroke();
        drawGlyph(ctx, look, mx - w / 2 - 16, y + footH / 2, 14, look.accent, false);
        drawGlyph(ctx, look, mx + w / 2 + 16, y + footH / 2, 14, look.accent, true);
      }
      ctx.restore();
      hits.push({ index: e.index, x: fx + 8 + slot * i, y, w: slot, h: footH });
    });
  }

  // The help line and the keys, at the foot of a panel.
  if (panel) {
    const small = Math.round(15 * Math.min(sc, 1.5));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '0.3px';
    ctx.font = `${small}px ${DEFAULT_FONT}`;
    ctx.fillStyle = look.ink;
    if (options.help) {
      // Two lines at most, broken at a space, so a long help line is read in full and never cut.
      const lines = wrapWords(options.help, (s) => ctx.measureText(s).width, area.width - 60);
      const shown = lines.length > 2 ? [lines[0]!, fit(ctx, lines.slice(1).join(' '), area.width - 60)] : lines;
      const lh = small * 1.3;
      const last = area.y + area.height - 38 * Math.min(sc, 1.3) - 6;
      shown.forEach((l, i) => ctx.fillText(l, cx, last - (shown.length - 1 - i) * lh));
    }
    ctx.fillStyle = look.dim;
    ctx.font = `${Math.round(13 * Math.min(sc, 1.5))}px ${DEFAULT_FONT}`;
    const keys = ctx.measureText('Up and down choose.  Left and right change.  Enter selects.  Escape goes back.').width <= area.width - 40
      ? 'Up and down choose.  Left and right change.  Enter selects.  Escape goes back.'
      : 'Up, down: choose.  Left, right: change.  Enter: select.  Escape: back.';
    ctx.fillText(fit(ctx, keys, area.width - 40), cx, area.y + area.height - 16);
  }
  ctx.restore();
  return hits;
}

// ---- a backdrop for a game that has none -------------------------------------------------------

/**
 * A quiet night: a dim moon over three ranges of hills that drift at three speeds. A game gives its own scene
 * instead (the title screen takes any function); this is for a game made from the quickstart.
 */
export function drawDefaultBackdrop(ctx: Ctx, look: UiLook, nowMs: number, reduced: boolean): void {
  ctx.save();
  ctx.fillStyle = gradient(ctx, 'linear', [0, 0, 0, HEIGHT], [
    { at: 0, color: rgba(look.deep, 1) },
    { at: 0.7, color: look.mid },
    { at: 1, color: rgba(look.glow, 0.45) },
  ]);
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = gradient(ctx, 'radial', [700, 130, 4, 700, 130, 150], [
    { at: 0, color: rgba(look.ink, 0.95) },
    { at: 0.08, color: rgba(look.ink, 0.9) },
    { at: 0.09, color: rgba(look.glow, 0.28) },
    { at: 1, color: rgba(look.glow, 0) },
  ]);
  ctx.fillRect(500, 0, 400, 330);
  const t = reduced ? 0 : nowMs / 1000;
  const hills = [
    { y: 380, amp: 28, speed: 3, shade: 0.55 },
    { y: 430, amp: 34, speed: 7, shade: 0.75 },
    { y: 485, amp: 40, speed: 14, shade: 0.95 },
  ];
  hills.forEach((h, i) => {
    ctx.fillStyle = rgba(look.deep, h.shade);
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= WIDTH; x += 20) {
      const y = h.y + Math.sin((x + t * h.speed) / (90 + i * 50)) * h.amp * 0.5 + Math.sin((x + t * h.speed) / (37 + i * 20)) * h.amp * 0.18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}
