import { linear, radial, withAlpha, type Ctx, type Stop } from '../gfx';

// The seven items, drawn as collectible medallions: an engraved metal rim with notches and studs, a dark
// inset field with a soft inner shadow, and the item inside (silhouette first, then two or three tones, a
// highlight and a rim light). An item not yet won is an empty socket with its shape engraved, unlit.
// All shapes are original canvas paths. They read at 30 px across and hold up at 120 px.

export interface ItemLook {
  /** The item's own colour: its glow when owned. */
  accent: string;
}

export const ITEM_LOOKS: Readonly<Record<string, ItemLook>> = {
  'pumpkin-lantern': { accent: '#ff9a2e' },
  'bone-key': { accent: '#f3e9cf' },
  'witch-broom': { accent: '#7ee081' },
  'silver-bell': { accent: '#c9d4ff' },
  'spider-cape': { accent: '#b39bff' },
  'moon-mirror': { accent: '#9fd8ff' },
  'midnight-crown': { accent: '#ffd84d' },
};

export interface MedallionOptions {
  /** Won: lit, with its glow. Not won: an empty engraved socket. Default true. */
  owned?: boolean;
  /** High contrast: flat colours, white outlines, no gradients or glow. */
  flat?: boolean;
  /** The soft glow behind an owned item. Default on when owned. */
  glow?: boolean;
  /** The outline colour of the item art. */
  ink?: string;
}

/** Paint helpers that fall back to one flat colour in high contrast. */
interface Paint {
  flat: boolean;
  lin(x0: number, y0: number, x1: number, y1: number, stops: Stop[]): CanvasGradient | string;
  rad(x: number, y: number, r0: number, r1: number, stops: Stop[]): CanvasGradient | string;
}

function paintFor(ctx: Ctx, flat: boolean): Paint {
  const mid = (stops: Stop[]): string => stops[Math.floor((stops.length - 1) / 2)]!.colour;
  return {
    flat,
    lin: (x0, y0, x1, y1, stops) => (flat ? mid(stops) : linear(ctx, x0, y0, x1, y1, stops)),
    rad: (x, y, r0, r1, stops) => (flat ? mid(stops) : radial(ctx, x, y, r0, r1, stops)),
  };
}

const TAU = Math.PI * 2;

/** A small four-pointed sparkle. */
export function sparkle(ctx: Ctx, x: number, y: number, r: number, colour: string): void {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

// ---- the item art, in units of k (the art spans about -1..1) ---------------------------------------

type Art = (c: Ctx, k: number, p: Paint, small: boolean, ink: string) => void;
/** Each item's outline only, as subpaths, for the engraved empty socket. */
type Shape = (c: Ctx, k: number) => void;

function line(c: Ctx, colour: string, width: number): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.stroke();
}

// Pumpkin Lantern: a carved pumpkin with a wire handle, lit from inside.
const pumpkinSides = (c: Ctx, k: number): void => {
  c.moveTo(-0.4 * k + 0.46 * k, 0.1 * k);
  c.ellipse(-0.4 * k, 0.1 * k, 0.46 * k, 0.55 * k, 0, 0, TAU);
  c.moveTo(0.4 * k + 0.46 * k, 0.1 * k);
  c.ellipse(0.4 * k, 0.1 * k, 0.46 * k, 0.55 * k, 0, 0, TAU);
};
const pumpkinShape: Shape = (c, k) => {
  pumpkinSides(c, k);
  c.moveTo(0.5 * k, 0.08 * k);
  c.ellipse(0, 0.08 * k, 0.5 * k, 0.62 * k, 0, 0, TAU);
  c.rect(-0.09 * k, -0.8 * k, 0.18 * k, 0.3 * k);
};
const pumpkinArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  // Wire handle.
  c.beginPath();
  c.moveTo(-0.52 * k, -0.3 * k);
  c.bezierCurveTo(-0.58 * k, -1.08 * k, 0.58 * k, -1.08 * k, 0.52 * k, -0.3 * k);
  line(c, '#2e2418', Math.max(1.5, k * 0.1));
  if (!small) {
    c.beginPath();
    c.moveTo(-0.5 * k, -0.36 * k);
    c.bezierCurveTo(-0.54 * k, -1.0 * k, 0.1 * k, -1.06 * k, 0.3 * k, -0.86 * k);
    line(c, '#9c8a68', k * 0.03);
  }
  // Stem.
  c.beginPath();
  c.moveTo(-0.08 * k, -0.48 * k);
  c.lineTo(-0.1 * k, -0.76 * k);
  c.quadraticCurveTo(0.02 * k, -0.92 * k, 0.16 * k, -0.84 * k);
  c.lineTo(0.09 * k, -0.48 * k);
  c.closePath();
  c.fillStyle = p.lin(0, -0.9 * k, 0, -0.5 * k, [
    { at: 0, colour: '#9cbc4a' },
    { at: 1, colour: '#4b6420' },
  ]);
  c.fill();
  line(c, ink, lw);
  const flesh = (cx: number): CanvasGradient | string =>
    p.rad(cx - 0.22 * k, -0.22 * k, 0.04 * k, 1.05 * k, [
      { at: 0, colour: '#ffc56a' },
      { at: 0.45, colour: '#f07a1a' },
      { at: 1, colour: '#7f2c06' },
    ]);
  // Side lobes, then the front lobe over them: the overlap draws the ribs.
  c.beginPath();
  c.ellipse(-0.4 * k, 0.1 * k, 0.46 * k, 0.55 * k, 0, 0, TAU);
  c.fillStyle = flesh(-0.4 * k);
  c.fill();
  line(c, ink, lw);
  c.beginPath();
  c.ellipse(0.4 * k, 0.1 * k, 0.46 * k, 0.55 * k, 0, 0, TAU);
  c.fillStyle = flesh(0.4 * k);
  c.fill();
  line(c, ink, lw);
  c.beginPath();
  c.ellipse(0, 0.08 * k, 0.5 * k, 0.62 * k, 0, 0, TAU);
  c.fillStyle = flesh(0);
  c.fill();
  line(c, ink, lw);
  // The carved face, glowing.
  const glow = p.rad(0, 0.12 * k, 0.02 * k, 0.6 * k, [
    { at: 0, colour: '#fffbe0' },
    { at: 0.5, colour: '#ffd23a' },
    { at: 1, colour: '#ff8a00' },
  ]);
  c.beginPath();
  c.moveTo(-0.38 * k, 0.0);
  c.lineTo(-0.15 * k, -0.24 * k);
  c.lineTo(-0.08 * k, 0.03 * k);
  c.closePath();
  c.moveTo(0.38 * k, 0.0);
  c.lineTo(0.15 * k, -0.24 * k);
  c.lineTo(0.08 * k, 0.03 * k);
  c.closePath();
  if (!small) {
    c.moveTo(-0.06 * k, 0.16 * k);
    c.lineTo(0, 0.07 * k);
    c.lineTo(0.06 * k, 0.16 * k);
    c.closePath();
  }
  c.moveTo(-0.4 * k, 0.22 * k);
  c.lineTo(-0.26 * k, 0.3 * k);
  c.lineTo(-0.16 * k, 0.23 * k);
  c.lineTo(0, 0.33 * k);
  c.lineTo(0.16 * k, 0.23 * k);
  c.lineTo(0.26 * k, 0.3 * k);
  c.lineTo(0.4 * k, 0.22 * k);
  c.quadraticCurveTo(0.2 * k, 0.6 * k, 0, 0.56 * k);
  c.quadraticCurveTo(-0.2 * k, 0.6 * k, -0.4 * k, 0.22 * k);
  c.closePath();
  c.fillStyle = glow;
  c.fill();
  line(c, '#3a1704', Math.max(1, k * 0.035));
  if (!p.flat) {
    // Highlight on the front lobe, rim light on the right.
    c.beginPath();
    c.ellipse(-0.2 * k, -0.34 * k, 0.13 * k, 0.06 * k, -0.5, 0, TAU);
    c.fillStyle = 'rgba(255, 244, 220, 0.6)';
    c.fill();
    c.beginPath();
    c.ellipse(0.4 * k, 0.1 * k, 0.46 * k, 0.55 * k, 0, -1.1, 0.7);
    line(c, 'rgba(255, 217, 160, 0.85)', Math.max(1, k * 0.05));
  }
};

// Bone Key: a key carved from bone, with knuckles at the bow.
const KEY_TILT = -0.62;
const boneKeyShape: Shape = (c, k) => {
  c.rotate(KEY_TILT);
  c.moveTo(-0.48 * k + 0.36 * k, 0);
  c.arc(-0.48 * k, 0, 0.36 * k, 0, TAU);
  c.rect(-0.2 * k, -0.1 * k, 1.02 * k, 0.2 * k);
  c.rect(0.5 * k, 0.05 * k, 0.13 * k, 0.32 * k);
  c.rect(0.68 * k, 0.05 * k, 0.13 * k, 0.24 * k);
  c.rotate(-KEY_TILT);
};
const boneKeyArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  const bone = p.lin(0, -0.4 * k, 0, 0.4 * k, [
    { at: 0, colour: '#fffbef' },
    { at: 0.5, colour: '#e3d7b8' },
    { at: 1, colour: '#9e8d6b' },
  ]);
  c.save();
  c.rotate(KEY_TILT);
  // Shaft and teeth.
  c.beginPath();
  c.moveTo(-0.2 * k, -0.1 * k);
  c.lineTo(0.78 * k, -0.1 * k);
  c.quadraticCurveTo(0.86 * k, -0.1 * k, 0.86 * k, 0);
  c.quadraticCurveTo(0.86 * k, 0.1 * k, 0.78 * k, 0.1 * k);
  c.lineTo(0.81 * k, 0.1 * k);
  c.lineTo(0.81 * k, 0.28 * k);
  c.lineTo(0.74 * k, 0.28 * k);
  c.lineTo(0.72 * k, 0.2 * k);
  c.lineTo(0.68 * k, 0.28 * k);
  c.lineTo(0.68 * k, 0.1 * k);
  c.lineTo(0.63 * k, 0.1 * k);
  c.lineTo(0.63 * k, 0.37 * k);
  c.lineTo(0.5 * k, 0.37 * k);
  c.lineTo(0.5 * k, 0.1 * k);
  c.lineTo(-0.2 * k, 0.1 * k);
  c.closePath();
  c.fillStyle = bone;
  c.fill();
  line(c, ink, lw);
  // The bow: a ring with a hole.
  c.beginPath();
  c.arc(-0.48 * k, 0, 0.36 * k, 0, TAU);
  c.arc(-0.48 * k, 0, 0.15 * k, 0, TAU, true);
  c.fillStyle = bone;
  c.fill('evenodd');
  line(c, ink, lw);
  // Knuckles where the shaft meets the bow.
  c.beginPath();
  c.arc(-0.13 * k, -0.11 * k, 0.1 * k, 0, TAU);
  c.moveTo(-0.13 * k + 0.1 * k, 0.11 * k);
  c.arc(-0.13 * k, 0.11 * k, 0.1 * k, 0, TAU);
  c.fillStyle = bone;
  c.fill();
  line(c, ink, lw);
  if (!small) {
    // Cracks and pores in the bone.
    c.beginPath();
    c.moveTo(0.18 * k, -0.04 * k);
    c.lineTo(0.24 * k, 0.02 * k);
    c.lineTo(0.3 * k, -0.01 * k);
    c.moveTo(-0.62 * k, -0.2 * k);
    c.lineTo(-0.56 * k, -0.15 * k);
    line(c, withAlpha('#5c4c34', 0.8), Math.max(1, k * 0.025));
    c.fillStyle = withAlpha('#7a6a4c', 0.7);
    for (const [px, py] of [
      [0.05, 0.03],
      [0.4, -0.03],
      [-0.36, 0.22],
    ] as const) {
      c.beginPath();
      c.arc(px * k, py * k, 0.018 * k, 0, TAU);
      c.fill();
    }
  }
  if (!p.flat) {
    c.beginPath();
    c.moveTo(-0.02 * k, -0.055 * k);
    c.lineTo(0.76 * k, -0.055 * k);
    line(c, 'rgba(255, 255, 255, 0.7)', Math.max(1, k * 0.03));
    c.beginPath();
    c.arc(-0.48 * k, 0, 0.3 * k, Math.PI * 1.05, Math.PI * 1.55);
    line(c, 'rgba(255, 255, 255, 0.75)', Math.max(1, k * 0.04));
    c.beginPath();
    c.arc(-0.48 * k, 0, 0.36 * k, 0.1, 1.2);
    line(c, 'rgba(255, 236, 196, 0.8)', Math.max(1, k * 0.04));
  }
  c.restore();
};

// Witch's Broom: a gnarled handle, purple twine and a fan of straw, with a little green magic.
const BROOM_TILT = -0.72;
const broomShape: Shape = (c, k) => {
  c.rotate(BROOM_TILT);
  c.rect(-0.3 * k, -0.08 * k, 1.3 * k, 0.16 * k);
  c.moveTo(-0.3 * k, -0.16 * k);
  c.quadraticCurveTo(-0.7 * k, -0.46 * k, -1.0 * k, -0.5 * k);
  c.quadraticCurveTo(-1.1 * k, 0, -1.0 * k, 0.5 * k);
  c.quadraticCurveTo(-0.7 * k, 0.46 * k, -0.3 * k, 0.16 * k);
  c.closePath();
  c.rotate(-BROOM_TILT);
};
const broomArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  c.save();
  c.rotate(BROOM_TILT);
  // Handle.
  c.beginPath();
  c.moveTo(-0.26 * k, -0.06 * k);
  c.bezierCurveTo(0.2 * k, -0.13 * k, 0.6 * k, -0.01 * k, 0.98 * k, -0.08 * k);
  c.quadraticCurveTo(1.06 * k, -0.02 * k, 1.0 * k, 0.05 * k);
  c.bezierCurveTo(0.6 * k, 0.11 * k, 0.2 * k, 0.03 * k, -0.26 * k, 0.08 * k);
  c.closePath();
  c.fillStyle = p.lin(0, -0.12 * k, 0, 0.12 * k, [
    { at: 0, colour: '#d39a5c' },
    { at: 0.5, colour: '#7a4a22' },
    { at: 1, colour: '#3a200c' },
  ]);
  c.fill();
  line(c, ink, lw);
  if (!small) {
    c.beginPath();
    c.ellipse(0.46 * k, -0.02 * k, 0.05 * k, 0.03 * k, 0, 0, TAU);
    line(c, '#3a200c', Math.max(1, k * 0.025));
  }
  // Straw.
  c.beginPath();
  c.moveTo(-0.3 * k, -0.16 * k);
  c.quadraticCurveTo(-0.7 * k, -0.46 * k, -1.0 * k, -0.5 * k);
  c.quadraticCurveTo(-1.1 * k, 0, -1.0 * k, 0.5 * k);
  c.quadraticCurveTo(-0.7 * k, 0.46 * k, -0.3 * k, 0.16 * k);
  c.closePath();
  c.fillStyle = p.lin(-1.0 * k, 0, -0.3 * k, 0, [
    { at: 0, colour: '#8a6420' },
    { at: 0.55, colour: '#e2bd5e' },
    { at: 1, colour: '#f7e09a' },
  ]);
  c.fill();
  line(c, ink, lw);
  c.beginPath();
  const strands = small ? 3 : 7;
  for (let i = 0; i < strands; i++) {
    const t = (i / (strands - 1)) * 2 - 1;
    c.moveTo(-0.34 * k, t * 0.11 * k);
    c.quadraticCurveTo(-0.7 * k, t * 0.34 * k, -1.0 * k, t * 0.44 * k);
  }
  line(c, withAlpha('#6e4a12', 0.85), Math.max(1, k * 0.025));
  // Twine.
  c.beginPath();
  c.rect(-0.36 * k, -0.17 * k, 0.15 * k, 0.34 * k);
  c.fillStyle = p.lin(0, -0.17 * k, 0, 0.17 * k, [
    { at: 0, colour: '#b48ae0' },
    { at: 0.5, colour: '#7a4fa0' },
    { at: 1, colour: '#3e2260' },
  ]);
  c.fill();
  line(c, ink, lw);
  if (!small) {
    c.beginPath();
    c.moveTo(-0.33 * k, -0.17 * k);
    c.lineTo(-0.24 * k, 0.17 * k);
    line(c, withAlpha('#2a1440', 0.8), Math.max(1, k * 0.025));
  }
  if (!p.flat) {
    c.beginPath();
    c.moveTo(-0.15 * k, -0.06 * k);
    c.bezierCurveTo(0.2 * k, -0.11 * k, 0.6 * k, 0.0, 0.94 * k, -0.06 * k);
    line(c, 'rgba(255, 230, 190, 0.55)', Math.max(1, k * 0.03));
  }
  c.restore();
  if (!p.flat) {
    sparkle(c, -0.62 * k, 0.12 * k, 0.16 * k, '#b8ffb0');
    if (!small) {
      sparkle(c, -0.15 * k, 0.62 * k, 0.1 * k, '#7ee081');
      sparkle(c, -0.82 * k, -0.28 * k, 0.08 * k, '#d8ffd0');
    }
  }
};

// Silver Bell: polished silver, an engraved band, a red ribbon.
const bellBody = (c: Ctx, k: number): void => {
  c.moveTo(-0.16 * k, -0.58 * k);
  c.bezierCurveTo(-0.48 * k, -0.56 * k, -0.46 * k, -0.08 * k, -0.56 * k, 0.28 * k);
  c.bezierCurveTo(-0.6 * k, 0.44 * k, -0.76 * k, 0.5 * k, -0.8 * k, 0.58 * k);
  c.lineTo(0.8 * k, 0.58 * k);
  c.bezierCurveTo(0.76 * k, 0.5 * k, 0.6 * k, 0.44 * k, 0.56 * k, 0.28 * k);
  c.bezierCurveTo(0.46 * k, -0.08 * k, 0.48 * k, -0.56 * k, 0.16 * k, -0.58 * k);
  c.closePath();
};
const bellShape: Shape = (c, k) => {
  bellBody(c, k);
  c.moveTo(0.14 * k, 0.76 * k);
  c.arc(0.02 * k, 0.76 * k, 0.12 * k, 0, TAU);
};
const bellArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  const silver = (x0: number, x1: number): CanvasGradient | string =>
    p.lin(x0, 0, x1, 0, [
      { at: 0, colour: '#4e566e' },
      { at: 0.22, colour: '#9aa3bd' },
      { at: 0.38, colour: '#f5f8ff' },
      { at: 0.56, colour: '#c7cee0' },
      { at: 0.8, colour: '#6c7590' },
      { at: 1, colour: '#363c52' },
    ]);
  // Clapper.
  c.beginPath();
  c.arc(0.02 * k, 0.76 * k, 0.12 * k, 0, TAU);
  c.fillStyle = p.rad(-0.02 * k, 0.72 * k, 0.01 * k, 0.14 * k, [
    { at: 0, colour: '#ffffff' },
    { at: 0.5, colour: '#aab3c8' },
    { at: 1, colour: '#4a5268' },
  ]);
  c.fill();
  line(c, ink, lw);
  // Crown loop.
  c.beginPath();
  c.arc(0, -0.66 * k, 0.11 * k, 0, TAU);
  line(c, ink, Math.max(2, k * 0.13));
  c.beginPath();
  c.arc(0, -0.66 * k, 0.11 * k, 0, TAU);
  line(c, p.flat ? '#d8dce8' : '#c7cee0', Math.max(1, k * 0.06));
  // Body.
  c.beginPath();
  bellBody(c, k);
  c.fillStyle = silver(-0.8 * k, 0.8 * k);
  c.fill();
  line(c, ink, lw);
  // Lip and mouth.
  c.beginPath();
  c.ellipse(0, 0.58 * k, 0.8 * k, 0.1 * k, 0, 0, TAU);
  c.fillStyle = silver(-0.8 * k, 0.8 * k);
  c.fill();
  line(c, ink, lw);
  c.beginPath();
  c.ellipse(0, 0.6 * k, 0.64 * k, 0.05 * k, 0, 0, Math.PI);
  c.fillStyle = '#1d2030';
  c.fill();
  if (!small) {
    // Engraved band.
    c.beginPath();
    c.moveTo(-0.55 * k, 0.22 * k);
    c.quadraticCurveTo(0, 0.3 * k, 0.55 * k, 0.22 * k);
    c.moveTo(-0.58 * k, 0.32 * k);
    c.quadraticCurveTo(0, 0.4 * k, 0.58 * k, 0.32 * k);
    line(c, '#4f5770', Math.max(1, k * 0.03));
    c.beginPath();
    for (let i = -2; i <= 2; i++) {
      c.moveTo(i * 0.2 * k - 0.04 * k, 0.29 * k);
      c.lineTo(i * 0.2 * k, 0.25 * k + Math.abs(i) * 0.005 * k);
      c.lineTo(i * 0.2 * k + 0.04 * k, 0.29 * k);
    }
    line(c, '#4f5770', Math.max(1, k * 0.02));
  }
  // Ribbon.
  c.beginPath();
  c.ellipse(-0.2 * k, -0.5 * k, 0.17 * k, 0.09 * k, -0.35, 0, TAU);
  c.moveTo(0.37 * k, -0.5 * k);
  c.ellipse(0.2 * k, -0.5 * k, 0.17 * k, 0.09 * k, 0.35, 0, TAU);
  c.fillStyle = p.lin(0, -0.6 * k, 0, -0.4 * k, [
    { at: 0, colour: '#ff6a72' },
    { at: 0.5, colour: '#c0283c' },
    { at: 1, colour: '#6c0c1a' },
  ]);
  c.fill();
  line(c, ink, Math.max(1, lw * 0.8));
  c.beginPath();
  c.arc(0, -0.5 * k, 0.07 * k, 0, TAU);
  c.fillStyle = '#c0283c';
  c.fill();
  line(c, ink, Math.max(1, lw * 0.8));
  if (!p.flat) {
    c.beginPath();
    c.moveTo(-0.22 * k, -0.4 * k);
    c.bezierCurveTo(-0.3 * k, -0.1 * k, -0.34 * k, 0.15 * k, -0.42 * k, 0.42 * k);
    line(c, 'rgba(255, 255, 255, 0.8)', Math.max(1, k * 0.07));
    c.beginPath();
    c.moveTo(0.3 * k, -0.46 * k);
    c.bezierCurveTo(0.44 * k, -0.2 * k, 0.48 * k, 0.15 * k, 0.6 * k, 0.4 * k);
    line(c, 'rgba(201, 212, 255, 0.7)', Math.max(1, k * 0.04));
  }
};

// Spider Silk Cape: a high collar, a scalloped hem, a web woven through it, a spider clasp.
const capeBody = (c: Ctx, k: number): void => {
  c.moveTo(-0.22 * k, -0.66 * k);
  c.bezierCurveTo(-0.5 * k, -0.46 * k, -0.8 * k, 0.2 * k, -0.9 * k, 0.84 * k);
  const n = 4;
  for (let i = 0; i < n; i++) {
    const x0 = -0.9 * k + (i * 1.8 * k) / n;
    const x1 = x0 + (1.8 * k) / n;
    c.quadraticCurveTo((x0 + x1) / 2, 0.62 * k, x1, 0.84 * k);
  }
  c.bezierCurveTo(0.8 * k, 0.2 * k, 0.5 * k, -0.46 * k, 0.22 * k, -0.66 * k);
  c.closePath();
};
const capeShape: Shape = (c, k) => {
  capeBody(c, k);
  c.moveTo(-0.5 * k, -0.6 * k);
  c.lineTo(-0.66 * k, -0.94 * k);
  c.lineTo(0, -0.74 * k);
  c.lineTo(0.66 * k, -0.94 * k);
  c.lineTo(0.5 * k, -0.6 * k);
  c.closePath();
};
const capeArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  // Collar, behind.
  c.beginPath();
  c.moveTo(-0.46 * k, -0.56 * k);
  c.lineTo(-0.68 * k, -0.94 * k);
  c.quadraticCurveTo(-0.3 * k, -0.78 * k, 0, -0.76 * k);
  c.quadraticCurveTo(0.3 * k, -0.78 * k, 0.68 * k, -0.94 * k);
  c.lineTo(0.46 * k, -0.56 * k);
  c.closePath();
  c.fillStyle = p.lin(0, -0.94 * k, 0, -0.56 * k, [
    { at: 0, colour: '#8f74d8' },
    { at: 0.5, colour: '#3a2870' },
    { at: 1, colour: '#1c1238' },
  ]);
  c.fill();
  line(c, ink, lw);
  // Body.
  c.beginPath();
  capeBody(c, k);
  c.fillStyle = p.lin(-0.9 * k, 0, 0.9 * k, 0, [
    { at: 0, colour: '#23173f' },
    { at: 0.3, colour: '#6d50b8' },
    { at: 0.45, colour: '#a68cf0' },
    { at: 0.7, colour: '#5a40a0' },
    { at: 1, colour: '#1e1438' },
  ]);
  c.fill();
  line(c, ink, lw);
  // Folds.
  if (!small) {
    c.beginPath();
    c.moveTo(-0.14 * k, -0.6 * k);
    c.quadraticCurveTo(-0.38 * k, 0.1 * k, -0.45 * k, 0.72 * k);
    c.moveTo(0.14 * k, -0.6 * k);
    c.quadraticCurveTo(0.3 * k, 0.1 * k, 0.45 * k, 0.72 * k);
    line(c, withAlpha('#140c2a', 0.6), Math.max(1, k * 0.05));
  }
  // The web, woven in.
  c.save();
  c.beginPath();
  capeBody(c, k);
  c.clip();
  const hub = { x: 0, y: -0.64 * k };
  const spokes = small ? [-0.95, -0.3, 0.3, 0.95] : [-1.15, -0.8, -0.4, 0, 0.4, 0.8, 1.15];
  c.beginPath();
  for (const a of spokes) {
    c.moveTo(hub.x, hub.y);
    c.lineTo(hub.x + Math.sin(a) * 1.8 * k, hub.y + Math.cos(a) * 1.8 * k);
  }
  const rings = small ? [0.75] : [0.42, 0.78, 1.15];
  for (const r of rings) {
    spokes.forEach((a, i) => {
      const x = hub.x + Math.sin(a) * r * k;
      const y = hub.y + Math.cos(a) * r * k;
      if (i === 0) c.moveTo(x, y);
      else {
        const m = (a + spokes[i - 1]!) / 2;
        c.quadraticCurveTo(hub.x + Math.sin(m) * r * 0.86 * k, hub.y + Math.cos(m) * r * 0.86 * k, x, y);
      }
    });
  }
  line(c, p.flat ? '#ffffff' : 'rgba(239, 233, 255, 0.6)', Math.max(0.8, k * 0.022));
  if (!p.flat) {
    // A sheen down the left fold.
    c.beginPath();
    c.moveTo(-0.24 * k, -0.5 * k);
    c.quadraticCurveTo(-0.5 * k, 0.1 * k, -0.62 * k, 0.7 * k);
    line(c, 'rgba(220, 205, 255, 0.35)', Math.max(1, k * 0.08));
  }
  c.restore();
  // The clasp: a little silver spider.
  if (!small) {
    c.beginPath();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const a = -0.7 + i * 0.45;
        c.moveTo(hub.x, hub.y + 0.02 * k);
        c.quadraticCurveTo(
          hub.x + side * Math.cos(a) * 0.12 * k,
          hub.y + Math.sin(a) * 0.12 * k - 0.06 * k,
          hub.x + side * Math.cos(a) * 0.2 * k,
          hub.y + Math.sin(a) * 0.18 * k + 0.04 * k,
        );
      }
    }
    line(c, '#1a1426', Math.max(1, k * 0.03));
  }
  c.beginPath();
  c.ellipse(hub.x, hub.y + 0.02 * k, 0.08 * k, 0.1 * k, 0, 0, TAU);
  c.fillStyle = p.rad(hub.x - 0.03 * k, hub.y - 0.02 * k, 0.01 * k, 0.12 * k, [
    { at: 0, colour: '#ffffff' },
    { at: 0.5, colour: '#c9cfe0' },
    { at: 1, colour: '#5a6078' },
  ]);
  c.fill();
  line(c, ink, Math.max(1, k * 0.04));
};

// Moon Mirror: an ornate gold hand mirror, with the moon and two stars in its glass.
const MIRROR_TILT = 0.32;
const mirrorShape: Shape = (c, k) => {
  c.rotate(MIRROR_TILT);
  c.moveTo(0.62 * k, -0.2 * k);
  c.ellipse(0, -0.2 * k, 0.62 * k, 0.7 * k, 0, 0, TAU);
  c.rect(-0.1 * k, 0.45 * k, 0.2 * k, 0.5 * k);
  c.rotate(-MIRROR_TILT);
};
const mirrorArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  const gold = (y0: number, y1: number): CanvasGradient | string =>
    p.lin(-0.6 * k, y0, 0.6 * k, y1, [
      { at: 0, colour: '#fff0b8' },
      { at: 0.45, colour: '#d4a94e' },
      { at: 1, colour: '#6e4a18' },
    ]);
  c.save();
  c.rotate(MIRROR_TILT);
  // Handle.
  c.beginPath();
  c.moveTo(-0.09 * k, 0.42 * k);
  c.lineTo(-0.11 * k, 0.86 * k);
  c.quadraticCurveTo(0, 0.98 * k, 0.11 * k, 0.86 * k);
  c.lineTo(0.09 * k, 0.42 * k);
  c.closePath();
  c.fillStyle = gold(0.4 * k, 1 * k);
  c.fill();
  line(c, ink, lw);
  if (!small) {
    c.beginPath();
    c.moveTo(-0.1 * k, 0.6 * k);
    c.lineTo(0.1 * k, 0.6 * k);
    c.moveTo(-0.105 * k, 0.72 * k);
    c.lineTo(0.105 * k, 0.72 * k);
    line(c, '#6e4a18', Math.max(1, k * 0.03));
  }
  // Frame, with beads round it.
  c.beginPath();
  c.ellipse(0, -0.2 * k, 0.62 * k, 0.7 * k, 0, 0, TAU);
  c.fillStyle = gold(-0.9 * k, 0.5 * k);
  c.fill();
  line(c, ink, lw);
  if (!small) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      c.beginPath();
      c.arc(Math.cos(a) * 0.56 * k, -0.2 * k + Math.sin(a) * 0.64 * k, 0.035 * k, 0, TAU);
      c.fillStyle = '#fff4c8';
      c.fill();
    }
  }
  // Glass, with the moon in it.
  const glass = p.lin(-0.4 * k, -0.7 * k, 0.4 * k, 0.3 * k, [
    { at: 0, colour: '#d8f0ff' },
    { at: 0.5, colour: '#5f94c8' },
    { at: 1, colour: '#1b3460' },
  ]);
  c.beginPath();
  c.ellipse(0, -0.2 * k, 0.47 * k, 0.55 * k, 0, 0, TAU);
  c.fillStyle = glass;
  c.fill();
  line(c, '#6e4a18', Math.max(1, k * 0.04));
  c.save();
  c.beginPath();
  c.ellipse(0, -0.2 * k, 0.47 * k, 0.55 * k, 0, 0, TAU);
  c.clip();
  c.beginPath();
  c.arc(-0.06 * k, -0.22 * k, 0.27 * k, 0, TAU);
  c.fillStyle = p.flat ? '#ffffff' : '#f6f9ff';
  c.fill();
  c.beginPath();
  c.arc(0.08 * k, -0.32 * k, 0.23 * k, 0, TAU);
  c.fillStyle = glass;
  c.fill();
  if (!p.flat) {
    c.beginPath();
    c.moveTo(-0.5 * k, 0.1 * k);
    c.lineTo(0.2 * k, -0.8 * k);
    c.lineTo(0.34 * k, -0.7 * k);
    c.lineTo(-0.36 * k, 0.2 * k);
    c.closePath();
    c.fillStyle = 'rgba(255, 255, 255, 0.22)';
    c.fill();
  }
  c.restore();
  sparkle(c, 0.24 * k, -0.02 * k, 0.1 * k, '#ffffff');
  if (!small) sparkle(c, 0.16 * k, -0.5 * k, 0.06 * k, '#ffffff');
  if (!p.flat) {
    c.beginPath();
    c.ellipse(0, -0.2 * k, 0.62 * k, 0.7 * k, 0, -0.9, 0.6);
    line(c, 'rgba(255, 244, 200, 0.9)', Math.max(1, k * 0.04));
  }
  c.restore();
};

// Crown of Midnight: five gold points tipped with pearls, a crescent on the tallest, jewels in the band.
const crownPoints = (c: Ctx, k: number): void => {
  c.moveTo(-0.8 * k, 0.22 * k);
  c.lineTo(-0.88 * k, -0.42 * k);
  c.lineTo(-0.64 * k, -0.06 * k);
  c.lineTo(-0.45 * k, -0.58 * k);
  c.lineTo(-0.22 * k, -0.08 * k);
  c.lineTo(0, -0.74 * k);
  c.lineTo(0.22 * k, -0.08 * k);
  c.lineTo(0.45 * k, -0.58 * k);
  c.lineTo(0.64 * k, -0.06 * k);
  c.lineTo(0.88 * k, -0.42 * k);
  c.lineTo(0.8 * k, 0.22 * k);
  c.closePath();
};
const crownBand = (c: Ctx, k: number): void => {
  c.moveTo(-0.84 * k, 0.12 * k);
  c.quadraticCurveTo(0, 0.24 * k, 0.84 * k, 0.12 * k);
  c.lineTo(0.84 * k, 0.46 * k);
  c.quadraticCurveTo(0, 0.6 * k, -0.84 * k, 0.46 * k);
  c.closePath();
};
const crownShape: Shape = (c, k) => {
  crownPoints(c, k);
  crownBand(c, k);
};
const crownArt: Art = (c, k, p, small, ink) => {
  const lw = Math.max(1.2, k * 0.06);
  const gold = p.lin(0, -0.8 * k, 0, 0.6 * k, [
    { at: 0, colour: '#fff4b0' },
    { at: 0.4, colour: '#f0c43a' },
    { at: 0.75, colour: '#b07a12' },
    { at: 1, colour: '#6e4508' },
  ]);
  c.beginPath();
  crownPoints(c, k);
  c.fillStyle = gold;
  c.fill();
  line(c, ink, lw);
  if (!small && !p.flat) {
    // Shade the right face of each point.
    c.beginPath();
    for (const [tx, ty, bx] of [
      [-0.88, -0.42, -0.72],
      [-0.45, -0.58, -0.3],
      [0, -0.74, 0.15],
      [0.45, -0.58, 0.58],
      [0.88, -0.42, 0.82],
    ] as const) {
      c.moveTo(tx * k, ty * k);
      c.lineTo(bx * k, 0.14 * k);
      c.lineTo(tx * k, 0.14 * k);
      c.closePath();
    }
    c.fillStyle = 'rgba(110, 60, 0, 0.28)';
    c.fill();
  }
  c.beginPath();
  crownBand(c, k);
  c.fillStyle = p.lin(0, 0.1 * k, 0, 0.6 * k, [
    { at: 0, colour: '#ffe27a' },
    { at: 0.5, colour: '#c8901c' },
    { at: 1, colour: '#6e4508' },
  ]);
  c.fill();
  line(c, ink, lw);
  // Pearls on the points, a crescent on the tallest.
  for (const [x, y] of [
    [-0.88, -0.42],
    [-0.45, -0.58],
    [0.45, -0.58],
    [0.88, -0.42],
  ] as const) {
    c.beginPath();
    c.arc(x * k, y * k - 0.06 * k, 0.085 * k, 0, TAU);
    c.fillStyle = p.rad(x * k - 0.03 * k, y * k - 0.09 * k, 0.005 * k, 0.1 * k, [
      { at: 0, colour: '#ffffff' },
      { at: 0.6, colour: '#e6defa' },
      { at: 1, colour: '#9a8fc0' },
    ]);
    c.fill();
    line(c, ink, Math.max(1, k * 0.035));
  }
  c.beginPath();
  c.arc(0, -0.86 * k, 0.15 * k, 0.6, Math.PI * 2 - 0.6, false);
  c.arc(0.07 * k, -0.86 * k, 0.11 * k, Math.PI * 2 - 0.9, 0.9, true);
  c.closePath();
  c.fillStyle = p.flat ? '#ffffff' : '#fff7d0';
  c.fill();
  line(c, ink, Math.max(1, k * 0.035));
  // Jewels.
  const jewel = (x: number, y: number, rx: number, ry: number, stops: Stop[]): void => {
    c.beginPath();
    c.ellipse(x * k, y * k, rx * k, ry * k, 0, 0, TAU);
    c.fillStyle = p.rad(x * k - rx * k * 0.3, y * k - ry * k * 0.4, 0.005 * k, rx * k * 1.1, stops);
    c.fill();
    line(c, ink, Math.max(1, k * 0.035));
  };
  jewel(0, 0.33, 0.15, 0.12, [
    { at: 0, colour: '#d8ccff' },
    { at: 0.45, colour: '#5a3fd0' },
    { at: 1, colour: '#1c0f4a' },
  ]);
  if (!small) {
    jewel(-0.5, 0.3, 0.08, 0.08, [
      { at: 0, colour: '#ffb0bc' },
      { at: 0.5, colour: '#c0283c' },
      { at: 1, colour: '#4c0a18' },
    ]);
    jewel(0.5, 0.3, 0.08, 0.08, [
      { at: 0, colour: '#b0ffd8' },
      { at: 0.5, colour: '#1f9e6a' },
      { at: 1, colour: '#0a3a26' },
    ]);
  }
  if (!p.flat) {
    sparkle(c, -0.04 * k, 0.28 * k, 0.07 * k, '#ffffff');
    c.beginPath();
    c.moveTo(-0.84 * k, 0.16 * k);
    c.quadraticCurveTo(0, 0.28 * k, 0.84 * k, 0.16 * k);
    line(c, 'rgba(255, 250, 220, 0.75)', Math.max(1, k * 0.03));
  }
};

const ART: Record<string, { art: Art; shape: Shape }> = {
  'pumpkin-lantern': { art: pumpkinArt, shape: pumpkinShape },
  'bone-key': { art: boneKeyArt, shape: boneKeyShape },
  'witch-broom': { art: broomArt, shape: broomShape },
  'silver-bell': { art: bellArt, shape: bellShape },
  'spider-cape': { art: capeArt, shape: capeShape },
  'moon-mirror': { art: mirrorArt, shape: mirrorShape },
  'midnight-crown': { art: crownArt, shape: crownShape },
};

/** The item on its own, no frame, centred at (x, y), about 2k across. */
export function drawItemArt(ctx: Ctx, id: string, x: number, y: number, k: number, options: { flat?: boolean; ink?: string } = {}): void {
  const entry = ART[id] ?? ART['midnight-crown']!;
  ctx.save();
  ctx.translate(x, y);
  entry.art(ctx, k, paintFor(ctx, options.flat === true), k < 14, options.ink ?? '#140d08');
  ctx.restore();
}

/**
 * An item as a medallion of radius `r`, centred at (x, y). Owned: lit, with its accent glow. Not owned:
 * an empty socket with the item's outline engraved into it.
 */
export function drawMedallion(ctx: Ctx, id: string, x: number, y: number, r: number, options: MedallionOptions = {}): void {
  const owned = options.owned !== false;
  const flat = options.flat === true;
  const p = paintFor(ctx, flat);
  const accent = (ITEM_LOOKS[id] ?? ITEM_LOOKS['midnight-crown']!).accent;
  const small = r < 20;
  const field = r * (small ? 0.84 : 0.76);
  ctx.save();
  ctx.translate(x, y);

  // Glow and drop shadow.
  if (owned && options.glow !== false && !flat) {
    ctx.fillStyle = radial(ctx, 0, 0, r * 0.7, r * 1.6, [
      { at: 0, colour: withAlpha(accent, 0.5) },
      { at: 1, colour: withAlpha(accent, 0) },
    ]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.6, 0, TAU);
    ctx.fill();
  }
  if (!flat) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.1, r * 1.03, r * 1.0, 0, 0, TAU);
    ctx.fill();
  }

  // The metal rim.
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = flat
    ? '#000000'
    : owned
      ? linear(ctx, -r, -r, r, r, [
          { at: 0, colour: '#fbecc0' },
          { at: 0.35, colour: '#c9a35c' },
          { at: 0.7, colour: '#7a5a2a' },
          { at: 1, colour: '#3f2d14' },
        ])
      : linear(ctx, -r, -r, r, r, [
          { at: 0, colour: '#b4ada2' },
          { at: 0.4, colour: '#77726a' },
          { at: 1, colour: '#2e2c2a' },
        ]);
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, r * 0.05);
  ctx.strokeStyle = flat ? '#ffffff' : '#1a1208';
  ctx.stroke();

  if (!small && !flat) {
    // Notches round the rim, and four studs.
    const notches = 24;
    for (let i = 0; i < notches; i++) {
      const a = (i / notches) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (field + r * 0.05), Math.sin(a) * (field + r * 0.05));
      ctx.lineTo(Math.cos(a) * (r * 0.95), Math.sin(a) * (r * 0.95));
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(40, 26, 8, 0.55)' : 'rgba(255, 240, 200, 0.28)';
      ctx.lineWidth = Math.max(1, r * 0.022);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const sx = Math.cos(a) * r * 0.88;
      const sy = Math.sin(a) * r * 0.88;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.065, 0, TAU);
      ctx.fillStyle = radial(ctx, sx - r * 0.02, sy - r * 0.02, 0, r * 0.07, [
        { at: 0, colour: owned ? '#fff6d8' : '#e0dcd4' },
        { at: 1, colour: owned ? '#6e4e20' : '#45423e' },
      ]);
      ctx.fill();
    }
  }
  if (!flat) {
    // A bright bevel on the upper left of the rim.
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.97, Math.PI * 0.95, Math.PI * 1.6);
    ctx.strokeStyle = owned ? 'rgba(255, 248, 220, 0.75)' : 'rgba(240, 236, 228, 0.4)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.stroke();
  }

  // The inset field, with a soft inner shadow.
  ctx.beginPath();
  ctx.arc(0, 0, field, 0, TAU);
  ctx.fillStyle = flat
    ? '#000000'
    : radial(ctx, 0, -field * 0.2, field * 0.1, field, [
        { at: 0, colour: owned ? '#2f2742' : '#1e1b24' },
        { at: 1, colour: '#09070d' },
      ]);
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.strokeStyle = flat ? '#ffffff' : '#120c04';
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, field, 0, TAU);
  ctx.clip();
  if (owned && !flat) {
    ctx.fillStyle = radial(ctx, 0, 0, 0, field, [
      { at: 0, colour: withAlpha(accent, 0.34) },
      { at: 1, colour: withAlpha(accent, 0) },
    ]);
    ctx.fillRect(-field, -field, field * 2, field * 2);
  }
  if (!flat) {
    ctx.beginPath();
    ctx.arc(field * 0.08, field * 0.12, field * 1.08, 0, TAU);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = field * 0.3;
    ctx.stroke();
    if (!small) {
      ctx.beginPath();
      ctx.arc(0, 0, field * 0.9, 0, TAU);
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();

  // The item, or its engraving.
  const k = field * (small ? 0.96 : 0.8);
  const entry = ART[id] ?? ART['midnight-crown']!;
  if (owned) {
    entry.art(ctx, k, p, small, options.ink ?? '#140d08');
  } else {
    ctx.save();
    ctx.beginPath();
    entry.shape(ctx, k);
    ctx.fillStyle = flat ? '#000000' : 'rgba(0, 0, 0, 0.55)';
    ctx.fill();
    ctx.strokeStyle = flat ? '#ffffff' : 'rgba(210, 200, 180, 0.42)';
    ctx.lineWidth = Math.max(1, k * 0.05);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Lens glint across the top of the field.
  if (!flat && owned && !small) {
    ctx.beginPath();
    ctx.ellipse(-field * 0.25, -field * 0.62, field * 0.42, field * 0.14, -0.35, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    sparkle(ctx, -r * 0.62, -r * 0.62, r * 0.13, 'rgba(255, 250, 230, 0.95)');
  }
  ctx.restore();
}
