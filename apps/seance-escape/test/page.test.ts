// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultProfile } from '@marrow/skeleton';

// Loads the real page and main.ts in a simulated browser, with fakes for canvas, audio and speech.
// It checks the wiring only. It cannot judge how anything looks or sounds. A real player must.

const PAGE = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const MENU = 'Séance Escape. Press any key to begin. Escape comes back here. I am right here with you, dear.';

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

async function boot(search = '', voices: { name: string; lang: string; default?: boolean }[] = [], profile?: string): Promise<Booted> {
  vi.resetModules();
  const realAdd = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([type, fn]);
    realAdd(type, fn, opts as never);
  }) as never);
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(PAGE)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  window.history.replaceState({}, '', `/${search}`);
  localStorage.clear();
  // Most tests press straight in. The menu test passes a profile with scanning on.
  localStorage.setItem('marrow.profile', profile ?? JSON.stringify({ ...defaultProfile(), controls: 'scan', scanning: false, setupDone: true }));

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
  vi.doUnmock('@marrow/skeleton');
});


/** Open the sound guide, wait for "Enter the house" to be read, and press. */
function enterHouse(page: Booted): void {
  page.key('Space', ' ');
  for (let i = 0; i < 400 && !page.region().some((l) => l === 'Enter the house'); i++) page.frames(50);
  expect(page.region()).toContain('Enter the house');
  page.key('Space', ' ');
}

/**
 * Skip the opening: the first time it is five scenes (the arrival, Mabel, the phantom, the relics, the halls), each skipped
 * with a press and a second press within a second (a second press skips the rest of a scene). One press is one sentence.
 */
function skipOpening(page: Booted, scenes = 5): void {
  page.frames(100);
  for (let i = 0; i < scenes; i++) {
    page.key('Escape', 'Escape'); // Escape skips the scene being told
    page.frames(50);
  }
}

describe('Séance Escape page', () => {
  it('shows the menu in writing before any press, without speaking it', async () => {
    const page = await boot();
    expect(page.region()).toContain(MENU);
    expect(page.spoken).toEqual([]);
  });

  it('the first press opens the sound guide, read out one by one, with Enter the house first', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(12_000);
    const said = page.region().join(' | ');
    expect(said).toMatch(/The sound guide\./);
    expect(said).toMatch(/Enter the house/);
    expect(page.spoken.some((s) => /sound guide/.test(s))).toBe(true);
  });

  it('choosing a sound in the guide says what it means', async () => {
    const page = await boot();
    page.key('Space', ' ');
    for (let i = 0; i < 600 && !page.region().some((l) => l === 'Hear a room'); i++) page.frames(50);
    page.key('Space', ' ');
    page.frames(300);
    expect(page.region().join(' | ')).toMatch(/When you reach a room, a bell rings and its name is said/);
  });

  it('entering the house: Mabel tells the opening before the house begins, and one press skips a line', async () => {
    const page = await boot('?level=3');
    enterHouse(page);
    page.frames(3000);
    const heard = new Set<string>();
    const hear = (): void => page.region().forEach((l) => heard.add(l));
    hear();
    // The arrival is told first, then Mabel appears by candlelight.
    expect([...heard].join(' | ')).toMatch(/Rain drums on the roof of Hollowmere Manor/);
    // One press is one sentence: ten sentences, each skipped with a press more than a second after the last.
    for (let i = 0; i < 10; i++) {
      page.key('Space', ' ');
      page.frames(1100);
      hear();
    }
    expect([...heard].join(' | ')).toMatch(/Mabel: Oh! A living visitor\. Hello, dear\. My name is Mabel\./);
    expect([...heard].join(' | ')).toMatch(/Find all three, ring the great bell in the front hall/);
    expect([...heard].join(' | ')).toMatch(/If it catches you three times, the house will let you go/);
    page.frames(6000);
    expect(page.spoken.join(' | ')).toMatch(/Ahead|Left|Right|Turn back/); // the house begins once the opening is done
    expect(page.contexts.length).toBe(1);
  });

  it('every room is named, its ways are read out, and nothing is chosen for the player', async () => {
    const page = await boot('?level=3');
    enterHouse(page);
    skipOpening(page);
    page.frames(60_000);
    const said = page.spoken.join(' | '); // the text log keeps only the last few lines, so read what was spoken
    expect(said).toMatch(/The (Entrance Hall|Library|Study|Cellar|Chapel|Kitchen|Nursery|Ballroom|Gallery|Conservatory)/);
    expect(said).toMatch(/Ahead|Left|Right|Turn back/);
    expect(said).toMatch(/Ask Mabel/);
    expect(said).not.toMatch(/You escaped/);
  });

  it('Escape pauses the house; Quit to the title comes back to the menu', async () => {
    const page = await boot('?level=3');
    enterHouse(page);
    skipOpening(page);
    page.frames(2000);
    page.key('Escape', 'Escape');
    // The plain label first, then Mabel's aside (the first time the entry is lit).
      expect(page.region().at(-1)).toBe('Paused. Resume Back to it, dear.');
    page.key('ArrowDown', 'ArrowDown');
    page.key('ArrowDown', 'ArrowDown');
    expect(page.region().at(-1)).toBe('Quit to the title We can haunt another night.');
    page.key('Enter', 'Enter');
    expect(page.region().at(-1)).toBe(MENU);
  });

  it('while paused the house is held: nothing is read out, and Escape resumes', async () => {
    const page = await boot('?level=3');
    enterHouse(page);
    skipOpening(page);
    page.frames(3000);
    page.key('Escape', 'Escape');
    const before = page.region().length;
    page.frames(20_000);
    expect(page.region().slice(before)).toEqual([]); // no options read, no phantom, no house sounds told
    page.key('Escape', 'Escape');
    expect(page.region().at(-1)).toBe('Back in the house.');
  });

  it('every setting is reachable in the game, from the Settings pages', async () => {
    const { PROFILE_SETTINGS } = await import('@marrow/skeleton');
    const page = await boot('', [], JSON.stringify({ ...defaultProfile(), controls: 'scan', setupDone: true }));
    page.key('Space', ' '); // opens the title menu
    for (let i = 0; i < 40 && !page.region().at(-1)?.startsWith('Settings'); i++) page.key('ArrowDown', 'ArrowDown');
    expect(page.region().at(-1)?.startsWith('Settings')).toBe(true);
    page.key('Enter', 'Enter');
    const seen = new Set<string>();
    for (const name of ['Gameplay', 'Audio', 'Display', 'Accessibility', 'Data']) {
      page.key('ArrowDown', 'ArrowDown');
      // The page's name, and Mabel's aside after it the first time.
      expect(page.region().at(-1)?.startsWith(name)).toBe(true);
      page.key('Enter', 'Enter');
      for (let k = 0; k < 20; k++) {
        page.key('ArrowDown', 'ArrowDown');
        seen.add(page.region().at(-1) ?? '');
      }
      page.key('Escape', 'Escape');
    }
    for (const s of PROFILE_SETTINGS.filter((x) => x.id !== 'coach')) expect([...seen].some((l) => l.startsWith(`${s.name}: `)), s.name).toBe(true);
    for (const own of ['House size: ', 'Fright: ', 'Catches end a run: ', 'House number: ']) expect([...seen].some((l) => l.startsWith(own)), own).toBe(true);
  });

  it('one switch does everything: setup, a house setting, then into the house', async () => {
    const page = await boot('?level=3', [], JSON.stringify({ ...defaultProfile(), controls: 'scan' }));
    const waitFor = (re: RegExp): void => {
      for (let i = 0; i < 800 && !re.test(page.region().at(-1) ?? ''); i++) page.frames(100);
      expect(page.region().at(-1)).toMatch(re);
    };
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Welcome. How would you like to play? Just play Walk with me, dear. The ways out will glow.');
    waitFor(/^Play by sound$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Play by sound. One button. The voice says everything. Headphones help. Séance Escape. Enter the house Come along, dear. The house is waiting.');
    waitFor(/^Settings$/);
    page.key('Space', ' ');
    page.frames(100);
    waitFor(/^Gameplay$/);
    page.key('Space', ' ');
    page.frames(100);
    waitFor(/^Fright: Full, jump scares$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Fright: Gentle, softer scares The house will be kinder.');
    expect(localStorage.getItem('seance.fright')).toBe('gentle');
    page.key('Escape', 'Escape'); // back to Settings
    page.key('Escape', 'Escape'); // back to the title menu
    waitFor(/^Enter the house$/);
    page.key('Space', ' ');
    page.frames(60_000); // the arrival is told first, then Mabel (this page's stand-in voice never reports its end)
    expect(page.spoken.join(' | ')).toMatch(/My name is Mabel/);
  });

  it('the fright setting is saved', async () => {
    const page = await boot();
    const fright = document.getElementById('fright') as HTMLSelectElement;
    fright.value = 'off';
    fright.dispatchEvent(new Event('change'));
    expect(localStorage.getItem('seance.fright')).toBe('off');
    expect(page.stats()).toMatch(/No games yet/);
  });
});

describe('the run loop', () => {
  /** Make the walk report three catches once `catchesNow.on` is set, as if the phantom had caught the player three times. */
  const catchesNow = { on: false };
  function threeCatches(): void {
    catchesNow.on = false;
    vi.doMock('@marrow/skeleton', async (original) => {
      const real = await original<typeof import('@marrow/skeleton')>();
      return {
        ...real,
        createWalk: (options: Parameters<typeof real.createWalk>[0]) => {
          const walk = real.createWalk(options);
          return { ...walk, snapshot: () => ({ ...walk.snapshot(), catches: catchesNow.on ? 3 : walk.snapshot().catches }) };
        },
      };
    });
  }
  const houseNumber = (): number => Number((document.getElementById('level') as HTMLInputElement).value);

  it('each run is a new house: the house number moves on and is saved', async () => {
    const page = await boot('?level=3');
    expect(houseNumber()).toBe(3);
    enterHouse(page);
    skipOpening(page);
    page.frames(3000);
    const first = houseNumber();
    expect(first).toBeGreaterThan(3); // the house served was number first - 1 or later, and the next run starts after it
    expect(localStorage.getItem('seance.run')).toBe(String(first));
  });

  it('three catches end the run gently, and one press enters a new house', async () => {
    threeCatches();
    const page = await boot('?level=3');
    enterHouse(page);
    skipOpening(page);
    page.frames(3000);
    const before = houseNumber();
    catchesNow.on = true;
    page.frames(60_000);
    const said = page.spoken.join(' | ');
    expect(said).toMatch(/The house lets you go, for now\./); // Mabel
    expect(said).toMatch(/You found 0 of 3 relics\./);
    expect(said).toMatch(/Press any key to enter a new house/);
    expect(said).not.toMatch(/game over/i);
    expect(page.region().join(' | ')).toMatch(/The house lets you go/);
    expect(page.stats()).toMatch(/the house let you go/);
    // One press: a new house. Mabel has told the whole opening already, so only the line about the controls is told again.
    catchesNow.on = false;
    const intros = page.spoken.filter((s) => /Press your switch when you hear the way you want/.test(s)).length;
    page.key('Space', ' ');
    page.frames(3000);
    expect(page.spoken.filter((s) => /Press your switch when you hear the way you want/.test(s)).length).toBe(intros + 1);
    expect(houseNumber()).toBeGreaterThan(before);
  });

  it('with "Catches end a run" off, three catches do not end it', async () => {
    threeCatches();
    const page = await boot('?level=3');
    const box = document.getElementById('catches') as HTMLInputElement;
    expect(box.checked).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(localStorage.getItem('seance.catches')).toBe('off');
    enterHouse(page);
    skipOpening(page);
    page.frames(3000);
    catchesNow.on = true;
    page.frames(60_000);
    expect(page.spoken.join(' | ')).not.toMatch(/The house lets you go/);
  });

  it('the setting is reached with one switch, and says its new value', async () => {
    const page = await boot('?level=3', [], JSON.stringify({ ...defaultProfile(), controls: 'scan' }));
    const waitFor = (re: RegExp): void => {
      for (let i = 0; i < 1200 && !re.test(page.region().at(-1) ?? ''); i++) page.frames(100);
      expect(page.region().at(-1)).toMatch(re);
    };
    page.key('Space', ' ');
    page.frames(100);
    waitFor(/^Play by sound$/);
    page.key('Space', ' ');
    page.frames(100);
    waitFor(/^Settings$/);
    page.key('Space', ' ');
    page.frames(100);
    waitFor(/^Gameplay$/);
    page.key('Space', ' ');
    page.frames(100);
    waitFor(/^Catches end a run: On: three catches end a run$/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toBe('Catches end a run: Off: no limit No limit. The phantom is patient.');
    expect(localStorage.getItem('seance.catches')).toBe('off');
    expect((document.getElementById('catches') as HTMLInputElement).checked).toBe(false);
  });
});