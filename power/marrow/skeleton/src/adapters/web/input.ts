import type { InputEvent, InputMachine, RawInput } from '../../input';

// Connects the browser to the one-switch input machine (Requirement 1).

export interface EventTargetLike {
  addEventListener(type: string, listener: (event: never) => void, options?: unknown): void;
  removeEventListener(type: string, listener: (event: never) => void, options?: unknown): void;
}

interface KeyLike {
  code?: string;
  key: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  target?: unknown;
  preventDefault?: () => void;
}
interface PointerLike {
  target?: unknown;
}

const SCROLL_KEYS = new Set([' ', 'Spacebar', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);

export interface InputHandlers {
  onPress(): void;
  onEscape(): void;
  /** The R key (when the adapter has `helpKeys`): say the last line again. Not a press. */
  onAgain?(): void;
  /** The W key (when the adapter has `helpKeys`): where am I, what next. Not a press. */
  onWhere?(): void;
  /**
   * A gamepad's d-pad or stick pushed in a direction. Return true when a menu took it, and it is then not the
   * switch; return false (or leave this out) and the button counts as a press as any other does.
   */
  onNav?(direction: 'up' | 'down' | 'left' | 'right'): boolean;
}

/** True when the event came from a form control or a link, which must keep working normally. */
export function isControl(target: unknown): boolean {
  const el = target as { closest?: (selector: string) => unknown } | null | undefined;
  return typeof el?.closest === 'function' && el.closest('input, select, textarea, button, a, summary, [data-marrow-ignore]') !== null;
}

/**
 * Listen for keys, pointer presses and focus loss. Keys and clicks that
 * land on a form control are left alone, so a keyboard user can change a
 * setting without making the ghost jump (Requirement 2.4).
 */
export function bindInput(target: EventTargetLike, machine: InputMachine, handlers: InputHandlers): () => void {
  const dispatch = (out: InputEvent | null): void => {
    if (out === 'press') handlers.onPress();
    else if (out === 'escape') handlers.onEscape();
    else if (out === 'again') handlers.onAgain?.();
    else if (out === 'where') handlers.onWhere?.();
  };

  const onKeyDown = (e: KeyLike): void => {
    if (isControl(e.target)) return;
    const raw: RawInput = {
      kind: 'key',
      key: e.code || e.key,
      repeat: e.repeat === true,
      ctrl: e.ctrlKey === true,
      alt: e.altKey === true,
      meta: e.metaKey === true,
    };
    const out = machine.handle(raw);
    // Stop only the keys that scroll the page. Other keys (F5, F12...) keep their browser job.
    if (SCROLL_KEYS.has(e.key) && !raw.ctrl && !raw.alt && !raw.meta) e.preventDefault?.();
    dispatch(out);
  };
  const onKeyUp = (e: KeyLike): void => void machine.handle({ kind: 'key-up', key: e.code || e.key });
  // Pointer events cover mouse, pen and touch once, so a tap is not counted twice.
  const onPointerDown = (e: PointerLike): void => {
    if (isControl(e.target)) return;
    dispatch(machine.handle({ kind: 'pointer' }));
  };
  const onBlur = (): void => void machine.handle({ kind: 'blur' });

  const listeners: [string, (event: never) => void][] = [
    ['keydown', onKeyDown],
    ['keyup', onKeyUp],
    ['pointerdown', onPointerDown],
    ['blur', onBlur],
  ];
  for (const [type, fn] of listeners) target.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of listeners) target.removeEventListener(type, fn);
  };
}

export interface GamepadLike {
  index: number;
  buttons: readonly { pressed: boolean }[];
  /** The sticks: axis 0 is left and right, axis 1 is up and down, from -1 to 1. */
  axes?: readonly number[];
}

/** The standard gamepad's d-pad buttons. */
const DPAD: Readonly<Record<number, 'up' | 'down' | 'left' | 'right'>> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const STICK = 0.6;

/**
 * Call once per frame. Any gamepad button counts as the switch, except a d-pad press or a stick push while a
 * menu is taking them (`onNav` returns true): those move the highlight instead.
 */
export function createGamepadPoller(
  getPads: () => readonly (GamepadLike | null)[],
  machine: InputMachine,
  handlers: InputHandlers,
): { poll(): void } {
  const known = new Set<number>();
  const taken = new Set<string>();
  const down = new Set<string>();
  const stickWas = new Map<number, string>();
  return {
    poll() {
      const seen = new Set<number>();
      for (const pad of getPads()) {
        if (!pad) continue;
        seen.add(pad.index);
        known.add(pad.index);
        // The stick: one move for each push past the edge, none while it is held.
        const ax = pad.axes?.[0] ?? 0;
        const ay = pad.axes?.[1] ?? 0;
        const push = Math.abs(ay) > STICK && Math.abs(ay) >= Math.abs(ax) ? (ay < 0 ? 'up' : 'down') : Math.abs(ax) > STICK ? (ax < 0 ? 'left' : 'right') : '';
        if (push && stickWas.get(pad.index) !== push) handlers.onNav?.(push as 'up' | 'down' | 'left' | 'right');
        stickWas.set(pad.index, push);
        pad.buttons.forEach((button, b) => {
          const dir = DPAD[b];
          if (dir && handlers.onNav) {
            const key = `${pad.index}:${b}`;
            const rising = button.pressed && !down.has(key);
            if (button.pressed) down.add(key);
            else down.delete(key);
            if (rising && handlers.onNav(dir)) taken.add(key);
            if (taken.has(key)) {
              if (!button.pressed) taken.delete(key); // released: the machine never saw it go down
              return;
            }
          }
          const out = machine.handle({ kind: 'gamepad', pad: pad.index, button: b, pressed: button.pressed });
          if (out === 'press') handlers.onPress();
        });
      }
      for (const index of [...known]) {
        if (!seen.has(index)) {
          known.delete(index);
          machine.handle({ kind: 'gamepad-disconnected', pad: index });
        }
      }
    },
  };
}
