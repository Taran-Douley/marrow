import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 1, Pumpkin Patch: chiptune / 8-bit over the spooky bed (drone, far choir, owl and creak).
//
// Key: A minor, from 110 Hz (A2). Scale steps (semitones above the root in brackets):
//   0 A (0), 1 C (3), 2 D (5), 3 E (7), 4 G (10), 5 A (12), 6 B (2), 7 F (8).
// Four chords, i - VI - III - VII: Am (A C E), F (F A C), C (C E G), G (G B D).
// The hook (bars 1 and 2, then answered): E-A-G-E, C-E-C-A. A bouncy square lead (a quarter-width pulse), a fast
// arpeggio on a thin pulse (an eighth-width), a square bass that bounces between the root and its octave, noise-like
// drums (a punchy snare, ticking hats) and a light pump. The build is a noise riser and a rising saw into the chorus.
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const PATCH_TRACK: TrackSpec = {
  name: 'Pumpkin Patch: chiptune in A minor',
  rootHz: 110,
  scale: [0, 3, 5, 7, 10, 12, 2, 8],
  bass: ['0.0.5.0.', '7.7.7.7.', '1.1.1.1.', '4.4.4.4.'],
  chords: ['013', '701', '134', '462'],
  melody: ['3-5-4-3-', '1-3-1-0-', '5-4-3-5-', '4-2-4-3-', '3-5-7-5-', '7-5-3-1-', '1-3-4-3-', '4-6-5---'],
  arp: ['01350135', '70157015', '13431343', '46246246'],
  kick: ['X.x.X.x.'],
  snare: ['..x...x.'],
  hat: ['x.x.x.x.'],
  ohat: ['.......x'],
  bassWave: 'square',
  bassVoice: 'chip',
  melodyVoice: 'chip',
  leadDuty: 0.25,
  arpVoice: 'chip',
  arpDuty: 0.125,
  snareVoice: 'snap',
  pump: 0.25,
  drums: true,
  bed: true,
  swing: 0.04,
  space: { seconds: 1.2, wet: 0.18 },
  build: { bars: 2 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** The Pumpkin King's version: the same chiptune theme, a key lower, a gritty pulse, an 808 kick and a heavier drop. */
export const PUMPKIN_KING_TRACK: TrackSpec = heavier(PATCH_TRACK, { name: 'The Pumpkin King: a heavier chiptune', rootHz: 98, leadDuty: 0.125, leadFilterHz: 2200 });
