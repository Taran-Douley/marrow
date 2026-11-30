// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGhastlyKit } from '../src/kit';
import { defaultProfile, totalSpokenMs } from '@marrow/skeleton';
import { STAGES, needed } from '../src/stages';
import { BOSS_LINES, CUT_SKIP_AFTER_MS } from '../src/cutscene';

// Loads the real page and main.ts in a simulated browser, with fakes for the
// parts jsdom does not have (canvas, audio, speech). It checks the wiring: that
// a player can pick a table, start, jump on a multiple, let the others pass, fall and
// be taught, recover, finish, change settings and export. It cannot judge how
// anything looks or sounds. A real browser and a real player must.

const PAGE = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const MENU = 'Ghastly Moves. Press any key to start. Escape comes back here. I am right beside you, Wick.';

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  state = 'running';
  tones: number[] = [];
  createOscillator() {
    const tones = this.tones;
    return {
      type: '',
      frequency: {
        set value(v: number) {
          tones.push(v);
        },
      },
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
  }
  createGain() {
    return { gain: { value: 0, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined }, connect: () => undefined };
  }
  resume() {
    return undefined;
  }
}

interface Booted {
  frames(ms: number): void;
  key(code: string, key?: string): void;
  region(): string[];
  stats(): string;
  contexts: FakeAudioContext[];
  spoken: string[];
  utterances: { text: string; voice?: { name: string } }[];
  clock: { ms: number };
}

/** Listeners a booted page added to window, so each test can remove them and not leak into the next. */
const added: [string, EventListenerOrEventListenerObject][] = [];

async function boot(
  search = '',
  voices: { name: string; lang: string; default?: boolean }[] = [],
  stored: Record<string, string> = { 'ghastly.stage': '' }, // free practice by default; the story tests pass their own
): Promise<Booted> {
  vi.resetModules();
  const realAdd = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([type, fn]);
    realAdd(type, fn, opts as never);
  }) as never);
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(PAGE)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  window.history.replaceState({}, '', `/${search}`);
  localStorage.clear();
  // Most tests drive play directly (a press starts). The menu tests pass a profile with scanning on.
  if (!('marrow.profile' in stored)) localStorage.setItem('marrow.profile', JSON.stringify({ ...defaultProfile(), controls: 'scan', scanning: false, setupDone: true }));
  for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v);

  const clock = { ms: 1000 };
  vi.spyOn(performance, 'now').mockImplementation(() => clock.ms);

  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => void queue.push(cb));

  const contexts: FakeAudioContext[] = [];
  vi.stubGlobal(
    'AudioContext',
    class extends FakeAudioContext {
      constructor() {
        super();
        contexts.push(this);
      }
    },
  );
  const spoken: string[] = [];
  const utterances: Booted['utterances'] = [];
  vi.stubGlobal('speechSynthesis', {
    speak: (u: { text: string; voice?: { name: string } }) => {
      spoken.push(u.text);
      utterances.push(u);
    },
    cancel: () => undefined,
    getVoices: () => voices,
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      volume = 1;
      voice?: { name: string };
      lang = '';
      rate = 1;
      pitch = 1;
      constructor(public text: string) {}
    },
  );

  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (obj, prop: string) => (prop === 'measureText' ? () => ({ width: 10 }) : prop in obj ? obj[prop] : () => undefined),
    set: (obj, prop: string, v) => ((obj[prop] = v), true),
  });
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never;

  await import('../src/main');

  const runFrames = (): void => {
    const batch = queue.splice(0);
    for (const cb of batch) cb(clock.ms);
  };
  return {
    clock,
    contexts,
    spoken,
    utterances,
    frames(ms) {
      for (let spent = 0; spent < ms; spent += 16) {
        clock.ms += 16;
        vi.advanceTimersByTime(16); // timed speech and captions must move with the simulated clock
        runFrames();
      }
    },
    key(code, key = code) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key }));
    },
    region: () => [...document.getElementById('announcements')!.children].map((c) => c.textContent ?? ''),
    stats: () => document.getElementById('stats')!.textContent ?? '',
  };
}

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  for (const [type, fn] of added.splice(0)) {
    window.removeEventListener(type, fn);
    window.removeEventListener(type, fn, true); // the menu's key listener is a capture listener
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---- helpers ---------------------------------------------------------------

const level = (seed: number, table = 3) => createGhastlyKit(table).generate(seed);

/** Real ms from the start of a run until the fourth beat of obstacle i, at a speed. */
function beatMs(seed: number, i: number, table = 3, speed: 'slow' | 'medium' | 'fast' = 'slow'): number {
  const kit = createGhastlyKit(table);
  const o = kit.generate(seed).obstacles[i]!;
  const { halfWidth, airtime, rates } = kit.timing;
  const j = (o.start - halfWidth + (o.start + o.width + halfWidth - airtime)) / 2;
  return (j / rates[speed]) * 1000;
}

/** The first level number whose first obstacle matches (a target to jump, or a distractor to let pass). */
function seedWhereFirstIs(solid: boolean): number {
  for (let seed = 1; seed < 200; seed++) if ((level(seed).obstacles[0]!.solid ?? true) === solid) return seed;
  throw new Error('no such level in 200 tries');
}

/** Advance to a real time after the run began, then press. */
function pressAt(page: Booted, startedAt: number, afterMs: number): void {
  page.frames(Math.max(0, startedAt + afterMs - page.clock.ms));
  page.key('Space', ' ');
}

// ---- the page --------------------------------------------------------------

describe('the page', () => {
  it('starts at the menu, written to the text log but not spoken', async () => {
    const page = await boot();
    expect(page.region()).toEqual([MENU]);
    expect(page.spoken).toEqual([]);
    expect(page.stats()).toBe('No attempts yet.');
    expect((document.getElementById('game') as HTMLCanvasElement).hidden).toBe(false);
  });

  it('offers the times tables from 2 to 12, with the 3 times table chosen', async () => {
    await boot();
    const select = document.getElementById('table') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    expect(select.value).toBe('3');
  });

  it('the first press starts the level, unlocks sound and says the rule', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(100);
    const rule = 'Here we go, Wick. Jump on every multiple of 3, Wick. Let the others pass.';
    expect(page.region().at(-1)).toBe(rule);
    expect(page.spoken.at(-1)).toBe(rule);
    expect(page.contexts).toHaveLength(1);
  });

  it('another table changes the rule, and is remembered', async () => {
    const page = await boot();
    const select = document.getElementById('table') as HTMLSelectElement;
    select.value = '7';
    select.dispatchEvent(new Event('change'));
    expect(localStorage.getItem('ghastly.table')).toBe('7');
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Here we go, Wick. Jump on every multiple of 7, Wick. Let the others pass.');
  });

  it('a player who knows the table finishes: all right, a top rank, a rising tune and a summary', async () => {
    const page = await boot('?level=1');
    page.key('Space', ' ');
    const startedAt = page.clock.ms;
    const lv = level(1);
    lv.obstacles.forEach((o, i) => {
      if (o.solid) {
        pressAt(page, startedAt, beatMs(1, i));
        page.frames(150);
      }
    });
    // The last stones may be ones to let pass, so wait for the final stone's own time, plus the landing.
    page.frames(Math.max(0, startedAt + beatMs(1, lv.obstacles.length - 1) + 2500 - page.clock.ms));
    expect(page.stats()).toMatch(/^12 attempts, 12 right, 0 mistakes\./);
    expect(page.region(), JSON.stringify(page.region())).toContain('Level complete, Wick.');
    vi.advanceTimersByTime(1300);
    expect(page.region().at(-1)).toMatch(/^Rank S, Wick\. 12 of 12 right\. [a-z ]+ points\. Press any key to play again\.$/);

    // The numbers were spoken, in the voice the player chose, before each stone arrived.
    for (const o of lv.obstacles) expect(page.spoken).toContain(String(o.value));
    const tones = new Set(page.contexts[0]!.tones);
    expect(tones.has(110)).toBe(true); // the pad's root note
    expect(tones.has(880)).toBe(true); // the clear chime
    expect(tones.has(147)).toBe(true); // the approach tone: the stone's own voice, an octave down
    expect([...tones].some((hz) => hz >= 520 && hz <= 1400 && hz !== 880)).toBe(true); // the climbing judgement notes
  });

  it('pressing on a number that is not in the table says so, and teaches why', async () => {
    const seed = seedWhereFirstIs(false);
    const first = level(seed).obstacles[0]!;
    const page = await boot(`?level=${seed}`);
    page.key('Space', ' ');
    const startedAt = page.clock.ms;
    pressAt(page, startedAt, beatMs(seed, 0));
    page.frames(150);
    expect(page.region()).toContain(`Not that one, Wick. ${first.value} is not a multiple of 3. A lie, Wick. Let it roll past.`);
    expect(page.contexts[0]!.tones).toContain(150); // the bonk came first, before the words
    expect(page.stats()).toMatch(/^1 attempts, 0 right, 1 mistakes\./);
  });

  it('letting a multiple go by says so, with the sum', async () => {
    const seed = seedWhereFirstIs(true);
    const first = level(seed).obstacles[0]!;
    const page = await boot(`?level=${seed}`);
    page.key('Space', ' ');
    page.frames(beatMs(seed, 0) + 1500); // never press
    expect(page.region()).toContain(`It slipped by, Wick. ${first.value} is a multiple of 3: ${first.value! / 3} times 3. A true stone, Wick.`);
  });

  it('a press that is too early is a timing miss with no maths lesson, then play restarts at the same stone', async () => {
    const seed = seedWhereFirstIs(true);
    const first = level(seed).obstacles[0]!;
    const page = await boot(`?level=${seed}`);
    page.key('Space', ' ');
    const startedAt = page.clock.ms;
    pressAt(page, startedAt, beatMs(seed, 0) - 700);
    page.frames(100);
    expect(page.region()).toContain('Too early, Wick. Wait for the fourth hum.');
    page.frames(4500); // the short rest, then the countdown begins again
    expect(page.spoken.filter((t) => t === String(first.value)).length).toBeGreaterThanOrEqual(2);
  });

  it('Escape pauses; quitting from the pause menu comes back to the start and silences everything', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(200);
    page.key('Escape');
    expect(page.region().at(-1)).toBe('Paused. Resume Back to the road.');
    // The arrow keys move the highlight; Space chooses what is lit.
    page.key('ArrowDown', 'ArrowDown');
    page.key('ArrowDown', 'ArrowDown');
    expect(page.region().at(-1)).toBe('Quit to the title We can walk again later, Wick.');
    page.key('Space', ' ');
    expect(page.region().at(-1)).toBe(MENU);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^Here we go, Wick\. Jump on every multiple/); // a new run began
  });

  it('settings: speed is saved, voice off keeps the text but stops the speaking, picture off hides the game', async () => {
    const page = await boot();
    const speed = document.getElementById('speed') as HTMLSelectElement;
    speed.value = 'fast';
    speed.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ speed: 'fast' });

    const voice = document.getElementById('voice') as HTMLInputElement;
    voice.checked = false;
    voice.dispatchEvent(new Event('change'));
    const picture = document.getElementById('picture') as HTMLInputElement;
    picture.checked = false;
    picture.dispatchEvent(new Event('change'));
    expect((document.getElementById('game') as HTMLCanvasElement).hidden).toBe(true);

    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^Here we go, Wick\. Jump on every multiple/);
    expect(page.spoken).toEqual([]); // nothing spoken aloud, still written
  });

  it('a key pressed on a setting does not make the ghost jump', async () => {
    const page = await boot();
    const speed = document.getElementById('speed') as HTMLSelectElement;
    speed.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', key: 'ArrowDown', bubbles: true }));
    page.frames(100);
    expect(page.region()).toEqual([MENU]); // no run started
  });

  it('exports the results as CSV', async () => {
    const seed = seedWhereFirstIs(true);
    const page = await boot(`?level=${seed}`);
    page.key('Space', ' ');
    const startedAt = page.clock.ms;
    pressAt(page, startedAt, beatMs(seed, 0));
    page.frames(100);

    let saved = '';
    vi.stubGlobal('URL', { createObjectURL: (b: Blob) => ((saved = String(b.size)), 'blob:x'), revokeObjectURL: () => undefined });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    (document.getElementById('download') as HTMLButtonElement).click();
    expect(click).toHaveBeenCalled();
    expect(Number(saved)).toBeGreaterThan(60); // header plus one row
  });

  describe('the voice picker (the voice sounds robotic: choose a better one)', () => {
    const installed = [
      { name: 'Robot Voice', lang: 'en-US', default: true },
      { name: 'Aria Online (Natural)', lang: 'en-US' },
    ];

    it('lists the browser voices after an automatic choice', async () => {
      await boot('', installed);
      const pick = document.getElementById('voicepick') as HTMLSelectElement;
      expect([...pick.options].map((o) => o.value)).toEqual(['', 'Robot Voice', 'Aria Online (Natural)']);
      expect(pick.value).toBe('');
    });

    it('speaks with the most natural installed voice by default', async () => {
      const page = await boot('', installed);
      page.key('Space', ' ');
      page.frames(100);
      expect(page.utterances.at(-1)!.voice?.name).toBe('Aria Online (Natural)');
    });

    it('lets you choose another, says something at once so you can hear it, and remembers', async () => {
      const page = await boot('', installed);
      const pick = document.getElementById('voicepick') as HTMLSelectElement;
      pick.value = 'Robot Voice';
      pick.dispatchEvent(new Event('change'));
      expect(page.utterances.at(-1)).toMatchObject({ text: MENU, voice: { name: 'Robot Voice' } });
      expect(localStorage.getItem('ghastly.voice')).toBe('Robot Voice');
    });

    it('works in a browser with no voices to list', async () => {
      const page = await boot('', []);
      expect(page.region()).toHaveLength(1);
    });
  });
});

// ---- the story -------------------------------------------------------------

/**
 * Press through the story of a stage and begin it. The first press plays; the story then tells its scenes (the opening, the
 * stage's own scene), and quick presses skip them: one press a sentence, a second press within a second the rest of the scene.
 * Stage 1 the first time takes twelve (five opening scenes of two sentences, then two for the stage's scene); any other stage two.
 */
function beginStage(page: Booted, lines: number): void {
  page.key('Space', ' ');
  page.frames(100);
  for (let i = 0; i < lines; i++) {
    page.key('Space', ' ');
    page.frames(50);
  }
  page.key('Space', ' ');
}
describe('the story', () => {
  const stage1 = STAGES[0]!;

  /** Every line the live text held while playPerfect played, for a test to check afterwards. */
  const heardInPlay = new Set<string>();

  /** Play every target of a level perfectly, then wait for the end. */
  function playPerfect(
    page: Booted,
    kit: ReturnType<typeof createGhastlyKit>,
    seed: number,
    count: number,
    stop: () => boolean = () => false,
    intro?: { type: string; at: number; data: Record<string, unknown> },
    /** A pattern boss holds level time still until its whole introduction has been said. */
    wholeHold = false,
  ): void {
    const lv = kit.generate(seed, { count });
    const { halfWidth, airtime, rates } = kit.timing;
    // The game holds the first countdown until the introduction has been said, so the level starts late by that much.
    const words = intro ? totalSpokenMs(kit.render(intro)) : 0;
    const firstCue = ((lv.obstacles[0]!.start - halfWidth + (lv.obstacles[0]!.start + lv.obstacles[0]!.width + halfWidth - airtime)) / 2 - 3 * kit.timing.beat) / rates.slow * 1000;
    // The words, a fifth more and 300 ms, then the time to react: 900 ms for a player who hears every word (one button).
    const hold = words === 0 ? 0 : Math.max(0, Math.round(words * 1.2) + 300 + 900 - (wholeHold ? 0 : firstCue));
    let startedAt = page.clock.ms + hold;
    const beat = (i: number): number => {
      const o = lv.obstacles[i]!;
      return (((o.start - halfWidth + (o.start + o.width + halfWidth - airtime)) / 2) / rates.slow) * 1000;
    };
    // A boss's turn at half health is a short scene that holds the clock. It is skipped with one press, as a player may,
    // and the level then waits a 600 ms breath: every press after it comes that much later.
    const turns = Object.values(BOSS_LINES).map((l) => l.phase);
    let turned = false;
    const waitUntil = (at: number): void => {
      while (page.clock.ms < at) {
        page.frames(16);
        for (const l of page.region()) heardInPlay.add(l);
        if (!turned && page.region().some((l) => turns.some((t) => l.endsWith(t)))) {
          turned = true;
          const from = page.clock.ms - 16;
          page.frames(CUT_SKIP_AFTER_MS + 20);
          page.key('Space', ' ');
          page.frames(16);
          const shift = page.clock.ms + 600 - from;
          startedAt += shift;
          at += shift;
        }
      }
    };
    lv.obstacles.forEach((o, i) => {
      if (stop() || o.solid === false) return;
      waitUntil(startedAt + beat(i));
      if (stop()) return; // the fight may have ended while we waited
      page.key('Space', ' ');
      page.frames(150);
    });
    waitUntil(startedAt + beat(lv.obstacles.length - 1) + 2500);
  }

  it('opens on the story: the menu names the next place, and a card tells the story before the first press begins', async () => {
    const page = await boot('?level=1', [], {});
    expect(page.region().at(-1)).toMatch(/No items yet, Wick\. Next: stage 1, Pumpkin Patch\./);
    expect((document.getElementById('stage') as HTMLSelectElement).value).toBe('1');
    expect(document.getElementById('map')!.children).toHaveLength(7);

    page.key('Space', ' ');
    page.frames(100);
    // The opening begins at once, in the narrator's voice, before the first stage.
    expect(page.region().at(-1)).toMatch(/Once, Grimsby Hollow was full of soft lights\. Tonight the wind moves/);
    expect(page.stats()).toMatch(/No attempts yet/); // nothing has started
    // One press is one sentence, a second press within a second the rest of its scene: ten sentences in five scenes.
    for (let i = 0; i < 10; i++) {
      page.key('Space', ' ');
      page.frames(50);
    }
    expect(page.region().at(-1)).toMatch(/The road begins in a pumpkin patch/);
    page.key('Space', ' ');
    page.frames(1100);
    expect(page.region().at(-1)).toMatch(/The first keeper grows fat on stolen light in the pumpkin patch\. Here, only even numbers are true\./);
    page.key('Space', ' ');
    page.frames(1100);
    expect(page.region().at(-1)).toMatch(/Press any key to begin, Wick\./);
    page.key('Space', ' '); // the last line is skipped; nothing has started yet
    page.frames(50);
    expect(page.stats()).toMatch(/No attempts yet/);

    page.key('Space', ' ');
    page.frames(300);
    expect(page.region().join(' | ')).toMatch(/Jump on every even number/);
  });

  it('beat the stage, face the boss with harder numbers, win the item, and the story moves on and is saved', async () => {
    const page = await boot('?level=1', [], {});
    beginStage(page, 12);
    const stageKit = createGhastlyKit(stage1);
    playPerfect(page, stageKit, 1, stage1.count, () => false, { type: 'intro', at: 0, data: { prompt: stageKit.lesson!.prompt } });
    vi.advanceTimersByTime(1300);
    // A stage is as long as its song.
    const songLength = stageKit.generate(1).obstacles.length;
    // The result, then the boss arriving, the boss in its own voice, how his throws look, the rules of a boss fight (the
    // first time) and the invitation: six lines, each skipped with one press.
    const heard = new Set<string>();
    const hear = (): void => page.region().forEach((l) => heard.add(l));
    page.frames(1700);
    hear();
    expect([...heard].join(' | ')).toMatch(new RegExp(`Pumpkin Patch done, Wick\\. ${songLength} of ${songLength} right\\. Rank S\\.`));
    for (let i = 0; i < 6; i++) {
      page.key('Space', ' ');
      page.frames(50);
      hear();
    }
    expect([...heard].join(' | ')).toMatch(
      /The Pumpkin King rises from the vines.*The Pumpkin King: No little ghost leaves my patch!.*bomb will lob high.*Every true number you leap strikes the keeper.*Press any key to fight The Pumpkin King\./,
    );
    page.key('Space', ' ');
    // The King's entrance plays first (a short scene, with his line in the live text), then the introduction.
    page.frames(400);
    expect(page.region().join(' | ')).toMatch(/The Pumpkin King: Every scrap of light in this patch is mine\. Yours too, little ghost!/);
    expect(page.region().join(' | ')).not.toMatch(/The Pumpkin King! I heard/);
    page.key('Space', ' '); // one press skips the scene
    page.frames(200);
    expect(page.region().join(' | ')).toMatch(/The Pumpkin King! I heard a story once that the Pumpkin King only trusts even numbers\. Jump over every bomb with an even number, Wick\. The others are duds: let them fly through you\. Before each volley you hear what is coming\. A rising sound means lobbed bombs\. A low rumble means rolled bombs\..* Hit \d+ times to win\./);

    // Every right move is a hit. The boss falls at the ninth, before the throws run out.
    const bossKit = createGhastlyKit(stage1, { boss: true });
    const fightStarted = page.stats();
    // The Pumpkin King's fight is a song, so the number of throws is whatever the song holds.
    const throws = bossKit.generate(1 + 7919).obstacles.length;
    const bossIntro = { type: 'boss-intro', at: 0, data: { boss: stage1.boss.name, need: needed(stage1.boss, throws), total: throws, prompt: bossKit.lesson!.prompt } };
    playPerfect(page, bossKit, 1 + 7919, stage1.boss.count, () => page.region().some((l) => /You beat The Pumpkin King/.test(l)), bossIntro, true);
    vi.advanceTimersByTime(1300);
    page.frames(1700);
    // At half health the King's turn played, and his fall: both lines are in the live text.
    expect([...heardInPlay].join(' | ')).toContain(`The Pumpkin King: ${BOSS_LINES.pumpkin.phase}`);
    expect([...heardInPlay].join(' | ')).toContain(`The Pumpkin King: ${BOSS_LINES.pumpkin.defeat}`);
    // The keeper falls and the light comes home, and then the item.
    expect(page.region().join(' | ')).toMatch(/The keeper falls, and a piece of the light comes home to your lantern\./);
    for (let i = 0; i < 4 && !/You beat The Pumpkin King/.test(page.region().at(-1) ?? ''); i++) {
      page.key('Space', ' '); // skip a line
      page.frames(100);
    }
    expect(page.region().at(-1)).toMatch(/You beat The Pumpkin King, Wick! You win the Pumpkin Lantern\./);
    // The fight ended at the ninth hit: the level never ran out.
    expect(page.region().join(' | ')).not.toMatch(/Level complete/);
    void fightStarted;

    const saved = JSON.parse(localStorage.getItem('ghastly.progress')!) as { cleared: number[]; best: Record<string, string> };
    expect(saved.cleared).toEqual([1]);
    expect(saved.best['1']).toBe('S');
    expect((document.getElementById('stage') as HTMLSelectElement).value).toBe('2');
    expect(document.getElementById('map')!.children[0]!.textContent).toMatch(/boss beaten, Pumpkin Lantern won/);
  });

  it('each stage plays its own background track: the music notes appear at their own pitches', async () => {
    const page = await boot('?level=1', [], { 'ghastly.stage': '3' });
    beginStage(page, 2);
    page.frames(6000);
    const tones = page.contexts[0]!.tones;
    // Stage 3 is in the key of 98 Hz (G): its drone fifth sits on it and its bass is an octave under it.
    expect(tones.some((hz) => Math.abs(hz - 98) < 0.01)).toBe(true);
    expect(tones.some((hz) => Math.abs(hz - 49) < 0.01)).toBe(true);
    // Nothing from the music reaches the beeps' range.
    const music = tones.filter((hz) => hz < 264);
    expect(music.length).toBeGreaterThan(2);
  });

  it('a stage with flips announces the portal in words, and draws the run through it without a hitch', async () => {
    const page = await boot('?level=1', [], { 'ghastly.stage': '2' });
    beginStage(page, 2);
    // No presses: the song plays, the player falls and retries, and every frame draws. The live region keeps
    // only its last lines, so collect what it says as it goes.
    const said = new Set<string>();
    for (let i = 0; i < 400; i++) {
      page.frames(100);
      for (const line of page.region()) said.add(line);
    }
    expect([...said].join(' | ')).toMatch(/It slipped by, Wick\. \d+ is a multiple of 5/);
    // The second fall at the same stone is short: the reason and the attempt, with no sum.
    expect([...said].some((l) => /^It slipped by, Wick\. Attempt \d+\.$/.test(l))).toBe(true);
    const level = createGhastlyKit(STAGES[1]!).generate(1);
    expect(level.portals!.map((p) => p.move)).toContain('flip');
  });

  it('the music plays on while the game waits after a fall', async () => {
    const page = await boot('?level=1', [], { 'ghastly.stage': '1' });
    beginStage(page, 12);
    for (let i = 0; i < 400 && !page.region().some((l) => /^It slipped by/.test(l)); i++) page.frames(100);
    expect(page.region().some((l) => /^It slipped by/.test(l))).toBe(true);
    const before = page.contexts[0]!.tones.length;
    page.frames(1800); // the rest after a fall, before the restart
    const during = page.contexts[0]!.tones.slice(before);
    // Stage 1 is in the key of 110 Hz: its bass (55 Hz) keeps going.
    expect(during.some((hz) => Math.abs(hz - 55) < 0.5)).toBe(true);
  });

  it('one switch does everything: setup the first time, settings, then play', async () => {
    const page = await boot('?level=1', [], { 'ghastly.stage': '', 'marrow.profile': JSON.stringify({ ...defaultProfile(), controls: 'scan' }) });
    const waitFor = (re: RegExp): void => {
      for (let i = 0; i < 800 && !re.test(page.region().at(-1) ?? ''); i++) page.frames(100);
      expect(page.region().at(-1)).toMatch(re);
    };
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^Welcome\. How would you like to play\? Just play/);
    waitFor(/^More time$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^More time\. Slow speed, and slower scanning\. Ghastly Moves\. .* Play/);
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ setupDone: true, dwellMs: 3000 });

    waitFor(/^Settings$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Settings. Back');
    waitFor(/^Gameplay$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Gameplay. Back');
    waitFor(/^Game speed: Slow$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Game speed: Medium A steady walk.');
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ speed: 'medium' });
    expect((document.getElementById('speed') as HTMLSelectElement).value).toBe('medium');

    waitFor(/^Back$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Settings. Gameplay'); // back to the page list, at the page you left
    waitFor(/^Back$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^Ghastly Moves\. .* Settings$/); // back where you were
    waitFor(/^Play$/);
    page.key('Space', ' ');
    page.frames(300);
    expect(page.region().join(' | ')).toMatch(/Jump on every multiple of 3/);
  });

  it('timing help is a saved choice', async () => {
    await boot('?level=1', [], { 'ghastly.assist': 'on' });
    const box = document.getElementById('assist') as HTMLInputElement;
    expect(box.checked).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(localStorage.getItem('ghastly.assist')).toBe('off');
  });
});

// ---- the game's own screens: title, menus, settings and pause --------------------------------

describe('the in-game screens', () => {
  const lastLine = (page: Booted): string => page.region().at(-1) ?? '';

  it('the page is the game: the canvas fills a 16:9 frame, and the form, heading and map list are kept for screen readers only', async () => {
    await boot();
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    expect(canvas.parentElement!.className).toBe('marrow-frame');
    expect(document.querySelector('h1')!.classList.contains('marrow-sr')).toBe(true);
    expect(document.getElementById('settings')!.classList.contains('marrow-sheet')).toBe(true);
    expect(document.getElementById('map')!.classList.contains('marrow-sr')).toBe(true);
    // Nothing visible is left on the page but the game.
    const visible = [...document.body.children].filter((el) => !el.classList.contains('marrow-sr') && !el.classList.contains('marrow-stage') && el.tagName !== 'SCRIPT' && el.tagName !== 'MAIN');
    expect(visible).toEqual([]);
  });

  it('Escape pauses and holds the game: the clock stands still, and nothing is counted down until Resume', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(200);
    page.key('Escape');
    expect(lastLine(page)).toBe('Paused. Resume Back to the road.');
    const heard = (): string[] => page.spoken.filter((t) => /^\d+$/.test(t));
    expect(heard()).toEqual([]);
    page.frames(12000); // far longer than the first countdown takes to arrive
    expect(heard()).toEqual([]);
    page.key('Escape'); // Escape again resumes
    expect(lastLine(page)).toBe('Back on the road, Wick.');
    page.frames(12000);
    expect(heard().length).toBeGreaterThan(0);
  });

  it('Escape inside a countdown waits for the next quiet moment, and says so', async () => {
    const page = await boot();
    page.key('Space', ' ');
    for (let i = 0; i < 400 && !page.spoken.some((t) => /^\d+$/.test(t)); i++) page.frames(50);
    page.key('Escape');
    expect(lastLine(page)).toBe('One moment, Wick. I will stop us at the next quiet moment.');
    for (let i = 0; i < 400 && !page.region().includes('Paused. Resume Back to the road.'); i++) page.frames(50);
    expect(page.region()).toContain('Paused. Resume Back to the road.');
  });

  it('every setting is reachable inside the game, on the page it belongs to', async () => {
    const { PROFILE_SETTINGS } = await import('@marrow/skeleton');
    const page = await boot();
    page.key('Space', ' ');
    page.frames(200);
    page.key('Escape');
    page.key('ArrowDown', 'ArrowDown'); // Settings
    expect(lastLine(page)).toBe('Settings Let me tune the lantern for you.');
    page.key('Space', ' ');
    expect(lastLine(page)).toBe('Settings. Back');
    const seen = new Set<string>();
    for (const name of ['Gameplay', 'Audio', 'Display', 'Accessibility', 'Data']) {
      page.key('ArrowDown', 'ArrowDown'); // the next page in the list (the first comes after Back)
      expect(lastLine(page).startsWith(name)).toBe(true);
      page.key('Space', ' ');
      expect(lastLine(page)).toBe(`${name}. Back`);
      for (let k = 0; k < 20; k++) {
        page.key('ArrowDown', 'ArrowDown');
        seen.add(lastLine(page));
      }
      page.key('Escape'); // back to the list of pages, at the page you left
    }
    for (const s of PROFILE_SETTINGS) expect([...seen].some((l) => l.startsWith(`${s.name}: `)), s.name).toBe(true);
    for (const own of ['Timing help: ', 'Stage: ', 'Practice table: ', 'Level number: ', 'Download results (CSV)']) expect([...seen].some((l) => l.startsWith(own)), own).toBe(true);
  });

  it('left and right change a setting and say its new value', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(200);
    page.key('Escape');
    page.key('ArrowDown', 'ArrowDown');
    page.key('Space', ' '); // Settings
    page.key('ArrowDown', 'ArrowDown'); // Gameplay
    page.key('Space', ' ');
    page.key('ArrowDown', 'ArrowDown'); // Game speed
    expect(lastLine(page)).toBe('Game speed: Slow Plenty of time between the hums.');
    page.key('ArrowRight', 'ArrowRight');
    expect(lastLine(page)).toBe('Game speed: Medium A steady walk.');
    expect((document.getElementById('speed') as HTMLSelectElement).value).toBe('medium');
    page.key('ArrowLeft', 'ArrowLeft');
    page.key('ArrowLeft', 'ArrowLeft');
    expect(lastLine(page)).toBe('Game speed: Fast Quick feet, Wick. Stay with me.');
  });

  it('a mouse lights a row by moving over it, and chooses it with a click', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(200);
    page.key('Escape');
    page.frames(50);
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    const at = (type: string, x: number, y: number): void => void canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));
    at('pointermove', 400, 210); // the second row, Settings (the short pause panel is centred)
    expect(lastLine(page)).toBe('Settings Let me tune the lantern for you.');
    at('pointerdown', 400, 210);
    expect(lastLine(page)).toBe('Settings. Back');
  });

  it('every setting the menus offer is also a real, labelled control, in step with the menus', async () => {
    const { PROFILE_SETTINGS, mergeProfile } = await import('@marrow/skeleton');
    const page = await boot();
    const ids = PROFILE_SETTINGS.map((s) => s.id);
    const own = new Set(['speed', 'voice', 'picture', 'voicespeed', 'simple', 'gentle']);
    for (const id of ids.filter((i) => !own.has(i))) {
      const select = document.querySelector(`[data-setting="profile:${id}"]`) as HTMLSelectElement | null;
      expect(select, id).not.toBeNull();
      expect(select!.closest('label')!.textContent).toMatch(/\w/);
    }
    const music = document.querySelector('[data-setting="profile:music"]') as HTMLSelectElement;
    music.value = '3'; // Off
    music.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!).volume.music).toBe(0);
    expect(page.region().at(-1)).toBe('Music: Off.');
    void mergeProfile;
  });

  it('with picture off, the menus are still driven by the keyboard', async () => {
    const page = await boot();
    (document.getElementById('picture') as HTMLInputElement).checked = false;
    (document.getElementById('picture') as HTMLInputElement).dispatchEvent(new Event('change'));
    page.key('Space', ' ');
    page.frames(200);
    page.key('Escape');
    expect(lastLine(page)).toBe('Paused. Resume Back to the road.');
  });
});