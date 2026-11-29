import { drawGhost } from '../art';
import { hash, linear, radial, withAlpha, type Ctx } from '../gfx';
import type { BossLook } from '../stages';

// The story map's art: dark ink-wash paper with grain, stains and fold lines; an inked coast, river,
// ridge, hills and forest; a little ink drawing of each place; a compass rose and an engraved title
// cartouche. The static parts are painted once into an offscreen layer (see map.ts). All original shapes.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapPalette {
  flat: boolean;
  paper: string;
  paperEdge: string;
  ink: string;
  /** Faint ink, for hatching and texture only (never for words). */
  inkSoft: string;
  water: string;
  plate: string;
  plateText: string;
  plateMuted: string;
  lantern: string;
  road: string;
  focus: string;
  card: string;
  cardEdge: string;
  cardInk: string;
  cardMuted: string;
  wax: string;
  waxInk: string;
}

export function mapPalette(flat: boolean, focus: string): MapPalette {
  if (flat) {
    return {
      flat,
      paper: '#000000',
      paperEdge: '#000000',
      ink: '#ffffff',
      inkSoft: '#ffffff',
      water: '#000000',
      plate: '#000000',
      plateText: '#ffffff',
      plateMuted: '#ffffff',
      lantern: '#ffd000',
      road: '#ffffff',
      focus,
      card: '#000000',
      cardEdge: '#ffffff',
      cardInk: '#ffffff',
      cardMuted: '#ffffff',
      wax: '#000000',
      waxInk: '#ffffff',
    };
  }
  return {
    flat,
    paper: '#2c2e44',
    paperEdge: '#121220',
    ink: '#e6dcc2',
    inkSoft: 'rgba(230, 220, 194, 0.42)',
    water: '#1b2440',
    plate: '#120f18',
    plateText: '#f5ecd6',
    plateMuted: '#d2c4a2',
    lantern: '#ffb347',
    road: '#f0c87a',
    focus,
    card: '#e8d9b5',
    cardEdge: '#a88d5c',
    cardInk: '#2a1e12',
    cardMuted: '#5a4630',
    wax: '#9c1f22',
    waxInk: '#f6dc9c',
  };
}

const TAU = Math.PI * 2;

function stroke(c: Ctx, colour: string, width: number): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke();
}

// ---- paper -------------------------------------------------------------------------------

/** Paper: ink wash, stains, fibres, folds, a vignette and an inked double border with corner flourishes. */
export function paintPaper(c: Ctx, width: number, height: number, pal: MapPalette): void {
  c.fillStyle = pal.flat
    ? '#000000'
    : radial(c, width / 2, height * 0.45, 40, width * 0.68, [
        { at: 0, colour: '#36384f' },
        { at: 0.55, colour: '#282a3e' },
        { at: 1, colour: '#131322' },
      ]);
  c.fillRect(0, 0, width, height);
  if (!pal.flat) {
    // Stains, light and dark, like ink wash that dried unevenly.
    for (let i = 0; i < 70; i++) {
      const x = hash(i, 1) * width;
      const y = hash(i, 2) * height;
      const r = 24 + hash(i, 3) * 110;
      const light = hash(i, 4) > 0.5;
      c.fillStyle = radial(c, x, y, 0, r, [
        { at: 0, colour: light ? 'rgba(90, 94, 128, 0.07)' : 'rgba(4, 4, 10, 0.09)' },
        { at: 1, colour: 'rgba(0, 0, 0, 0)' },
      ]);
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    }
    // Fibres and specks.
    for (let i = 0; i < 1600; i++) {
      const x = hash(i, 11) * width;
      const y = hash(i, 12) * height;
      const a = hash(i, 13) * Math.PI;
      const l = 1 + hash(i, 14) * 5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      c.strokeStyle = hash(i, 15) > 0.55 ? `rgba(220, 210, 190, ${0.03 + hash(i, 16) * 0.06})` : `rgba(0, 0, 0, ${0.05 + hash(i, 16) * 0.1})`;
      c.lineWidth = 1;
      c.stroke();
    }
    // Two folds, the way a map is kept in a pocket.
    for (const fx of [width / 3, (width * 2) / 3]) {
      c.fillStyle = linear(c, fx - 6, 0, fx + 6, 0, [
        { at: 0, colour: 'rgba(0, 0, 0, 0)' },
        { at: 0.5, colour: 'rgba(0, 0, 0, 0.14)' },
        { at: 0.55, colour: 'rgba(200, 200, 230, 0.05)' },
        { at: 1, colour: 'rgba(0, 0, 0, 0)' },
      ]);
      c.fillRect(fx - 6, 0, 12, height);
    }
    c.fillStyle = linear(c, 0, height / 2 - 6, 0, height / 2 + 6, [
      { at: 0, colour: 'rgba(0, 0, 0, 0)' },
      { at: 0.5, colour: 'rgba(0, 0, 0, 0.12)' },
      { at: 0.55, colour: 'rgba(200, 200, 230, 0.04)' },
      { at: 1, colour: 'rgba(0, 0, 0, 0)' },
    ]);
    c.fillRect(0, height / 2 - 6, width, 12);
    // Vignette.
    c.fillStyle = radial(c, width / 2, height / 2, height * 0.35, width * 0.62, [
      { at: 0, colour: 'rgba(0, 0, 0, 0)' },
      { at: 1, colour: 'rgba(0, 0, 0, 0.6)' },
    ]);
    c.fillRect(0, 0, width, height);
  }
  // Border.
  c.strokeStyle = withAlpha(pal.flat ? '#ffffff' : '#e6dcc2', pal.flat ? 1 : 0.7);
  c.lineWidth = 2;
  c.strokeRect(7, 7, width - 14, height - 14);
  c.strokeStyle = withAlpha(pal.flat ? '#ffffff' : '#e6dcc2', pal.flat ? 1 : 0.4);
  c.lineWidth = 1;
  c.strokeRect(12, 12, width - 24, height - 24);
  for (const [cx, cy, sx, sy] of [
    [12, 12, 1, 1],
    [width - 12, 12, -1, 1],
    [12, height - 12, 1, -1],
    [width - 12, height - 12, -1, -1],
  ] as const) {
    c.beginPath();
    c.moveTo(cx, cy + sy * 22);
    c.quadraticCurveTo(cx + sx * 4, cy + sy * 4, cx + sx * 22, cy);
    c.moveTo(cx + sx * 6, cy + sy * 16);
    c.arc(cx + sx * 10, cy + sy * 10, 4, 0, TAU);
    stroke(c, withAlpha(pal.flat ? '#ffffff' : '#e6dcc2', 0.7), 1.2);
  }
}

// ---- terrain -----------------------------------------------------------------------------

/** A point on the world, from shares of its width and height. */
export const at = (w: Rect, u: number, v: number): [number, number] => [w.x + u * w.w, w.y + v * w.h];

export function pine(c: Ctx, x: number, y: number, h: number, pal: MapPalette, fill = true): void {
  const w = h * 0.42;
  c.beginPath();
  c.moveTo(x, y - h);
  c.lineTo(x + w * 0.55, y - h * 0.55);
  c.lineTo(x + w * 0.3, y - h * 0.55);
  c.lineTo(x + w, y - h * 0.12);
  c.lineTo(x - w, y - h * 0.12);
  c.lineTo(x - w * 0.3, y - h * 0.55);
  c.lineTo(x - w * 0.55, y - h * 0.55);
  c.closePath();
  if (fill) {
    c.fillStyle = pal.flat ? '#000000' : '#202235';
    c.fill();
  }
  stroke(c, pal.ink, 1.1);
  c.beginPath();
  c.moveTo(x, y - h * 0.12);
  c.lineTo(x, y);
  stroke(c, pal.ink, 1.1);
  if (!pal.flat) {
    // Hatching on the shaded side.
    c.beginPath();
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      c.moveTo(x + w * 0.15, y - h * (0.15 + t * 0.35));
      c.lineTo(x + w * (0.85 - t * 0.5), y - h * (0.18 + t * 0.3));
    }
    stroke(c, pal.inkSoft, 0.8);
  }
}

function tuft(c: Ctx, x: number, y: number, pal: MapPalette): void {
  c.beginPath();
  c.moveTo(x - 4, y);
  c.quadraticCurveTo(x - 3, y - 4, x - 5, y - 6);
  c.moveTo(x, y);
  c.lineTo(x, y - 6);
  c.moveTo(x + 4, y);
  c.quadraticCurveTo(x + 3, y - 4, x + 5, y - 6);
  stroke(c, pal.inkSoft, 0.9);
}

function graveCross(c: Ctx, x: number, y: number, pal: MapPalette): void {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - 10);
  c.moveTo(x - 3.5, y - 7);
  c.lineTo(x + 3.5, y - 7);
  stroke(c, pal.ink, 1.2);
  c.beginPath();
  c.ellipse(x, y, 5, 1.5, 0, 0, TAU);
  stroke(c, pal.inkSoft, 0.8);
}

export function bat(c: Ctx, x: number, y: number, s: number, colour: string): void {
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x - 4 * s, y - 4 * s, x - 9 * s, y - 2 * s);
  c.quadraticCurveTo(x - 7 * s, y, x - 6 * s, y + 2 * s);
  c.quadraticCurveTo(x - 3 * s, y, x, y + 2 * s);
  c.quadraticCurveTo(x + 3 * s, y, x + 6 * s, y + 2 * s);
  c.quadraticCurveTo(x + 7 * s, y, x + 9 * s, y - 2 * s);
  c.quadraticCurveTo(x + 4 * s, y - 4 * s, x, y);
  c.fillStyle = colour;
  c.fill();
}

/** The river as a polyline, top to bottom. */
export function riverLine(w: Rect): [number, number][] {
  const pts: [number, number][] = [];
  const ctrl: [number, number][] = [
    [0.64, -0.02],
    [0.57, 0.22],
    [0.65, 0.5],
    [0.6, 1.02],
  ];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const m = 1 - t;
    const u = m * m * m * ctrl[0]![0] + 3 * m * m * t * ctrl[1]![0] + 3 * m * t * t * ctrl[2]![0] + t * t * t * ctrl[3]![0];
    const v = m * m * m * ctrl[0]![1] + 3 * m * m * t * ctrl[1]![1] + 3 * m * t * t * ctrl[2]![1] + t * t * t * ctrl[3]![1];
    pts.push(at(w, u, v));
  }
  return pts;
}

export interface TerrainOptions {
  /** Places where nothing else is drawn: nodes and their labels, the cartouche, the items tab, the compass. */
  keepOut: Rect[];
  /** Where the road crosses the river, for the bridge. */
  bridges: { x: number; y: number; angle: number }[];
}

const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export function paintTerrain(c: Ctx, w: Rect, pal: MapPalette, o: TerrainOptions): void {
  const free = (x: number, y: number): boolean => !o.keepOut.some((r) => inside(r, x, y));
  // The coast and the sea along the bottom.
  // The sea runs the whole width of the sheet, inside its border.
  c.save();
  c.beginPath();
  c.rect(13, 13, 934, 514);
  c.clip();
  const coast: [number, number][] = [];
  const u0 = (13 - w.x) / w.w;
  const u1 = (947 - w.x) / w.w;
  for (let i = 0; i <= 64; i++) {
    const u = u0 + (i / 64) * (u1 - u0);
    const v = 0.93 + Math.sin(u * 9.0) * 0.012 + Math.sin(u * 23 + 1) * 0.006 - Math.max(0, u - 0.85) * 0.12;
    coast.push(at(w, u, v));
  }
  c.beginPath();
  coast.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.lineTo(947, 540);
  c.lineTo(13, 540);
  c.closePath();
  c.fillStyle = pal.flat ? '#000000' : withAlpha(pal.water, 0.85);
  c.fill();
  c.beginPath();
  coast.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  stroke(c, pal.ink, 1.6);
  c.beginPath();
  coast.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y + 5) : c.lineTo(x, y + 5)));
  stroke(c, pal.inkSoft, 1);
  for (let i = 0; i < 36; i++) {
    const x = 20 + hash(i, 41) * 920;
    const y = w.y + w.h * (0.98 + hash(i, 42) * 0.2);
    c.beginPath();
    c.moveTo(x - 6, y);
    c.quadraticCurveTo(x - 3, y - 3, x, y);
    c.quadraticCurveTo(x + 3, y - 3, x + 6, y);
    stroke(c, pal.inkSoft, 1);
  }
  c.restore();

  // The river, a double inked line with ripples.
  const river = riverLine(w);
  const trace = (): void => {
    c.beginPath();
    river.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  };
  trace();
  stroke(c, pal.flat ? '#ffffff' : 'rgba(230, 220, 194, 0.8)', 10.5);
  trace();
  stroke(c, pal.flat ? '#000000' : pal.water, 8);
  for (let i = 3; i < river.length - 3; i += 3) {
    const [x, y] = river[i]!;
    const [nx, ny] = river[i + 1]!;
    const a = Math.atan2(ny - y, nx - x);
    c.beginPath();
    c.moveTo(x - Math.cos(a) * 3, y - Math.sin(a) * 3 + (i % 2 ? 2 : -2));
    c.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3 + (i % 2 ? 2 : -2));
    stroke(c, pal.inkSoft, 1);
  }
  // Bridges where the road crosses.
  for (const b of o.bridges) {
    c.save();
    c.translate(b.x, b.y);
    c.rotate(b.angle);
    c.fillStyle = pal.flat ? '#000000' : '#3a3346';
    c.fillRect(-10, -6, 20, 12);
    c.beginPath();
    c.moveTo(-11, -6);
    c.lineTo(11, -6);
    c.moveTo(-11, 6);
    c.lineTo(11, 6);
    stroke(c, pal.ink, 1.6);
    c.beginPath();
    for (let i = -8; i <= 8; i += 4) {
      c.moveTo(i, -6);
      c.lineTo(i, 6);
    }
    stroke(c, pal.inkSoft, 0.8);
    c.restore();
  }

  // The ridge along the top, hatched on the shaded side.
  const peaks: [number, number, number][] = [
    [0.5, 0.2, 0.07],
    [0.56, 0.17, 0.11],
    [0.62, 0.2, 0.08],
    [0.69, 0.16, 0.12],
    [0.76, 0.21, 0.07],
  ];
  for (const [u, v, hgt] of peaks) {
    const [x, y] = at(w, u, v);
    const ph = hgt * w.h;
    const pw = ph * 1.1;
    if (!free(x, y - ph / 2)) continue;
    c.beginPath();
    c.moveTo(x - pw, y);
    c.quadraticCurveTo(x - pw * 0.4, y - ph * 0.6, x, y - ph);
    c.quadraticCurveTo(x + pw * 0.45, y - ph * 0.55, x + pw, y);
    c.fillStyle = pal.flat ? '#000000' : '#252738';
    c.fill();
    stroke(c, pal.ink, 1.3);
    c.beginPath();
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      c.moveTo(x + pw * t * 0.18, y - ph * (1 - t * 0.9));
      c.lineTo(x + pw * (0.25 + t * 0.55), y - ph * (0.62 - t * 0.6));
    }
    stroke(c, pal.inkSoft, 0.9);
    // A cap of snow-light at the peak.
    c.beginPath();
    c.moveTo(x - pw * 0.2, y - ph * 0.72);
    c.quadraticCurveTo(x - pw * 0.1, y - ph * 0.9, x, y - ph);
    c.lineTo(x + pw * 0.18, y - ph * 0.78);
    stroke(c, pal.ink, 1);
  }

  // The manor's hill: nested contour lines with hatching.
  const [hx, hy] = at(w, 0.91, 0.24);
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(hx, hy + i * 6, 46 + i * 18, 16 + i * 7, 0, Math.PI * 1.02, Math.PI * 1.98);
    stroke(c, i === 0 ? pal.ink : pal.inkSoft, i === 0 ? 1.3 : 1);
  }

  // Forest and scattered trees, never over a place, its label or the river.
  const zones: [number, number, number, number, number][] = [
    [0.28, 0.55, 0.54, 0.66, 30],
    [0.44, 0.84, 0.58, 0.9, 10],
    [0.0, 0.28, 0.08, 0.64, 12],
    [0.7, 0.52, 0.78, 0.66, 9],
    [0.93, 0.44, 1.0, 0.7, 9],
    [0.34, 0.24, 0.46, 0.34, 8],
  ];
  const trees: [number, number, number][] = [];
  zones.forEach(([u0, v0, u1, v1, n], z) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = at(w, u0 + hash(i, 50 + z) * (u1 - u0), v0 + hash(i, 60 + z) * (v1 - v0));
      const near = river.some(([rx, ry]) => Math.abs(rx - x) < 14 && Math.abs(ry - y) < 14);
      if (!near && free(x, y) && free(x, y - 14)) trees.push([x, y, 11 + hash(i, 70 + z) * 9]);
    }
  });
  trees.sort((a, b) => a[1] - b[1]).forEach(([x, y, h]) => pine(c, x, y, h, pal));

  // Graves by the crypt.
  for (let i = 0; i < 6; i++) {
    const [x, y] = at(w, 0.07 + hash(i, 81) * 0.1, 0.4 + hash(i, 82) * 0.14);
    if (free(x, y)) graveCross(c, x, y, pal);
  }
  // Grass tufts in the open ground.
  for (let i = 0; i < 46; i++) {
    const [x, y] = at(w, hash(i, 91), 0.3 + hash(i, 92) * 0.6);
    const near = river.some(([rx, ry]) => Math.abs(rx - x) < 12 && Math.abs(ry - y) < 12);
    if (!near && free(x, y)) tuft(c, x, y, pal);
  }
  // Bats over the manor.
  if (!pal.flat) {
    const [bx, by] = at(w, 0.8, 0.07);
    bat(c, bx, by, 0.9, pal.inkSoft);
    bat(c, bx + 24, by + 10, 0.6, pal.inkSoft);
  }
}

// ---- the places, in ink ---------------------------------------------------------------------

/** A little ink drawing of a place, standing on (x, y), about 46 px wide at s = 1. */
export function drawPlace(c: Ctx, id: number, x: number, y: number, s: number, pal: { ink: string; fill: string; glow: string; soft: string }): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const lw = 1.3;
  const fillStroke = (): void => {
    c.fillStyle = pal.fill;
    c.fill();
    stroke(c, pal.ink, lw);
  };
  switch (id) {
    case 1: {
      // Pumpkin patch: three pumpkins on a mound, a curling vine, a little scarecrow behind.
      c.beginPath();
      c.moveTo(14, -6);
      c.lineTo(14, -30);
      c.moveTo(6, -24);
      c.lineTo(22, -24);
      stroke(c, pal.ink, lw);
      c.beginPath();
      c.arc(14, -32, 3.5, 0, TAU);
      fillStroke();
      c.beginPath();
      c.moveTo(9, -35);
      c.lineTo(19, -35);
      c.lineTo(14, -40);
      c.closePath();
      fillStroke();
      c.beginPath();
      c.moveTo(-24, 0);
      c.quadraticCurveTo(0, -10, 24, 0);
      stroke(c, pal.ink, lw);
      for (const [px, py, r] of [
        [-12, -6, 7],
        [3, -7, 8.5],
        [-1, -1, 5],
      ] as const) {
        c.beginPath();
        c.ellipse(px, py, r * 1.15, r, 0, 0, TAU);
        c.fillStyle = pal.glow;
        c.fill();
        stroke(c, pal.ink, lw);
        c.beginPath();
        c.moveTo(px, py - r);
        c.quadraticCurveTo(px - r * 0.5, py, px, py + r);
        c.moveTo(px, py - r);
        c.quadraticCurveTo(px + r * 0.5, py, px, py + r);
        c.moveTo(px, py - r);
        c.lineTo(px + 1.5, py - r - 3);
        stroke(c, pal.ink, 0.9);
      }
      c.beginPath();
      c.moveTo(-22, -2);
      c.bezierCurveTo(-26, -10, -18, -14, -20, -8);
      stroke(c, pal.ink, 0.9);
      break;
    }
    case 2: {
      // Crypt steps: a small mausoleum with a pediment, two columns, a dark door, steps below.
      c.beginPath();
      c.moveTo(-16, -8);
      c.lineTo(-16, -26);
      c.lineTo(16, -26);
      c.lineTo(16, -8);
      c.closePath();
      fillStroke();
      c.beginPath();
      c.moveTo(-19, -26);
      c.lineTo(0, -38);
      c.lineTo(19, -26);
      c.closePath();
      fillStroke();
      c.beginPath();
      c.moveTo(-6, -8);
      c.lineTo(-6, -18);
      c.arc(0, -18, 6, Math.PI, 0);
      c.lineTo(6, -8);
      c.closePath();
      c.fillStyle = pal.ink;
      c.fill();
      c.beginPath();
      c.moveTo(-12, -9);
      c.lineTo(-12, -25);
      c.moveTo(12, -9);
      c.lineTo(12, -25);
      stroke(c, pal.ink, 2.2);
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.rect(-18 - i * 3, -8 + i * 2.7, 36 + i * 6, 2.7);
        fillStroke();
      }
      c.beginPath();
      c.arc(0, -31, 2, 0, TAU);
      stroke(c, pal.ink, 1);
      break;
    }
    case 3: {
      // Whispering woods: a stand of pines, the tallest in the middle.
      const tree = (tx: number, h: number): void => {
        const w = h * 0.4;
        c.beginPath();
        c.moveTo(tx, -h);
        c.lineTo(tx + w * 0.6, -h * 0.55);
        c.lineTo(tx + w * 0.32, -h * 0.55);
        c.lineTo(tx + w, -h * 0.12);
        c.lineTo(tx - w, -h * 0.12);
        c.lineTo(tx - w * 0.32, -h * 0.55);
        c.lineTo(tx - w * 0.6, -h * 0.55);
        c.closePath();
        fillStroke();
        c.beginPath();
        c.moveTo(tx, -h * 0.12);
        c.lineTo(tx, 0);
        stroke(c, pal.ink, lw);
      };
      tree(-15, 26);
      tree(15, 28);
      tree(-6, 34);
      tree(6, 40);
      c.beginPath();
      c.moveTo(-24, 0);
      c.lineTo(24, 0);
      stroke(c, pal.ink, lw);
      // Two eyes in the dark between the trunks.
      c.fillStyle = pal.glow;
      c.beginPath();
      c.arc(-2, -6, 1.3, 0, TAU);
      c.arc(2, -6, 1.3, 0, TAU);
      c.fill();
      break;
    }
    case 4: {
      // The old gate: two stone pillars with ball tops, an arched iron gate between them.
      for (const px of [-16, 16]) {
        c.beginPath();
        c.rect(px - 4, -30, 8, 30);
        fillStroke();
        c.beginPath();
        c.arc(px, -33, 3.5, 0, TAU);
        fillStroke();
        c.beginPath();
        c.moveTo(px - 4, -22);
        c.lineTo(px + 4, -22);
        c.moveTo(px - 4, -12);
        c.lineTo(px + 4, -12);
        stroke(c, pal.soft, 0.8);
      }
      c.beginPath();
      c.moveTo(-12, 0);
      c.lineTo(-12, -22);
      c.quadraticCurveTo(0, -32, 12, -22);
      c.lineTo(12, 0);
      stroke(c, pal.ink, lw);
      c.beginPath();
      for (let i = -8; i <= 8; i += 4) {
        const top = -22 - (1 - (i / 12) ** 2) * 6;
        c.moveTo(i, 0);
        c.lineTo(i, top);
      }
      c.moveTo(0, 0);
      c.lineTo(0, -28);
      stroke(c, pal.ink, 1);
      c.beginPath();
      c.moveTo(-12, -11);
      c.lineTo(12, -11);
      stroke(c, pal.ink, 1);
      c.beginPath();
      c.arc(0, -11, 2.4, 0, TAU);
      stroke(c, pal.ink, 1);
      // Fence stubs.
      c.beginPath();
      c.moveTo(-28, -10);
      c.lineTo(-20, -10);
      c.moveTo(20, -10);
      c.lineTo(28, -10);
      c.moveTo(-26, 0);
      c.lineTo(-26, -14);
      c.moveTo(26, 0);
      c.lineTo(26, -14);
      stroke(c, pal.ink, 1);
      break;
    }
    case 5: {
      // The haunted mill: a tapered tower, four sails, a cap and a lit window.
      c.beginPath();
      c.moveTo(-9, 0);
      c.lineTo(-6, -26);
      c.lineTo(6, -26);
      c.lineTo(9, 0);
      c.closePath();
      fillStroke();
      c.beginPath();
      c.moveTo(-8, -26);
      c.quadraticCurveTo(0, -36, 8, -26);
      c.closePath();
      fillStroke();
      c.beginPath();
      c.rect(-2.5, -18, 5, 6);
      c.fillStyle = pal.glow;
      c.fill();
      stroke(c, pal.ink, 0.9);
      c.save();
      c.translate(0, -27);
      c.rotate(0.3);
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -20);
        stroke(c, pal.ink, 1.2);
        c.beginPath();
        c.rect(1, -20, 5, 15);
        c.fillStyle = pal.fill;
        c.fill();
        stroke(c, pal.ink, 0.9);
        c.beginPath();
        for (let j = -17; j < -5; j += 4) {
          c.moveTo(1, j);
          c.lineTo(6, j);
        }
        stroke(c, pal.soft, 0.7);
      }
      c.restore();
      c.beginPath();
      c.arc(0, -27, 2, 0, TAU);
      c.fillStyle = pal.ink;
      c.fill();
      c.beginPath();
      c.moveTo(-22, 0);
      c.lineTo(22, 0);
      stroke(c, pal.ink, lw);
      break;
    }
    case 6: {
      // The hollow: a gnarled old tree with a hollow at its foot.
      c.beginPath();
      c.moveTo(-12, 0);
      c.bezierCurveTo(-6, -8, -9, -18, -6, -26);
      c.bezierCurveTo(-14, -30, -20, -34, -24, -40);
      c.bezierCurveTo(-16, -36, -10, -34, -4, -30);
      c.lineTo(-2, -40);
      c.lineTo(2, -30);
      c.bezierCurveTo(10, -36, 16, -38, 22, -44);
      c.bezierCurveTo(18, -34, 10, -30, 6, -24);
      c.bezierCurveTo(9, -16, 6, -8, 13, 0);
      c.closePath();
      fillStroke();
      c.beginPath();
      c.ellipse(0, -8, 4.5, 7, 0, 0, TAU);
      c.fillStyle = pal.ink;
      c.fill();
      c.fillStyle = pal.glow;
      c.beginPath();
      c.arc(-1.5, -9, 1.1, 0, TAU);
      c.arc(1.5, -9, 1.1, 0, TAU);
      c.fill();
      c.beginPath();
      c.moveTo(-4, -18);
      c.quadraticCurveTo(-2, -22, -4, -26);
      c.moveTo(4, -16);
      c.quadraticCurveTo(2, -20, 3, -24);
      stroke(c, pal.soft, 0.8);
      c.beginPath();
      c.moveTo(-22, 0);
      c.quadraticCurveTo(-14, -3, -12, 0);
      c.moveTo(13, 0);
      c.quadraticCurveTo(18, -3, 24, 0);
      stroke(c, pal.ink, lw);
      break;
    }
    default: {
      // Midnight Manor: a main house, two towers with spires, lit windows.
      c.beginPath();
      c.rect(-14, -22, 28, 22);
      fillStroke();
      c.beginPath();
      c.moveTo(-16, -22);
      c.lineTo(0, -32);
      c.lineTo(16, -22);
      c.closePath();
      fillStroke();
      for (const tx of [-20, 20]) {
        c.beginPath();
        c.rect(tx - 5, -30, 10, 30);
        fillStroke();
        c.beginPath();
        c.moveTo(tx - 7, -30);
        c.lineTo(tx, -46);
        c.lineTo(tx + 7, -30);
        c.closePath();
        fillStroke();
        c.beginPath();
        c.rect(tx - 2, -24, 4, 5);
        c.fillStyle = pal.glow;
        c.fill();
      }
      c.fillStyle = pal.glow;
      for (const [wx, wy] of [
        [-8, -17],
        [4, -17],
        [-8, -9],
      ] as const) {
        c.fillRect(wx, wy, 4, 5);
      }
      c.beginPath();
      c.moveTo(-2, 0);
      c.lineTo(-2, -7);
      c.arc(0, -7, 2, Math.PI, 0);
      c.lineTo(2, 0);
      c.fillStyle = pal.ink;
      c.fill();
      c.beginPath();
      c.moveTo(-20, -46);
      c.lineTo(-20, -50);
      c.moveTo(20, -46);
      c.lineTo(20, -50);
      stroke(c, pal.ink, 1);
    }
  }
  c.restore();
}

// ---- compass and cartouche --------------------------------------------------------------------

export function drawCompass(c: Ctx, x: number, y: number, r: number, pal: MapPalette, font: string): void {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fillStyle = pal.flat ? '#000000' : 'rgba(18, 15, 24, 0.55)';
  c.fill();
  stroke(c, pal.ink, 1.3);
  c.beginPath();
  c.arc(0, 0, r * 0.82, 0, TAU);
  stroke(c, pal.inkSoft, 1);
  c.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const l = i % 4 === 0 ? 0.74 : 0.78;
    c.moveTo(Math.cos(a) * r * l, Math.sin(a) * r * l);
    c.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
  }
  stroke(c, pal.inkSoft, 0.8);
  const point = (a: number, len: number, wid: number): void => {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const px = -dy;
    const py = dx;
    // Two halves, one light, one dark, so the star looks cut.
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(px * wid, py * wid);
    c.lineTo(dx * len, dy * len);
    c.closePath();
    c.fillStyle = pal.flat ? '#000000' : '#e6dcc2';
    c.fill();
    stroke(c, pal.ink, 0.9);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-px * wid, -py * wid);
    c.lineTo(dx * len, dy * len);
    c.closePath();
    c.fillStyle = pal.flat ? '#000000' : '#5a5468';
    c.fill();
    stroke(c, pal.ink, 0.9);
  };
  for (let i = 0; i < 4; i++) point(Math.PI / 4 + (i * Math.PI) / 2, r * 0.55, r * 0.1);
  for (let i = 0; i < 4; i++) point(-Math.PI / 2 + (i * Math.PI) / 2, r * 0.92, r * 0.15);
  c.beginPath();
  c.arc(0, 0, r * 0.08, 0, TAU);
  c.fillStyle = pal.ink;
  c.fill();
  c.fillStyle = pal.plateText;
  c.font = `bold ${Math.round(r * 0.42)}px ${font}`;
  c.textAlign = 'center';
  c.textBaseline = 'bottom';
  c.fillText('N', 0, -r - 1);
  c.restore();
}

/** The engraved title cartouche: a scroll with curled ends, the name of the place and a line under it. */
export function drawCartouche(c: Ctx, r: Rect, title: string, subtitle: string, pal: MapPalette, scale: number): void {
  c.save();
  const { x, y, w, h } = r;
  // Curled ends, behind.
  for (const side of [-1, 1]) {
    const ex = side < 0 ? x + 4 : x + w - 4;
    c.beginPath();
    c.moveTo(ex, y + 8);
    c.lineTo(ex - side * 14, y + 14);
    c.lineTo(ex - side * 6, y + h / 2 + 4);
    c.lineTo(ex - side * 14, y + h - 2);
    c.lineTo(ex, y + h - 8);
    c.closePath();
    c.fillStyle = pal.flat ? '#000000' : '#1b1726';
    c.fill();
    stroke(c, pal.ink, 1.2);
  }
  c.beginPath();
  c.moveTo(x + 6, y + 4);
  c.quadraticCurveTo(x + w / 2, y - 3, x + w - 6, y + 4);
  c.lineTo(x + w - 6, y + h - 4);
  c.quadraticCurveTo(x + w / 2, y + h + 3, x + 6, y + h - 4);
  c.closePath();
  c.fillStyle = pal.flat
    ? '#000000'
    : linear(c, 0, y, 0, y + h, [
        { at: 0, colour: '#262236' },
        { at: 1, colour: '#15121d' },
      ]);
  c.fill();
  stroke(c, pal.ink, 1.6);
  c.beginPath();
  c.moveTo(x + 11, y + 8);
  c.quadraticCurveTo(x + w / 2, y + 2, x + w - 11, y + 8);
  c.lineTo(x + w - 11, y + h - 8);
  c.quadraticCurveTo(x + w / 2, y + h - 2, x + 11, y + h - 8);
  c.closePath();
  stroke(c, pal.inkSoft, 1);
  for (const side of [-1, 1]) {
    const cx = side < 0 ? x + 6 : x + w - 6;
    c.beginPath();
    c.arc(cx, y + h / 2, 5, 0, TAU);
    c.fillStyle = pal.flat ? '#000000' : '#262236';
    c.fill();
    stroke(c, pal.ink, 1.2);
    c.beginPath();
    c.arc(cx, y + h / 2, 2, 0, TAU);
    stroke(c, pal.ink, 1);
  }
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = pal.plateText;
  c.font = `italic bold ${Math.round(25 * scale)}px Georgia, "Times New Roman", serif`;
  c.fillText(title, x + w / 2, y + h * 0.56, w - 34);
  c.fillStyle = pal.plateMuted;
  c.font = `${Math.round(12 * scale)}px "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif`;
  c.fillText(subtitle, x + w / 2, y + h * 0.84, w - 40);
  // A small flourish under the title.
  c.beginPath();
  c.moveTo(x + w / 2 - 50, y + h * 0.64);
  c.quadraticCurveTo(x + w / 2, y + h * 0.6, x + w / 2 + 50, y + h * 0.64);
  stroke(c, pal.inkSoft, 1);
  c.restore();
}

// ---- crests: each boss's silhouette in a wax seal ------------------------------------------------

export function drawCrest(c: Ctx, look: BossLook, x: number, y: number, r: number, pal: MapPalette): void {
  c.save();
  c.translate(x, y);
  // Wax, with a lumpy edge.
  c.beginPath();
  const lumps = 14;
  for (let i = 0; i <= lumps; i++) {
    const a = (i / lumps) * TAU;
    const rr = r * (1 + (hash(i, look.length) - 0.5) * 0.16);
    if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = pal.flat
    ? '#000000'
    : radial(c, -r * 0.3, -r * 0.3, 0, r * 1.2, [
        { at: 0, colour: '#d4544a' },
        { at: 0.6, colour: pal.wax },
        { at: 1, colour: '#4a090c' },
      ]);
  c.fill();
  stroke(c, pal.flat ? '#ffffff' : '#2a0406', 1.2);
  c.beginPath();
  c.arc(0, 0, r * 0.76, 0, TAU);
  stroke(c, pal.flat ? '#ffffff' : 'rgba(255, 200, 170, 0.35)', 1);
  // The silhouette, pressed in gold.
  const u = r * 0.5;
  c.fillStyle = pal.waxInk;
  c.strokeStyle = pal.waxInk;
  c.lineWidth = Math.max(1, r * 0.1);
  c.lineCap = 'round';
  c.beginPath();
  switch (look) {
    case 'pumpkin':
      c.ellipse(0, u * 0.25, u * 1.05, u * 0.8, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.moveTo(-u * 0.6, -u * 0.45);
      c.lineTo(-u * 0.6, -u * 1.1);
      c.lineTo(-u * 0.3, -u * 0.75);
      c.lineTo(0, -u * 1.25);
      c.lineTo(u * 0.3, -u * 0.75);
      c.lineTo(u * 0.6, -u * 1.1);
      c.lineTo(u * 0.6, -u * 0.45);
      c.closePath();
      c.fill();
      break;
    case 'skeleton':
      c.arc(0, -u * 0.15, u * 0.85, 0, TAU);
      c.fill();
      c.fillRect(-u * 0.5, u * 0.4, u, u * 0.6);
      c.fillStyle = pal.flat ? '#000000' : pal.wax;
      c.beginPath();
      c.arc(-u * 0.35, -u * 0.15, u * 0.24, 0, TAU);
      c.arc(u * 0.35, -u * 0.15, u * 0.24, 0, TAU);
      c.fill();
      break;
    case 'witch':
      c.moveTo(-u * 1.2, u * 0.7);
      c.quadraticCurveTo(0, u * 0.35, u * 1.2, u * 0.7);
      c.lineTo(u * 0.5, u * 0.45);
      c.lineTo(u * 0.2, -u * 0.6);
      c.quadraticCurveTo(u * 0.4, -u * 1.0, u * 0.8, -u * 1.1);
      c.quadraticCurveTo(0, -u * 1.0, -u * 0.5, u * 0.45);
      c.closePath();
      c.fill();
      break;
    case 'knight':
      c.moveTo(-u * 0.8, u * 1.0);
      c.lineTo(-u * 0.8, -u * 0.2);
      c.quadraticCurveTo(-u * 0.8, -u * 1.1, 0, -u * 1.1);
      c.quadraticCurveTo(u * 0.8, -u * 1.1, u * 0.8, -u * 0.2);
      c.lineTo(u * 0.8, u * 1.0);
      c.closePath();
      c.fill();
      c.fillStyle = pal.flat ? '#000000' : pal.wax;
      c.fillRect(-u * 0.6, -u * 0.25, u * 1.2, u * 0.2);
      c.fillRect(-u * 0.06, -u * 0.05, u * 0.12, u * 0.8);
      break;
    case 'spider':
      c.arc(0, u * 0.1, u * 0.45, 0, TAU);
      c.moveTo(u * 0.28, -u * 0.5);
      c.arc(0, -u * 0.5, u * 0.28, 0, TAU);
      c.fill();
      c.beginPath();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const yy = -u * 0.3 + i * u * 0.3;
          c.moveTo(0, yy);
          c.quadraticCurveTo(side * u * 0.8, yy - u * 0.5, side * u * 1.1, yy + u * 0.3);
        }
      }
      c.stroke();
      break;
    case 'wraith':
      c.moveTo(-u * 0.9, u * 1.0);
      c.quadraticCurveTo(-u * 0.9, -u * 1.2, 0, -u * 1.1);
      c.quadraticCurveTo(u * 0.9, -u * 1.2, u * 0.9, u * 1.0);
      c.lineTo(u * 0.5, u * 0.6);
      c.lineTo(u * 0.2, u * 1.0);
      c.lineTo(-u * 0.15, u * 0.6);
      c.lineTo(-u * 0.5, u * 1.0);
      c.closePath();
      c.fill();
      c.fillStyle = pal.flat ? '#000000' : pal.wax;
      c.beginPath();
      c.ellipse(0, -u * 0.3, u * 0.45, u * 0.5, 0, 0, TAU);
      c.fill();
      c.fillStyle = pal.waxInk;
      c.beginPath();
      c.arc(-u * 0.18, -u * 0.35, u * 0.09, 0, TAU);
      c.arc(u * 0.18, -u * 0.35, u * 0.09, 0, TAU);
      c.fill();
      break;
    default:
      // Count Vexar: a bat with spread wings.
      c.restore();
      c.save();
      c.translate(x, y);
      bat(c, 0, 0, u * 0.13, pal.waxInk);
      c.beginPath();
      c.arc(0, -u * 0.15, u * 0.28, 0, TAU);
      c.fillStyle = pal.waxInk;
      c.fill();
      c.beginPath();
      c.moveTo(-u * 0.25, -u * 0.35);
      c.lineTo(-u * 0.3, -u * 0.65);
      c.lineTo(-u * 0.08, -u * 0.4);
      c.moveTo(u * 0.25, -u * 0.35);
      c.lineTo(u * 0.3, -u * 0.65);
      c.lineTo(u * 0.08, -u * 0.4);
      c.fill();
  }
  c.restore();
}

// ---- the markers on the road --------------------------------------------------------------------

/** A padlock, for a place not reached yet. */
export function padlock(c: Ctx, x: number, y: number, s: number, colour: string, back: string): void {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.arc(0, -2 * s, 3.6 * s, Math.PI, 0);
  stroke(c, colour, 1.8 * s);
  c.beginPath();
  c.rect(-5 * s, -2 * s, 10 * s, 8 * s);
  c.fillStyle = colour;
  c.fill();
  c.beginPath();
  c.arc(0, 1.3 * s, 1.3 * s, 0, TAU);
  c.moveTo(0, 1.6 * s);
  c.lineTo(0, 4 * s);
  c.strokeStyle = back;
  c.lineWidth = 1.2 * s;
  c.stroke();
  c.fillStyle = back;
  c.fill();
  c.restore();
}

/** A little lantern on a post: lit (open or cleared) or dark. */
export function lanternMarker(c: Ctx, x: number, y: number, lit: boolean, pal: MapPalette, glow: number): void {
  if (lit && !pal.flat) {
    c.fillStyle = radial(c, x, y - 2, 2, 36, [
      { at: 0, colour: withAlpha(pal.lantern, 0.55 * glow) },
      { at: 1, colour: withAlpha(pal.lantern, 0) },
    ]);
    c.beginPath();
    c.arc(x, y - 2, 36, 0, TAU);
    c.fill();
  }
  c.save();
  c.translate(x, y);
  // Cap and ring.
  c.beginPath();
  c.arc(0, -11, 2.4, 0, TAU);
  stroke(c, pal.ink, 1.2);
  c.beginPath();
  c.moveTo(-6, -6);
  c.lineTo(0, -9.5);
  c.lineTo(6, -6);
  c.closePath();
  c.fillStyle = pal.flat ? '#000000' : '#1a1622';
  c.fill();
  stroke(c, pal.ink, 1.2);
  // Glass.
  c.beginPath();
  c.moveTo(-5, -6);
  c.lineTo(5, -6);
  c.lineTo(4, 5);
  c.lineTo(-4, 5);
  c.closePath();
  c.fillStyle = lit
    ? pal.flat
      ? pal.lantern
      : linear(c, 0, -6, 0, 5, [
          { at: 0, colour: '#fff2b0' },
          { at: 1, colour: '#ff9a2e' },
        ])
    : pal.flat
      ? '#000000'
      : '#2a2634';
  c.fill();
  stroke(c, pal.ink, 1.2);
  c.beginPath();
  c.moveTo(0, -6);
  c.lineTo(0, 5);
  stroke(c, lit ? 'rgba(80, 40, 0, 0.6)' : pal.inkSoft, 0.9);
  // Base.
  c.beginPath();
  c.rect(-6, 5, 12, 3);
  c.fillStyle = pal.flat ? '#000000' : '#1a1622';
  c.fill();
  stroke(c, pal.ink, 1.2);
  c.restore();
}

/** The ghost standing at the chosen place, gently bobbing (still under reduced motion). */
export function mapGhost(c: Ctx, x: number, y: number, nowMs: number, reducedMotion: boolean, pal: MapPalette): void {
  const bob = reducedMotion ? 0 : Math.sin(nowMs / 420) * 2.5;
  c.save();
  c.translate(x, y + bob);
  c.scale(0.5, 0.5);
  drawGhost(c, {
    x: 0,
    y: 0,
    halfWidth: 14,
    nowMs,
    reducedMotion,
    faded: false,
    streak: 2,
    pulse: 0,
    lantern: pal.lantern,
    line: pal.flat ? '#ffffff' : '#14101f',
  });
  c.restore();
}
