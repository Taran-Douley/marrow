import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createSpeaker, createWebAdapter, type AudioContextLike, type SpeakerOptions } from '../src/adapters/web';
import { bindInput } from '../src/adapters/web/input';
import { createInput } from '../src/input';
import { createKit } from '../src/kit';
import { EASE_SHARES, adaptEase, easePool, type Lesson } from '../src/lesson';
import { generateLevel } from '../src/level';
import {
  BACK_ID,
  HELP_AGAIN,
  HELP_WHERE,
  PROFILE_SETTINGS,
  applySetting,
  applySetup,
  createMenuStack,
  helpEntries,
  isHelpId,
  profileEntries,
  setupEntries,
} from '../src/menu';
import { createWalk, generateMaze, openings, type Walk, type WalkOptions } from '../src/navigation';
import { defaultProfile, mergeProfile, parseProfile, serialiseProfile, VOICE_SPEEDS } from '../src/profile';
import { createRun } from '../src/run';
import { dwellFor, setVoiceSpeed, speechMs, voiceSpeedNow, withVoiceSpeed } from '../src/scanning';
import { SIMPLE_GAP_MS, decisionsTooClose } from '../src/simple';
import { spokenMs } from '../src/speech';
import type { OutputCommand, SemanticEvent } from '../src/types';
import { seedArb } from './helpers/arbitraries';
import { estimateRunMs } from '../src/navigation';

// Tasks 3, 4 and 1 of simple-and-voices: voice speed, say that again and where am I, Keep it simple.

const evens: Lesson = {
  title: 'Evens',
  prompt: 'Jump on even numbers.',
  values: [1, 24],
  isTarget: (v) => v % 2 === 0,
};

// ---- 3. voice speed ------------------------------------------------------------------

describe('R3 voice speed', () => {
  it('R3.4 is 1 unless it is a number from 0.5 to 2', () => {
    expect(defaultProfile().voiceSpeed).toBe(1);
    for (const ok of VOICE_SPEEDS) expect(parseProfile({ voiceSpeed: ok }).voiceSpeed).toBe(ok);
    for (const bad of [0.2, 0.49, 2.01, 5, -1, 'fast', null, undefined, NaN, Infinity, {}, [2]]) {
      expect(parseProfile({ voiceSpeed: bad }).voiceSpeed).toBe(1);
    }
    expect(parseProfile('{ not json').voiceSpeed).toBe(1);
  });

  it('is saved with the profile and comes back', () => {
    const p = mergeProfile(defaultProfile(), { voiceSpeed: 1.5, simple: true });
    const back = parseProfile(serialiseProfile(p));
    expect(back.voiceSpeed).toBe(1.5);
    expect(back.simple).toBe(true);
  });

  it('R3.1 is a scanned setting with a step from half speed to double, each reachable with one press', () => {
    const entry = profileEntries(() => defaultProfile(), ['voicespeed'])[0]!;
    expect(entry.kind).toBe('setting');
    if (entry.kind !== 'setting') return;
    expect(entry.choices).toHaveLength(VOICE_SPEEDS.length);
    let p = defaultProfile();
    const seen: number[] = [];
    for (let i = 0; i < VOICE_SPEEDS.length; i++) {
      p = applySetting(p, 'profile:voicespeed', i);
      seen.push(p.voiceSpeed);
    }
    expect(seen).toEqual([...VOICE_SPEEDS]);
    expect(Math.min(...seen)).toBe(0.5);
    expect(Math.max(...seen)).toBe(2);
  });

  it('says the new value at the new speed: the setting is applied before it is said', () => {
    let profile = defaultProfile();
    const order: string[] = [];
    const stack = createMenuStack({
      dwellMs: () => 2200,
      apply: (r) => {
        profile = applySetting(profile, r.id, r.choice);
        order.push(`apply ${profile.voiceSpeed}`);
      },
      say: (lit) => order.push(`say ${lit.label} at ${profile.voiceSpeed}`),
    });
    stack.open({ title: 'Settings', entries: profileEntries(() => profile, ['voicespeed']) }, 0);
    order.length = 0;
    stack.press(1);
    expect(order).toEqual(['apply 1.25', 'say Voice speed: A quarter faster at 1.25']);
  });

  it('R3.2 an estimate divides by the speed; R3.3 a signature and its pause do not scale', () => {
    const text = 'Jump on every multiple of three.';
    expect(speechMs(text, 2)).toBeCloseTo(speechMs(text, 1) / 2, 6);
    expect(speechMs(text, 0.5)).toBeCloseTo(speechMs(text, 1) * 2, 6);
    const line: OutputCommand = {
      channel: 'speech',
      senses: ['hearing'],
      at: 0,
      text,
      speaker: { id: 'm', name: 'Mabel', pitch: 1, rate: 1, pan: 0, signature: { hz: 880, wave: 'sine', ms: 180 } },
    };
    const lead = spokenMs(line, 1) - speechMs(text, 1);
    expect(lead).toBe(260);
    for (const s of [0.5, 1, 2]) expect(spokenMs(line, s) - speechMs(text, s)).toBe(lead);
  });

  it('every estimate uses the player\'s speed once it is told, and a proof can name its own', () => {
    const text = 'Where is the bell?';
    setVoiceSpeed(0.5);
    try {
      expect(voiceSpeedNow()).toBe(0.5);
      expect(speechMs(text)).toBeCloseTo(speechMs(text, 0.5), 6);
      expect(dwellFor({ id: 'a', label: text }, 100)).toBeGreaterThan(withVoiceSpeed(1, () => dwellFor({ id: 'a', label: text }, 100)));
      expect(withVoiceSpeed(2, () => voiceSpeedNow())).toBe(2);
      expect(voiceSpeedNow()).toBe(0.5);
    } finally {
      setVoiceSpeed(1);
    }
    setVoiceSpeed(7); // not a speed
    expect(voiceSpeedNow()).toBe(1);
  });

  it('a clean run takes longer at a slower voice, and shorter at a faster one', () => {
    const maze = generateMaze(5, { width: 8, height: 8, relics: 3 });
    const at = (voiceSpeed: number): number => estimateRunMs(maze, { speed: 'medium', dwellMs: 2200, voiceSpeed });
    expect(at(0.5)).toBeGreaterThan(at(1));
    expect(at(1)).toBeGreaterThan(at(2));
  });

  it('R3.2 the browser voice and a recorded clip get the speed', () => {
    const rates: unknown[] = [];
    const clips: unknown[] = [];
    const options: SpeakerOptions = {
      region: { append: () => undefined },
      synth: { speak: () => undefined, cancel: () => undefined },
      makeUtterance: (text, _v, _t, _voices, speed) => {
        rates.push(speed);
        return { text };
      },
      clips: { 'Hello.': 'hello.mp3' },
      playClip: (_url, _v, _pan, speed) => {
        clips.push(speed);
        return { stop: () => undefined, done: new Promise<void>(() => undefined) };
      },
    };
    const speaker = createSpeaker(options);
    speaker.say('Hi there.', { aloud: true, volume: 1, speed: 1.5 });
    speaker.say('Hello.', { aloud: true, volume: 1, speed: 0.75 });
    speaker.say('Hi again.', { aloud: true, volume: 1 });
    expect(rates).toEqual([1.5, undefined]);
    expect(clips).toEqual([0.75]);
  });
});

// ---- 4. say that again, and where am I ------------------------------------------------------

describe('R4 say that again and where am I', () => {
  const setup = () => {
    const region: string[] = [];
    const said: string[] = [];
    const signatures: string[] = [];
    const speaker = createSpeaker({
      region: { append: (t) => void region.push(t) },
      synth: { speak: (u) => void said.push((u as { text: string }).text), cancel: () => undefined },
      makeUtterance: (text) => ({ text }),
    });
    return { speaker, region, said, signatures };
  };

  it('R4.4 says nothing when there is nothing to repeat', () => {
    const s = setup();
    expect(s.speaker.repeat()).toBeNull();
  });

  it('R4.1 repeats the last line with its speaker: the signature, the voice and the name', () => {
    const s = setup();
    let chimes = 0;
    s.speaker.say('Up you get.', { aloud: true, volume: 1, name: 'Mabel', before: () => (chimes++, 260) });
    expect(chimes).toBe(1);
    const again = s.speaker.repeat();
    expect(again).toEqual({ text: 'Up you get.', name: 'Mabel' });
    expect(chimes).toBe(2);
    expect(s.region).toEqual(['Mabel: Up you get.', 'Mabel: Up you get.']);
  });

  it('a scanning label and a help line are not "that"', () => {
    const s = setup();
    s.speaker.say('The ghost is near.', { aloud: true, volume: 1 });
    s.speaker.say('Settings', { aloud: true, volume: 1, mode: 'latest', key: 'menu' });
    s.speaker.say('Nothing to repeat yet.', { aloud: true, volume: 1, recall: false });
    expect(s.speaker.repeat()?.text).toBe('The ghost is near.');
  });

  it('R4.1 the web adapter shows the repeated line as a caption, and says it with the voice off too', () => {
    const lines: unknown[] = [];
    const region: string[] = [];
    const el = {
      setAttribute: () => undefined,
      ownerDocument: { createElement: () => ({ textContent: '' }) },
      appendChild(c: { textContent: string }) {
        region.push(c.textContent);
      },
      childElementCount: 0,
      firstElementChild: null,
    };
    const adapter = createWebAdapter({
      region: el as unknown as HTMLElement,
      synth: { speak: (u) => void lines.push(u), cancel: () => undefined },
      makeUtterance: (text) => ({ text }),
      getPads: () => [],
      now: () => 100,
      timers: { set: (fn) => (fn(), 0), clear: () => undefined },
    });
    const profile = defaultProfile();
    expect(adapter.repeatLast(profile)).toBeNull();
    adapter.perform(
      [{ channel: 'speech', senses: ['hearing'], at: 0, text: 'Phantom left, near.', speaker: { id: 'x', name: 'Mabel', pitch: 1, rate: 1, pan: 0 } }],
      { now: 0, rate: 1 },
      profile,
    );
    expect(adapter.repeatLast(profile)?.text).toBe('Phantom left, near.');
    expect(adapter.visual.state.caption).toBe('Mabel: Phantom left, near.');
    expect(lines).toHaveLength(2);
  });

  it('R4.3 R and W are asked for with keys that are not the switch, and only when the game asks for them', () => {
    const on = createInput({ helpKeys: true });
    expect(on.handle({ kind: 'key', key: 'KeyR' })).toBe('again');
    expect(on.handle({ kind: 'key-up', key: 'KeyR' })).toBeNull();
    expect(on.handle({ kind: 'key', key: 'w' })).toBe('where');
    expect(on.handle({ kind: 'key', key: 'w', repeat: true })).toBeNull();
    expect(on.handle({ kind: 'key', key: 'KeyA' })).toBe('press');
    const off = createInput();
    expect(off.handle({ kind: 'key', key: 'KeyR' })).toBe('press');
    const got: string[] = [];
    const listeners = new Map<string, (e: never) => void>();
    bindInput(
      { addEventListener: (t, fn) => void listeners.set(t, fn), removeEventListener: () => undefined },
      createInput({ helpKeys: true }),
      { onPress: () => got.push('press'), onEscape: () => got.push('escape'), onAgain: () => got.push('again'), onWhere: () => got.push('where') },
    );
    listeners.get('keydown')!({ key: 'r', code: 'KeyR' } as never);
    listeners.get('keydown')!({ key: 'w', code: 'KeyW' } as never);
    listeners.get('keydown')!({ key: 'x', code: 'KeyX' } as never);
    expect(got).toEqual(['again', 'where', 'press']);
  });

  it('R4.3 both are the last two entries of every scanned menu, and a press on one holds the highlight', () => {
    const labels: string[] = [];
    const stack = createMenuStack({ dwellMs: () => 1500, help: true, say: (lit) => void labels.push(lit.label) });
    stack.open({ title: 'Main', entries: [{ kind: 'action', id: 'play', label: 'Play' }] }, 0);
    stack.open({ title: 'Settings', entries: profileEntries(() => defaultProfile(), ['speed']) }, 100);
    for (const view of [stack.view()!]) {
      expect(view.labels.slice(-2)).toEqual(['Say that again', 'Where am I? What next?']);
      expect(view.labels[0]).toBe('Back');
    }
    stack.back(200);
    expect(stack.view()!.labels).toEqual(['Play', 'Say that again', 'Where am I? What next?']);
    // Press on "Say that again" (the second entry lit after one dwell).
    const dwell = dwellFor({ id: '', label: 'Play' }, 1500);
    stack.tick(200 + dwell + 1);
    expect(stack.top()!.lit()!.id).toBe(HELP_AGAIN);
    const result = stack.press(200 + dwell + 2);
    expect(result).toEqual({ kind: 'action', id: HELP_AGAIN });
    expect(isHelpId(HELP_AGAIN) && isHelpId(HELP_WHERE) && !isHelpId('play')).toBe(true);
    // The game says the line, then holds: the highlight stays for the line and then a full dwell.
    stack.hold(200 + dwell + 2, 4000);
    stack.tick(200 + dwell + 2 + 4000 + 100);
    expect(stack.top()!.lit()!.id).toBe(HELP_AGAIN);
    stack.tick(200 + dwell + 2 + 4000 + 3000);
    expect(stack.top()!.lit()!.id).toBe(HELP_WHERE);
    expect(BACK_ID).toBe('menu:back');
    expect(helpEntries()).toHaveLength(2);
  });

  it('a menu without help has none (a game opts in)', () => {
    const stack = createMenuStack({ dwellMs: () => 1500, say: () => undefined });
    stack.open({ title: 'Main', entries: [{ kind: 'action', id: 'play', label: 'Play' }] }, 0);
    expect(stack.view()!.labels).toEqual(['Play']);
  });

  it('the run says how long it is calm: long at the start and in a fall\'s rest, zero inside a countdown', () => {
    const kit = createKit();
    kit.defineObstacle('grave', { say: 'grave', caption: 'Grave', width: [0.2, 0.3] });
    const level = kit.generate(3);
    const first = level.obstacles[0]!;
    const events: SemanticEvent[] = [];
    const run = kit.run({ level, speed: 'medium', startReal: 0, emit: (e) => void events.push(e) });
    expect(run.calmMs(0)).toBeGreaterThan(3000);
    const rate = kit.timing.rates.medium;
    // Just before the first beep, then inside the countdown.
    const cue1 = first.start + first.width / 2 - 0.425 - 3 * kit.timing.beat;
    run.advance(((cue1 - 1) / rate) * 1000);
    expect(run.calmMs(((cue1 - 1) / rate) * 1000)).toBeLessThan(1200);
    run.advance(((cue1 + 0.2) / rate) * 1000);
    expect(run.calmMs(((cue1 + 0.2) / rate) * 1000)).toBe(0);
    void createRun;
  });
});

// ---- walk: help at every stop, and Keep it simple ----------------------------------------------

function walkHarness(extra: Partial<WalkOptions> = {}, seed = 11) {
  const maze = generateMaze(seed, { width: 8, height: 8, relics: 3 });
  const events: { event: SemanticEvent; at: number }[] = [];
  const walk: Walk = createWalk({ maze, speed: 'medium', startMs: 0, dwellMs: 1500, ...extra, emit: (event, at) => events.push({ event, at }) });
  let now = 0;
  const run = (ms: number): void => {
    const end = now + ms;
    while (now < end) {
      now += 50;
      walk.advance(now);
    }
  };
  const toStop = (): void => {
    for (let i = 0; i < 4000 && walk.snapshot().phase !== 'choosing'; i++) run(50);
  };
  const choose = (id: string): void => {
    for (let i = 0; i < 4000 && walk.snapshot().lit !== id; i++) run(50);
    expect(walk.snapshot().lit).toBe(id);
    walk.press(now);
  };
  return { maze, walk, events, run, toStop, choose, now: () => now };
}

describe('R4 at every stop in Séance Escape', () => {
  it('offers both as the last options, and choosing one says it, changes nothing and moves nobody', () => {
    const asked: string[] = [];
    const h = walkHarness({ help: (id) => (asked.push(id), 1500) });
    h.toStop();
    const before = h.walk.snapshot();
    const ids = before.options.map((o) => o.id);
    expect(ids.slice(-2)).toEqual([HELP_AGAIN, HELP_WHERE]);
    h.run(2000);
    h.choose(HELP_WHERE);
    expect(asked).toEqual([HELP_WHERE]);
    const after = h.walk.snapshot();
    expect(after.steps).toBe(before.steps);
    expect(after.ghost).toEqual(before.ghost);
    expect(after.catches).toBe(before.catches);
    expect(after.phase).toBe('choosing');
    expect(after.options.map((o) => o.id)).toEqual(ids);
    h.run(3000);
    h.choose(HELP_AGAIN);
    expect(asked).toEqual([HELP_WHERE, HELP_AGAIN]);
    expect(h.walk.snapshot().ghost).toEqual(before.ghost);
  });

  it('the options wait until the line has been said', () => {
    const h = walkHarness({ help: () => 6000 });
    h.toStop();
    h.run(2000);
    h.choose(HELP_WHERE);
    const asked = h.now();
    const litAfter = h.events.filter((e) => e.event.type === 'walk-option' && e.at * 1000 > asked);
    expect(litAfter.length === 0 || litAfter[0]!.at * 1000 >= asked + 5900).toBe(true);
  });

  it('without a help callback nothing is offered', () => {
    const h = walkHarness();
    h.toStop();
    expect(h.walk.snapshot().options.some((o) => isHelpId(o.id))).toBe(false);
  });
});

describe('R1 Keep it simple in Séance Escape', () => {
  it('R1.4 a stop offers one choice, which way; the rest is behind one entry', () => {
    const h = walkHarness({ simple: true, help: () => 0 });
    h.toStop();
    const ids = h.walk.snapshot().options.map((o) => o.id);
    const ways = ids.filter((id) => id.startsWith('dir:'));
    expect(ways.length).toBeGreaterThan(0);
    expect(ids).toEqual([...ways, 'more', HELP_WHERE, HELP_AGAIN]);
    expect(ids).not.toContain('listen');
    // "What next?" is always offered, and it comes before "Say that again".
    h.choose('more');
    const more = h.walk.snapshot().options.map((o) => o.id);
    expect(more).toContain('listen');
    expect(more).toContain('less');
    expect(more.some((id) => id.startsWith('dir:'))).toBe(false);
    h.choose('less');
    expect(h.walk.snapshot().options.map((o) => o.id)).toEqual(ids);
  });

  it('R1.2 no choice is asked for sooner than 2.5 s after the one before', () => {
    const h = walkHarness({ simple: true }, 4);
    let last = -Infinity;
    const gaps: number[] = [];
    for (let stops = 0; stops < 6; stops++) {
      h.toStop();
      // The first option lit after the last choice.
      for (let i = 0; i < 400 && !h.events.some((e) => e.event.type === 'walk-option' && e.at * 1000 > last); i++) h.run(50);
      const lit0 = h.events.find((e) => e.event.type === 'walk-option' && e.at * 1000 > last);
      if (lit0 && last > -Infinity) gaps.push(lit0.at * 1000 - last);
      const way = h.walk.snapshot().options.find((o) => o.id.startsWith('dir:'))!;
      h.choose(way.id);
      last = h.now();
    }
    expect(gaps.length).toBeGreaterThan(2);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(SIMPLE_GAP_MS - 60);
  });

  it('R1.6 the phantom moves one step in two, but the house is the same', () => {
    const steps = (simple: boolean): number => {
      const h = walkHarness({ simple }, 9);
      let moves = 0;
      let at = h.walk.snapshot().ghost;
      for (let i = 0; i < 400; i++) {
        h.run(100);
        const g = h.walk.snapshot().ghost;
        if (g.x !== at.x || g.y !== at.y) moves++;
        at = g;
        if (h.walk.snapshot().phase === 'choosing') {
          const way = h.walk.snapshot().options.find((o) => o.id.startsWith('dir:'))!;
          h.choose(way.id);
        }
      }
      return moves;
    };
    expect(steps(true)).toBeLessThan(steps(false));
    expect(walkHarness({ simple: true }, 9).maze).toEqual(walkHarness({}, 9).maze);
    void openings;
  });

  it('R1.6 a free hint comes after one catch, not two', () => {
    const catchesAt = (simple: boolean): number => {
      const h = walkHarness({ simple }, 6);
      for (let i = 0; i < 6000; i++) {
        h.run(100);
        const s = h.walk.snapshot();
        if (h.events.some((e) => e.event.type === 'walk-hint' && e.event.data?.free === true)) return s.catches;
        if (s.phase === 'choosing') {
          const ways = s.options.filter((o) => o.id.startsWith('dir:'));
          h.choose(ways[Math.floor(i / 7) % ways.length]!.id);
        }
      }
      return -1;
    };
    const plain = catchesAt(false);
    const easy = catchesAt(true);
    if (plain > 0 && easy > 0) expect(easy).toBeLessThanOrEqual(plain);
    expect(easy === -1 || easy === 1).toBe(true);
  });
});

// ---- Ghastly Moves side: levels, numbers, words ------------------------------------------------

describe('R1 Keep it simple in the timed games', () => {
  const kit = (profile = defaultProfile()) => {
    const k = createKit({
      lesson: evens,
      strings: { fallEarly: 'Early.' },
      simpleStrings: { fallEarly: 'Too early.' },
      song: { name: 'test', sections: [{ name: 'warm', bars: 4, feel: 'calm' }, { name: 'drop', bars: 16, feel: 'busy' }] },
    });
    k.defineObstacle('grave', { say: 'grave', caption: 'Grave', width: [0.16, 0.3] });
    return { k, profile };
  };

  it('R1.2 R1.3 a level made for Keep it simple has no two decisions within 2.5 s, at every speed', () => {
    const { k } = kit();
    fc.assert(
      fc.property(seedArb, fc.constantFrom('slow', 'medium', 'fast' as const), fc.constantFrom(0, 1, 2), (seed, speed, ease) => {
        const level = k.generate(seed, { simple: { speed, ease } });
        expect(decisionsTooClose(level, speed)).toEqual([]);
        expect(k.prove(level).every((r) => r.pass)).toBe(true);
      }),
      { numRuns: 60 },
    );
  });

  it('a game with a quick beat and tight gaps gets decisions under 2.5 s at Fast; for a Keep it simple player they are spaced out', () => {
    const quick = createKit({ lesson: evens, timing: { beat: 0.25, gap: [1.2, 1.6] } });
    quick.defineObstacle('grave', { say: 'grave', caption: 'Grave', width: [0.16, 0.3] });
    const opts = (i: number) => ({ timing: quick.timing });
    const close = Array.from({ length: 20 }, (_, i) => quick.generate(i + 1)).filter((l) => decisionsTooClose(l, 'fast', opts(0).timing).length > 0);
    expect(close.length).toBeGreaterThan(0);
    for (let seed = 1; seed <= 20; seed++) {
      for (const speed of ['slow', 'medium', 'fast'] as const) {
        const level = quick.generate(seed, { simple: { speed, ease: 1 } });
        expect(decisionsTooClose(level, speed, quick.timing)).toEqual([]);
        expect(level.obstacles.length).toBeGreaterThan(3);
      }
    }
  });

  it('property 12: it never changes the level for anyone else; the same seed is the same level', () => {
    const { k } = kit();
    fc.assert(
      fc.property(seedArb, (seed) => {
        const before = k.generate(seed);
        k.generate(seed, { simple: { speed: 'fast', ease: 2 } });
        expect(k.generate(seed)).toEqual(before);
        expect(generateLevel(seed, { lesson: evens })).toEqual(generateLevel(seed, { lesson: evens }));
      }),
      { numRuns: 30 },
    );
  });

  it('R1.5 easier numbers stay inside the lesson\'s rule and the stage\'s own range', () => {
    const { k } = kit();
    fc.assert(
      fc.property(seedArb, fc.constantFrom(0, 1, 2), (seed, ease) => {
        const level = k.generate(seed, { simple: { speed: 'medium', ease } });
        const share = EASE_SHARES[ease]!;
        for (const o of level.obstacles) {
          expect(o.value!).toBeGreaterThanOrEqual(1);
          expect(o.value!).toBeLessThanOrEqual(24);
          expect(evens.isTarget(o.value!)).toBe(o.solid !== false);
        }
        const biggest = Math.max(...level.obstacles.map((o) => o.value!));
        expect(biggest).toBeLessThanOrEqual(ease === 0 ? 24 : Math.ceil(12 * share) * 2 + 1);
      }),
      { numRuns: 40 },
    );
    expect(easePool([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0)).toHaveLength(10);
    expect(easePool([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 2)).toEqual([1, 2, 3, 4, 5]);
    expect(easePool([7], 2)).toEqual([7]);
    expect(easePool([3, 9], 2)).toEqual([3, 9]);
  });

  it('R1.5 adapts: easier after misses, harder after a clean run, never past either end', () => {
    expect(adaptEase(1, [true, false, false, false, true])).toBe(2);
    expect(adaptEase(2, [false, false, false, false])).toBe(2);
    expect(adaptEase(1, [true, true, true, true, true, true, true])).toBe(0);
    expect(adaptEase(0, [true, true, true, true, true, true, true])).toBe(0);
    expect(adaptEase(1, [true, true, true, false, true, true, true, true, true, true])).toBe(1);
    expect(adaptEase(1, [])).toBe(1);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 }), fc.array(fc.boolean(), { maxLength: 30 }), (ease, results) => {
        const next = adaptEase(ease, results);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(2);
        expect(Math.abs(next - ease)).toBeLessThanOrEqual(1);
      }),
    );
  });

  it('R1.7 plain words are used when it is on, and every one is in the line script', () => {
    const { k } = kit();
    const plain = mergeProfile(k.newProfile(), { simple: true });
    const say = (profile = k.newProfile()): string[] =>
      k
        .render({ type: 'fall-reason', at: 0, data: { reason: 'early' } }, profile)
        .flatMap((c) => (c.channel === 'speech' ? [c.text] : []));
    expect(say()).toEqual(['Early.']); // the game's own short word
    expect(say(plain)).toEqual(['Too early.']);
    // A line the game did not change uses the skeleton's plain-words column.
    const late = (p = k.newProfile()): string[] =>
      k.render({ type: 'fall-reason', at: 0, data: { reason: 'late' } }, p).flatMap((c) => (c.channel === 'speech' ? [c.text] : []));
    expect(late()).toEqual(['Pressed a little late.']);
    expect(late(plain)).toEqual(['Too late.']);
    const script = k.lineScript().map((l) => l.text);
    expect(script).toContain('Too early.');
    expect(script).toContain('Early.');
    expect(k.provePresentation().every((r) => r.pass)).toBe(true);
  });

  it('R1.7 an event can carry plain words of its own, spoken and shown, and they are in the script', () => {
    const kit2 = createKit({
      events: {
        welcome: { say: 'Right then, off we pop!', simple: { say: 'Let us start now.', caption: 'Start' }, caption: 'Off we go' },
      },
    });
    kit2.defineObstacle('grave', { say: 'grave', caption: 'Grave', width: [0.16, 0.3] });
    const plain = mergeProfile(kit2.newProfile(), { simple: true });
    const text = (p = kit2.newProfile()): string[] =>
      kit2.render({ type: 'welcome', at: 0 }, p).flatMap((c) => (c.channel === 'speech' || c.channel === 'captions' ? [c.text] : []));
    expect(text()).toEqual(['Right then, off we pop!', 'Off we go']);
    expect(text(plain)).toEqual(['Let us start now.', 'Start']);
    expect(kit2.lineScript().map((l) => l.text)).toContain('Let us start now.');
  });

  it('R1.9 turning it on changes no sound, only the spaced level and the words', () => {
    const { k } = kit();
    const level = k.generate(5);
    const a = k.renderLevel(level, k.newProfile()).filter((c) => c.channel === 'sound');
    const b = k.renderLevel(level, mergeProfile(k.newProfile(), { simple: true })).filter((c) => c.channel === 'sound');
    expect(b).toEqual(a);
  });
});

// ---- quieter ---------------------------------------------------------------------------------------

describe('R1.8 quieter music and ambience', () => {
  function audioFake() {
    const peaks: number[] = [];
    const ctx: AudioContextLike = {
      currentTime: 10,
      destination: {},
      state: 'running',
      createOscillator: () =>
        ({ type: '', frequency: { value: 0 }, connect: () => undefined, start: () => undefined, stop: () => undefined }) as never,
      createGain: () => ({
        gain: { value: 0, setValueAtTime: () => undefined, linearRampToValueAtTime: (v: number) => void peaks.push(v) },
        connect: () => undefined,
      }),
      createStereoPanner: () => ({ pan: { value: 0 }, connect: () => undefined }),
      resume: () => undefined,
    } as never;
    return { ctx, peaks };
  }
  const loudest = (simple: boolean, role: 'music' | 'ambience' | 'cue'): number => {
    const audio = audioFake();
    const adapter = createWebAdapter({
      region: { setAttribute: () => undefined } as unknown as HTMLElement,
      audioContext: audio.ctx,
      synth: { speak: () => undefined, cancel: () => undefined },
      getPads: () => [],
      now: () => 0,
      timers: { set: (fn) => (fn(), 0), clear: () => undefined },
    });
    adapter.perform([{ channel: 'sound', senses: ['hearing'], at: 10, role, hz: 220, wave: 'sine', gain: 0.5, pan: 0 }], { now: 10, rate: 1 }, mergeProfile(defaultProfile(), { simple }));
    return Math.max(0, ...audio.peaks);
  };

  it('plays music and ambience quieter, and leaves a cue exactly as loud', () => {
    expect(loudest(true, 'music')).toBeLessThan(loudest(false, 'music'));
    expect(loudest(true, 'ambience')).toBeLessThan(loudest(false, 'ambience'));
    expect(loudest(true, 'cue')).toBe(loudest(false, 'cue'));
  });
});

describe('setup and settings', () => {
  it('R1.1 first-run setup offers Keep it simple as a setting that combines with the ways to play, and names no condition', () => {
    const profile = defaultProfile();
    const entries = setupEntries(() => profile);
    const simple = entries.find((e) => e.id === 'profile:simple')!;
    expect(simple.kind).toBe('setting');
    expect(entries.at(-1)!.id).toBe('setup:more');
    expect(entries.map((e) => e.id)).toContain('setup:just-play');
    const words = JSON.stringify(entries).toLowerCase();
    for (const bad of ['disab', 'autis', 'dyslex', 'learning', 'cognit', 'impair', 'condition']) expect(words).not.toContain(bad);
    // Pressing it turns it on and keeps it on through any way to play.
    const on = applySetting(profile, 'profile:simple', 1);
    expect(on.simple).toBe(true);
    for (const way of ['setup:just-play', 'setup:sound', 'setup:sight', 'setup:time']) expect(applySetup(on, way)!.profile.simple).toBe(true);
    expect(PROFILE_SETTINGS.map((s) => s.id)).toEqual(expect.arrayContaining(['simple', 'voicespeed']));
    expect(setupEntries().map((e) => e.id)).not.toContain('profile:simple'); // no profile, no extra entry (old callers)
  });
});
