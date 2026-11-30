import { themeFor, type Profile } from '@marrow/skeleton';
import { blit } from './gfx';
import type { Far, Progress } from './progress';
import { STAGES, type Stage } from './stages';
import { drawMedallion, type MedallionOptions } from './ui/items';
import {
  at,
  drawCartouche,
  drawCompass,
  drawCrest,
  drawPlace,
  lanternMarker,
  mapGhost,
  mapPalette,
  padlock,
  paintPaper,
  paintTerrain,
  riverLine,
  type MapPalette,
  type Rect,
} from './ui/map-art';
import { FONT, STATE_WORDS, drawInventory, drawStageCard, drawTab, rrect, socketSpots, type PlaceState } from './ui/panels';

// The story map of Grimsby Hollow and the item art. A hand-drawn map on dark ink-wash paper: the road
// winds through seven places, each drawn in ink, each with a lantern marker. Every place and item also
// has its name and state written beside it, so nothing is colour or picture alone.

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 540;
/** Where the story map menu panel sits (ui/screens.ts draws it there): the map keeps clear of it. */
export const MAP_MENU_AREA = { x: 500, y: 14, width: 450, height: 400 } as const;

/**
 * Draw one item as a medallion of radius `r` (so `2r` across), centred at x, y. Owned by default;
 * pass `{ owned: false }` for the empty engraved socket.
 */
export function drawItem(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, r: number, ink = '#14101f', options: MedallionOptions = {}): void {
  drawMedallion(ctx, id, x, y, r, { ink, ...options });
}

export interface MapArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapState {
  progress: Progress;
  /** The stage that will be played when the player presses. 0 for free practice. */
  selected: number;
  nowMs: number;
  /** The furthest share passed in one clean stretch, per stage and boss. */
  far?: Far;
  /** The target under the mouse: 'stage:3', 'items', 'back' or 'socket:2' (see `mapTargets`). */
  hover?: string | null;
  /** The map, or the items view. */
  view?: 'map' | 'items';
  /** In the items view: the stage whose item is on the card. */
  itemFocus?: number;
  /** Where the scanning menu is drawn, when it is open: the map keeps clear of it. */
  menu?: MapArea | null;
  /** One line on the card about what a press or click does. */
  hint?: string;
}

/** Where each place sits, as a share of the map's width and height. */
const NODE_AT: Record<number, [number, number]> = {
  1: [0.1, 0.76],
  2: [0.26, 0.5],
  3: [0.4, 0.77],
  4: [0.53, 0.42],
  5: [0.68, 0.74],
  6: [0.78, 0.45],
  7: [0.91, 0.21],
};

interface Layout {
  narrow: boolean;
  world: Rect;
  card: Rect | null;
  nodes: { stage: Stage; x: number; y: number }[];
  cartouche: Rect;
  itemsTab: Rect;
  compass: { x: number; y: number; r: number };
  itemsArea: Rect;
  backTab: Rect;
}

function layout(state: Pick<MapState, 'menu'>): Layout {
  const narrow = !!state.menu && state.menu.x < MAP_WIDTH - 100;
  const right = narrow ? Math.max(360, state.menu!.x - 14) : 600;
  const world: Rect = { x: 20, y: 20, w: right - 20, h: 400 };
  const nodes = STAGES.map((stage) => {
    const [u, v] = NODE_AT[stage.id] ?? [stage.at.x, stage.at.y];
    const [x, y] = at(world, u, v);
    return { stage, x, y };
  });
  const itemsArea: Rect = narrow ? { x: 20, y: 20, w: right - 20, h: 400 } : { x: 20, y: 20, w: 920, h: 400 };
  return {
    narrow,
    world,
    card: narrow ? null : { x: 616, y: 22, w: 326, h: 398 },
    nodes,
    cartouche: { x: world.x + 10, y: world.y + 6, w: 236, h: 60 },
    itemsTab: { x: world.x + 14, y: world.y + 76, w: 152, h: 32 },
    compass: { ...xy(at(world, 0.93, 0.84)), r: narrow ? 22 : 27 },
    itemsArea,
    backTab: { x: itemsArea.x + 8, y: itemsArea.y + 6, w: 150, h: 32 },
  };
}

const xy = ([x, y]: [number, number]): { x: number; y: number } => ({ x, y });

/** The road between two places: a gentle curve, bending one way and then the other. */
function roadSegment(a: { x: number; y: number }, b: { x: number; y: number }, i: number): [number, number][] {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = (i % 2 === 0 ? 1 : -1) * Math.min(34, len * 0.25);
  const cx = mx - (dy / len) * bend;
  const cy = my + (dx / len) * bend;
  const pts: [number, number][] = [];
  for (let k = 0; k <= 28; k++) {
    const t = k / 28;
    const m = 1 - t;
    pts.push([m * m * a.x + 2 * m * t * cx + t * t * b.x, m * m * a.y + 2 * m * t * cy + t * t * b.y]);
  }
  return pts;
}

/** Everything a pointer can choose on the map, as rectangles. */
export function mapTargets(state: Pick<MapState, 'menu' | 'view'>): { key: string; x: number; y: number; w: number; h: number }[] {
  const l = layout(state);
  if (state.view === 'items') {
    return [
      { key: 'back', ...l.backTab },
      ...socketSpots(l.itemsArea, STAGES.length).map((s) => ({ key: `socket:${s.id}`, x: s.x - s.r - 6, y: s.y - s.r - 12, w: s.r * 2 + 12, h: s.r * 2 + 30 })),
    ];
  }
  return [
    { key: 'items', ...l.itemsTab },
    ...l.nodes.map((n) => ({ key: `stage:${n.stage.id}`, x: n.x - 40, y: n.y - 56, w: 80, h: 100 })),
  ];
}

/** What is under the point (canvas pixels), or null. */
export function hitMap(state: Pick<MapState, 'menu' | 'view'>, x: number, y: number): string | null {
  if (state.menu && x >= state.menu.x && x <= state.menu.x + state.menu.width && y >= state.menu.y && y <= state.menu.y + state.menu.height) return null;
  const hit = mapTargets(state).find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h);
  return hit?.key ?? null;
}

function placeState(progress: Progress, stage: Stage): PlaceState {
  if (progress.cleared.includes(stage.id)) return 'cleared';
  const next = STAGES.find((s) => !progress.cleared.includes(s.id));
  return next?.id === stage.id ? 'open' : 'locked';
}

/** The static layer: paper, terrain, the places, the compass and the title. Painted once per layout. */
function paintStatic(c: CanvasRenderingContext2D, l: Layout, pal: MapPalette, scale: number): void {
  paintPaper(c, MAP_WIDTH, MAP_HEIGHT, pal);
  const river = riverLine(l.world);
  const bridges: { x: number; y: number; angle: number }[] = [];
  l.nodes.slice(1).forEach((n, i) => {
    const seg = roadSegment(l.nodes[i]!, n, i);
    let best = { d: Infinity, k: 0 };
    seg.forEach(([x, y], k) => {
      for (const [rx, ry] of river) {
        const d = Math.hypot(rx - x, ry - y);
        if (d < best.d) best = { d, k };
      }
    });
    if (best.d < 8 && best.k > 0 && best.k < seg.length - 1) {
      const [x0, y0] = seg[best.k - 1]!;
      const [x1, y1] = seg[best.k + 1]!;
      bridges.push({ x: seg[best.k]![0], y: seg[best.k]![1], angle: Math.atan2(y1 - y0, x1 - x0) });
    }
  });
  const keepOut: Rect[] = [
    ...l.nodes.map((n) => ({ x: n.x - 62, y: n.y - 72, w: 124, h: 132 })),
    { x: l.cartouche.x - 16, y: l.cartouche.y - 6, w: l.cartouche.w + 32, h: l.cartouche.h + 12 },
    { x: l.itemsTab.x - 6, y: l.itemsTab.y - 6, w: l.itemsTab.w + 12, h: l.itemsTab.h + 12 },
    { x: l.compass.x - l.compass.r - 8, y: l.compass.y - l.compass.r - 18, w: l.compass.r * 2 + 16, h: l.compass.r * 2 + 26 },
  ];
  paintTerrain(c, l.world, pal, { keepOut, bridges });
  drawCompass(c, l.compass.x, l.compass.y, l.compass.r, pal, FONT);
  drawCartouche(c, l.cartouche, 'Grimsby Hollow', 'The road of seven lanterns', pal, Math.min(scale, 1.15));
}

/**
 * The map is many small ink drawings, plates and a card, and almost none of it changes between frames
 * (only the lanterns' breath and the ghost's bob). So the whole frame is painted into one offscreen canvas and
 * copied to the screen; it is repainted when anything on it changes, and otherwise at 20 Hz for the animation.
 */
const MAP_TICK_MS = 50;
let mapLayer: { canvas: HTMLCanvasElement; c: CanvasRenderingContext2D; res: number; key: string } | null = null;

function mapKey(profile: Profile, state: MapState): string {
  const m = state.menu;
  const tick = profile.reducedMotion ? 0 : Math.floor(state.nowMs / MAP_TICK_MS);
  return [
    tick,
    profile.theme,
    profile.palette,
    profile.textScale,
    profile.reducedMotion ? 1 : 0,
    state.progress.cleared.join(','),
    state.selected,
    state.view ?? 'map',
    state.itemFocus ?? 0,
    state.hover ?? '',
    state.hint ?? '',
    m ? `${m.x},${m.y},${m.width},${m.height}` : '',
    state.far ? JSON.stringify(state.far) : '',
  ].join('|');
}

/** The story map, or the items view. */
export function drawMap(ctx: CanvasRenderingContext2D, profile: Profile, state: MapState): void {
  const scale = (typeof ctx.getTransform === 'function' ? ctx.getTransform()?.a : 0) ?? 0;
  if (typeof document === 'undefined' || !(scale > 0)) return drawMapLive(ctx, profile, state);
  const res = Math.max(1, Math.min(2, Math.round(scale * 2) / 2));
  try {
    if (!mapLayer || mapLayer.res !== res) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(MAP_WIDTH * res);
      canvas.height = Math.round(MAP_HEIGHT * res);
      const c = canvas.getContext('2d');
      if (!c || typeof c.drawImage !== 'function') return drawMapLive(ctx, profile, state);
      mapLayer = { canvas, c, res, key: '' };
    }
    const key = mapKey(profile, state);
    if (mapLayer.key !== key) {
      const c = mapLayer.c;
      c.setTransform(res, 0, 0, res, 0, 0);
      c.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      drawMapLive(c, profile, state);
      mapLayer.key = key;
    }
    ctx.drawImage(mapLayer.canvas, 0, 0, MAP_WIDTH, MAP_HEIGHT);
  } catch {
    drawMapLive(ctx, profile, state);
  }
}

function drawMapLive(ctx: CanvasRenderingContext2D, profile: Profile, state: MapState): void {
  const theme = themeFor(profile.theme, profile.palette);
  const flat = profile.theme === 'high-contrast';
  const pal = mapPalette(flat, theme.focus);
  const scale = Math.min(profile.textScale, 1.4);
  const l = layout(state);
  const key = `ghastly-map-${flat ? 'flat' : 'ink'}-${l.world.w}-${scale.toFixed(2)}`;
  blit(ctx, key, MAP_WIDTH, MAP_HEIGHT, 0, 0, (c) => paintStatic(c, l, pal, scale));

  const owned = (id: number): boolean => state.progress.cleared.includes(id);
  const reduced = profile.reducedMotion;
  const won = STAGES.filter((s) => owned(s.id));

  if (state.view === 'items') {
    // Cover the map with a darker sheet so the items read on their own.
    ctx.save();
    ctx.fillStyle = flat ? '#000000' : 'rgba(10, 9, 16, 0.86)';
    ctx.fillRect(14, 14, MAP_WIDTH - 28, MAP_HEIGHT - 28);
    ctx.restore();
    const hoverSocket = state.hover?.startsWith('socket:') ? Number(state.hover.slice(7)) : undefined;
    const focus = hoverSocket ?? (state.itemFocus || won[0]?.id || 1);
    drawInventory(ctx, l.itemsArea, { stages: STAGES, owned, focus, hover: hoverSocket, scale, reserveLeft: l.backTab.w + 14 }, pal);
    drawTab(ctx, l.backTab, 'Back to the map', pal, scale, { icon: 'back', hover: state.hover === 'back' });
    return;
  }

  // Fog over the places not reached yet.
  if (!flat) {
    for (const n of l.nodes) {
      if (placeState(state.progress, n.stage) !== 'locked') continue;
      const g = ctx.createRadialGradient?.(n.x, n.y - 20, 6, n.x, n.y - 20, 52);
      if (!g?.addColorStop) continue;
      g.addColorStop(0, 'rgba(14, 14, 24, 0.55)');
      g.addColorStop(1, 'rgba(14, 14, 24, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(n.x, n.y - 20, 52, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The road: firm gold dashes where you have been, faint dots ahead.
  ctx.save();
  ctx.lineCap = 'round';
  l.nodes.slice(1).forEach((n, i) => {
    const seg = roadSegment(l.nodes[i]!, n, i);
    const travelled = owned(l.nodes[i]!.stage.id);
    const trace = (): void => {
      ctx.beginPath();
      seg.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    };
    if (!flat) {
      trace();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(8, 6, 12, 0.55)';
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    trace();
    ctx.setLineDash(travelled ? [11, 7] : [1, 8]);
    ctx.strokeStyle = travelled ? pal.road : pal.flat ? '#ffffff' : 'rgba(230, 220, 194, 0.75)';
    ctx.lineWidth = travelled ? 3.4 : 3;
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.restore();

  // The little ink drawing of each place, over the road. Places not reached yet are dimmer, and unlit.
  for (const n of l.nodes) {
    const locked = placeState(state.progress, n.stage) === 'locked';
    ctx.save();
    if (locked && !flat) ctx.globalAlpha = 0.62;
    drawPlace(ctx, n.stage.id, n.x, n.y - 20, 1, {
      ink: pal.ink,
      fill: flat ? '#000000' : '#262838',
      glow: flat ? '#ffffff' : locked ? '#7d7464' : '#e7a64a',
      soft: pal.inkSoft,
    });
    ctx.restore();
  }

  // The places.
  const hoverStage = state.hover?.startsWith('stage:') ? Number(state.hover.slice(6)) : undefined;
  const ghostAt = state.selected || STAGES.find((s) => !owned(s.id))?.id || STAGES.length;
  const breath = reduced ? 1 : 0.85 + 0.15 * Math.sin(state.nowMs / 900);
  for (const n of l.nodes) {
    const st = placeState(state.progress, n.stage);
    const chosen = n.stage.id === state.selected;
    ctx.save();
    // Stone base.
    ctx.beginPath();
    ctx.ellipse(n.x, n.y + 8, 14, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = flat ? '#000000' : 'rgba(10, 8, 14, 0.7)';
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    if (st === 'locked') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(n.x, n.y - 2, 11, 0, Math.PI * 2);
      ctx.fillStyle = flat ? '#000000' : '#1a1724';
      ctx.fill();
      ctx.strokeStyle = flat ? '#ffffff' : '#a89e88';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      padlock(ctx, n.x, n.y - 3, 1.1, flat ? '#ffffff' : '#c9bea4', flat ? '#000000' : '#1a1724');
    } else {
      lanternMarker(ctx, n.x, n.y, true, pal, st === 'open' ? breath : 0.55);
    }
    if (st === 'cleared') drawCrest(ctx, n.stage.boss.look, n.x + 19, n.y - 11, 12, pal);
    // Chosen: a bold ring with four ticks. Under the mouse: a dashed ring.
    if (chosen || hoverStage === n.stage.id) {
      ctx.save();
      ctx.strokeStyle = pal.focus;
      ctx.lineWidth = chosen ? 3 : 2;
      if (!chosen) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(n.x, n.y - 1, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (chosen) {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + (i * Math.PI) / 2;
          ctx.moveTo(n.x + Math.cos(a) * 23, n.y - 1 + Math.sin(a) * 23);
          ctx.lineTo(n.x + Math.cos(a) * 29, n.y - 1 + Math.sin(a) * 29);
        }
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }
    // Name plate, then the state in words.
    ctx.save();
    ctx.font = `bold ${Math.round(13 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const name = n.stage.name;
    const tw = Math.min(118, ctx.measureText(name).width);
    const py = n.y + 26;
    ctx.beginPath();
    rrect(ctx, n.x - tw / 2 - 8, py - 10 * scale, tw + 16, 20 * scale, 4);
    ctx.fillStyle = flat ? '#000000' : 'rgba(14, 11, 20, 0.88)';
    ctx.fill();
    ctx.strokeStyle = chosen ? pal.focus : flat ? '#ffffff' : 'rgba(230, 220, 194, 0.55)';
    ctx.lineWidth = chosen ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = pal.plateText;
    ctx.fillText(name, n.x, py + 1, 118);
    const words = [STATE_WORDS[st], chosen ? 'chosen' : ''].filter(Boolean).join(', ');
    ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
    const sy = py + 18 * scale;
    ctx.lineWidth = 3;
    ctx.strokeStyle = flat ? '#000000' : 'rgba(18, 16, 28, 0.9)';
    ctx.lineJoin = 'round';
    ctx.strokeText(words, n.x, sy, 124);
    ctx.fillStyle = chosen ? pal.plateText : pal.plateMuted;
    ctx.fillText(words, n.x, sy, 124);
    if (l.narrow && chosen) {
      // With the menu open there is no card: the rule goes under the chosen place.
      ctx.font = `bold ${Math.round(12 * scale)}px ${FONT}`;
      ctx.strokeText(n.stage.rule, n.x, sy + 15 * scale, 124);
      ctx.fillStyle = pal.plateText;
      ctx.fillText(n.stage.rule, n.x, sy + 15 * scale, 124);
    }
    ctx.restore();
  }
  const g = l.nodes.find((n) => n.stage.id === ghostAt);
  if (g) mapGhost(ctx, g.x - 30, g.y - 6, state.nowMs, reduced, pal);

  // The items tab.
  const lastWon = won.at(-1);
  drawTab(ctx, l.itemsTab, `Items: ${won.length} of ${STAGES.length}`, pal, scale, {
    hover: state.hover === 'items',
    itemId: lastWon?.boss.item.id ?? 'pumpkin-lantern',
    owned: !!lastWon,
  });

  // The card for the place under the mouse, or the chosen one.
  if (l.card) {
    const shown = (hoverStage && STAGES.find((s) => s.id === hoverStage)) || STAGES.find((s) => s.id === state.selected);
    const hint =
      state.hint ??
      (shown
        ? shown.id === state.selected
          ? 'Press, or click this place again, to play.'
          : 'Click to choose this place.'
        : 'Press to play, or click a place on the map.');
    drawStageCard(
      ctx,
      l.card,
      {
        stage: shown,
        state: shown ? placeState(state.progress, shown) : 'open',
        best: shown ? state.far?.[String(shown.id)] : undefined,
        bossBest: shown ? state.far?.[`${shown.id}b`] : undefined,
        owned: shown ? owned(shown.id) : false,
        hint,
        scale: Math.min(scale, 1.2),
      },
      pal,
    );
  }
}
