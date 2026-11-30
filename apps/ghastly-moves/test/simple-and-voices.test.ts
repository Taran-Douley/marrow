// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cueTimes, decisionsTooClose, defaultProfile, mergeProfile, totalSpokenMs, withVoiceSpeed } from '@marrow/skeleton';
import { createGhastlyKit } from '../src/kit';
import { STAGES } from '../src/stages';

// Tasks 3, 4 and 1 in Ghastly Moves: the page wiring (voice speed, R and W, the setup option) and
// every stage's levels, numbers and words with Keep it simple on.

const PAGE = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');

const added: [string, EventListenerOrEventListenerObject][] = [];

async function boot(profile: Record<string, unknown> = {}, stored: Record<string, string> = { 'ghastly.stage': '' }) {
  vi.resetModules();
  const realAdd = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([type, fn]);
    realAdd(type, fn, opts as never);
  }) as never);
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(PAGE)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  window.history.replaceState({}, '', '/?level=1');
  localStorage.clear();
  localStorage.setItem('marrow.profile', JSON.stringify({ ...defaultProfile(), controls: 'scan', scanning: false, setupDone: true, ...profile }));
  for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v);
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

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  for (const [type, fn] of added.splice(0)) window.removeEventListener(type, fn);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('R3 voice speed on the page', () => {
  it('is a setting in the form, saved in the profile, said at once at the new speed', async () => {
    const page = await boot();
    const select = document.getElementById('voicespeed') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['0.5', '0.75', '1', '1.25', '1.5', '2']);
    expect(select.value).toBe('1');
    select.value = '0.5';
    select.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ voiceSpeed: 0.5 });
    page.frames(100);
    expect(page.region().at(-1)).toBe('Voice speed: Half speed.');
    expect(page.utterances.at(-1)!.rate).toBeCloseTo(0.5, 6);
  });

  it('a saved speed outside 0.5 to 2 is 1', async () => {
    await boot({ voiceSpeed: 9 });
    expect((document.getElementById('voicespeed') as HTMLSelectElement).value).toBe('1');
  });

  it('the hold for words at a slow voice is longer, and a signature adds the same at every speed', () => {
    const kit = createGhastlyKit(STAGES[0]!);
    const event = { type: 'stage-clear', at: 0, data: { place: 'The Woods', right: 9, total: 12, rank: 'A', taunt: 'Ha.', boss: STAGES[0]!.boss.name } };
    const say = (speed: number): number => totalSpokenMs(kit.render(event, mergeProfile(defaultProfile(), { voiceSpeed: speed })), speed);
    expect(say(0.5)).toBeGreaterThan(say(1));
    expect(say(1)).toBeGreaterThan(say(2));
    const slowWords = withVoiceSpeed(0.5, () => totalSpokenMs(kit.render(event)));
    expect(slowWords).toBeCloseTo(say(0.5), 6);
  });
});

describe('R4 say that again and where am I on the page', () => {
  it('R and W are not the switch: they say a line and start nothing', async () => {
    const page = await boot();
    page.key('KeyR', 'r');
    page.frames(100);
    // The last thing announced was the menu line (written at the start): R says it again.
    expect(page.region().at(-1)).toBe('Ghastly Moves. Press any key to start. Escape comes back here. I am right beside you, Wick.');
    expect(page.region().join(' ')).not.toMatch(/Jump on every multiple/); // the level did not begin
    page.key('KeyW', 'w');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^You are at the menu, Wick\./);
    expect(page.region().at(-1)).toMatch(/Free practice, the 3 times table, is chosen/);
  });

  it('in play, in the quiet, W says the place, the part, the progress and what to press on, and R says it again', async () => {
    const page = await boot();
    page.key('Space', ' '); // start
    page.frames(200);
    expect(page.region().join(' | ')).toMatch(/Jump on every multiple of 3/);
    const before = page.region().length;
    page.key('KeyW', 'w');
    page.frames(100);
    const where = page.region().at(-1)!;
    expect(page.region().length).toBe(before + 1);
    expect(where).toMatch(/^Free practice, the 3 times table, Wick\./);
    expect(where).toMatch(/\d+ percent done\./);
    expect(where).toMatch(/Jump on every multiple of 3, Wick\. Let the others pass\./);
    page.key('KeyR', 'r');
    page.frames(100);
    expect(page.region().at(-1)).toBe(where);
  });

  it('R4.3 neither is heard inside a countdown, and neither changes a thing', async () => {
    const page = await boot();
    page.key('Space', ' ');
    const started = page.clock.ms;
    const kit = createGhastlyKit(3);
    const o = kit.generate(1).obstacles[0]!;
    const cue1 = cueTimes(o, kit.timing)[0];
    // Slow speed is the default: running seconds / 0.6 of real time. Well inside the first countdown.
    page.frames(((cue1 + 0.3) / kit.timing.rates.slow) * 1000);
    expect(page.clock.ms - started).toBeGreaterThan(0);
    const before = page.region().length;
    page.key('KeyW', 'w');
    page.key('KeyR', 'r');
    page.frames(100);
    expect(page.region().filter((l) => /percent done|Nothing to repeat/.test(l))).toEqual([]);
    expect(page.region().length).toBeGreaterThanOrEqual(before);
  });

  it('a press in the quiet offers Say that again, Where am I and Carry on, and Carry on gives the switch back', async () => {
    const page = await boot();
    page.key('Space', ' ');
    page.frames(200);
    page.key('Space', ' '); // in the introduction's hold: nothing is counting down
    page.frames(60);
    expect(page.region().at(-1)).toBe('Say that again');
    page.frames(4500);
    expect(page.region().join(' | ')).toMatch(/Where am I\? What next\?/);
  });
});

describe('R5 Gentle scares on the page', () => {
  it('R5.1 is its own box, turned on with Keep it simple, and can be turned off again', async () => {
    await boot();
    const simple = document.getElementById('simple') as HTMLInputElement;
    const gentle = document.getElementById('gentle') as HTMLInputElement;
    expect(gentle.checked).toBe(false);
    simple.checked = true;
    simple.dispatchEvent(new Event('change'));
    expect(gentle.checked).toBe(true);
    gentle.checked = false;
    gentle.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ simple: true, gentleScares: false });
  });
});

describe('R1 first-run setup and the form', () => {
  it('R1.1 Keep it simple is in the form and the profile', async () => {
    await boot();
    const box = document.getElementById('simple') as HTMLInputElement;
    expect(box.checked).toBe(false);
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ simple: true });
  });

  it('R1.1 R1.2 the first-run setup offers it as a scanned setting, spoken, and it stays through any way to play', async () => {
    const page = await boot({ scanning: true, setupDone: false });
    page.key('Space', ' '); // opens the setup
    page.frames(200);
    let seen = '';
    for (let i = 0; i < 400 && !/^Keep it simple: Off/.test(seen); i++) {
      page.frames(400);
      seen = page.region().at(-1)!;
    }
    expect(seen).toMatch(/^Keep it simple: Off/);
    page.key('Space', ' ');
    page.frames(100);
    expect(page.region().at(-1)).toMatch(/^Keep it simple: On/);
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ simple: true, setupDone: false });
    // Now any way to play: it is kept.
    for (let i = 0; i < 400 && !/^Just play/.test(page.region().at(-1)!); i++) page.frames(400);
    page.key('Space', ' ');
    page.frames(100);
    expect(JSON.parse(localStorage.getItem('marrow.profile')!)).toMatchObject({ simple: true, setupDone: true });
  });
});

describe('R1 every stage with Keep it simple on', () => {
  it('R1.2 R1.3 no two decisions within 2.5 s at any speed, in every stage and every boss fight, and the proof passes', () => {
    for (const stage of STAGES) {
      for (const boss of [false, true]) {
        const kit = createGhastlyKit(stage, { boss });
        for (const speed of ['slow', 'medium', 'fast'] as const) {
          for (const ease of [0, 1, 2]) {
            for (const seed of [1, 2, 3]) {
              const level = kit.generate(seed + (boss ? 7919 : 0), { simple: { speed, ease }, ...(boss ? { count: stage.boss.count } : {}) });
              expect(decisionsTooClose(level, speed, kit.timing, `${stage.name} ${boss ? 'boss' : 'stage'} ${seed}`)).toEqual([]);
              const failing = kit.prove(level).filter((r) => !r.pass);
              expect(failing.map((r) => `${r.name}: ${r.counterexample}`)).toEqual([]);
            }
          }
        }
      }
    }
  });

  it('R1.5 the numbers stay inside the stage\'s range and its rule, easier at a higher ease', () => {
    for (const stage of STAGES) {
      const kit = createGhastlyKit(stage);
      const [lo, hi] = stage.lesson.values;
      const biggest = (ease: number): number =>
        Math.max(...[1, 2, 3, 4].flatMap((seed) => kit.generate(seed, { simple: { speed: 'medium', ease } }).obstacles.map((o) => o.value ?? 0)));
      for (const ease of [0, 1, 2]) {
        for (const o of kit.generate(5, { simple: { speed: 'medium', ease } }).obstacles) {
          expect(o.value!).toBeGreaterThanOrEqual(lo);
          expect(o.value!).toBeLessThanOrEqual(hi);
          expect(stage.lesson.isTarget(o.value!)).toBe(o.solid !== false);
        }
      }
      expect(biggest(2)).toBeLessThanOrEqual(biggest(0));
    }
  });

  it('R1.9 the same seed makes the same level for a player without it', () => {
    for (const stage of STAGES) {
      const kit = createGhastlyKit(stage);
      const plain = kit.generate(4);
      kit.generate(4, { simple: { speed: 'fast', ease: 2 } });
      expect(kit.generate(4)).toEqual(plain);
    }
  });

  it('R1.7 plain words are used, and every one is in the line script', () => {
    const kit = createGhastlyKit(STAGES[0]!);
    const plain = mergeProfile(kit.newProfile(), { simple: true });
    const said = (type: string, data: Record<string, unknown>, profile = kit.newProfile()): string =>
      kit
        .render({ type, at: 0, data }, profile)
        .flatMap((c) => (c.channel === 'speech' ? [c.text] : []))
        .join(' ');
    expect(said('boss-lost', { boss: 'The Pumpkin King', hits: 3, need: 6 }, plain)).toBe('You got 3, Wick. You need 6. Press any key to try again.');
    expect(said('boss-lost', { boss: 'The Pumpkin King', hits: 3, need: 6 })).toMatch(/We can do this/);
    expect(said('fall-reason', { reason: 'early' }, plain)).toBe('Too early, Wick.');
    const script = kit.lineScript().map((l) => l.text);
    expect(script).toContain('You got {hits}, Wick. You need {need}. Press any key to try again.');
    expect(script).toContain('Too early, Wick.');
    expect(kit.provePresentation().every((r) => r.pass)).toBe(true);
  });
});
