import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 2, Crypt Steps: electro swing over the spooky bed.
//
// Key: G minor, from 98 Hz (G2). Scale steps: 0 G (0), 1 A (2), 2 B-flat (3), 3 C (5), 4 D (7), 5 E-flat (8), 6 F (10), 7 G (12).
// Four chords, i - iv - V - i: Gm (G B-flat D), Cm (C E-flat G), D (D F A), Gm. A swung four-on-the-floor (swing 0.27),
// plucked walking bass, offbeat brassy saw stabs on the chord, claps on 2 and 4, offbeat hats, and a three-saw brass
// lead playing a hook that climbs and falls back. A light pump. The build rises into the big band.
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const CRYPT_TRACK: TrackSpec = {
  name: 'Crypt Steps: electro swing in G minor',
  rootHz: 98,
  scale: [0, 2, 3, 5, 7, 8, 10, 12],
  bass: ['0-4-0-4-', '3-7-3-7-', '4-6-4-1-', '0-4-0-2-'],
  bassVoice: 'pluck',
  chords: ['024', '357', '461', '024'],
  chordVoice: 'supersaw',
  chordGate: ['.x...x..', '.x..x...'],
  melody: ['2-4-6-4-', '5-3-5-7-', '6-4-1-4-', '2-0-2-4-', '4-6-7-6-', '5-7-6-5-', '4-6-4-1-', '0-2-0---'],
  melodyVoice: 'supersaw',
  leadUnison: 3,
  leadFilterHz: 2200,
  kick: ['X.x.X.x.'],
  snare: ['..X...X.'],
  snareVoice: 'clap',
  hat: ['.x.x.x.x'],
  ohat: ['.......x'],
  pump: 0.35,
  drums: true,
  bed: true,
  swing: 0.27,
  space: { seconds: 1.6, wet: 0.22 },
  build: { bars: 2 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** The Bone Warden's version: the same swing theme, a key lower, a heavier kick and a darker, thicker lead. */
export const BONE_WARDEN_TRACK: TrackSpec = heavier(CRYPT_TRACK, { name: 'The Bone Warden: a heavier electro swing', melodyVoice: 'supersaw', leadFilterHz: 1700 });
