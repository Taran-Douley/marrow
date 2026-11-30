import type { Song, SongSection } from '@marrow/skeleton';
import BEATMAPS from './music/beatmaps.json';

/**
 * Each stage is a recorded song, and the level is built from its beat map (src/music/beatmaps.json, made
 * offline by `npm run beatmap`). The song's first downbeat is level time 0. The countdown beat is a whole
 * multiple k of the music's beat (or half of it, for a slow song), chosen so it is near 0.4 running seconds:
 * the timing model, and so every proof, is built for that pace. Every press lands on a countdown beat, so
 * every press is also on a beat of the music.
 *
 * The parts come from the map (intro, build, drop, breakdown), in whole bars. A part can change the move a
 * press makes (jump, flip, or switch lanes at number gates); the first stages teach one new move each and
 * later stages mix them.
 *
 * The parts were chosen from the measured energy of each track, not by ear. Tune them by playing, or
 * correct the map in scripts/beatmap.mjs (OVERRIDES).
 */
export interface SongTrack {
  /** Where the recording is served from. */
  url: string;
  /** The file name, for the licence and the credits. */
  file: string;
  bpm: number;
  /** One beat of the music, in running seconds. */
  musicBeat: number;
  /** Countdown beat = k x musicBeat. */
  k: number;
  /** Where in the recording (seconds) level time 0 falls. */
  at0: number;
  /** The recording loops over [loopFrom, loopTo) if the level outlasts it. */
  loopFrom: number;
  loopTo: number;
  /** The music's share while a line is spoken (a recording with a voice steps back harder). */
  duck: number;
}

export interface StageSong {
  song: Song;
  /** The countdown beat, in running seconds. 0.4 is 150 beats a minute at Fast, 90 at Slow. */
  beat: number;
  /** The recording this level plays over. */
  track: SongTrack;
}

interface Source {
  file: string;
  title: string;
  artist: string;
  /** Pixabay's id for the track. */
  id: string;
  name: string;
  /** Where in the track (in bars) level time 0 falls. */
  startBar: number;
  /** The moves, one for each part after the intro, in turn. */
  plan: readonly ('jump' | 'flip' | 'switch')[];
  /** The countdown beat as a multiple of the music's beat, when the nearest to 0.4 s will not do. */
  k?: number;
  /** A recording with a singing voice: the music steps back harder under speech. */
  vocals?: boolean;
}

/** The seven songs, one for each stage, in stage order. */
export const SOURCES: readonly Source[] = [
  // The Pumpkin Patch (the Pumpkin King): a jaunty, bouncing halloween tune, 110 beats a minute, to learn the beat on.
  { file: 'nastelbom-haunted-halloween-616997.mp3', title: 'Haunted Halloween', artist: 'Nastelbom', id: '616997', name: 'Pumpkin Bounce', startBar: 0, plan: ['jump'] },
  // The Crypt Steps (the Bone Warden): spooky bells and a dance beat. A long track; the level starts just before the first drop.
  {
    file: 'melodyayresgriffiths-satanx27s-claws-halloween-christmas-dance-spooky-bells-ghosts-136406.mp3',
    title: "Satan's Claws (Halloween, Christmas, Dance, Spooky Bells, Ghosts)",
    artist: 'MelodyayresGriffiths',
    id: '136406',
    name: 'Crypt Creep',
    startBar: 14,
    plan: ['jump', 'flip'],
  },
  // The Whispering Woods (the Moss Witch): light, wandering game music.
  { file: 'arpmedia-game-game-music-577822.mp3', title: 'Game Music', artist: 'ArpMedia', id: '577822', name: 'Woodland Drift', startBar: 0, plan: ['jump', 'switch'] },
  // The Old Gate (the Gatekeeper): a heavy, marching robot theme.
  { file: '8059346-against-villainous-robot-148967.mp3', title: 'Against Villainous Robot', artist: '8059346', id: '148967', name: 'Gate March', startBar: 0, plan: ['jump', 'flip', 'switch'] },
  // The Haunted Mill (the Spider Miller): chip-tune warriors; slow (85), so the countdown runs on half beats.
  // At half a beat (0.353 s) a gate's two numbers do not fit the countdown, so it counts on whole beats (0.706 s).
  { file: 'echobrainz-8bit-warriors-626111.mp3', title: '8-Bit Warriors', artist: 'Echobrainz', id: '626111', name: 'Mill Wheel', startBar: 0, k: 1, plan: ['switch', 'flip', 'jump'] },
  // The Hollow (the Hollow Wraith): driving synthwave.
  { file: 'alex-morgan-synthwave-arcade-retro-nights-573647.mp3', title: 'Synthwave Arcade Retro Nights', artist: 'Alex Morgan', id: '573647', name: 'Hollow Lurch', startBar: 9, plan: ['flip', 'switch', 'jump'] },
  // Midnight Manor (Count Vexar): creepy electroswing noir. It has a singing voice, so it ducks harder under speech.
  {
    file: 'chrisdjyogi-vocaloid-electroswing-noir-creepy-alt-pop-439236.mp3',
    title: 'Vocaloid Electroswing Noir (Creepy Alt Pop)',
    artist: 'ChrisDjYogi',
    id: '439236',
    name: 'Midnight Waltz',
    startBar: 0,
    plan: ['jump', 'switch', 'flip'],
    vocals: true,
  },
];

interface BeatMap {
  file: string;
  bpm: number;
  firstBeat: number;
  bars: number;
  duration: number;
  sections: { name: string; fromBar: number; bars: number; feel: 'rest' | 'calm' | 'busy'; energy: number }[];
  barEnergy: number[];
}
export const BEAT_MAPS = BEATMAPS as readonly BeatMap[];
export const mapOf = (file: string): BeatMap => {
  const m = BEAT_MAPS.find((x) => x.file === file);
  if (!m) throw new Error(`No beat map for ${file}. Run: npm run beatmap -w apps/ghastly-moves`);
  return m;
};

/** The countdown beat is a multiple of the music beat: the one nearest 0.4 s, never under 0.34 s. */
export function countdownMultiple(musicBeat: number): number {
  let best = 1;
  let bestOff = Infinity;
  for (const k of [0.5, 1, 2, 4]) {
    const beat = k * musicBeat;
    if (beat < 0.34) continue;
    const off = Math.abs(Math.log(beat / 0.4));
    if (off < bestOff) {
      bestOff = off;
      best = k;
    }
  }
  return best;
}

const round = (x: number, d = 4): number => Math.round(x * 10 ** d) / 10 ** d;

/** How long a level may run, in running seconds at the countdown beat. */
const LEVEL_SECONDS = 72;
/** The most bars a part may have before it is split in two, so a new move comes in turn. */
const LONGEST_PART = 12;
/** The first two bars of a level are a rest: the rule is said, and the player settles in. */
const INTRO_BARS = 2;
/** A rest is only a breather: this many bars, and no longer. */
const LONGEST_REST = 2;

interface Part {
  name: string;
  bars: number;
  feel: 'rest' | 'calm' | 'busy';
  energy: number;
}

function trackOf(source: Source, startMusicBar: number): SongTrack {
  const map = mapOf(source.file);
  const musicBeat = round(60 / map.bpm, 6);
  const k = source.k ?? countdownMultiple(musicBeat);
  const bar = 4 * musicBeat;
  return {
    url: `music/${source.file}`,
    file: source.file,
    bpm: map.bpm,
    musicBeat,
    k,
    at0: round(map.firstBeat + startMusicBar * bar, 4),
    loopFrom: map.firstBeat,
    loopTo: round(map.firstBeat + map.bars * bar, 4),
    duck: source.vocals ? 0.25 : 0.5,
  };
}

/** The level's parts, in bars of four countdown beats, from the beat map. */
function partsOf(source: Source, k: number): Part[] {
  const map = mapOf(source.file);
  const cap = Math.floor(LEVEL_SECONDS / (4 * k * (60 / map.bpm)));
  const endMusic = Math.min(map.bars, source.startBar + cap * k);
  const raw: Part[] = [];
  for (const s of map.sections) {
    const from = Math.max(s.fromBar, source.startBar) - source.startBar;
    const to = Math.min(s.fromBar + s.bars, endMusic) - source.startBar;
    const a = Math.round(from / k);
    const b = Math.round(to / k);
    if (b > a) raw.push({ name: s.name, bars: b - a, feel: s.feel, energy: s.energy });
  }
  // The first two bars are a rest, whatever the track does there.
  let parts: Part[] = [];
  let need = INTRO_BARS;
  for (const p of raw) {
    if (need > 0) {
      const take = Math.min(need, p.bars);
      parts.push({ name: parts.length === 0 ? 'Intro' : p.name, bars: take, feel: 'rest', energy: 0.15 });
      need -= take;
      if (p.bars > take) parts.push({ ...p, bars: p.bars - take });
    } else parts.push(p);
  }
  // A rest is a breather. A longer one becomes a calm part after its first bars; a rest at the very end goes.
  const out: Part[] = [];
  for (const [i, p] of parts.entries()) {
    if (p.feel !== 'rest' || i === 0) {
      out.push(p);
      continue;
    }
    if (i === parts.length - 1) continue;
    out.push({ ...p, bars: Math.min(p.bars, LONGEST_REST), name: 'Breakdown' });
    if (p.bars > LONGEST_REST) out.push({ name: 'Quiet', bars: p.bars - LONGEST_REST, feel: 'calm', energy: p.energy });
  }
  parts = out;
  // Long parts are split, so a new move comes in turn.
  const split: Part[] = [];
  for (const p of parts) {
    if (p.feel === 'rest' || p.bars <= LONGEST_PART) {
      split.push(p);
      continue;
    }
    const n = Math.ceil(p.bars / LONGEST_PART);
    let left = p.bars;
    for (let i = 0; i < n; i++) {
      const bars = Math.ceil(left / (n - i));
      split.push({ ...p, name: i === 0 ? p.name : `${p.name} ${i + 1}`, bars });
      left -= bars;
    }
  }
  // At least one rest after the intro: a part in the middle gives up its last bar, a breather before the next part.
  if (!split.some((p, i) => i > 0 && p.feel === 'rest')) {
    const pick = (lastOk: boolean): number => {
      let at = -1;
      for (const [i, p] of split.entries()) {
        if (i === 0 || p.feel === 'rest' || p.bars < 4 || (!lastOk && i === split.length - 1)) continue;
        if (at < 0 || p.energy < split[at]!.energy) at = i;
      }
      return at;
    };
    const at = pick(false) >= 0 ? pick(false) : pick(true);
    if (at >= 0) {
      const p = split[at]!;
      split.splice(at, 1, { ...p, bars: p.bars - 1 }, { name: 'Breakdown', bars: 1, feel: 'rest', energy: 0.15 });
    }
  }
  // Only the first part is an intro.
  for (const [i, p] of split.entries()) if (i > 0 && p.name.startsWith('Intro')) split[i] = { ...p, name: p.name.replace('Intro', 'Verse') };
  return split;
}

/** A song for a stage: the map's parts, with the moves of the stage's plan. */
export function songFor(source: Source): StageSong {
  const track = trackOf(source, source.startBar);
  const parts = partsOf(source, track.k);
  let n = 0;
  const sections: SongSection[] = parts.map((p) => {
    if (p.feel === 'rest') return { name: p.name, bars: p.bars, feel: 'rest' };
    const move = source.plan[n++ % source.plan.length]!;
    const base = { name: p.name, bars: p.bars, feel: p.feel, move };
    return move === 'flip' ? { ...base, kinds: ['spike'] } : move === 'switch' ? { ...base, kinds: ['gate'] } : base;
  });
  return { beat: round(track.k * track.musicBeat, 6), song: { name: source.name, sections }, track };
}

export const SONGS: readonly StageSong[] = SOURCES.map(songFor);

/**
 * The recording for a boss fight of a stage: the same track and tempo, started at its most intense stretch
 * (the bars with the most energy that are as long as the fight, or from the start if the fight is longer).
 */
export function bossTrack(stageIndex: number, fightBars: number): SongTrack {
  const source = SOURCES[stageIndex]!;
  const map = mapOf(source.file);
  const base = SONGS[stageIndex]!.track;
  const need = Math.ceil(fightBars * base.k);
  let best = 0;
  if (need < map.bars) {
    let bestSum = -1;
    for (let s = 0; s + need <= map.bars; s++) {
      const sum = map.barEnergy.slice(s, s + need).reduce((x, y) => x + y, 0);
      if (sum > bestSum + 1e-9) {
        bestSum = sum;
        best = s;
      }
    }
  }
  return { ...base, at0: round(map.firstBeat + best * 4 * base.musicBeat, 4) };
}
