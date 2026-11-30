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

// ---- Mabel ----------------------------------------------------------------------
// Drawn in her own units: (0, 0) is where her skirt fades into mist, up is negative, about 230 units tall. She stands
// turned three-quarters to the viewer's left, toward the candle she holds at her chest.

/** Her outline: skirt, bodice, shoulders and head, as one path (for her glow and her moonlit rim). */
function mabelOutline(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(-60, -4);
  ctx.bezierCurveTo(-52, -48, -32, -92, -15, -118);
  ctx.lineTo(-17, -150);
  ctx.quadraticCurveTo(-27, -170, -16, -174);
  ctx.lineTo(-5, -184);
  ctx.bezierCurveTo(-15, -192, -16, -220, 1, -222);
  ctx.bezierCurveTo(14, -224, 20, -212, 15, -198);
  ctx.lineTo(6, -184);
  ctx.lineTo(19, -175);
  ctx.quadraticCurveTo(30, -170, 19, -150);
  ctx.lineTo(17, -118);
  ctx.bezierCurveTo(32, -92, 52, -50, 62, -6);
  ctx.closePath();
}

function mabelSkirt(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(-15, -118);
  ctx.bezierCurveTo(-32, -92, -52, -48, -60, -4);
  ctx.quadraticCurveTo(-46, 4, -32, -3);
  ctx.quadraticCurveTo(-16, 5, 0, -2);
  ctx.quadraticCurveTo(18, 5, 34, -3);
  ctx.quadraticCurveTo(50, 3, 62, -6);
  ctx.bezierCurveTo(52, -50, 32, -92, 17, -118);
  ctx.closePath();
}

/** Mabel: a Victorian housemaid's ghost in a long dark dress, apron and frilled cap, a brass candlestick at her chest.
 * Translucent and cool-glowing, her hem dissolving into mist; the candle warms her face and hands. */
function mabel(ctx: Ctx, x: number, base: number, s: number, flicker: number): void {
  const fx = -25; // the flame, in her units
  const fy = -170;
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(s, s);

  // Her cool aura, and the candle's warm pool on the wall behind her.
  glow(ctx, 0, -120, 150, 'rgba(120,150,235,0.35)', 0.6);
  glow(ctx, fx, fy, 210 * flicker, 'rgba(255,170,80,0.55)', 0.45);

  // Her soft outer glow.
  ctx.save();
  ctx.shadowColor = 'rgba(150,185,255,0.9)';
  ctx.shadowBlur = 22 * s;
  ctx.globalAlpha = 0.2;
  const aura = linear(ctx, 0, -220, 0, 0);
  aura.addColorStop(0, 'rgba(159,182,255,1)');
  aura.addColorStop(0.6, 'rgba(159,182,255,0.7)');
  aura.addColorStop(1, 'rgba(159,182,255,0)');
  ctx.fillStyle = aura;
  mabelOutline(ctx);
  ctx.fill();
  ctx.restore();

  // The skirt: dark, full, see-through, fading into mist.
  const skirt = linear(ctx, 0, -120, 0, 0);
  skirt.addColorStop(0, 'rgba(62,72,118,0.8)');
  skirt.addColorStop(0.55, 'rgba(72,86,140,0.5)');
  skirt.addColorStop(1, 'rgba(140,165,230,0)');
  ctx.fillStyle = skirt;
  mabelSkirt(ctx);
  ctx.fill();
  // Its folds, catching the glow.
  ctx.lineCap = 'round';
  for (const [x0, x1, a] of [[-8, -40, 0.22], [2, -12, 0.16], [9, 20, 0.2], [13, 44, 0.24]] as const) {
    const fold = linear(ctx, 0, -110, 0, -10);
    fold.addColorStop(0, `rgba(185,205,255,${a})`);
    fold.addColorStop(1, 'rgba(185,205,255,0)');
    ctx.strokeStyle = fold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, -112);
    ctx.quadraticCurveTo((x0 + x1) / 2 + 3, -60, x1, -12);
    ctx.stroke();
  }

  // The bodice.
  ctx.fillStyle = 'rgba(58,66,110,0.86)';
  ctx.beginPath();
  ctx.moveTo(-15, -116);
  ctx.lineTo(-17, -150);
  ctx.quadraticCurveTo(-20, -168, -12, -173);
  ctx.lineTo(13, -173);
  ctx.quadraticCurveTo(21, -168, 19, -150);
  ctx.lineTo(17, -116);
  ctx.closePath();
  ctx.fill();

  // The apron: skirt, frilled hem, waistband, bib and straps, ties in a bow at her back.
  const apron = linear(ctx, 0, -120, 0, -30);
  apron.addColorStop(0, 'rgba(236,242,255,0.88)');
  apron.addColorStop(1, 'rgba(210,222,255,0.42)');
  ctx.fillStyle = apron;
  ctx.beginPath();
  ctx.moveTo(-18, -118);
  ctx.lineTo(19, -118);
  ctx.bezierCurveTo(26, -96, 30, -62, 29, -40);
  for (let k = 0; k < 6; k++) ctx.quadraticCurveTo(25 - k * 9, -33 + (k % 2) * 2, 20 - k * 9, -37 + (k % 2));
  ctx.lineTo(-27, -38);
  ctx.bezierCurveTo(-28, -62, -24, -96, -18, -118);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,170,225,0.35)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-6, -114);
  ctx.quadraticCurveTo(-9, -80, -12, -42);
  ctx.moveTo(8, -114);
  ctx.quadraticCurveTo(12, -80, 15, -42);
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,245,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(-9, -118);
  ctx.lineTo(-8, -158);
  ctx.lineTo(10, -158);
  ctx.lineTo(11, -118);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(235,242,255,0.8)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-7, -157);
  ctx.lineTo(-11, -172);
  ctx.moveTo(9, -157);
  ctx.lineTo(13, -172);
  ctx.stroke();
  ctx.fillStyle = 'rgba(236,242,255,0.92)';
  ctx.fillRect(-18, -122, 37, 5);
  // The bow, peeking at her right hip, and its tails.
  ctx.beginPath();
  ctx.ellipse(23, -123, 6, 3, -0.5, 0, Math.PI * 2);
  ctx.ellipse(24, -116, 5, 2.6, 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,238,255,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(22, -118);
  ctx.quadraticCurveTo(29, -104, 27, -88);
  ctx.moveTo(23, -118);
  ctx.quadraticCurveTo(33, -108, 34, -94);
  ctx.stroke();

  // Her far arm, across her body to steady the candlestick's dish; her near arm, holding its stem.
  ctx.strokeStyle = 'rgba(66,76,124,0.92)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(16, -160);
  ctx.quadraticCurveTo(22, -132, 12, -126);
  ctx.lineTo(-14, -136);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-17, -160);
  ctx.quadraticCurveTo(-26, -136, -30, -132);
  ctx.lineTo(-27, -142);
  ctx.stroke();
  // Puffed sleeves.
  ctx.fillStyle = 'rgba(178,196,250,0.5)';
  ctx.beginPath();
  ctx.ellipse(-17, -164, 8, 9, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(17, -164, 7, 8.5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Their gathers at the shoulder seam and cuff.
  ctx.strokeStyle = 'rgba(90,104,160,0.5)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (const [gx, d] of [[-17, -1], [17, 1]] as const) {
    for (const o of [-4, 0, 4]) {
      ctx.moveTo(gx + o, -172);
      ctx.quadraticCurveTo(gx + o + d * 1.5, -165, gx + o * 0.7, -157);
    }
  }
  ctx.stroke();

  // The brass chamberstick.
  const brass = linear(ctx, fx - 12, 0, fx + 12, 0);
  brass.addColorStop(0, '#f0c66a');
  brass.addColorStop(0.5, '#a87a2c');
  brass.addColorStop(1, '#5c3e14');
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.ellipse(fx, -136, 12, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(fx - 2, -147, 4, 11);
  ctx.beginPath();
  ctx.ellipse(fx, -147, 4.5, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9963c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(fx + 14, -137, 3, -Math.PI * 0.5, Math.PI * 0.6);
  ctx.stroke();
  // The candle, its drip, and its flame.
  ctx.fillStyle = '#f3e6c6';
  ctx.fillRect(fx - 2.4, -164, 4.8, 17);
  ctx.fillStyle = '#fff4dc';
  ctx.fillRect(fx + 1, -164, 1.6, 6);
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(fx, -164);
  ctx.lineTo(fx, -166.5);
  ctx.stroke();
  const fh = 8 * flicker;
  const flame = radial(ctx, fx, fy + 2, 0, fx, fy, fh);
  flame.addColorStop(0, '#fffbe8');
  flame.addColorStop(0.5, '#ffd27a');
  flame.addColorStop(1, 'rgba(255,140,40,0.2)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(fx, fy - fh);
  ctx.bezierCurveTo(fx + 3.4, fy - fh * 0.3, fx + 3, fy + 4, fx, fy + 4);
  ctx.bezierCurveTo(fx - 3, fy + 4, fx - 3.4, fy - fh * 0.3, fx, fy - fh);
  ctx.fill();
  glow(ctx, fx, fy, 22, 'rgba(255,225,150,1)', 0.75 * flicker);

  // Her hands, warm from the flame.
  ctx.fillStyle = '#efdcc8';
  ctx.beginPath();
  ctx.ellipse(-27, -143, 3.6, 3, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-14, -134.5, 4, 2.6, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // The high collar, with a small brooch.
  ctx.fillStyle = 'rgba(225,232,252,0.92)';
  ctx.beginPath();
  ctx.moveTo(-7, -173);
  ctx.lineTo(-5, -185);
  ctx.quadraticCurveTo(0, -183.5, 5, -185);
  ctx.lineTo(8, -173);
  ctx.quadraticCurveTo(0, -170, -7, -173);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,160,215,0.5)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-6, -180);
  ctx.quadraticCurveTo(0, -178.5, 6.5, -180);
  ctx.stroke();
  ctx.fillStyle = '#e0b860';
  ctx.beginPath();
  ctx.arc(-0.5, -176, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // The head, turned toward the candle.
  const skin = linear(ctx, -14, 0, 14, 0);
  skin.addColorStop(0, '#f6dfc6');
  skin.addColorStop(0.45, '#e2e3f2');
  skin.addColorStop(1, '#b9c6ec');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(-1, -186);
  ctx.bezierCurveTo(-9, -187, -14, -194, -14, -202);
  ctx.bezierCurveTo(-14, -212, -8, -218, 0, -218);
  ctx.bezierCurveTo(9, -218, 13, -211, 12, -202);
  ctx.bezierCurveTo(11, -193, 6, -186, -1, -186);
  ctx.fill();
  // Hair: swept back into a bun, a few loose strands.
  ctx.fillStyle = 'rgba(78,74,104,0.95)';
  ctx.beginPath();
  ctx.moveTo(-14.5, -203);
  ctx.bezierCurveTo(-16, -216, -7, -222, 1, -222);
  ctx.bezierCurveTo(11, -222, 17, -213, 15, -200);
  ctx.bezierCurveTo(14, -194, 11, -190, 8.5, -189);
  ctx.bezierCurveTo(9, -196, 7, -203, 3, -207);
  ctx.bezierCurveTo(-2, -210.5, -9, -209.5, -14.5, -203);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(12, -213, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Her ear, in front of the hair.
  ctx.fillStyle = '#c4cdee';
  ctx.beginPath();
  ctx.ellipse(6.5, -200, 1.8, 3, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(78,74,104,0.95)';
  ctx.strokeStyle = 'rgba(150,150,190,0.55)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(11, -214, 4.5, 0.4, 3.6);
  ctx.moveTo(-12, -207);
  ctx.quadraticCurveTo(-16, -199, -13, -192);
  ctx.moveTo(-10, -209);
  ctx.quadraticCurveTo(-12, -203, -11, -198);
  ctx.moveTo(12, -197);
  ctx.quadraticCurveTo(15, -190, 13, -184);
  ctx.stroke();
  // The frilled cap, with its ribbon trailing behind.
  ctx.fillStyle = 'rgba(244,247,255,0.95)';
  ctx.beginPath();
  // The crown, a soft gathered puff on the back of her head.
  ctx.ellipse(5, -217, 10, 5.5, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,165,215,0.55)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (const o of [-5, 0, 5]) {
    ctx.moveTo(5 + o, -221);
    ctx.quadraticCurveTo(6 + o * 1.2, -217, 5 + o * 0.8, -213);
  }
  ctx.stroke();
  // The frill along its front edge: a row of little scallops over her hairline.
  ctx.fillStyle = 'rgba(248,250,255,0.96)';
  for (let k = 0; k < 7; k++) {
    const t = k / 6;
    const cx = -11 + t * 21;
    const cy = -212 - t * 6 - Math.sin(t * Math.PI) * 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(150,165,215,0.5)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-11, -211);
  ctx.quadraticCurveTo(0, -217, 10, -217);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,238,255,0.7)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(15, -216);
  ctx.bezierCurveTo(21, -210, 18, -201, 22, -194);
  ctx.stroke();
  // The face: soft lidded eyes, brows, a small nose, a small wry smile.
  ctx.strokeStyle = 'rgba(70,62,88,0.85)';
  ctx.fillStyle = 'rgba(52,48,78,0.9)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(-8.5, -202, 1.6, 1.1, 0, 0, Math.PI * 2);
  ctx.ellipse(-0.5, -202, 1.9, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,235,200,0.9)';
  ctx.fillRect(-9.4, -202.6, 0.6, 0.6);
  ctx.fillRect(-1.5, -202.7, 0.7, 0.7);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-11, -202.4);
  ctx.quadraticCurveTo(-8.5, -204.6, -6.4, -202.6);
  ctx.moveTo(-3.2, -202.6);
  ctx.quadraticCurveTo(-0.5, -205, 2.3, -202.8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(96,84,110,0.6)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-11.5, -206.5);
  ctx.quadraticCurveTo(-9, -208, -6.5, -207);
  ctx.moveTo(-3, -207.2);
  ctx.quadraticCurveTo(0, -208.4, 3, -207);
  ctx.moveTo(-5.2, -201);
  ctx.quadraticCurveTo(-6.6, -197, -4.6, -196.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,80,90,0.75)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8, -192.6);
  ctx.quadraticCurveTo(-4.5, -191, -1, -193.4);
  ctx.stroke();
  glow(ctx, -9, -196, 7, 'rgba(255,150,120,0.6)', 0.35);

  // The candle's warm rim on her face and hands, and the moon's cool rim from the window behind.
  glow(ctx, -14, -200, 26, 'rgba(255,190,110,0.8)', 0.45 * flicker);
  glow(ctx, -20, -140, 24, 'rgba(255,190,110,0.8)', 0.4 * flicker);
  ctx.save();
  mabelOutline(ctx);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  // On the skirt the rim fades out going down, into the mist.
  const skirtRim = linear(ctx, 0, -118, 0, -30);
  skirtRim.addColorStop(0, 'rgba(160,190,255,0.32)');
  skirtRim.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.strokeStyle = skirtRim;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(17, -118);
  ctx.bezierCurveTo(32, -92, 52, -50, 62, -6);
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-80, -240, 160, 124);
  ctx.clip();
  const moon = linear(ctx, 6, 0, 26, 0);
  moon.addColorStop(0, 'rgba(140,170,255,0)');
  moon.addColorStop(1, 'rgba(170,198,255,0.4)');
  ctx.strokeStyle = moon;
  ctx.lineWidth = 4;
  mabelOutline(ctx);
  ctx.stroke();
  ctx.restore();

  // The mist where her feet would be.
  for (const [mx, my, mr] of [[-40, -4, 40], [0, 0, 48], [42, -4, 40], [-10, 8, 60]] as const) {
    glow(ctx, mx, my, mr, 'rgba(160,185,240,0.5)', 0.35);
  }
  ctx.restore();
}

/** The front stairs of Hollowmere by candle and moonlight: papered wall, a portrait, a staircase with its banister,
 * a cobweb, floorboards running back to the dark. Kept dim, so Mabel reads first. */
function stairHall(ctx: Ctx, flicker: number): void {
  const g = linear(ctx, 0, 0, 0, 420);
  g.addColorStop(0, '#08060c');
  g.addColorStop(1, '#1a1322');
  ctx.fillStyle = g;
  ctx.fillRect(-60, -60, W + 120, 480);
  // Damask wallpaper: a faint lattice of lozenges.
  ctx.strokeStyle = 'rgba(190,170,220,0.05)';
  ctx.lineWidth = 1;
  for (let y = -40; y < 340; y += 44) {
    for (let x = -60 + ((y / 44) % 2 ? 22 : 0); x < W + 60; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.quadraticCurveTo(x + 9, y, x, y + 14);
      ctx.quadraticCurveTo(x - 9, y, x, y - 14);
      ctx.stroke();
    }
  }
  // The dado rail and wainscot.
  ctx.fillStyle = '#120c14';
  ctx.fillRect(-60, 330, W + 120, 80);
  ctx.fillStyle = 'rgba(255,220,180,0.07)';
  ctx.fillRect(-60, 328, W + 120, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  for (let x = 20; x < W; x += 110) ctx.strokeRect(x, 342, 90, 56);

  // The tall window: frame, panes, the moon behind rain-streaked glass, a curtain, the sill.
  const wx = 700;
  const ww = 130;
  const sky = linear(ctx, 0, 60, 0, 300);
  sky.addColorStop(0, '#1c2550');
  sky.addColorStop(1, '#2c3a70');
  ctx.fillStyle = sky;
  ctx.fillRect(wx, 60, ww, 240);
  glow(ctx, wx + 92, 108, 40, 'rgba(220,230,255,0.9)', 0.7);
  ctx.fillStyle = 'rgba(230,236,255,0.85)';
  ctx.beginPath();
  ctx.arc(wx + 92, 108, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,205,255,0.12)';
  const r = rng(12);
  for (let k = 0; k < 26; k++) {
    const rx = wx + r() * ww;
    const ry = 64 + r() * 220;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 1, ry + 8 + r() * 10);
    ctx.stroke();
  }
  glow(ctx, wx + ww / 2, 180, 270, 'rgba(140,165,255,0.3)', 0.7);
  ctx.fillStyle = '#07050b';
  ctx.fillRect(wx + ww / 2 - 3, 60, 6, 240);
  ctx.fillRect(wx, 140, ww, 4);
  ctx.fillRect(wx, 220, ww, 4);
  ctx.strokeStyle = '#2a1c18';
  ctx.lineWidth = 10;
  ctx.strokeRect(wx - 5, 55, ww + 10, 250);
  ctx.fillStyle = '#2a1c18';
  ctx.fillRect(wx - 16, 300, ww + 32, 10);
  ctx.fillStyle = 'rgba(160,185,255,0.25)';
  ctx.fillRect(wx - 16, 300, ww + 32, 2);
  // A heavy curtain gathered at the left of the window.
  const cur = linear(ctx, wx - 40, 0, wx + 20, 0);
  cur.addColorStop(0, '#1a0c14');
  cur.addColorStop(0.7, '#33162a');
  cur.addColorStop(1, '#14080f');
  ctx.fillStyle = cur;
  ctx.beginPath();
  ctx.moveTo(wx - 40, 40);
  ctx.lineTo(wx + 22, 40);
  ctx.bezierCurveTo(wx + 8, 140, wx + 14, 210, wx - 4, 260);
  ctx.bezierCurveTo(wx + 6, 300, wx - 8, 360, wx - 6, 410);
  ctx.lineTo(wx - 44, 410);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1e1016';
  ctx.fillRect(wx - 60, 34, ww + 100, 10);

  // A portrait in a gilt frame, a stern face in the dark of it.
  const px = 586;
  const py = 96;
  ctx.fillStyle = '#3a2a14';
  ctx.fillRect(px, py, 76, 96);
  ctx.strokeStyle = 'rgba(214,170,90,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 2, py + 2, 72, 92);
  ctx.fillStyle = '#120d12';
  ctx.beginPath();
  ctx.ellipse(px + 38, py + 48, 28, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,130,120,0.22)';
  ctx.beginPath();
  ctx.ellipse(px + 38, py + 40, 10, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px + 16, py + 84);
  ctx.quadraticCurveTo(px + 38, py + 50, px + 60, py + 84);
  ctx.fill();
  glow(ctx, px + 20, py + 30, 50, 'rgba(255,190,110,0.5)', 0.25 * flicker);

  // The staircase behind her, its foot at her right, climbing away to the left (drawn mirrored): treads with lit
  // nosings, then the banister.
  ctx.save();
  ctx.translate(624, 0);
  ctx.scale(-1, 1);
  const steps = 9;
  const run = 34;
  const rise = 30;
  const sx = 30;
  const sy = 410;
  ctx.fillStyle = '#100a12';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  for (let k = 0; k < steps; k++) {
    ctx.lineTo(sx + k * run, sy - (k + 1) * rise);
    ctx.lineTo(sx + (k + 1) * run, sy - (k + 1) * rise);
  }
  ctx.lineTo(sx + steps * run + 40, sy - steps * rise);
  ctx.lineTo(sx + steps * run + 40, sy);
  ctx.closePath();
  ctx.fill();
  // The stringer, a dark board running up the stairs.
  ctx.fillStyle = '#1c1218';
  ctx.beginPath();
  ctx.moveTo(sx + 40, sy);
  ctx.lineTo(sx + steps * run + 40, sy - steps * rise);
  ctx.lineTo(sx + steps * run + 40, sy - steps * rise + 18);
  ctx.lineTo(sx + 70, sy);
  ctx.closePath();
  ctx.fill();
  for (let k = 0; k < steps; k++) {
    const tx = sx + k * run;
    const ty = sy - (k + 1) * rise;
    ctx.fillStyle = 'rgba(190,200,255,0.1)';
    ctx.fillRect(tx - 3, ty, run + 3, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(tx, ty + 2, run, rise - 2);
  }
  // Balusters, rail and newel post.
  const railY = (x: number): number => sy - 76 - ((x - sx) / run) * rise;
  ctx.strokeStyle = '#2b1c1a';
  ctx.lineWidth = 3;
  for (let k = 0; k < steps; k++) {
    for (const off of [8, 24]) {
      const bx = sx + k * run + off;
      ctx.beginPath();
      ctx.moveTo(bx, sy - (k + 1) * rise);
      ctx.lineTo(bx, railY(bx));
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#3a2620';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(sx - 6, railY(sx - 6));
  ctx.lineTo(sx + steps * run + 20, railY(sx + steps * run + 20));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,200,140,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx - 6, railY(sx - 6) - 3);
  ctx.lineTo(sx + steps * run + 20, railY(sx + steps * run + 20) - 3);
  ctx.stroke();
  ctx.fillStyle = '#2e1e1a';
  ctx.fillRect(sx - 14, sy - 96, 18, 96);
  ctx.beginPath();
  ctx.arc(sx - 5, sy - 102, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // A cobweb in the top corner.
  ctx.strokeStyle = 'rgba(200,210,240,0.13)';
  ctx.lineWidth = 0.8;
  const cx = W - 4;
  const cy = -2;
  for (let k = 0; k <= 5; k++) {
    const a = Math.PI * (0.5 + k * 0.1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
    ctx.stroke();
  }
  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    for (let k = 0; k <= 5; k++) {
      const a = Math.PI * (0.5 + k * 0.1);
      const d = ring * 26;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.quadraticCurveTo(cx + Math.cos(a - 0.15) * d * 0.88, cy + Math.sin(a - 0.15) * d * 0.88, x, y);
    }
    ctx.stroke();
  }

  // Floorboards running back toward the dark, and the moonbeam across them.
  const fl = linear(ctx, 0, 410, 0, H);
  fl.addColorStop(0, '#0e0910');
  fl.addColorStop(1, '#1a1014');
  ctx.fillStyle = fl;
  ctx.fillRect(-60, 410, W + 120, 200);
  ctx.strokeStyle = 'rgba(255,230,200,0.045)';
  ctx.lineWidth = 1;
  for (let k = -12; k <= 12; k++) {
    ctx.beginPath();
    ctx.moveTo(480 + k * 40, 410);
    ctx.lineTo(480 + k * 120, H + 60);
    ctx.stroke();
  }
  for (const y of [418, 430, 446, 468, 498, 536]) {
    ctx.beginPath();
    ctx.moveTo(-60, y);
    ctx.lineTo(W + 60, y);
    ctx.stroke();
  }
  ctx.save();
  const beam = linear(ctx, 0, 410, 0, H);
  beam.addColorStop(0, 'rgba(159,182,255,0.1)');
  beam.addColorStop(1, 'rgba(159,182,255,0.02)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(wx, 410);
  ctx.lineTo(wx + ww, 410);
  ctx.lineTo(wx + ww + 120, H + 40);
  ctx.lineTo(wx - 60, H + 40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Dust motes drifting in the light: slow, and still with reduced motion (`live` is 0 then). */
function motes(ctx: Ctx, seed: number, live: number): void {
  const r = rng(seed);
  for (let k = 0; k < 46; k++) {
    const x = r() * W;
    const y0 = r() * H;
    const a = 0.08 + r() * 0.22;
    const y = (y0 - live * (4 + r() * 6) + H) % H;
    const warm = x < 560 && x > 260 && y < 380;
    ctx.globalAlpha = warm ? a * 1.6 : a;
    ctx.fillStyle = warm ? '#ffd9a0' : '#c8d4ff';
    ctx.fillRect(x + Math.sin(live * 0.3 + k) * 3, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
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
      stairHall(ctx, flicker);
      // She floats a little, slowly (still with reduced motion, when `live` is 0).
      const float = Math.sin(live * 0.9) * 4;
      mabel(ctx, 460, 492 + float, 1.55, flicker);
      motes(ctx, 2, live);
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
