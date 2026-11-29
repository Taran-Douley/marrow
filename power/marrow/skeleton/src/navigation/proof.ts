import { SIMPLE_GAP_MS } from '../simple';
import type { Speed } from '../types';
import { NAV_EVENTS, createWalk } from './walk';
import { proofResult, type ProofResult } from '../proof';
import { RUN_PROFILES, estimateRunMs, runBandAt, runLengthWords, type ExplorerMaze, type RunLines, type RunProfile } from './explorer';
import { PERK_IDS } from './perks';
import { distancesFrom, indexOf, neighbour, opposite, openings, sameCell, simulateRitual, type Cell, type Maze } from './maze';

const where = (c: { x: number; y: number }): string => `column ${c.x + 1}, row ${c.y + 1}`;

/**
 * The navigation pattern's proof: can this house always be escaped? Four properties,
 * numbered 201 to 204. A house that fails any of them is never served.
 *
 *  201 Exit reachable: there is a way from the start to the exit.
 *  202 Shortest route safe: a player who takes the shortest route is never caught,
 *      with steps to spare. This is the finishability guarantee.
 *  203 Fair start: the phantom does not start too close.
 *  204 Well formed: every passage can be walked both ways, and none leaves the house.
 *  205 Ritual route safe (houses with relics): fetching every relic the best way, then running the chase, is never caught.
 *  206 Ritual well placed: relics and hiding places are reachable rooms, and the exit is a room.
 *  207 Run length fits (only when asked, with `options.runLength`): a clean run takes 5 to 8 minutes
 *      at every speed and scanning dwell. A house that is too short or too long is skipped, never served.
 */
export interface ProveMazeOptions {
  /** Also judge how long a run takes. `true` uses the defaults: 5 to 8 minutes, every speed and dwell. */
  runLength?: boolean | RunLengthOptions;
}

export interface RunLengthOptions {
  /** Defaults to RUN_BAND (5 to 8 minutes). */
  band?: { minMs: number; maxMs: number };
  /** Defaults to every speed and every dwell in RUN_PROFILES. */
  profiles?: readonly RunProfile[];
  /** How long the spoken lines take, if the game's words differ from the defaults. */
  lines?: Partial<RunLines>;
}

/** Property 207. Exported so a game can judge a house by its own profiles and words. */
export function proveRunLength(maze: ExplorerMaze, label: string, options: RunLengthOptions = {}): ProofResult {
  const profiles = options.profiles ?? RUN_PROFILES;
  const problems: string[] = [];
  for (const profile of profiles) {
    // At a voice speed other than normal the band moves with the speech in it (see runBandAt).
    const band = options.band ?? runBandAt(profile.voiceSpeed ?? 1);
    const ms = estimateRunMs(maze, profile, options.lines);
    if (ms < band.minMs || ms > band.maxMs) {
      const voice = profile.voiceSpeed !== undefined && profile.voiceSpeed !== 1 ? ` and the voice at ${profile.voiceSpeed}x` : '';
      problems.push(
        `${label}: at ${profile.speed} speed with a ${profile.dwellMs} ms dwell${voice} a clean run takes about ${runLengthWords(ms)}. ` +
          `A run must take ${runLengthWords(band.minMs)} to ${runLengthWords(band.maxMs)}.`,
      );
    }
  }
  return proofResult(207, 'Run length fits', problems);
}

export function proveMaze(maze: Maze, label = `House ${maze.seed}`, options: ProveMazeOptions = {}): ProofResult[] {
  const results = proveStructure(maze, label);
  if (options.runLength) results.push(proveRunLength(maze, label, options.runLength === true ? {} : options.runLength));
  return results;
}

function proveStructure(maze: Maze, label: string): ProofResult[] {
  const fromStart = distancesFrom(maze, maze.start);
  const fromGhost = distancesFrom(maze, maze.ghost);

  // 201
  const reach: string[] = [];
  if (fromStart[indexOf(maze, maze.exit)] === -1) {
    reach.push(`${label}: there is no way from the start (${where(maze.start)}) to the exit (${where(maze.exit)}).`);
  }

  // 202 (a plain maze: in a ritual house the exit is sealed until the relics are found, so 205 judges the way out)
  const safe: string[] = [];
  if (maze.relics.length === 0) maze.route.forEach((cell, k) => {
    const dg = fromGhost[indexOf(maze, cell)]!;
    const ghostArrives = dg < 0 ? Infinity : maze.ghostEvery * dg;
    if (ghostArrives <= k + maze.margin) {
      safe.push(
        `${label}: on the shortest route the player reaches ${where(cell)} at step ${k}, but the phantom can be there ` +
          `by step ${ghostArrives}. It needs ${maze.margin} spare steps.`,
      );
    }
  });

  // 203
  const fair: string[] = [];
  const startGap = fromGhost[indexOf(maze, maze.start)]!;
  if (startGap >= 0 && startGap < maze.minGhostStart) {
    fair.push(`${label}: the phantom starts only ${startGap} rooms from the player. It needs at least ${maze.minGhostStart}.`);
  }

  // 204
  const formed: string[] = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const here = { x, y };
      for (const d of openings(maze, here)) {
        const n = neighbour(here, d);
        if (n.x < 0 || n.y < 0 || n.x >= maze.width || n.y >= maze.height) {
          formed.push(`${label}: ${where(here)} has a passage ${['north', 'east', 'south', 'west'][d]} out of the house.`);
        } else if (!openings(maze, n).includes(opposite(d))) {
          formed.push(`${label}: you can walk from ${where(here)} ${['north', 'east', 'south', 'west'][d]}, but not back.`);
        }
      }
    }
  }
  const results = [
    proofResult(201, 'Exit reachable', reach),
    proofResult(202, 'Shortest route safe', safe),
    proofResult(203, 'Fair start', fair),
    proofResult(204, 'Well formed', formed),
  ];
  if (maze.relics.length === 0) return results;

  // 205: a player who fetches every relic the best way, then runs for the door through the chase, is
  // never caught, and the phantom never comes nearer than `ritualGap` rooms.
  const ritual: string[] = [];
  // It holds with no perk and with each perk in force (R8.3): every perk is played, one at a time.
  for (const perk of [null, ...PERK_IDS]) {
    const sim = simulateRitual(maze, { perk });
    const under = perk === null ? '' : ` with the ${perk} perk`;
    if (sim.caught) {
      ritual.push(`${label}: a player doing the ritual the best way${under} is caught at step ${sim.at}, at ${where(maze.ritualRoute[sim.at]!)}.`);
    } else if (sim.nearest < maze.ritualGap) {
      ritual.push(
        `${label}: on the best ritual route${under} the phantom comes within ${sim.nearest} room${sim.nearest === 1 ? '' : 's'} at step ${sim.at}. It must stay ${maze.ritualGap} away.`,
      );
    }
  }

  // 206: every relic and hiding place is a room you can reach, and none is the start or the exit.
  const placed: string[] = [];
  const isRoom = (c: Cell): boolean => maze.rooms.some((r) => sameCell(r, c));
  const seen = new Set<number>();
  maze.relics.forEach((r, i) => {
    if (fromStart[indexOf(maze, r)] === -1) placed.push(`${label}: relic ${i + 1} at ${where(r)} cannot be reached.`);
    if (!isRoom(r)) placed.push(`${label}: relic ${i + 1} at ${where(r)} is not in a room, so the walk would not stop for it.`);
    if (sameCell(r, maze.start) || sameCell(r, maze.exit)) placed.push(`${label}: relic ${i + 1} is at the start or the exit.`);
    if (seen.has(indexOf(maze, r))) placed.push(`${label}: two relics share ${where(r)}.`);
    seen.add(indexOf(maze, r));
  });
  for (const h of maze.hides) if (!isRoom(h)) placed.push(`${label}: the hiding place at ${where(h)} is not in a room.`);
  if (!isRoom(maze.exit)) placed.push(`${label}: the exit is not a room, so the sealed door cannot stop you.`);
  results.push(proofResult(205, 'Ritual route safe', ritual), proofResult(206, 'Ritual well placed', placed));
  return results;
}

export interface OneThingOptions {
  speed: Speed;
  /** The scanning dwell, in ms. */
  dwellMs: number;
  /** How much of the walk to play, in ms. Default three minutes, or until the escape. */
  playMs?: number;
}

/**
 * Property 24 for a house, one thing at a time: with Keep it simple on, the walk never asks for a choice sooner
 * than 2.5 s after the one before (R1.2), and each stop asks one thing, which way to go (R1.4). It plays the
 * house as the quickest possible player: one who presses the moment the first option is read, with every line
 * taking no time at all, so nothing else holds the next choice back.
 */
export function oneThingInHouse(maze: Maze, options: OneThingOptions, label = `House ${maze.seed}`): ProofResult & { choices: number; escaped: boolean; shortestGapMs: number } {
  const problems: string[] = [];
  const stepMs = 20;
  const playMs = options.playMs ?? 180_000;
  let pending: { at: number; id: string; index: number; count: number } | null = null;
  let lastPress = -Infinity;
  let choices = 0;
  let shortest = Infinity;
  const walk = createWalk({
    maze,
    speed: options.speed,
    dwellMs: options.dwellMs,
    startMs: 0,
    simple: true,
    speechMs: () => 0,
    help: () => 0,
    emit(event) {
      if (event.type !== NAV_EVENTS.option) return;
      const d = event.data ?? {};
      const index = Number(d.index);
      if (index !== 1 || pending) return;
      pending = { at: event.at * 1000, id: String(d.id), index, count: Number(d.count) };
    },
  });
  for (let now = 0; now <= playMs; now += stepMs) {
    walk.advance(now);
    const offer = pending as { at: number; id: string; index: number; count: number } | null;
    if (offer) {
      const gap = offer.at - lastPress;
      shortest = Math.min(shortest, gap);
      if (gap < SIMPLE_GAP_MS - 1e-6 && problems.length < 5) {
        problems.push(
          `${label} at ${options.speed} speed with a ${options.dwellMs} ms dwell: a choice is asked ${Math.round(gap)} ms after the one before. ` +
            `With Keep it simple it must be at least ${SIMPLE_GAP_MS} ms, so it is ${Math.round(SIMPLE_GAP_MS - gap)} ms too soon.`,
        );
      }
      const ways = walk.snapshot().options.filter((o) => o.id.startsWith('dir:')).length;
      const others = walk.snapshot().options.filter((o) => ['listen', 'search', 'hide', 'hint'].includes(o.id)).length;
      if (walk.snapshot().phase === 'choosing' && ways > 0 && others > 0 && problems.length < 5) {
        problems.push(`${label}: a stop offers the ways and ${others} other choices at once. With Keep it simple it must ask one thing: which way.`);
      }
      pending = null;
      walk.press(now);
      lastPress = now;
      choices += 1;
    }
    if (walk.snapshot().phase === 'escaped') break;
  }
  return { ...proofResult(24, 'One thing at a time', problems), choices, escaped: walk.snapshot().phase === 'escaped', shortestGapMs: shortest };
}
