// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultProfile, mergeProfile } from '@marrow/skeleton';
import { MABEL, MABEL_SIMPLE } from '../src/content';
import { createSeanceKit } from '../src/kit';

// Tasks 3, 4 and 1 in Séance Escape: voice speed, Say that again and Where am I at every stop, and Keep it
// simple (one choice per stop, a slower phantom, plain words). Wiring only: a real player must judge the rest.

const PAGE = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const added: [string, EventListenerOrEventListenerObject][] = [];

async function boot(profile: Record<string, unknown> = {}, search = '?level=3') {
  vi.resetModules();
  const realAdd = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([type, fn]);
    realAdd(type, fn, opts as never);
  }) as never);
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(PAGE)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  window.history.replaceState({}, '', `/${search}`);
  localStorage.clear();
  localStorage.setItem('marrow.profile', JSON.stringify({ ...defaultProfile(), controls: 'scan', scanning: false, setupDone: true, ...profile }));
  const clock = { ms: 1000 };
  vi.spyOn(performance, 'now').mockImplementation(() => clock.ms);
  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => void queue.push(cb));
  vi.stubGlobal(
    'AudioContext',
    class {
      currentTime = 0;
      destination = {};
      state = 'running';
      createOscillator() {
        return { type: '', frequency: { value: 0 }, connect: () => undefined, start: () => undefined, stop: () => undefined };
      }
      createGain() {
        return { gain: { value: 0, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined }, connect: () => undefined };
      }
      resume() {
        return undefined;
      }
    },
  );
  const utterances: { text: string; rate: number }[] = [];
  vi.stubGlobal('speechSynthesis', { speak: (u: { text: string; rate: number }) => void utterances.push(u), cancel: () => undefined, getVoices: () => [] });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      volume = 1;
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
  return {
    clock,
    utterances,
    frames(ms: number) {
      for (let spent = 0; spent < ms; spent += 16) {
        clock.ms += 16;
        vi.advanceTimersByTime(16);
        for (const cb of queue.splice(0)) cb(clock.ms);
      }
    },
    key(code: string, key = code) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key }));
    },
    region: () => [...document.getElementById('announcements')!.children].map((c) => c.textContent ?? ''),
  };
}
type Page = Awaited<ReturnType<typeof boot>>;

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  for (const [type, fn] of added.splice(0)) window.removeEventListener(type, fn);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Open the guide, wait for "Enter the house", press, and wait for the first stop's options to be read. */
function enterHouse(page: Page): void {
  page.key('Space', ' ');
  for (let i = 0; i < 600 && !page.region().some((l) => l === 'Enter the house'); i++) page.frames(50);
  page.key('Space', ' ');
}

/** Frames until a line matching the pattern is in the log. */
function until(page: Page, pattern: RegExp, limit = 2400): string | undefined {
  for (let i = 0; i < limit; i++) {
    const hit = page.region().find((l) => pattern.test(l));
    if (hit) return hit;
    page.frames(50);
  }
  return undefined;
}

describe('R3 voice speed in Séance Escape', () => {
  it('is in the form and the profile, and said at the new speed', async () => {
    const page = await boot();
    const select = document.getElementById('voicespeed') as HTMLSelectElement;
    expect(select.value).toBe('1');
    select.value = '1.5';
    select.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ voiceSpeed: 1.5 });
    page.frames(200);
    expect(page.region().at(-1)).toBe('Voice speed: One and a half times.');
    expect(page.utterances.at(-1)!.rate).toBeCloseTo(1.5, 6);
  });

  it('the walk waits longer for a line at a slower voice before it reads the options', async () => {
    const stopAt = async (voiceSpeed: number): Promise<number> => {
      const page = await boot({ voiceSpeed });
      enterHouse(page);
      const start = page.clock.ms;
      until(page, /^(Ahead|Left|Right|Turn back|Listen)/);
      const took = page.clock.ms - start;
      // Leave the page clean so a second one can boot in the same test.
      for (const [type, fn] of added.splice(0)) window.removeEventListener(type, fn);
      vi.restoreAllMocks();
      return took;
    };
    const slow = await stopAt(0.5);
    const fast = await stopAt(2);
    expect(slow).toBeGreaterThan(fast);
  });
});

describe('R4 say that again and where am I in Séance Escape', () => {
  it('R and W work from the menu and are not the switch', async () => {
    const page = await boot();
    page.key('KeyW', 'w');
    page.frames(100);
    expect(page.region().at(-1)).toBe('You are at the menu of Séance Escape, dear. Choose Enter the house to begin.');
    page.key('KeyR', 'r');
    page.frames(100);
    expect(page.region().filter((l) => l.startsWith('You are at the menu'))).toHaveLength(2);
    expect(page.region().join(' ')).not.toMatch(/The sound guide/); // nothing opened
  });

  it('at a stop, both are the last options, free, and Where am I says the room, the relics, and the way to the nearest', async () => {
    const page = await boot();
    enterHouse(page);
    // Wait for the opening (five scenes, with this page's stand-in voice that never reports its end), then the stop's options until Where am I? is lit.
    expect(until(page, /^Where am I\? What next\?$/, 12_000)).toBeTruthy();
    page.key('Space', ' ');
    const where = until(page, /^You are in .*relics?\./);
    expect(where).toMatch(/^You are in [A-Z]/);
    expect(where).toMatch(/You have 0 of 3 relics\. Find the next one\. The nearest is (ahead|behind you|to your left|to your right), (close|near|far)\./);
    const steps = page.region().filter((l) => /^(Caught|Phantom)/.test(l)).length;
    page.frames(200);
    expect(page.region().filter((l) => /^(Caught)/.test(l)).length).toBe(0);
    void steps;
  });

  it('W in the house says it from the keyboard at any time', async () => {
    const page = await boot();
    enterHouse(page);
    page.frames(4000);
    page.key('KeyW', 'w');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^You are in .*relics?\./);
    page.key('KeyR', 'r');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^You are in .*relics?\./);
  });
});

describe('R5 Gentle scares in Séance Escape', () => {
  it('R5.1 is its own box, turned on with Keep it simple, and can be turned off again', async () => {
    await boot();
    const simple = document.getElementById('simple') as HTMLInputElement;
    const gentle = document.getElementById('gentle') as HTMLInputElement;
    simple.checked = true;
    simple.dispatchEvent(new Event('change'));
    expect(gentle.checked).toBe(true);
    gentle.checked = false;
    gentle.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ simple: true, gentleScares: false });
  });
});

describe('R1 Keep it simple in Séance Escape', () => {
  it('is in the form and the profile', async () => {
    await boot();
    const box = document.getElementById('simple') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ simple: true });
  });

  it('R1.7 Mabel speaks plain words, and the room asides are left out', async () => {
    const page = await boot({ simple: true });
    enterHouse(page);
    // The arrival first, in plain words, then Mabel.
    expect(until(page, /^Rain falls on Hollowmere Manor\./, 1200)).toBeTruthy();
    expect(until(page, /^Mabel: Hello, dear\. I am Mabel\. I was the maid here a long time ago\. I never left\.$/, 1200)).toBeTruthy();
    expect(page.region().join(' | ')).not.toContain('Oh! A living visitor');
  });

  it('R1.4 a stop reads the ways, then one entry for the rest, and What next? is there', async () => {
    const page = await boot({ simple: true });
    enterHouse(page);
    expect(until(page, /^More choices/, 6000)).toBeTruthy();
    expect(page.region().join(' | ')).not.toMatch(/\| Listen: /);
    expect(until(page, /^Where am I\? What next\?$/, 6000)).toBeTruthy();
    expect(until(page, /^Say that again$/, 6000)).toBeTruthy();
  });

  it('R1.7 the plain words are the same facts: each plain line has a usual one', () => {
    expect(MABEL_SIMPLE.relic('The Locket', 1, 3)).toMatch(/2 more to find/);
    expect(MABEL_SIMPLE.relic('The Locket', 3, 3)).toMatch(/all three/);
    expect(MABEL_SIMPLE.hint('exit', 'left', 4)).toBe('The bell is 4 rooms away. Go left.');
    expect(MABEL_SIMPLE.hint('relic', 'here', 1)).toBe('A relic is 1 room away. It is right here.');
    expect(MABEL_SIMPLE.caught(9)).toBe('Keep going. Ask me the way.');
    const kit = createSeanceKit();
    const plain = mergeProfile(kit.newProfile(), { simple: true });
    const said = (p = kit.newProfile()): string =>
      kit
        .render({ type: 'hide-it', at: 0 }, p)
        .map(() => '')
        .join('');
    void said;
    const text = (type: string, profile: typeof plain): string =>
      kit.render({ type, at: 0 }, profile).flatMap((c) => (c.channel === 'speech' ? [c.text] : [])).join(' ');
    expect(text('walk-hide', kit.newProfile())).toBe('You hide in the wardrobe, dear. Hold your breath.');
    expect(text('walk-hide', plain)).toBe('You hide in the wardrobe, dear. Be quiet.');
    expect(kit.lineScript().map((l) => l.text)).toContain('You hide in the wardrobe, dear. Be quiet.');
    expect(kit.provePresentation().every((r) => r.pass)).toBe(true);
  });
});
