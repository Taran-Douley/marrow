import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 5, Haunted Mill: synthwave over the spooky bed (drone, far choir, owl and creak).
//
// Key: B minor, from 123.47 Hz (B2). Scale steps: 0 B (0), 1 C-sharp (2), 2 D (3), 3 E (5), 4 F-sharp (7), 5 G (8), 6 A (10), 7 B (12).
// Four chords, i - VI - III - VII: Bm, G, D, A. A driving arpeggiated bass (eighth notes bouncing between the root and
// the fifth), gated pads (the chord struck again in a chopped rhythm), a snare on 2 and 4 with a long tail, and a soaring
// seven-saw lead: the hook climbs to the high B and falls through the chord. Strong pump, the hallmark of the style.
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const MILL_TRACK: TrackSpec = {
  name: 'Haunted Mill: synthwave in B minor',
  rootHz: 123.47,
  scale: [0, 2, 3, 5, 7, 8, 10, 12],
  bass: ['00040004', '55250525', '22262226', '66636663'],
  bassVoice: 'sub',
  bassWave: 'sine',
  chords: ['024', '502', '246', '613'],
  chordGate: ['xx.xx.xx'],
  melody: ['4---7-6-', '5---7-5-', '6---4-2-', '3---6-3-', '4-7-6-4-', '5-7-5-2-', '2-4-6-4-', '6-3---4-'],
  melodyVoice: 'supersaw',
  leadUnison: 7,
  leadFilterHz: 3500,
  kick: ['X.x.X.x.'],
  snare: ['..X...X.'],
  snareVoice: 'snap',
  hat: ['x.x.x.x.'],
  ohat: ['.x...x.x'],
  pump: 0.45,
  drums: true,
  bed: true,
  space: { seconds: 2.4, wet: 0.3 },
  build: { bars: 2 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** The Spider Miller's version: the same synthwave theme, a key lower, an 808 kick, a darker, grittier lead. */
export const SPIDER_MILLER_TRACK: TrackSpec = heavier(MILL_TRACK, { name: 'The Spider Miller: a heavier synthwave', rootHz: 110, leadFilterHz: 2200 });
