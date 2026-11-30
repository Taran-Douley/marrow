import { SHAKE_MAX_PX } from '@marrow/skeleton';
import type { BossLook } from './stages';

// The boss cutscenes: three short scenes for each keeper, drawn in code over the arena. The entrance before the fight,
// the turn at half health, and the fall. Each is 2 to 4 seconds, one press skips it, and it never starts inside a
// countdown: the level's clock holds while it plays. With reduced motion each is a still frame that fades in gently.
// This file is the pure part (the lines, the timing, the camera, the glow), so it can be proved without a browser;
// cutscene-draw.ts draws it.

export type CutKind = 'entrance' | 'phase' | 'defeat';

export interface BossLines {
  /** Arrogant: said as the keeper arrives. */
  entrance: string;
  /** Frustrated: said when the keeper is down to half. */
  phase: string;
  /** Frustrated to the last: said as the keeper falls. */
  defeat: string;
}

/** What each keeper says in its scenes. Each one stole a piece of the light (docs/story.md), and it shows. */
export const BOSS_LINES: Readonly<Record<BossLook, BossLines>> = {
  pumpkin: {
    entrance: 'Every scrap of light in this patch is mine. Yours too, little ghost!',
    phase: 'My vines! My lovely glow! You will pay for every bruise!',
    defeat: 'No, no, no! My patch! My light! Rotten, rotten luck!',
  },
  skeleton: {
    entrance: 'Every bone in this crypt answers to me. Yours will too.',
    phase: 'You cracked my ribs! Hold still and be counted!',
    defeat: 'Scattered! All my bones, and I kept them in such neat fives!',
  },
  witch: {
    entrance: 'Come closer, sweetling. My roots are hungry for light.',
    phase: 'You singed my moss! Wretched little candle!',
    defeat: 'Let go, roots, let go! No! The light slips through!',
  },
  knight: {
    entrance: 'I am the gate. Nothing passes. Least of all you.',
    phase: 'A dent! In my armour! Impossible!',
    defeat: 'The gate is open. Unacceptable. Unacceptable!',
  },
  spider: {
    entrance: 'I spun your light into silk. Pretty, isn\'t it? Mine.',
    phase: 'You tore my web! Do you know how long squares take?',
    defeat: 'Every thread snapped! My lovely, lovely light!',
  },
  wraith: {
    entrance: 'So small. So bright. I will drink your lantern dry.',
    phase: 'It burns! Stop it! Stop shining at me!',
    defeat: 'The dark was mine. It was all I had.',
  },
  vampire: {
    entrance: 'Welcome to my manor. The light of the Above suits me, does it not?',
    phase: 'You dare scorch my cape? I am Count Vexar!',
    defeat: 'Beaten by a candle in a sheet. The shame of it!',
  },
};

/** How each keeper arrives, in words: for the docs, the tests and the live text. */
export const ENTRANCE: Readonly<Record<BossLook, string>> = {
  pumpkin: 'bursts up out of the vines',
  skeleton: 'assembles from a scatter of bones',
  witch: 'rises out of her mossy mound',
  knight: 'stamps through the gate',
  spider: 'drops down on a silver thread',
  wraith: 'seeps out of the dark',
  vampire: 'sweeps down the stairs in a swirl of bats',
};

/** The tint of each keeper's lettering: ember, bone, moss, iron, silk, frost, blood. Each is at least 4.5 to 1 on the banner. */
export const LETTER_TINT: Readonly<Record<BossLook, string>> = {
  pumpkin: '#ffab4a',
  skeleton: '#efe8d8',
  witch: '#8fe88f',
  knight: '#cdd3e2',
  spider: '#d4c2ff',
  wraith: '#aee0ff',
  vampire: '#ff7a6b',
};

/** The banner behind a keeper's words: near black, so the lettering is well over 4.5 to 1 on it. */
export const BANNER_PANEL = '#0c0710';

/** How long each scene runs at least, in real ms: 2 to 4 seconds. */
export const CUT_MS: Readonly<Record<CutKind, number>> = { entrance: 3600, phase: 2400, defeat: 3000 };
/** A scene whose line is spoken aloud waits for the line, but never longer than this. */
export const CUT_MAX_MS = 9000;
/** One press skips a scene, but not before this many ms: a press meant for the last jump does not skip the next scene. */
export const CUT_SKIP_AFTER_MS = 300;

export interface Cutscene {
  kind: CutKind;
  look: BossLook;
  /** The keeper's name, for the title card. */
  name: string;
  /** Where the keeper keeps the light, under the name on the title card. */
  place: string;
  line: string;
  /** Real ms when it began. */
  startMs: number;
}

export function cutscene(kind: CutKind, look: BossLook, name: string, place: string, startMs: number): Cutscene {
  return { kind, look, name, place, line: BOSS_LINES[look][kind], startMs };
}

/** 0 to 1: how far through its own length a scene is. */
export const cutProgress = (c: Cutscene, nowMs: number): number => Math.min(1, Math.max(0, (nowMs - c.startMs) / CUT_MS[c.kind]));

/** A scene is over when its length has passed and its line has been heard (if it is spoken), or at CUT_MAX_MS. */
export const cutOver = (c: Cutscene, nowMs: number, speaking: boolean): boolean =>
  nowMs - c.startMs >= CUT_MAX_MS || (nowMs - c.startMs >= CUT_MS[c.kind] && !speaking);

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, u: number): number => {
  const x = clamp01((u - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** When each part of a scene shows, as shares of its length: the arrival, the title card, the banner, the fade out. */
export const BEATS: Readonly<Record<CutKind, { arrive: number; title: number; banner: number; out: number }>> = {
  entrance: { arrive: 0.42, title: 0.38, banner: 0.52, out: 0.94 },
  phase: { arrive: 0, title: 2, banner: 0.18, out: 0.94 },
  defeat: { arrive: 0, title: 2, banner: 0.12, out: 0.95 },
};

export interface CutFrame {
  /** 0 to 1: how far the keeper has arrived (the entrance), 1 for the other scenes. */
  arrive: number;
  /** 0 to 1: the title card, the banner, and the black bars at the top and foot. */
  title: number;
  banner: number;
  bars: number;
  /** How far the camera has closed on the keeper: 1 is not at all. */
  zoom: number;
  /** The camera's bump, in px: a stamp, a burst or a stagger. Never more than the screen shake allows (property 28). */
  shakeX: number;
  shakeY: number;
  /** 0 to 1: the glow of the keeper's cracks or the arrival flare. One rise and fall a scene, never a flash. */
  glow: number;
}

/** The camera bump for each setting, in px, before SHAKE_MAX_PX. */
const BUMP_PX = { off: 0, gentle: 3, full: 6 } as const;

/** When the keeper lands with a thump, as shares of the entrance: the stamps of the Gatekeeper, or one landing. */
const THUMPS: Readonly<Record<BossLook, readonly number[]>> = {
  pumpkin: [0.36],
  skeleton: [0.4],
  witch: [0.4],
  knight: [0.14, 0.27, 0.4],
  spider: [0.38],
  wraith: [],
  vampire: [0.4],
};

/** A thump: a quick push down that dies away over 0.06 of the scene. */
const thump = (u: number, at: number): number => (u < at || u > at + 0.06 ? 0 : (1 - (u - at) / 0.06) ** 2);

/**
 * The frame of a scene at share `u`. With reduced motion nothing moves: the keeper is already there, the camera is still
 * and never bumps, and the title and banner only fade in. With screen shake off the camera still closes in, but never bumps.
 */
export function cutFrame(kind: CutKind, look: BossLook, u: number, o: { reducedMotion: boolean; shake: 'off' | 'gentle' | 'full' }): CutFrame {
  const b = BEATS[kind];
  const calm = o.reducedMotion;
  const out = 1 - smooth(b.out, 1, u);
  const fadeIn = (from: number): number => smooth(from, from + (calm ? 0.16 : 0.08), u) * out;
  const bars = smooth(0, 0.1, u) * out;
  const arrive = kind !== 'entrance' || calm ? 1 : smooth(0.02, b.arrive, u);
  let zoom = 1;
  if (!calm) {
    // The entrance: a beat of zoom as the keeper lands, then it settles a little closer. The others: a slow close-in.
    if (kind === 'entrance') zoom = 1 + 0.1 * smooth(b.arrive - 0.04, b.arrive + 0.04, u) - 0.04 * smooth(b.arrive + 0.04, b.arrive + 0.2, u);
    else zoom = 1 + 0.05 * smooth(0, 0.5, u);
    zoom = 1 + (zoom - 1) * out;
  }
  const px = calm ? 0 : Math.min(SHAKE_MAX_PX, BUMP_PX[o.shake]);
  let push = 0;
  if (kind === 'entrance') for (const at of THUMPS[look]) push = Math.max(push, thump(u, at));
  else if (kind === 'phase') push = thump(u, 0.04);
  else push = thump(u, 0.55);
  // The stagger leans one way, then settles: one lean, not a wobble.
  const lean = kind === 'phase' ? Math.sin(clamp01(u / 0.3) * Math.PI) * 0.5 : 0;
  const glowRise = kind === 'phase' ? 0.12 : kind === 'entrance' ? b.arrive : 0.5;
  const glow = kind === 'defeat' ? smooth(0, 0.08, u) * (1 - smooth(0.1, 0.8, u)) : smooth(glowRise - 0.1, glowRise, u) * (1 - smooth(glowRise + 0.05, glowRise + 0.45, u));
  return {
    arrive,
    title: u >= b.title ? fadeIn(b.title) : 0,
    banner: u >= b.banner ? fadeIn(b.banner) : 0,
    bars,
    zoom,
    shakeX: px * lean,
    shakeY: px * push,
    glow: calm ? Math.min(glow, 0.5) : glow,
  };
}
