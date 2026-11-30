import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 6, The Hollow: dark trap over the spooky bed (drone, far choir, owl and creak).
//
// Key: F minor, from 87.3 Hz (F2). Scale steps: 0 F (0), 1 G (2), 2 A-flat (3), 3 B-flat (5), 4 C (7), 5 D-flat (8), 6 E-flat (10), 7 F (12).
// Four chords, Fm, D-flat, A-flat, E-flat. 808s: a kick that glides down a long way and a bass that does the same (the
// bass is the 808 voice, so each note falls onto a low tail). Rolling hats, a clap on 3 (half-time), an open hat now and
// then. The melody is sparse, eerie bells with long gaps. A moderate pump. The drop is the 808 and the bells alone.
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const HOLLOW_TRACK: TrackSpec = {
  name: 'The Hollow: dark trap in F minor',
  rootHz: 87.3,
  scale: [0, 2, 3, 5, 7, 8, 10, 12],
  bass: ['0---0-5-', '5-------', '2---2-4-', '6-------'],
  bassVoice: 'kick808',
  bassFilterHz: 500,
  chords: ['024', '502', '246', '613'],
  melody: ['4-----3-', '2-------', '4---5-4-', '3-------', '7-----6-', '4-------', '5---4-3-', '2-------'],
  melodyVoice: 'bell',
  kick: ['X.....x.', 'X..x..x.'],
  kickVoice: 'kick808',
  kickHz: 100,
  kickTo: 38,
  kickSlots: 2.4,
  snare: ['....X...'],
  snareVoice: 'clap',
  hat: ['xxxxxxxx', 'xx.xxxxx'],
  ohat: ['.......x'],
  pump: 0.3,
  drums: true,
  bed: true,
  space: { seconds: 2.8, wet: 0.34 },
  build: { bars: 2, impactHz: 70 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** The Hollow Wraith's version: the same trap theme, a key lower, a grit on the 808 and a pulse on the bass. */
export const HOLLOW_WRAITH_TRACK: TrackSpec = heavier(HOLLOW_TRACK, { name: 'The Hollow Wraith: a heavier trap', kickGrit: 0.6 });
