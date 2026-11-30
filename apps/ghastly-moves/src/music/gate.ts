import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 4, The Old Gate: dubstep over the spooky bed (drone, far choir, owl and creak).
//
// Key: A phrygian, from 110 Hz (A2). Scale steps: 0 A (0), 1 B-flat (1), 2 C (3), 3 D (5), 4 E (7), 5 F (8), 6 G (10), 7 A (12).
// Three chords, Am (A C E), F (F A C), B-flat (B-flat D F), Am. Half-time drums: a kick on 1 and late in the bar, a big
// snare and clap on 3. The drop is a wobble bass (a low-pass swept by an LFO, one cycle every eighth note) under a
// five-saw lead that plays an eerie, falling hook. The breakdown is pad and hook alone. A hard pump.
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const GATE_TRACK: TrackSpec = {
  name: 'The Old Gate: dubstep in A phrygian',
  rootHz: 110,
  scale: [0, 1, 3, 5, 7, 8, 10, 12],
  bass: ['0-----0-', '0-----5-', '5-------', '1-----0-'],
  bassVoice: 'wobble',
  bassWobbleSlots: 1,
  bassFilterHz: 900,
  chords: ['024', '502', '135', '024'],
  melody: ['4---3-2-', '1---0---', '4-5-4-3-', '2---1-0-', '7---6-5-', '4---3---', '5-4-3-1-', '0-------'],
  melodyVoice: 'supersaw',
  leadUnison: 5,
  leadFilterHz: 2800,
  kick: ['X.....x.', 'X....x..'],
  kickVoice: 'kick808',
  kickHz: 110,
  kickTo: 36,
  kickSlots: 1.6,
  snare: ['....X...'],
  snareVoice: 'snap',
  clap: ['....x...'],
  hat: ['x.x.x.x.'],
  ohat: ['.......x'],
  pump: 0.5,
  drums: true,
  bed: true,
  space: { seconds: 1.8, wet: 0.25 },
  build: { bars: 2, impactHz: 80 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** The Gatekeeper's version: the same dubstep theme, a key lower, a hard kick on every beat, a darker lead. */
export const GATEKEEPER_TRACK: TrackSpec = heavier(GATE_TRACK, { name: 'The Gatekeeper: a heavier dubstep', leadFilterHz: 1800 });
