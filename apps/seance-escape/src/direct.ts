import { directionOfKey, type Direction, type DirectRules, type ScanOption } from '@marrow/skeleton';
import { ROOM_EVENT_STYLES } from './content';

// Direct controls in Séance Escape (R9): what a sighted player, hearing or deaf, gets instead of words. A way out is a
// glowing doorway in the world, the sounds of the house are pulses on a radar at the screen's edge (an icon for each),
// and the keys are shown the way any game shows them. This file is the pure part: which event is which icon, and which
// key is which choice. `direct-view.ts` draws it.

export type BlipKind = 'phantom' | 'bell' | 'relic' | 'event';

/** Which radar icon an event sounds as, or null when the radar does not show it. */
export function blipOf(type: string): BlipKind | null {
  if (type === 'exit-sense') return 'bell';
  if (type === 'relic-sense' || type.startsWith('relic-sense-')) return 'relic';
  if (type.startsWith('room-event-')) return 'event';
  if (['ghost-sense', 'ghost-heard', 'ghost-hunts', 'ghost-moan', 'ghost-step', 'ghost-close', 'ghost-call'].includes(type)) return 'phantom';
  return null;
}

/** The events that are an option being lit or listed. In direct mode the voice does not say them. */
export const OPTION_EVENTS = ['menu-option', 'guide-option', 'walk-option'] as const;

/** What the HUD, the world and the result screen show for events that are not radar pulses. */
const HUD: Readonly<Record<string, string>> = {
  intro: 'subtitle with Mabel\'s name',
  menu: 'the title screen',
  summary: 'the result screen',
  'run-end': 'the result screen',
  'guide-line': 'the sound guide list',
  'walk-start': 'the picture begins at the entrance, and the HUD counts the relics',
  'walk-crossing': 'a glowing doorway in each open direction',
  'walk-room': 'the room name in the HUD; a whisper as a subtitle',
  'walk-relic': 'subtitle with Mabel\'s name; the HUD counts the relics',
  'walk-ritual': 'subtitle with Mabel\'s name; the HUD says all relics are found',
  'walk-sealed': 'subtitle with Mabel\'s name; the HUD counts the relics found',
  'walk-hint': 'subtitle with Mabel\'s name; the doorway she points to glows gold',
  'walk-hide': 'the HUD says Hiding',
  'walk-unhide': 'the HUD stops saying Hiding',
  'dead-end': 'the view turns round at the end of the passage',
  'walk-listen': 'radar pulses for the phantom, the bell and the nearest relic',
  'walk-search': 'a note on screen; the doorway it points to glows gold',
  'ghost-lost': 'the HUD stops saying it is hunting you',
  'ghost-searched': 'the HUD stops saying it is hunting you',
  heartbeat: 'the heart icon beats',
  'heartbeat-dub': 'the heart icon beats',
  caught: 'the red wash and the HUD count of catches',
  escaped: 'the result screen',
  'noise-meter-quiet': 'the noise meter bars',
  'noise-meter-loud': 'the noise meter bars',
  'noise-meter-very-loud': 'the noise meter bars',
};

/** How each event reads on screen in direct mode: a radar icon, a doorway, the HUD. Property 106 checks it covers every event. */
export function directVisual(types: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const type of types) {
    const blip = blipOf(type);
    if (blip) out[type] = `a ${blip} icon pulses on the radar where it sounds`;
    else if (HUD[type]) out[type] = HUD[type]!;
    // The story's lines: Mabel's are subtitles with her name; the HUD still counts the relics and the catches.
    else if (type.startsWith('story-')) out[type] = "subtitle with Mabel's name";
    else if (type.startsWith('walk-relic-')) out[type] = "subtitle with Mabel's name; the HUD counts the relics";
    else if (type.startsWith('caught-')) out[type] = 'the red wash and the HUD count of catches; Mabel\'s line is a subtitle with her name';
  }
  return out;
}

/** The rules for this game: its option events, the captions that stay, and how every other event is seen. */
export function directRules(types: readonly string[]): DirectRules {
  return {
    options: OPTION_EVENTS,
    // A result is a screen, not a description. A search turns up a note. A whisper (in the room line) is a character's.
    captions: ['summary', 'run-end', 'walk-search', 'walk-room', 'escaped', 'caught-final'],
    // Mabel's story asks nothing of the player: with subtitles off it is spoken only (property 107).
    narration: ['story-', 'intro'],
    visual: directVisual([...types, ...Object.keys(ROOM_EVENT_STYLES).map((id) => `room-event-${id}`)]),
  };
}

// ---- keys ----------------------------------------------------------------------------------

/** How a direction key maps to the way out: Up is ahead, Left and Right are to the sides, Down turns back. */
const ANGLE: Readonly<Record<Direction, number>> = { up: 0, left: -90, right: 90, down: 180 };

/** The id of the option that lies this way from where you stand, or null when there is no way that way. */
export function wayOf(direction: Direction, options: readonly ScanOption[]): string | null {
  return options.find((o) => o.id.startsWith('dir:') && o.angle === ANGLE[direction])?.id ?? null;
}

export type KeyPick = { kind: 'way'; direction: Direction } | { kind: 'choice'; id: 'listen' | 'hide' | 'search' | 'hint' } | { kind: 'where' };

/** What a key does at a stop. Arrows and WASD pick a way, L listens, H hides (or comes out), F searches, Q asks for a hint, E asks where you are. */
export function pickOfKey(code: string, key = ''): KeyPick | null {
  const direction = directionOfKey(code, key);
  if (direction) return { kind: 'way', direction };
  const k = (code.startsWith('Key') ? code.slice(3) : key.length === 1 ? key : code).toLowerCase();
  if (k === 'l') return { kind: 'choice', id: 'listen' };
  if (k === 'h') return { kind: 'choice', id: 'hide' };
  if (k === 'f') return { kind: 'choice', id: 'search' };
  if (k === 'q') return { kind: 'choice', id: 'hint' };
  if (k === 'e') return { kind: 'where' };
  return null;
}

/** The option a KeyPick means right now: hide becomes come-out while hiding. Null when it is not on offer. */
export function optionFor(pick: KeyPick, options: readonly ScanOption[]): string | null {
  if (pick.kind === 'way') return wayOf(pick.direction, options);
  if (pick.kind === 'where') return null;
  if (pick.id === 'hide' && options.some((o) => o.id === 'come-out')) return 'come-out';
  return options.some((o) => o.id === pick.id) ? pick.id : null;
}

/** A tap on the picture: toward which way, from the middle of the screen. A tap near the middle is a listen. */
export function pickOfTap(x: number, y: number, width: number, height: number): KeyPick {
  const dx = x / width - 0.5;
  const dy = y / height - 0.5;
  if (Math.hypot(dx, dy) < 0.12) return { kind: 'choice', id: 'listen' };
  if (Math.abs(dx) > Math.abs(dy) * 0.9) return { kind: 'way', direction: dx < 0 ? 'left' : 'right' };
  return { kind: 'way', direction: dy < 0 ? 'up' : 'down' };
}

// ---- the radar ----------------------------------------------------------------------------

export interface Blip {
  kind: BlipKind;
  /** Degrees from straight ahead: 0 ahead, 90 right, 180 behind. */
  angle: number;
  /** 0 close to 1 far. */
  distance: number;
  at: number;
}

/** How long a pulse stays on the radar, in ms. */
export const BLIP_MS = 1800;

/** The pulses on the radar. Each sound that has a place puts one on, where it sounded from. */
export function createRadar(): { ping(type: string, data: Readonly<Record<string, unknown>> | undefined, nowMs: number): void; live(nowMs: number): Blip[]; clear(): void } {
  let blips: Blip[] = [];
  return {
    ping(type, data, nowMs) {
      const kind = blipOf(type);
      if (!kind) return;
      const angle = typeof data?.angle === 'number' ? data.angle : type === 'ghost-close' ? 180 : 0;
      const distance = typeof data?.distance === 'number' ? Math.max(0, Math.min(1, data.distance)) : type === 'ghost-close' ? 0.1 : 0.5;
      // The same thing pulsing again replaces its last pulse, so the radar never fills up.
      blips = [...blips.filter((b) => b.kind !== kind || Math.abs(b.angle - angle) > 25), { kind, angle, distance, at: nowMs }].slice(-12);
    },
    live(nowMs) {
      blips = blips.filter((b) => nowMs - b.at < BLIP_MS);
      return blips;
    },
    clear() {
      blips = [];
    },
  };
}
