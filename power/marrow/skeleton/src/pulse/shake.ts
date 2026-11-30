// Screen shake: the picture bumps with the kick. Pure maths, so the game and the proof (property 28) share it.

/** The most the picture may move, in pixels, in any setting, fight or drop (proof property 28). */
export const SHAKE_MAX_PX = 12;
/** The most the picture may grow on a bump (2%). */
export const SHAKE_MAX_SCALE = 0.02;
/** The darkest the vignette pulse may get, as an opacity. Under the pulse limit of 0.1, so it is no flash. */
export const SHAKE_VIGNETTE_ALPHA = 0.08;
/** How far a bump moves the picture, in pixels, for each setting, before the boss, drop and bar-start multipliers. */
const SHAKE_BASE_PX = { gentle: 2.5, full: 5 } as const;
const SHAKE_BASE_SCALE = { gentle: 0.006, full: 0.012 } as const;
/** A bump rises over this share of a beat and has died away by SHAKE_SPAN of it: one bump a beat, still for the rest. */
const SHAKE_ATTACK = 0.06;
export const SHAKE_SPAN = 0.4;
/** Around each take-off (a press) the picture is still: from this share of a beat before it to this after. */
export const SHAKE_TAKEOFF_BEFORE = 0.1;
export const SHAKE_TAKEOFF_AFTER = 0.45;

export interface ShakeOptions {
  shake: 'off' | 'gentle' | 'full';
  reducedMotion: boolean;
  /** A boss fight: the bump is clearly stronger. */
  boss?: boolean;
  /** The busy part of the song (the drop plays): a little stronger. */
  drop?: boolean;
  /** The first beat of the drop: stronger again. */
  dropHit?: boolean;
  /** Where the beat grid starts, in running seconds. Default 0. */
  offset?: number;
  /** The times of the presses (take-offs): the picture stands still while the ghost leaves the ground. */
  presses?: readonly number[];
}

export interface Shake {
  /** Pixels to move the whole world. The ghost and every obstacle move together, so none moves against another. */
  x: number;
  y: number;
  /** 1 is still, up to 1 + SHAKE_MAX_SCALE. */
  scale: number;
  /** The vignette's opacity, 0 to SHAKE_VIGNETTE_ALPHA. */
  vignette: number;
  /** True while a bump on the first beat of a bar is under way: the rumble follows it. */
  barStart: boolean;
}

const NO_SHAKE: Shake = { x: 0, y: 0, scale: 1, vignette: 0, barStart: false };

/** A fixed pseudo-random sign for a beat, so the side the bump leans to is the same every play. */
const lean = (n: number): number => (Math.sin(n * 91.7 + 3.1) > 0 ? 1 : -1);

/**
 * How far the picture is bumped at a level time. A pure function of the beat: always on the beat, never more than
 * one bump a beat, zero with reduced motion or the setting off, and never more than SHAKE_MAX_PX.
 */
export function shakeAt(t: number, beat: number, o: ShakeOptions): Shake {
  if (o.reducedMotion || o.shake === 'off' || !(beat > 0) || !Number.isFinite(t) || t < 0) return NO_SHAKE;
  const grid = (t - (o.offset ?? 0)) / beat + 1e-9;
  const n = Math.floor(grid);
  if (n < 0) return NO_SHAKE;
  const into = grid - n;
  if (into >= SHAKE_SPAN) return NO_SHAKE;
  for (const p of o.presses ?? []) {
    if (t >= p - SHAKE_TAKEOFF_BEFORE * beat && t <= p + SHAKE_TAKEOFF_AFTER * beat) return NO_SHAKE;
  }
  const env = into < SHAKE_ATTACK ? into / SHAKE_ATTACK : (1 - (into - SHAKE_ATTACK) / (SHAKE_SPAN - SHAKE_ATTACK)) ** 2;
  const first = ((n % 4) + 4) % 4 === 0;
  const strength = (first ? 1 : 0.6) * (o.boss ? 1.6 : 1) * (o.drop ? 1.2 : 1) * (o.dropHit && first ? 1.4 : 1);
  // The sideways lean is 0.4 of the thump, so the whole move (the hypotenuse) stays inside SHAKE_MAX_PX.
  const px = Math.min(SHAKE_MAX_PX / 1.1, SHAKE_BASE_PX[o.shake] * strength) * env;
  const grow = Math.min(SHAKE_MAX_SCALE, SHAKE_BASE_SCALE[o.shake] * strength) * env;
  return {
    x: lean(n) * px * 0.4,
    y: px, // a kick thumps down
    scale: 1 + grow,
    vignette: SHAKE_VIGNETTE_ALPHA * Math.min(1, strength) * env,
    barStart: first,
  };
}
