import { afterEach, describe, expect, it } from 'vitest';
import { createVoiceClips, parseManifest, type VoiceManifest } from '../src/adapters/web/voice-manifest';
import { setClipDurations, speechMs } from '../src/scanning';

// The voice script and the manifest loader, with no network: fetch is a mock.
// The script is plain node JavaScript, so it is loaded by a computed path (it has no type file).
const scriptPath = new URL(['..', '..', 'scripts', 'voice-clips.mjs'].join('/'), import.meta.url).href;
const script = (await import(/* @vite-ignore */ scriptPath)) as Record<string, any>;

afterEach(() => setClipDurations({}));

const kit = (lines: { text: string; template: boolean; from: string }[]) => ({ lineScript: () => lines });

describe('the voice script collects every non-template line with its speaker', () => {
  const games = [
    {
      game: 'a',
      kits: [
        kit([
          { text: 'Stone ahead.', template: false, from: 'x' },
          { text: '{points} points', template: true, from: 'y' },
          { text: 'Look out!', template: false, from: "event 'e', said by mabel" },
        ]),
        kit([{ text: 'Stone ahead.', template: false, from: 'x' }]),
      ],
      bosses: [{ name: 'The King', taunt: 'Bow down.' }],
    },
  ];

  it('leaves out templates, lists a line once, and knows who says it', () => {
    const rows = script.collectLines(games);
    expect(rows.map((r: any) => [r.speaker, r.text])).toEqual([
      ['narrator', 'Stone ahead.'],
      ['mabel', 'Look out!'],
      ['boss:The King', 'Bow down.'],
    ]);
    expect(rows[0].characters).toBe('Stone ahead.'.length);
    expect(rows[0].slug).toBe('stone-ahead');
  });

  it('writes a csv with the five columns and quotes commas', () => {
    const csv = script.toCsv([{ game: 'a', speaker: 'narrator', slug: 's', text: 'One, two.', characters: 9 }]);
    expect(csv).toBe('game,speaker,slug,text,characters\na,narrator,s,"One, two.",9\n');
  });

  it('makes one grunt, hurt and laugh clip per boss', () => {
    const grunts = script.collectGrunts(games);
    expect(grunts.map((g: any) => g.slug)).toEqual(['grunt-the-king-grunt', 'grunt-the-king-hurt', 'grunt-the-king-laugh']);
  });

  it('parses the options and refuses unknown ones', () => {
    expect(script.parseArgs(['--dry-run', '--boss', 'b1']).boss).toBe('b1');
    expect(script.parseArgs([]).narrator).toBe('3bMMFnv44fDwVPsFtKwZ');
    expect(() => script.parseArgs(['--nope'])).toThrow(/Unknown option/);
    expect(() => script.parseArgs(['--boss'])).toThrow(/needs a value/);
  });
});

describe('the voice script records through the API (mocked) and writes the manifest', () => {
  // A tiny valid MP3: 10 frames of MPEG-1 layer III at 128 kbit/s and 44.1 kHz (417 bytes, 26.12 ms each).
  const frame = Buffer.alloc(417);
  frame[0] = 0xff;
  frame[1] = 0xfb;
  frame[2] = 0x90;
  const mp3 = Buffer.concat(Array.from({ length: 10 }, () => frame));

  it('reads the length of an mp3 from its frames', () => {
    expect(script.mp3DurationMs(mp3)).toBe(261);
  });

  const run = async (voices: Record<string, string | undefined>, present: Set<string> = new Set()) => {
    const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
    const written = new Map<string, Buffer | string>();
    const fetchImpl = async (url: string, init: any) => {
      calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return { ok: true, status: 200, arrayBuffer: async () => mp3.buffer.slice(mp3.byteOffset, mp3.byteOffset + mp3.length) };
    };
    const games = [
      { game: 'g', kits: [kit([{ text: 'Stone ahead.', template: false, from: 'x' }, { text: 'Hi there.', template: false, from: 'said by mabel' }])], bosses: [{ name: 'The King', taunt: 'Bow down.' }] },
    ];
    const result = await script.generate({
      lines: script.collectLines(games),
      grunts: script.collectGrunts(games),
      voices,
      apiKey: 'test-key',
      fetchImpl,
      delayMs: 0,
      outDir: () => 'out',
      files: { exists: (p: string) => present.has(p.replace(/\\/g, '/')), read: () => mp3, write: (p: string, b: Buffer | string) => void written.set(p.replace(/\\/g, '/'), b), mkdir: () => undefined },
    });
    return { calls, written, result };
  };

  it('posts the text with the key in a header, and skips lines whose voice was not given', async () => {
    const { calls, result } = await run({ narrator: 'N1' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.elevenlabs.io/v1/text-to-speech/N1?output_format=mp3_44100_128');
    expect(calls[0]!.headers['xi-api-key']).toBe('test-key');
    expect(calls[0]!.body).toEqual({ text: 'Stone ahead.', model_id: 'eleven_multilingual_v2' });
    expect(Object.keys(result.manifests.g.lines)).toEqual(['Stone ahead.']);
    expect(result.manifests.g.lines['Stone ahead.']).toEqual({ file: 'voice/stone-ahead.mp3', ms: 261 });
  });

  it('with a boss voice, records the taunt and the grunts, and files them by boss', async () => {
    const { calls, result, written } = await run({ narrator: 'N1', mabel: 'M1', boss: 'B1' });
    expect(calls.filter((c) => c.url.includes('/B1?')).map((c) => c.body.text)).toEqual(['Bow down.', 'Hrrraaah!', 'Ngh!', 'Ha ha ha ha!']);
    expect(calls.some((c) => c.url.includes('/M1?'))).toBe(true);
    expect(result.manifests.g.grunts['The King'].hurt.file).toBe('voice/grunt-the-king-hurt.mp3');
    expect(written.has('out/manifest.json')).toBe(true);
  });

  it('skips files that already exist, but still lists them with their real length', async () => {
    const { calls, result } = await run({ narrator: 'N1' }, new Set(['out/stone-ahead.mp3']));
    expect(calls).toHaveLength(0);
    expect(result.kept).toBe(1);
    expect(result.manifests.g.lines['Stone ahead.']!.ms).toBe(261);
  });

  it('turns a refused key into a clear error that does not contain the key', async () => {
    const fetchImpl = async () => ({ ok: false, status: 401, text: async () => '{"detail":"bad"}' });
    const error = await script.speak({ fetchImpl, apiKey: 'secret-key-123', voiceId: 'V', text: 'x' }).catch((e: Error) => e);
    expect(String(error.message)).toMatch(/401.*key was refused/);
    expect(String(error.message)).not.toContain('secret-key-123');
  });
});

describe('the game loads voice/manifest.json if it exists', () => {
  const manifest: VoiceManifest = {
    version: 1,
    lines: { 'Stone ahead.': { file: 'voice/stone-ahead.mp3', ms: 3000 } },
    grunts: { 'The King': { hurt: { file: 'voice/grunt-the-king-hurt.mp3', ms: 400 } } },
  };

  it('finds a clip by exact text and a boss sound by name and kind', async () => {
    const asked: string[] = [];
    const clips = createVoiceClips({
      fetch: async (url) => {
        asked.push(url);
        return { ok: true, json: async () => manifest };
      },
    });
    expect(clips.lookup('Stone ahead.')).toBeUndefined();
    expect(await clips.load()).toBe(true);
    expect(asked).toEqual(['voice/manifest.json']);
    expect(clips.lookup('Stone ahead.')).toBe('voice/stone-ahead.mp3');
    expect(clips.lookup('Other.')).toBeUndefined();
    expect(clips.grunt('The King', 'hurt')).toBe('voice/grunt-the-king-hurt.mp3');
    expect(clips.grunt('The King', 'laugh')).toBeUndefined();
  });

  it('is silent when there is no manifest, or a broken one: the browser voice speaks', async () => {
    const none = createVoiceClips({ fetch: async () => ({ ok: false, json: async () => ({}) }) });
    expect(await none.load()).toBe(false);
    const broken = createVoiceClips({ fetch: async () => { throw new Error('offline'); } });
    expect(await broken.load()).toBe(false);
    expect(parseManifest('nope')).toBeNull();
    expect(parseManifest({ lines: { a: { file: 1 } } })!.lines).toEqual({});
  });

  it('falls back to clips found by name when the manifest has none', () => {
    const clips = createVoiceClips({ fallback: (t) => (t === 'x' ? 'voice/x.mp3' : undefined) });
    expect(clips.lookup('x')).toBe('voice/x.mp3');
  });

  it('never lets a hold or proof be shorter than a real clip', async () => {
    const text = 'Stone ahead.';
    const guess = 400 + 65 * text.length;
    expect(speechMs(text)).toBe(guess);
    const clips = createVoiceClips({ fetch: async () => ({ ok: true, json: async () => manifest }) });
    await clips.load();
    expect(speechMs(text)).toBe(Math.max(guess, 3000));
    setClipDurations({});
    expect(speechMs(text)).toBe(guess);
  });
});
