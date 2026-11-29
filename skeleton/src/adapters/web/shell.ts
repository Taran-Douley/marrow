import type { MenuEntry, MenuStack } from '../../menu';
import { isControl } from './input';
import { HEIGHT, WIDTH, type UiHit, type UiLook } from './ui';

// The game shell: the page becomes the game. The canvas fills the window at 16:9, drawn crisp at any pixel
// density, and everything else on the page (the heading, the instructions, the settings form) stays in the
// page for screen readers, hidden from the eye. A keyboard or screen-reader user who tabs into the form sees
// it open as a sheet over the game, in the game's own colours; the settings are also inside the game
// itself, on the canvas (see `ui.ts`), and the two stay in step.

const STYLE_ID = 'marrow-shell-style';

/** The shell's own CSS. Colours come from the game's look, through custom properties. */
const CSS = `
html, body { margin: 0; height: 100%; overflow: hidden; background: var(--ui-deep, #05030a); }
.marrow-stage { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--ui-deep, #05030a); z-index: 0; }
.marrow-frame { position: relative; width: min(100vw, calc(100vh * 16 / 9)); height: min(100vh, calc(100vw * 9 / 16)); background: var(--ui-deep, #05030a); touch-action: manipulation; user-select: none; -webkit-user-select: none; }
@supports (height: 100dvh) { .marrow-frame { width: min(100vw, calc(100dvh * 16 / 9)); height: min(100dvh, calc(100vw * 9 / 16)); } }
.marrow-frame canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; border: 0; background: transparent; }
.marrow-frame canvas[hidden] { display: none; }
.marrow-sr { position: absolute !important; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
.marrow-sheet { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
.marrow-sheet:focus-within { position: fixed; inset: 4vh 5vw; width: auto; height: auto; margin: 0; overflow: auto; clip: auto; clip-path: none; white-space: normal; z-index: 20; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 14px 28px; padding: 28px 34px; background: color-mix(in srgb, var(--ui-mid, #17112a) 96%, black); color: var(--ui-ink, #f4efe6); border: 2px solid var(--ui-line, #a89bc8); box-shadow: inset 0 0 0 7px var(--ui-deep, #0b0814), inset 0 0 0 8px var(--ui-line, #a89bc8); font: 18px/1.4 "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif; }
.marrow-sheet:focus-within > h2 { flex: 0 0 100%; margin: 0; font: 600 30px/1.2 "Cormorant Garamond", "Palatino Linotype", Georgia, serif; letter-spacing: 1px; text-align: center; }
.marrow-sheet:focus-within > p { flex: 0 0 100%; margin: 0; color: var(--ui-dim, #c9c0d8); }
.marrow-sheet label { display: block; min-width: 220px; }
.marrow-sheet select, .marrow-sheet input[type="number"] { display: block; margin-top: 4px; font: inherit; padding: 6px 8px; min-width: 220px; color: var(--ui-ink, #f4efe6); background: var(--ui-deep, #0b0814); border: 2px solid var(--ui-line, #a89bc8); border-radius: 0; }
.marrow-sheet input[type="checkbox"] { width: 22px; height: 22px; vertical-align: middle; margin-right: 8px; accent-color: var(--ui-accent, #ffd98a); }
.marrow-sheet button { font: inherit; padding: 8px 18px; color: var(--ui-deep, #0b0814); background: var(--ui-ink, #f4efe6); border: 2px solid var(--ui-ink, #f4efe6); cursor: pointer; border-radius: 0; }
.marrow-sheet button.secondary { color: var(--ui-ink, #f4efe6); background: var(--ui-deep, #0b0814); border-color: var(--ui-line, #a89bc8); }
.marrow-sheet :focus-visible, .marrow-frame :focus-visible { outline: 4px solid var(--ui-focus, #ffd84d); outline-offset: 2px; }
`;

export interface ShellOptions {
  /** The 2D canvas the game draws on. */
  canvas: HTMLCanvasElement;
  /** What to put in the frame when there is more than the canvas (a wrapper holding a 3D canvas under it). Default: the canvas. */
  frame?: HTMLElement;
  /** The game's colours, for the page behind the game and the sheet a keyboard user opens. */
  look: UiLook;
}

export interface Shell {
  /** The 16:9 box the game fills. */
  readonly frame: HTMLElement;
  /** Call at the start of each frame, before drawing: from then on, draw in 960 by 540 and it is scaled to the screen's pixels. */
  begin(ctx: CanvasRenderingContext2D): void;
  /** Size the canvas to the frame at this screen's pixel density. Called on resize by itself. */
  fit(): void;
  /** Hide an element from the eye and keep it for screen readers. */
  hide(el: Element): void;
  dispose(): void;
}

/** Put the canvas in a full-window 16:9 frame. The rest of the page is hidden from the eye, not removed. */
export function createShell(options: ShellOptions): Shell {
  const doc = options.canvas.ownerDocument;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.append(style);
  }
  const root = doc.documentElement.style;
  const set = (name: string, value: string): void => root.setProperty(name, value);
  set('--ui-deep', '#05030a');
  set('--ui-mid', options.look.mid);
  set('--ui-ink', options.look.ink);
  set('--ui-dim', options.look.dim);
  set('--ui-accent', options.look.accent);
  set('--ui-line', options.look.line);
  set('--ui-focus', '#ffd84d');

  const stage = doc.createElement('div');
  stage.className = 'marrow-stage';
  const frame = doc.createElement('div');
  frame.className = 'marrow-frame';
  const piece = options.frame ?? options.canvas;
  piece.parentElement?.insertBefore(stage, piece);
  frame.append(piece);
  stage.append(frame);

  const fit = (): void => {
    const rect = frame.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return; // not laid out (a test double): keep the canvas as it is
    const dpr = Math.max(1, Math.min(3, (doc.defaultView?.devicePixelRatio ?? 1) || 1));
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (options.canvas.width !== w) options.canvas.width = w;
    if (options.canvas.height !== h) options.canvas.height = h;
  };
  const view = doc.defaultView;
  view?.addEventListener('resize', fit);
  fit();

  return {
    frame,
    begin(ctx) {
      ctx.setTransform(options.canvas.width / WIDTH, 0, 0, options.canvas.height / HEIGHT, 0, 0);
    },
    fit,
    hide: (el) => el.classList.add('marrow-sr'),
    dispose() {
      view?.removeEventListener('resize', fit);
    },
  };
}

// ---- the menu, by hand ---------------------------------------------------------------------

export interface MenuInputOptions {
  canvas: HTMLCanvasElement;
  menus: MenuStack;
  /** Where each row of the open menu was drawn last frame. */
  hits(): readonly UiHit[];
  /** True while an open menu takes arrows, a pointer and the d-pad (it is drawn and nothing else has them). */
  active(): boolean;
  /** Choose the lit entry. This is the game's own press, so every other thing a press does still happens. */
  choose(): void;
  now(): number;
  /** Where key events come from. Default: the window. */
  target?: EventTarget;
}

export interface MenuInput {
  /** A d-pad press or stick push: true when the menu took it. */
  nav(direction: 'up' | 'down' | 'left' | 'right'): boolean;
  dispose(): void;
}

/**
 * Let a keyboard, a mouse, a finger and a gamepad choose from the open menu directly. Up and down move the
 * highlight, left and right change a setting, Home and End jump. Moving the pointer over a row lights it, and
 * a click or tap on it chooses it. Enter and Space (and any other key) still press the lit entry, exactly as
 * the one switch does, and Tab is never taken: it moves into the page's own controls.
 */
export function bindMenuInput(options: MenuInputOptions): MenuInput {
  const { canvas, menus } = options;
  const target: EventTarget = options.target ?? canvas.ownerDocument.defaultView ?? canvas;
  /** True once the pointer has moved over the canvas since the menu opened: from then on a click means the row under it. */
  let hovered = false;
  let lastDepth = -1;

  const refresh = (): void => {
    const d = menus.depth();
    if (d !== lastDepth) {
      lastDepth = d;
      hovered = false;
    }
  };
  const toLogical = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return { x: e.clientX, y: e.clientY }; // not laid out: the numbers are already in the game's space
    return { x: ((e.clientX - r.left) / r.width) * WIDTH, y: ((e.clientY - r.top) / r.height) * HEIGHT };
  };
  const rowAt = (x: number, y: number): UiHit | undefined => options.hits().find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);

  const nav = (direction: 'up' | 'down' | 'left' | 'right'): boolean => {
    if (!options.active() || !menus.top()) return false;
    const now = options.now();
    if (direction === 'up') menus.move(now, -1);
    else if (direction === 'down') menus.move(now, 1);
    else menus.adjust(now, direction === 'left' ? -1 : 1);
    return true;
  };

  const onKey = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (!options.active() || !menus.top() || isControl(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
    const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, 'up' | 'down' | 'left' | 'right'>)[e.key];
    if (dir) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat || dir === 'up' || dir === 'down') nav(dir);
      return;
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      e.stopImmediatePropagation();
      const n = menus.view()?.rows.length ?? 0;
      menus.select(options.now(), e.key === 'Home' ? 0 : n - 1);
    }
  };
  const onMove = (event: Event): void => {
    const e = event as PointerEvent;
    if (!options.active() || !menus.top()) return;
    refresh();
    const { x, y } = toLogical(e);
    const hit = rowAt(x, y);
    hovered = true;
    if (hit && menus.view()?.lit !== hit.index) menus.select(options.now(), hit.index);
  };
  const onDown = (event: Event): void => {
    const e = event as PointerEvent;
    if (!options.active() || !menus.top()) return;
    refresh();
    const { x, y } = toLogical(e);
    const hit = rowAt(x, y);
    const direct = e.pointerType === 'touch' || hovered || (hit !== undefined && menus.view()?.lit === hit.index);
    if (!direct) return; // a mouse that never moved is a switch: let the press through as the switch
    event.stopPropagation(); // the pointer chose a row, or nothing: it is not also the switch
    if (!hit) return;
    const now = options.now();
    if (menus.view()?.lit !== hit.index) menus.select(now, hit.index);
    const lit = menus.top()?.lit();
    if (hit.backTo !== undefined && x < hit.backTo && lit?.kind === 'setting') menus.adjust(now, -1);
    else options.choose();
  };
  const onWheel = (event: Event): void => {
    const e = event as WheelEvent;
    if (!options.active() || !menus.top() || e.deltaY === 0) return;
    e.preventDefault();
    menus.move(options.now(), e.deltaY > 0 ? 1 : -1);
  };

  target.addEventListener('keydown', onKey, true);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown, true);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  return {
    nav,
    dispose() {
      target.removeEventListener('keydown', onKey, true);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown, true);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}

// ---- the same settings, as real controls ------------------------------------------------------

export interface MirrorOptions {
  /** The settings to mirror, each as a menu setting entry. The profile ones read the profile each time. */
  entries(): readonly MenuEntry[];
  /** Setting ids (such as 'profile:speed') the page already has its own control for. */
  skip?: readonly string[];
  /** A value was chosen. Apply it, as a press in the menu would. */
  apply(id: string, choice: number): void;
  /** Say and write what changed. */
  say(text: string): void;
}

/**
 * Real, labelled controls for every setting the canvas menus offer that the page has no control for yet, so a
 * screen reader reaches each one. They are added to the settings form, change the same profile, and are kept
 * in step with the canvas (`sync`). A keyboard user who tabs in sees the form open as a sheet over the game.
 */
export function mirrorSettings(form: HTMLElement, options: MirrorOptions): { sync(): void } {
  const doc = form.ownerDocument;
  const selects = new Map<string, HTMLSelectElement>();
  const make = (): void => {
    for (const e of options.entries()) {
      if (e.kind !== 'setting' || options.skip?.includes(e.id) || selects.has(e.id)) continue;
      const label = doc.createElement('label');
      const select = doc.createElement('select');
      select.setAttribute('data-setting', e.id);
      e.choices.forEach((c, i) => select.append(new Option(c.label, String(i))));
      select.addEventListener('change', () => {
        const choice = Number(select.value);
        options.apply(e.id, choice);
        options.say(`${e.name}: ${e.choices[choice]?.label ?? ''}.`);
      });
      label.append(`${e.name} `, select);
      form.append(label);
      selects.set(e.id, select);
    }
  };
  make();
  return {
    sync() {
      make();
      for (const e of options.entries()) {
        const select = selects.get(e.id);
        if (select && e.kind === 'setting') select.value = String(((e.current() % e.choices.length) + e.choices.length) % e.choices.length);
      }
    },
  };
}
