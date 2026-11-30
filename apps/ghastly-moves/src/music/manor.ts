import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 7, Midnight Manor: hardstyle / orchestral EDM over the spooky bed (drone, far choir, owl and creak).
//
// Key: B-flat harmonic minor, from 116.54 Hz (B-flat 2). Scale steps: 0 B-flat (0), 1 C (2), 2 D-flat (3), 3 E-flat (5),
// 4 F (7), 5 G-flat (8), 6 A (11), 7 B-flat (12).
// Four chords, i - VI - iv - V: B-flat minor, G-flat, E-flat minor, F major (the A is the harmonic minor's raised sixth).
// A hard kick (a distorted 808 that glides down, four on the floor) with the deepest pump, an offbeat reese bass, a
// snare and clap on 2 and 4, held supersaw chords that stand in for strings, the choir of the bed, and a seven-saw
// anthem lead. The build is three bars long and the drop is the biggest of the game (a low impact and a falling sweep).
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const MANOR_TRACK: TrackSpec = {
  name: 'Midnight Manor: hardstyle in B-flat harmonic minor',
  rootHz: 116.54,
  scale: [0, 2, 3, 5, 7, 8, 11, 12],
  bass: ['.0.0.0.0', '.5.5.5.5', '.3.3.3.3', '.4.4.4.4'],
  bassVoice: 'reese',
  bassFilterHz: 700,
  chords: ['024', '502', '357', '461'],
  chordVoice: 'supersaw',
  melody: ['7---6-7-', '5-7-5-3-', '3---5-7-', '6---4-6-', '7-4-6-7-', '7-5-3-5-', '5-3-7-5-', '6-7-6-4-'],
  melodyVoice: 'supersaw',
  leadUnison: 7,
  leadFilterHz: 4000,
  kick: ['X.x.X.x.'],
  kickVoice: 'kick808',
  kickHz: 150,
  kickTo: 46,
  kickSlots: 1,
  kickGrit: 0.8,
  snare: ['..X...X.'],
  snareVoice: 'snap',
  clap: ['..x...x.'],
  hat: ['x.x.x.x.'],
  ohat: ['.x.x.x.x'],
  pump: 0.55,
  drums: true,
  bed: true,
  space: { seconds: 3, wet: 0.34 },
  build: { bars: 3, impactHz: 80 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** Count Vexar's version: the same anthem, a key lower, the hardest kick, the darkest lead. */
export const COUNT_VEXAR_TRACK: TrackSpec = heavier(MANOR_TRACK, { name: 'Count Vexar: a heavier hardstyle', kickGrit: 0.9, leadFilterHz: 2600 });
