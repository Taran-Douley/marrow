import { hash, linear, radial, type Ctx } from '../gfx';
import type { Stage } from '../stages';
import { drawMedallion } from './items';
import { drawCrest, drawPlace, lanternMarker, padlock, type MapPalette, type Rect } from './map-art';

// The parchment card beside the map, the items view, and the small tabs. Every state is said in words
// as well as shown by shape: "Cleared", "Open", "Not reached yet", "Won", "Empty".

export const FONT = '"Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif';

/** A rounded rectangle path, or a plain one where the canvas has no roundRect. */
export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}

/** Split text into lines that fit `width`. */
export function wrap(c: Ctx, text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let lineNow = '';
  for (const w of words) {
    const next = lineNow ? `${lineNow} ${w}` : w;
    if (lineNow && c.measureText(next).width > width) {
      lines.push(lineNow);
      lineNow = w;
    } else lineNow = next;
  }
  if (lineNow) lines.push(lineNow);
  return lines;
}

/** An aged parchment sheet with a soft deckled edge, stains and a darker rim. */
export function parchment(c: Ctx, r: Rect, pal: MapPalette, seed = 1): void {
  c.save();
  if (!pal.flat) {
    c.fillStyle = 'rgba(0, 0, 0, 0.5)';
    c.fillRect(r.x + 4, r.y + 6, r.w, r.h);
  }
  // Deckled outline.
  c.beginPath();
  const step = 9;
  const jag = (i: number): number => (pal.flat ? 0 : (hash(i, seed) - 0.5) * 2.4);
  let i = 0;
  c.moveTo(r.x, r.y);
  for (let x = r.x; x <= r.x + r.w; x += step) c.lineTo(x, r.y + jag(i++));
  for (let y = r.y; y <= r.y + r.h; y += step) c.lineTo(r.x + r.w + jag(i++), y);
  for (let x = r.x + r.w; x >= r.x; x -= step) c.lineTo(x, r.y + r.h + jag(i++));
  for (let y = r.y + r.h; y >= r.y; y -= step) c.lineTo(r.x + jag(i++), y);
  c.closePath();
  c.fillStyle = pal.flat
    ? '#000000'
    : radial(c, r.x + r.w * 0.45, r.y + r.h * 0.4, 10, Math.max(r.w, r.h) * 0.8, [
        { at: 0, colour: '#f1e5c6' },
        { at: 0.7, colour: pal.card },
        { at: 1, colour: '#c4ab78' },
      ]);
  c.fill();
  c.strokeStyle = pal.cardEdge;
  c.lineWidth = pal.flat ? 2 : 1.2;
  c.stroke();
  if (!pal.flat) {
    c.save();
    c.clip();
    for (let s = 0; s < 14; s++) {
      const x = r.x + hash(s, seed + 7) * r.w;
      const y = r.y + hash(s, seed + 8) * r.h;
      const rr = 14 + hash(s, seed + 9) * 50;
      c.fillStyle = radial(c, x, y, 0, rr, [
        { at: 0, colour: 'rgba(140, 100, 40, 0.08)' },
        { at: 1, colour: 'rgba(140, 100, 40, 0)' },
      ]);
      c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    for (let s = 0; s < 260; s++) {
      c.fillStyle = `rgba(90, 60, 20, ${0.04 + hash(s, seed + 3) * 0.08})`;
      c.fillRect(r.x + hash(s, seed + 1) * r.w, r.y + hash(s, seed + 2) * r.h, 1, 1);
    }
    c.lineWidth = 10;
    c.strokeStyle = 'rgba(110, 70, 20, 0.14)';
    c.strokeRect(r.x, r.y, r.w, r.h);
    c.restore();
    // An inner ruled frame.
    c.strokeStyle = 'rgba(90, 60, 30, 0.45)';
    c.lineWidth = 1;
    c.strokeRect(r.x + 7, r.y + 7, r.w - 14, r.h - 14);
  }
  c.restore();
}

/** A divider with a small diamond in the middle. */
function divider(c: Ctx, x: number, y: number, w: number, colour: string): void {
  c.save();
  c.strokeStyle = colour;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w / 2 - 7, y);
  c.moveTo(x + w / 2 + 7, y);
  c.lineTo(x + w, y);
  c.stroke();
  c.beginPath();
  c.moveTo(x + w / 2, y - 4);
  c.lineTo(x + w / 2 + 5, y);
  c.lineTo(x + w / 2, y + 4);
  c.lineTo(x + w / 2 - 5, y);
  c.closePath();
  c.fillStyle = colour;
  c.fill();
  c.restore();
}

/** A tab button: a small dark plate with an icon and words. Returns nothing; the rect is the hit area. */
export function drawTab(c: Ctx, r: Rect, label: string, pal: MapPalette, scale: number, opts: { hover?: boolean; icon?: 'items' | 'back'; itemId?: string; owned?: boolean } = {}): void {
  c.save();
  c.beginPath();
  rrect(c, r.x, r.y, r.w, r.h, 6);
  c.fillStyle = pal.flat
    ? '#000000'
    : linear(c, 0, r.y, 0, r.y + r.h, [
        { at: 0, colour: '#2e2840' },
        { at: 1, colour: '#16121e' },
      ]);
  c.fill();
  c.strokeStyle = opts.hover ? pal.focus : pal.ink;
  c.lineWidth = opts.hover ? 3 : 1.4;
  c.stroke();
  const iconX = r.x + 18;
  const cy = r.y + r.h / 2;
  if (opts.icon === 'back') {
    c.beginPath();
    c.moveTo(iconX + 6, cy - 7);
    c.lineTo(iconX - 3, cy);
    c.lineTo(iconX + 6, cy + 7);
    c.strokeStyle = pal.plateText;
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
  } else {
    drawMedallion(c, opts.itemId ?? 'pumpkin-lantern', iconX, cy, 11, { owned: opts.owned !== false, flat: pal.flat, glow: false });
  }
  c.fillStyle = pal.plateText;
  c.font = `bold ${Math.round(14 * scale)}px ${FONT}`;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(label, iconX + 16, cy + 1, r.w - 40);
  c.restore();
}

export type PlaceState = 'cleared' | 'open' | 'locked';

export const STATE_WORDS: Record<PlaceState, string> = { cleared: 'Cleared', open: 'Open', locked: 'Not reached yet' };

export interface CardInfo {
  stage: Stage | undefined;
  state: PlaceState;
  /** "Best run 62%." etc. */
  best?: number;
  bossBest?: number;
  owned: boolean;
  hint: string;
  scale: number;
}

/** The parchment card for the chosen place: its name, rule, music, bests and the item it gives. */
export function drawStageCard(c: Ctx, r: Rect, info: CardInfo, pal: MapPalette): void {
  parchment(c, r, pal, 3);
  const s = info.scale;
  const ink = pal.cardInk;
  const muted = pal.cardMuted;
  const left = r.x + 20;
  const width = r.w - 40;
  let y = r.y + 20;
  c.save();
  c.textAlign = 'left';
  c.textBaseline = 'top';
  const stage = info.stage;
  if (!stage) {
    c.fillStyle = muted;
    c.font = `bold ${Math.round(12 * s)}px ${FONT}`;
    c.fillText('NO STAGE CHOSEN', left, y);
    y += 18 * s;
    c.fillStyle = ink;
    c.font = `bold ${Math.round(24 * s)}px ${FONT}`;
    c.fillText('Free practice', left, y, width);
    y += 36 * s;
    c.font = `${Math.round(15 * s)}px ${FONT}`;
    for (const l of wrap(c, 'Practise any times table, with no boss. Choose a place on the map to follow the story.', width)) {
      c.fillText(l, left, y);
      y += 20 * s;
    }
    y += 10;
    c.fillStyle = muted;
    for (const l of wrap(c, info.hint, width)) {
      c.fillText(l, left, y);
      y += 20 * s;
    }
    c.restore();
    return;
  }
  // Heading.
  c.fillStyle = muted;
  c.font = `bold ${Math.round(12 * s)}px ${FONT}`;
  c.fillText(`STAGE ${stage.id} OF 7`, left, y);
  // The state, in words, with its mark: a lantern, a crest or a padlock.
  c.textAlign = 'right';
  c.fillText(STATE_WORDS[info.state].toUpperCase(), r.x + r.w - 20, y, width / 2);
  c.textAlign = 'left';
  y += 17 * s;
  c.fillStyle = ink;
  c.font = `bold ${Math.round(23 * s)}px ${FONT}`;
  c.fillText(stage.name, left, y, width);
  y += 32 * s;

  // A vignette of the place, in an oval frame.
  const vh = 78;
  const vx = r.x + r.w / 2;
  const vy = y + vh / 2;
  c.save();
  c.beginPath();
  c.ellipse(vx, vy, width / 2 - 8, vh / 2, 0, 0, Math.PI * 2);
  c.fillStyle = pal.flat
    ? '#000000'
    : radial(c, vx, vy - 10, 6, width / 2, [
        { at: 0, colour: '#3a3c58' },
        { at: 1, colour: '#1a1a2a' },
      ]);
  c.fill();
  c.strokeStyle = pal.flat ? '#ffffff' : '#5a4630';
  c.lineWidth = 2;
  c.stroke();
  c.clip();
  if (!pal.flat) {
    c.fillStyle = radial(c, vx + 50, vy - 24, 2, 26, [
      { at: 0, colour: 'rgba(240, 235, 210, 0.9)' },
      { at: 0.3, colour: 'rgba(240, 235, 210, 0.25)' },
      { at: 1, colour: 'rgba(240, 235, 210, 0)' },
    ]);
    c.fillRect(vx + 24, vy - 50, 52, 52);
  }
  c.beginPath();
  c.moveTo(vx - width / 2, vy + 24);
  c.quadraticCurveTo(vx, vy + 14, vx + width / 2, vy + 26);
  c.lineTo(vx + width / 2, vy + 60);
  c.lineTo(vx - width / 2, vy + 60);
  c.closePath();
  c.fillStyle = pal.flat ? '#000000' : '#14141f';
  c.fill();
  drawPlace(c, stage.id, vx, vy + 22, 1.45, {
    ink: pal.flat ? '#ffffff' : '#e6dcc2',
    fill: pal.flat ? '#000000' : '#262838',
    glow: info.state === 'locked' ? (pal.flat ? '#ffffff' : '#8a7f6a') : pal.lantern,
    soft: pal.flat ? '#ffffff' : 'rgba(230, 220, 194, 0.45)',
  });
  c.restore();
  if (info.state === 'cleared') drawCrest(c, stage.boss.look, vx + width / 2 - 26, vy + vh / 2 - 14, 15, pal);
  else if (info.state === 'locked') padlock(c, vx + width / 2 - 26, vy + vh / 2 - 16, 1.4, pal.flat ? '#ffffff' : '#e6dcc2', pal.flat ? '#000000' : '#1a1a2a');
  else lanternMarker(c, vx + width / 2 - 26, vy + vh / 2 - 12, true, pal, 0.8);
  y += vh + 14;
  divider(c, left, y, width, pal.flat ? '#ffffff' : 'rgba(90, 60, 30, 0.6)');
  y += 12;

  // Facts, as label and value.
  const labelW = 74 * s;
  const row = (label: string, value: string, bold = false): void => {
    c.fillStyle = muted;
    c.font = `bold ${Math.round(13 * s)}px ${FONT}`;
    c.fillText(label, left, y + 1, labelW - 6);
    c.fillStyle = ink;
    c.font = `${bold ? 'bold ' : ''}${Math.round(15 * s)}px ${FONT}`;
    const lines = wrap(c, value, width - labelW);
    lines.slice(0, 2).forEach((l, i) => c.fillText(l, left + labelW, y + i * 18 * s));
    y += Math.max(1, Math.min(2, lines.length)) * 18 * s + 5;
  };
  row('Rule', stage.rule, true);
  const style = stage.track.name.includes(': ') ? stage.track.name.split(': ').slice(1).join(': ') : stage.track.name;
  row('Music', `${stage.song.song.name}, ${style}`);
  row('Best run', info.best ? `${info.best}%` : 'Not played yet');
  row('Boss best', info.bossBest ? `${info.bossBest}%` : info.state === 'cleared' ? 'Beaten' : 'Not fought yet');

  // The item it gives.
  divider(c, left, y + 2, width, pal.flat ? '#ffffff' : 'rgba(90, 60, 30, 0.6)');
  y += 12;
  drawMedallion(c, stage.boss.item.id, left + 17, y + 18, 17, { owned: info.owned, flat: pal.flat });
  c.fillStyle = ink;
  c.font = `bold ${Math.round(15 * s)}px ${FONT}`;
  c.fillText(stage.boss.item.name, left + 44, y + 2, width - 44);
  c.fillStyle = muted;
  c.font = `${Math.round(13 * s)}px ${FONT}`;
  c.fillText(info.owned ? `Won from ${stage.boss.name}` : `Beat ${stage.boss.name} to win it`, left + 44, y + 21 * s, width - 44);
  y += 46;
  c.fillStyle = muted;
  c.font = `italic ${Math.round(13 * s)}px ${FONT}`;
  for (const l of wrap(c, info.hint, width).slice(0, 2)) {
    if (y + 16 > r.y + r.h - 8) break;
    c.fillText(l, left, y);
    y += 17 * s;
  }
  c.restore();
}

export interface InventoryInfo {
  /** The seven stages in order; their items fill the sockets. */
  stages: readonly Stage[];
  owned: (stageId: number) => boolean;
  /** The stage whose item is shown on the card. */
  focus: number;
  hover?: number;
  scale: number;
  /** Room kept free on the left of the title, for the back tab. */
  reserveLeft?: number;
}

export interface SocketSpot {
  id: number;
  x: number;
  y: number;
  r: number;
}

/** Where the sockets sit in the items view. */
export function socketSpots(area: Rect, count: number): SocketSpot[] {
  const slot = Math.min(84, (area.w - 40) / count);
  const r = Math.min(30, slot / 2 - 5);
  const x0 = area.x + area.w / 2 - (slot * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => ({ id: i + 1, x: x0 + i * slot, y: area.y + 112, r }));
}

/** The items view: a row of sockets, the chosen one ringed, and a card for its item. */
export function drawInventory(c: Ctx, area: Rect, info: InventoryInfo, pal: MapPalette): void {
  const s = info.scale;
  const won = info.stages.filter((st) => info.owned(st.id)).length;
  c.save();
  // A dark velvet tray behind the sockets.
  const tray = { x: area.x + 12, y: area.y + 70, w: area.w - 24, h: 92 };
  c.beginPath();
  rrect(c, tray.x, tray.y, tray.w, tray.h, 14);
  c.fillStyle = pal.flat
    ? '#000000'
    : linear(c, 0, tray.y, 0, tray.y + tray.h, [
        { at: 0, colour: '#1c1628' },
        { at: 1, colour: '#0e0b14' },
      ]);
  c.fill();
  c.strokeStyle = pal.ink;
  c.lineWidth = 1.4;
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.fillStyle = pal.plateText;
  c.font = `italic bold ${Math.round(24 * s)}px Georgia, "Times New Roman", serif`;
  const reserve = info.reserveLeft ?? 0;
  const titleX = area.w - 2 * reserve > 260 ? area.x + area.w / 2 : area.x + reserve + (area.w - reserve) / 2;
  const titleW = area.w - 2 * reserve > 260 ? area.w - 2 * reserve : area.w - reserve - 12;
  c.fillText('Items for your lantern', titleX, area.y + 8, titleW);
  c.fillStyle = pal.plateMuted;
  c.font = `${Math.round(14 * s)}px ${FONT}`;
  c.fillText(`${won} of ${info.stages.length} won. Each boss gives one.`, titleX, area.y + 40, titleW);

  const spots = socketSpots(area, info.stages.length);
  spots.forEach((spot, i) => {
    const st = info.stages[i]!;
    const owned = info.owned(st.id);
    const chosen = st.id === info.focus;
    if (chosen || info.hover === st.id) {
      c.beginPath();
      c.arc(spot.x, spot.y - 6, spot.r + 5, 0, Math.PI * 2);
      c.strokeStyle = pal.focus;
      c.lineWidth = chosen ? 3.5 : 2;
      if (!chosen) c.setLineDash([4, 4]);
      c.stroke();
      c.setLineDash([]);
    }
    drawMedallion(c, st.boss.item.id, spot.x, spot.y - 6, spot.r, { owned, flat: pal.flat });
    c.fillStyle = owned ? pal.plateText : pal.plateMuted;
    c.font = `${owned ? 'bold ' : ''}${Math.round(12 * s)}px ${FONT}`;
    c.fillText(owned ? 'Won' : 'Empty', spot.x, spot.y + spot.r + 4, spot.r * 2 + 10);
    if (chosen) {
      c.beginPath();
      c.moveTo(spot.x - 6, spot.y - spot.r - 24);
      c.lineTo(spot.x + 6, spot.y - spot.r - 24);
      c.lineTo(spot.x, spot.y - spot.r - 16);
      c.closePath();
      c.fillStyle = pal.focus;
      c.fill();
    }
  });

  // The card for the chosen item.
  const st = info.stages.find((x) => x.id === info.focus) ?? info.stages[0]!;
  const owned = info.owned(st.id);
  const cw = Math.min(600, area.w - 30);
  const card = { x: area.x + area.w / 2 - cw / 2, y: area.y + 176, w: cw, h: Math.min(196, area.h - 178) };
  parchment(c, card, pal, 5);
  const mr = Math.min(60, card.h / 2 - 18);
  const mx = card.x + 26 + mr;
  const my = card.y + card.h / 2;
  drawMedallion(c, st.boss.item.id, mx, my, mr, { owned, flat: pal.flat });
  const tx = mx + mr + 22;
  const tw = card.x + card.w - 20 - tx;
  let y = card.y + 22;
  c.textAlign = 'left';
  c.fillStyle = pal.cardMuted;
  c.font = `bold ${Math.round(12 * s)}px ${FONT}`;
  c.fillText(owned ? `ITEM ${st.id} OF 7: WON` : `ITEM ${st.id} OF 7: NOT WON YET`, tx, y, tw);
  y += 18 * s;
  c.fillStyle = pal.cardInk;
  c.font = `bold ${Math.round(22 * s)}px ${FONT}`;
  c.fillText(st.boss.item.name, tx, y, tw);
  y += 32 * s;
  c.font = `${Math.round(15 * s)}px ${FONT}`;
  for (const l of wrap(c, st.boss.item.blurb, tw).slice(0, 3)) {
    c.fillText(l, tx, y);
    y += 20 * s;
  }
  y += 8;
  c.fillStyle = pal.cardMuted;
  c.font = `italic ${Math.round(14 * s)}px ${FONT}`;
  const from = owned ? `Won from ${st.boss.name} at ${st.name}.` : `Beat ${st.boss.name} at ${st.name} to win it.`;
  for (const l of wrap(c, from, tw).slice(0, 2)) {
    c.fillText(l, tx, y);
    y += 19 * s;
  }
  if (owned) drawCrest(c, st.boss.look, card.x + card.w - 30, card.y + card.h - 30, 14, pal);
  c.restore();
}
