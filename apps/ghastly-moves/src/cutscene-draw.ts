import { themeFor, type Profile } from '@marrow/skeleton';
import { drawBoss, type BossPose } from './boss';
import { BANNER_PANEL, LETTER_TINT, type CutFrame, type Cutscene } from './cutscene';
import { clamp01, ease, hash, lerp, withAlpha, type Ctx } from './gfx';
import type { BossLook } from './stages';

// The boss cutscenes, drawn in code: the keeper's arrival, the title card with its name, and its words in a jagged,
// demonic lettering on a dark banner beside it. No font files: a heavy serif, bent letter by letter, with sharp
// thorns, a crack or a drip, a tint for each keeper and a dark glow behind. With Keep it simple or high contrast the
// words are in the plain face instead. Nothing here flashes: every glow rises and falls once.

const PLAIN = '"Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif';
const SERIF = '"Georgia", "Times New Roman", "Book Antiqua", serif';
const WIDTH = 960;
const HEIGHT = 540;

/** The plain face is used with Keep it simple and with high contrast: easy letters, the theme's own colours. */
export const plainLettering = (profile: Profile): boolean => profile.simple || profile.theme === 'high-contrast';

const widthOf = (ctx: Ctx, s: string, size: number): number => {
  const w = ctx.measureText?.(s)?.width;
  return typeof w === 'number' && Number.isFinite(w) ? w : s.length * size * 0.55;
};

export interface Lettering {
  size: number;
  tint: string;
  /** A number for the shape of each letter, so a keeper's words always look the same. */
  seed: number;
  nowMs: number;
  reducedMotion: boolean;
}

/** One letter's shape: how it leans, sits and stretches, and whether it has a thorn, a crack or a drip. */
function letterShape(i: number, seed: number, nowMs: number, calm: boolean): { rot: number; dy: number; sy: number; thorn: boolean; crack: boolean; drip: number } {
  const h = (k: number): number => hash(i * 7 + k, seed);
  // With motion the letters breathe very slowly (a 4 second sway); with reduced motion the jitter is fixed.
  const sway = calm ? 0 : Math.sin(nowMs / 700 + i * 1.3) * 0.025;
  return {
    rot: (h(1) - 0.5) * 0.16 + sway,
    dy: (h(2) - 0.5) * 0.1,
    sy: 1.06 + h(3) * 0.16,
    thorn: h(4) > 0.45,
    crack: h(5) > 0.62,
    drip: h(6) > 0.68 ? 0.18 + h(7) * 0.22 : 0,
  };
}

/** The width of a run of demonic letters, for laying it out. */
export function demonWidth(ctx: Ctx, text: string, size: number): number {
  ctx.font = `900 ${size}px ${SERIF}`;
  let w = 0;
  for (const ch of text) w += widthOf(ctx, ch, size) * 0.94 + size * 0.03;
  return w;
}

/** Draw `text` centred on `cx`, its baseline at `y`, in the demonic lettering. */
export function drawDemonText(ctx: Ctx, text: string, cx: number, y: number, o: Lettering): void {
  const size = o.size;
  ctx.save();
  ctx.font = `900 ${size}px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'miter'; // sharp corners on the outline: the serifs become spikes
  ctx.miterLimit = 4;
  let x = cx - demonWidth(ctx, text, size) / 2;
  ctx.font = `900 ${size}px ${SERIF}`;
  let i = 0;
  for (const ch of text) {
    const w = widthOf(ctx, ch, size) * 0.94;
    if (ch.trim() !== '') {
      const s = letterShape(i, o.seed, o.nowMs, o.reducedMotion);
      ctx.save();
      ctx.translate(x + w / 2, y + s.dy * size);
      ctx.rotate(s.rot);
      ctx.scale(0.94, s.sy);
      // The dark glow and a thick dark outline behind: the words stand well clear of anything behind them.
      ctx.shadowColor = 'rgba(0,0,0,0.95)';
      ctx.shadowBlur = size * 0.35;
      ctx.strokeStyle = '#050208';
      ctx.lineWidth = size * 0.2;
      ctx.strokeText(ch, -w / 2 / 0.94, 0);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'rgba(0,0,0,0)';
      // A thorn at the top of the letter, and a sharp heel at its foot.
      if (s.thorn) {
        ctx.fillStyle = o.tint;
        ctx.beginPath();
        ctx.moveTo(-w * 0.28, -size * 0.62);
        ctx.lineTo(-w * 0.12, -size * 0.92);
        ctx.lineTo(-w * 0.02, -size * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w * 0.1, 0);
        ctx.lineTo(w * 0.5, size * 0.1);
        ctx.lineTo(w * 0.3, -size * 0.06);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = o.tint;
      ctx.fillText(ch, -w / 2 / 0.94, 0);
      // A drip from the foot of the letter, the same tint.
      if (s.drip > 0) {
        const dx = (hash(i, o.seed + 9) - 0.5) * w * 0.5;
        const len = s.drip * size;
        ctx.beginPath();
        ctx.moveTo(dx - size * 0.05, -size * 0.02);
        ctx.quadraticCurveTo(dx - size * 0.03, len * 0.6, dx, len);
        ctx.quadraticCurveTo(dx + size * 0.03, len * 0.6, dx + size * 0.05, -size * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dx, len, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
      // A crack through the letter, in the banner's dark.
      if (s.crack) {
        ctx.strokeStyle = BANNER_PANEL;
        ctx.lineWidth = Math.max(1.5, size * 0.045);
        ctx.beginPath();
        ctx.moveTo(-w * 0.3, -size * 0.55);
        ctx.lineTo(-w * 0.02, -size * 0.36);
        ctx.lineTo(-w * 0.16, -size * 0.22);
        ctx.lineTo(w * 0.2, -size * 0.05);
        ctx.stroke();
      }
      ctx.restore();
    }
    x += w + size * 0.03;
    i += 1;
  }
  ctx.restore();
}

/** A jagged dark shape: a torn banner with points along its edges, the same every frame. */
function tornPanel(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, tail?: { x: number; y: number }): void {
  ctx.beginPath();
  const teeth = Math.max(4, Math.round(w / 38));
  ctx.moveTo(x, y);
  for (let i = 1; i <= teeth; i++) {
    ctx.lineTo(x + (w * i) / teeth - (w / teeth) * 0.5, y - 5 - hash(i, seed) * 8);
    ctx.lineTo(x + (w * i) / teeth, y);
  }
  const sides = 3;
  for (let i = 1; i <= sides; i++) {
    // The tail points at the keeper, out of the middle of the banner's right edge.
    if (tail && i === 2) {
      ctx.lineTo(x + w, y + (h * (i - 0.85)) / sides);
      ctx.lineTo(tail.x, tail.y);
      ctx.lineTo(x + w, y + (h * (i - 0.15)) / sides);
    } else ctx.lineTo(x + w + 6 + hash(i, seed + 1) * 8, y + (h * (i - 0.5)) / sides);
    ctx.lineTo(x + w, y + (h * i) / sides);
  }
  for (let i = teeth; i >= 1; i--) {
    const bx = x + (w * i) / teeth;
    ctx.lineTo(bx - (w / teeth) * 0.5, y + h + 5 + hash(i, seed + 2) * 8);
    ctx.lineTo(bx - w / teeth, y + h);
  }
  for (let i = sides; i >= 1; i--) {
    ctx.lineTo(x - 6 - hash(i, seed + 3) * 8, y + (h * (i - 0.5)) / sides);
    ctx.lineTo(x, y + (h * (i - 1)) / sides);
  }
  ctx.closePath();
}

/** Break text into lines no wider than max, at spaces. */
function wrapWords(text: string, width: (s: string) => number, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word;
    if (line && width(next) > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

const seedOf = (look: BossLook): number => ['pumpkin', 'skeleton', 'witch', 'knight', 'spider', 'wraith', 'vampire'].indexOf(look) + 3;

/** The size of a keeper's words: large enough to read, and larger with a bigger text size. */
export const bannerSize = (profile: Profile): number => Math.round(30 * Math.min(Math.max(1, profile.textScale), 1.6));

/**
 * The keeper's words on a torn dark banner, above and beside it, with a tail pointing at it. `head` is the top of the
 * keeper, in the picture. The banner is near black (BANNER_PANEL) at 94%, so the tint is well over 4.5 to 1 on it.
 */
export function drawBossBanner(ctx: Ctx, profile: Profile, cut: Cutscene, alpha: number, head: { x: number; y: number }, nowMs: number): void {
  if (alpha <= 0.001 || !cut.line) return;
  const plain = plainLettering(profile);
  const theme = themeFor(profile.theme, profile.palette);
  let size = bannerSize(profile);
  const room = 540;
  let lines: string[] = [cut.line];
  const measureAt = (s: string, px: number): number => {
    if (!plain) return demonWidth(ctx, s, px);
    ctx.font = `bold ${px}px ${PLAIN}`;
    return widthOf(ctx, s, px);
  };
  for (; size > 18; size -= 2) {
    const px = size;
    lines = wrapWords(cut.line, (s) => measureAt(s, px), room);
    if (lines.length <= 2 && lines.every((l) => measureAt(l, px) <= room)) break;
  }
  const lineH = size * (plain ? 1.3 : 1.45);
  const measure = (s: string): number => measureAt(s, size);
  const w = Math.min(room, Math.max(...lines.map(measure))) + 56;
  const h = lines.length * lineH + 30;
  // Left of the keeper, under the title card and over the ghost's head, its tail pointing at the keeper's face.
  const x = Math.max(24, Math.min(head.x - 120 - w, WIDTH - w - 24));
  const y = Math.min(318 - h, Math.max(196, head.y + 40 - h / 2));
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  const tail = { x: Math.min(head.x - 50, x + w + 70), y: Math.max(y + 6, Math.min(y + h - 6, head.y + 50)) };
  tornPanel(ctx, x, y, w, h, seedOf(cut.look), tail);
  ctx.fillStyle = plain ? theme.panel : withAlpha(BANNER_PANEL, 0.94);
  ctx.fill();
  ctx.strokeStyle = plain ? theme.line : withAlpha(LETTER_TINT[cut.look], 0.55);
  ctx.lineWidth = plain ? 3 : 2;
  ctx.stroke();
  lines.forEach((line, i) => {
    const by = y + 15 + lineH * (i + 0.72);
    if (plain) {
      ctx.font = `bold ${size}px ${PLAIN}`;
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(line, x + w / 2, by, room);
    } else {
      drawDemonText(ctx, line, x + w / 2, by, { size, tint: LETTER_TINT[cut.look], seed: seedOf(cut.look) * 10 + i, nowMs, reducedMotion: profile.reducedMotion });
    }
  });
  ctx.restore();
}

/** The title card: the keeper's name, big, on a slanted torn plaque, with where it keeps the light above it. */
export function drawTitleCard(ctx: Ctx, profile: Profile, cut: Cutscene, alpha: number, nowMs: number): void {
  if (alpha <= 0.001) return;
  const plain = plainLettering(profile);
  const theme = themeFor(profile.theme, profile.palette);
  const scale = Math.min(Math.max(1, profile.textScale), 1.4);
  const size = Math.round(54 * scale);
  const cx = 330;
  const cy = 132;
  // It lands: a little larger, settling to its size. Still with reduced motion.
  const grow = profile.reducedMotion ? 1 : lerp(1.18, 1, ease(alpha));
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(cx, cy);
  ctx.rotate(profile.reducedMotion || plain ? 0 : -0.045);
  ctx.scale(grow, grow);
  const name = cut.name.toUpperCase();
  ctx.font = `bold ${size}px ${PLAIN}`;
  const nameW = plain ? widthOf(ctx, name, size) : demonWidth(ctx, name, size);
  const w = Math.min(560, nameW + 70);
  const h = size * 1.9;
  tornPanel(ctx, -w / 2, -h / 2, w, h, seedOf(cut.look) + 40);
  ctx.fillStyle = plain ? theme.panel : withAlpha(BANNER_PANEL, 0.95);
  ctx.fill();
  ctx.strokeStyle = plain ? theme.line : LETTER_TINT[cut.look];
  ctx.lineWidth = 3;
  ctx.stroke();
  const small = Math.round(17 * scale);
  ctx.font = `bold ${small}px ${PLAIN}`;
  ctx.fillStyle = plain ? theme.text : '#f4ecdf';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const place = /^the /i.test(cut.place) ? cut.place : `the ${cut.place}`;
  ctx.fillText(`KEEPER OF ${place.toUpperCase()}`, 0, -h / 2 + small + 10, w - 30);
  if (plain) {
    ctx.font = `bold ${size}px ${PLAIN}`;
    ctx.fillStyle = theme.text;
    ctx.fillText(name, 0, h / 2 - size * 0.42, w - 30);
  } else {
    // Shrink a long name to fit the plaque.
    const fit = Math.min(size, Math.floor((size * (w - 40)) / Math.max(1, nameW)));
    drawDemonText(ctx, name, 0, h / 2 - size * 0.42, { size: fit, tint: LETTER_TINT[cut.look], seed: seedOf(cut.look) * 13, nowMs, reducedMotion: profile.reducedMotion });
  }
  ctx.restore();
}

/** The black bars at the top and foot of the picture while a scene plays. */
export function drawBars(ctx: Ctx, bars: number): void {
  if (bars <= 0.001) return;
  const h = 46 * ease(bars);
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH, h);
  ctx.fillRect(0, HEIGHT - h, WIDTH, h);
  ctx.restore();
}

/** Where the top of each keeper is, from its feet: the banner's tail points there. */
export const HEAD_ABOVE = 250;

/**
 * The keeper in its scene. The entrance moves it in (each keeper its own way); the turn at half health staggers it,
 * cracks glowing; the fall plays its defeat pose. With reduced motion the keeper is simply there, in the end pose.
 */
export function drawCutBoss(ctx: Ctx, cut: Cutscene, f: CutFrame, u: number, x: number, groundY: number, base: BossPose): void {
  const a = ease(f.arrive);
  const calm = base.reducedMotion;
  if (cut.kind === 'phase') {
    const hurt = Math.max(0.35, 1 - u * 0.8);
    drawBoss(ctx, cut.look, x, groundY, { ...base, hurt, laughing: 0, throwing: 0 });
    drawCracks(ctx, x, groundY, f.glow, LETTER_TINT[cut.look], seedOf(cut.look));
    if (!calm && u < 0.55) drawRoar(ctx, x, groundY - HEAD_ABOVE + 60, 1 - u / 0.55);
    return;
  }
  if (cut.kind === 'defeat') {
    drawBoss(ctx, cut.look, x, groundY, { ...base, down: calm ? 1 : ease(clamp01((u - 0.05) / 0.8)), hurt: Math.max(0, 1 - u * 1.4), laughing: 0, throwing: 0 });
    drawCracks(ctx, x, groundY, f.glow, LETTER_TINT[cut.look], seedOf(cut.look));
    return;
  }
  const pose: BossPose = { ...base, laughing: f.banner > 0.2 ? 1 : 0, hurt: 0, throwing: 0 };
  const left = 1 - a;
  ctx.save();
  switch (cut.look) {
    case 'pumpkin':
    case 'witch': {
      // Up out of the ground (the vines, or her mound): hidden below the ground line until it rises.
      ctx.beginPath();
      ctx.rect(x - 260, 0, 520, groundY + 6);
      ctx.clip();
      drawBoss(ctx, cut.look, x, groundY + left * 300, pose);
      ctx.restore();
      ctx.save();
      drawVines(ctx, x, groundY, cut.look === 'pumpkin' ? '#3f7a2c' : '#4d7d3a', a, f.arrive >= 1 ? 1 - clamp01((u - 0.5) / 0.3) : 1);
      break;
    }
    case 'skeleton': {
      ctx.globalAlpha = clamp01((a - 0.55) / 0.45);
      drawBoss(ctx, cut.look, x, groundY, pose);
      ctx.globalAlpha = 1;
      drawBones(ctx, x, groundY, a);
      break;
    }
    case 'knight': {
      // Stamping in from the right, each stamp a step.
      const step = calm ? 0 : Math.abs(Math.sin(a * Math.PI * 3)) * 16 * left;
      drawBoss(ctx, cut.look, x + left * 340, groundY - step, pose);
      break;
    }
    case 'spider': {
      const drop = left * 430;
      ctx.strokeStyle = 'rgba(233, 226, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, groundY - 200 - drop);
      ctx.stroke();
      drawBoss(ctx, cut.look, x, groundY - drop, pose);
      break;
    }
    case 'wraith': {
      // Out of the dark: a pool of shadow, and the wraith rising from it, faint at first.
      ctx.fillStyle = 'rgba(4, 8, 16, 0.65)';
      ctx.beginPath();
      ctx.ellipse(x, groundY, 170 * (0.6 + 0.4 * a), 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = clamp01(a * 1.2);
      ctx.translate(x, groundY);
      ctx.scale(1, lerp(0.25, 1, a));
      ctx.translate(-x, -groundY);
      drawBoss(ctx, cut.look, x, groundY, pose);
      break;
    }
    case 'vampire': {
      drawBoss(ctx, cut.look, x + left * 260, groundY - left * 230, pose);
      drawBats(ctx, x + left * 260, groundY - 150 - left * 230, a, base.nowMs, calm);
      break;
    }
  }
  ctx.restore();
  if (f.glow > 0.01) drawArrivalGlow(ctx, x, groundY, f.glow, LETTER_TINT[cut.look]);
}

/** Glowing cracks over the keeper's body: they flare once as it is hurt, then fade. */
function drawCracks(ctx: Ctx, x: number, groundY: number, glow: number, tint: string, seed: number): void {
  if (glow <= 0.01) return;
  ctx.save();
  ctx.strokeStyle = withAlpha(tint, 0.85 * glow);
  ctx.shadowColor = withAlpha(tint, 0.8 * glow);
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    let cx = x - 60 + hash(k, seed) * 120;
    let cy = groundY - 220 + hash(k, seed + 1) * 140;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let j = 0; j < 4; j++) {
      cx += (hash(k * 5 + j, seed + 2) - 0.5) * 40;
      cy += 12 + hash(k * 5 + j, seed + 3) * 16;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** A roar: lines that burst out from the keeper's head and die away. */
function drawRoar(ctx: Ctx, x: number, y: number, left: number): void {
  ctx.save();
  ctx.strokeStyle = `rgba(255, 244, 230, ${0.55 * left})`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const r0 = 70 + (1 - left) * 40;
  for (let i = 0; i < 9; i++) {
    const ang = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0);
    ctx.lineTo(x + Math.cos(ang) * (r0 + 34), y + Math.sin(ang) * (r0 + 34));
    ctx.stroke();
  }
  ctx.restore();
}

/** The vines that burst up round the keeper as it rises, then sink back. */
function drawVines(ctx: Ctx, x: number, groundY: number, colour: string, grow: number, keep: number): void {
  if (keep <= 0.01) return;
  ctx.globalAlpha = clamp01(keep);
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bx = x + side * (40 + hash(i, 61) * 110);
    const len = (80 + hash(i, 62) * 120) * Math.sin(Math.PI * Math.min(1, grow * 1.1) * 0.5 + 0.0001);
    ctx.lineWidth = 7 - i * 0.5;
    ctx.beginPath();
    ctx.moveTo(bx, groundY + 4);
    ctx.quadraticCurveTo(bx + side * 30, groundY - len * 0.6, bx + side * (10 + hash(i, 63) * 40), groundY - len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** The scatter of bones that flies together into the Bone Warden. */
function drawBones(ctx: Ctx, x: number, groundY: number, a: number): void {
  const fade = 1 - clamp01((a - 0.7) / 0.3);
  if (fade <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.strokeStyle = '#efe8d8';
  ctx.fillStyle = '#efe8d8';
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const fx = x + (hash(i, 71) - 0.5) * 520;
    const fy = groundY - hash(i, 72) * 30;
    const tx = x + (hash(i, 73) - 0.5) * 90;
    const ty = groundY - 40 - hash(i, 74) * 190;
    const bx = lerp(fx, tx, a);
    const by = lerp(fy, ty, a) - Math.sin(a * Math.PI) * 60;
    const ang = (1 - a) * (hash(i, 75) * 6) + hash(i, 76);
    const half = 14 + hash(i, 77) * 8;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(bx - Math.cos(ang) * half, by - Math.sin(ang) * half);
    ctx.lineTo(bx + Math.cos(ang) * half, by + Math.sin(ang) * half);
    ctx.stroke();
    for (const e of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(bx + e * Math.cos(ang) * half, by + e * Math.sin(ang) * half, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Bats swirling round Count Vexar as he sweeps down: they scatter as he lands. Still, and few, with reduced motion. */
function drawBats(ctx: Ctx, x: number, y: number, a: number, nowMs: number, calm: boolean): void {
  const keep = 1 - clamp01((a - 0.6) / 0.4);
  if (keep <= 0.01) return;
  ctx.save();
  ctx.fillStyle = `rgba(20, 6, 12, ${0.9 * keep})`;
  ctx.strokeStyle = `rgba(192, 57, 43, ${0.7 * keep})`;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const turn = calm ? 0 : nowMs / 900;
    const ang = (i / 12) * Math.PI * 2 + turn + a * 3;
    const r = 90 + hash(i, 81) * 70 + a * 80;
    const bx = x + Math.cos(ang) * r;
    const by = y + Math.sin(ang) * r * 0.55;
    const flap = calm ? 0.5 : (Math.sin(nowMs / 160 + i) + 1) / 2; // about one beat of the wings a second: a flutter, not a flash
    const span = 16 + hash(i, 82) * 8;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - span * 0.5, by - 10 * flap - 4, bx - span, by - 2);
    ctx.quadraticCurveTo(bx - span * 0.5, by + 2, bx, by + 5);
    ctx.quadraticCurveTo(bx + span * 0.5, by + 2, bx + span, by - 2);
    ctx.quadraticCurveTo(bx + span * 0.5, by - 10 * flap - 4, bx, by);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** A soft glow behind the keeper as it lands: one rise and fall. */
function drawArrivalGlow(ctx: Ctx, x: number, groundY: number, glow: number, tint: string): void {
  ctx.save();
  ctx.globalAlpha = 0.35 * clamp01(glow);
  const g = ctx.createRadialGradient?.(x, groundY - 130, 20, x, groundY - 130, 260);
  if (g?.addColorStop) {
    g.addColorStop(0, withAlpha(tint, 0.6));
    g.addColorStop(1, withAlpha(tint, 0));
    ctx.fillStyle = g;
  } else ctx.fillStyle = withAlpha(tint, 0.2);
  ctx.fillRect(x - 280, groundY - 400, 560, 420);
  ctx.restore();
}
