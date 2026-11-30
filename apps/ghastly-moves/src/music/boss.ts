import type { Instrument, TrackSpec } from '@marrow/skeleton';

/**
 * A boss's version of a stage tune: the same theme (melody, chords, hook), rebuilt heavier and darker. The key drops
 * two semitones, the bass pulses on every beat, the kick is a hard 808 with a deeper pump, the drums are busier, the
 * lead is darker and grittier, and halfway down the boss's health the key lifts three semitones and the drums turn
 * busier again (the timing never changes, so every press stays on its beat). The doom layer is added by `bossTrack`.
 */
export interface BossOptions {
  name: string;
  /** Leave out to drop the key two semitones. */
  rootHz?: number;
  /** A different lead for the boss (the chiptune stage keeps its chip lead, just grittier). */
  melodyVoice?: Instrument;
  leadDuty?: number;
  leadFilterHz?: number;
  kickGrit?: number;
}

/** Pulse the first note of every bass bar on each beat: 'X-X-X-X-'. A bar with no note is left as it is. */
const pulse = (bar: string): string => {
  const first = [...bar].find((c) => c >= '0' && c <= '9');
  return first === undefined ? bar : `${first}-${first}-${first}-${first}-`;
};

export function heavier(spec: TrackSpec, o: BossOptions): TrackSpec {
  const rootHz = o.rootHz ?? Math.max(60, Math.round(spec.rootHz * 2 ** (-2 / 12) * 10) / 10);
  const pump = Math.min(0.6, (spec.pump ?? 0.3) + 0.15);
  const { stems: _stems, ...rest } = spec;
  void _stems;
  return {
    ...rest,
    name: o.name,
    rootHz,
    bass: spec.bass.map(pulse),
    kick: ['X.x.X.x.', 'X.x.X.xX'],
    snare: spec.snare ? ['..X...X.', '..X.x.X.'] : ['..X...X.'],
    snareVoice: 'snap',
    clap: ['..x...x.'],
    hat: ['xxxxxxxx'],
    ohat: ['.......x', '...x...x'],
    kickVoice: 'kick808',
    kickHz: 130,
    kickTo: 38,
    kickSlots: 1.2,
    kickGrit: o.kickGrit ?? 0.5,
    pump,
    ...(o.melodyVoice ? { melodyVoice: o.melodyVoice } : {}),
    ...(o.leadDuty ? { leadDuty: o.leadDuty } : {}),
    leadFilterHz: o.leadFilterHz ?? 1500,
    drums: true,
    bed: true,
    build: { bars: 2, impactHz: 70 },
    // Halfway down: the key lifts, the drums turn busier. The drop of the second phase is an impact (see `build`).
    phase2: { lift: 3, kick: ['X.xxX.xx'], snare: ['..X.x.X.'], hat: ['xxxxxxxx'], clap: ['..x.x.x.'], ohat: ['.x.x.x.x'] },
  };
}
