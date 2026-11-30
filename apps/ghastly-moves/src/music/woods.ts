import type { TrackSpec } from '@marrow/skeleton';
import { heavier } from './boss';

// Stage 3, Whispering Woods: liquid drum and bass over the spooky bed (drone, far choir, owl and creak).
//
// Key: G minor, from 98 Hz (G2). Scale steps: 0 G (0), 1 A (2), 2 B-flat (3), 3 C (5), 4 D (7), 5 E-flat (8), 6 F (10), 7 G (12).
// Four chords, Gm9 - E-flatmaj7 - Cm7 - F7: '0246', '5024', '3502', '6135'. A reese bass (detuned saws that phase
// against each other) holds each chord's root. The break is a two-step: kick on 1 and the "and" of 3, a punchy snare on
// 2 and 4, rolling hats. Airy held pads, a plucked arpeggio and soft keys on the hook. Half-time at Slow is fine: the
// kicks and snares sit on beats, so it still reads as a break. A light pump.
//
// The tempo comes from the stage's song and is not changed here. The band builds with the streak.

export const WOODS_TRACK: TrackSpec = {
  name: 'Whispering Woods: liquid drum and bass in G minor',
  rootHz: 98,
  scale: [0, 2, 3, 5, 7, 8, 10, 12],
  bass: ['0-----0-', '5-----5-', '3-----3-', '6-----4-'],
  bassVoice: 'reese',
  bassFilterHz: 520,
  chords: ['0246', '5024', '3502', '6135'],
  melody: ['4---2-4-', '7---4---', '5-3-2-3-', '6---4-2-', '4---7-4-', '5-7-5-4-', '3-5-7-5-', '6-4-2---'],
  melodyVoice: 'keys',
  arp: ['4.2.7.4.', '.4.2.4.7'],
  arpVoice: 'pluck',
  kick: ['X....x..', 'X.....x.'],
  snare: ['..X...X.'],
  snareVoice: 'snap',
  hat: ['x.xxx.xx'],
  ohat: ['.......x'],
  pump: 0.3,
  drums: true,
  bed: true,
  space: { seconds: 2.4, wet: 0.32 },
  build: { bars: 2 },
  stems: { bass: 2, pluck: 4, melody: 6 },
};

/** The Moss Witch's version: the same liquid theme, a key lower, a hard kick on every beat and a darker lead. */
export const MOSS_WITCH_TRACK: TrackSpec = heavier(WOODS_TRACK, { name: 'The Moss Witch: a heavier drum and bass', melodyVoice: 'supersaw', leadFilterHz: 1600 });
