import { describe, expect, it } from 'vitest';
import { NUMBER_WORD_PIECES, createKit, numberWords, pieceKey, segment, setClipDurations, speechMs, splitTemplate, type PieceIndex } from '../src';
import { createSpeaker, playStitched, type ClipHandle } from '../src/adapters/web/speech';
import { STITCH_OVERLAP_MS, createVoiceClips } from '../src/adapters/web/voice-manifest';

const known = (...texts: string[]): PieceIndex<string> => new Map(texts.map((t) => [pieceKey(t), t]));

describe('stitching a line from pieces', () => {
  it('splits a template at its slots and drops punctuation-only parts', () => {
    expect(splitTemplate('{value} is not a multiple of {n}.')).toEqual([
      { kind: 'slot', name: 'value' },
      { kind: 'text', text: 'is not a multiple of' },
      { kind: 'slot', name: 'n' },
    ]);
    expect(splitTemplate('{here}, {there}')).toEqual([
      { kind: 'slot', name: 'here' },
      { kind: 'slot', name: 'there' },
    ]);
  });

  it('cuts a spoken text into the fewest known pieces, ignoring case and punctuation', () => {
    const pieces = known('Not that one', '11', 'is not a multiple of', '3', 'is', 'not');
    expect(segment('Not that one. 11 is not a multiple of 3.', pieces)).toEqual(['Not that one', '11', 'is not a multiple of', '3']);
  });

  it('gives null when any part of the text has no piece, so the browser voice takes over', () => {
    expect(segment('Not that one. 12 is odd.', known('Not that one', '11'))).toBeNull();
    expect(segment('', known('a'))).toBeNull();
  });

  it('says any score in words made from 29 small pieces', () => {
    const pieces = new Set(NUMBER_WORD_PIECES.map(pieceKey));
    for (const n of [0, 7, 13, 20, 99, 100, 101, 840, 1000, 1005, 1460, 12_345, 999_999]) {
      for (const word of numberWords(n).split(' ')) expect(pieces.has(word), `${n}: ${word}`).toBe(true);
    }
    expect(numberWords(1460)).toBe('one thousand four hundred and sixty');
  });
});

describe('the kit lists what to record', () => {
  const kit = createKit({
    events: { demo: { say: 'Not that one. {value} is not a multiple of {n}.' }, odd: { say: 'Hello {who}.' } },
    clipValues: { value: [1, 2], n: [3] },
    clipPieces: [{ text: 'Extra phrase', speaker: 'mabel' }],
  });
  const script = kit.clipScript();

  it('lists the fixed phrases once and one clip for each value', () => {
    const texts = script.pieces.map((p) => p.text);
    expect(texts).toContain('Not that one.');
    expect(texts).toContain('Is not a multiple of');
    expect(script.pieces.filter((p) => p.kind === 'value').map((p) => p.text).sort()).toEqual(['1', '2', '3']);
    expect(script.pieces.find((p) => p.text === 'Extra phrase')?.speaker).toBe('mabel');
  });

  it('names the lines it cannot stitch, so nothing is left to silence', () => {
    expect(script.browserVoice.map((l) => l.text)).toContain('Hello {who}.');
    expect(script.lines.every((l) => !l.template)).toBe(true);
  });
});

describe('playing stitched pieces', () => {
  const handle = (): ClipHandle & { end(): void } => {
    let end!: () => void;
    const done = new Promise<void>((resolve) => (end = resolve));
    return { done, end, stop: () => undefined };
  };

  it('plays each piece when the one before is over, in order, and ends with the last', async () => {
    const played: string[] = [];
    const handles: ReturnType<typeof handle>[] = [];
    const clip = playStitched(['a.mp3', 'b.mp3', 'c.mp3'], (url) => {
      played.push(url);
      const h = handle();
      handles.push(h);
      return h;
    });
    expect(played).toEqual(['a.mp3']);
    handles[0]!.end();
    await Promise.resolve();
    await Promise.resolve();
    expect(played).toEqual(['a.mp3', 'b.mp3']);
    handles[1]!.end();
    await Promise.resolve();
    await Promise.resolve();
    handles[2]!.end();
    await clip.done;
    expect(played).toEqual(['a.mp3', 'b.mp3', 'c.mp3']);
  });

  it('starts the next piece at once when a piece says it is nearly over', async () => {
    const played: string[] = [];
    let near!: () => void;
    const first: ClipHandle = { done: new Promise(() => undefined), nearEnd: new Promise<void>((r) => (near = r)), stop: () => undefined };
    playStitched(['a.mp3', 'b.mp3'], (url) => {
      played.push(url);
      return played.length === 1 ? first : handle();
    });
    near();
    await Promise.resolve();
    await Promise.resolve();
    expect(played).toEqual(['a.mp3', 'b.mp3']);
  });

  it('falls back to the browser voice for the whole line when a piece will not play', async () => {
    const spoken: string[] = [];
    const speaker = createSpeaker({
      region: { append: () => undefined },
      synth: { speak: (u) => spoken.push((u as { text: string }).text), cancel: () => undefined },
      makeUtterance: (text) => ({ text }),
      clips: () => ['a.mp3', 'b.mp3'],
      playClip: (url) => ({ stop: () => undefined, done: url === 'a.mp3' ? Promise.resolve() : Promise.reject(new Error('missing')) }),
    });
    speaker.say('Not that one. 11.', { aloud: true, volume: 1 });
    await new Promise((r) => setTimeout(r, 20));
    expect(spoken).toEqual(['Not that one. 11.']);
  });
});

describe('the manifest plays a line made of pieces', () => {
  const manifest = {
    version: 1 as const,
    lines: { 'Early.': { file: 'voice/early.mp3', ms: 700 } },
    pieces: {
      'Not that one': { file: 'voice/p-not-that-one.mp3', ms: 900 },
      '11': { file: 'voice/p-11.mp3', ms: 500 },
      'is not a multiple of': { file: 'voice/p-is-not-a-multiple-of.mp3', ms: 1200 },
      '3': { file: 'voice/p-3.mp3', ms: 400 },
    },
    grunts: {},
  };

  it('prefers a whole recording, then pieces, then the fallback', () => {
    const clips = createVoiceClips({ fallback: () => 'voice/fallback.mp3' });
    clips.use(manifest);
    expect(clips.lookup('Early.')).toBe('voice/early.mp3');
    expect(clips.lookup('Not that one. 11 is not a multiple of 3.')).toEqual([
      'voice/p-not-that-one.mp3',
      'voice/p-11.mp3',
      'voice/p-is-not-a-multiple-of.mp3',
      'voice/p-3.mp3',
    ]);
    expect(clips.lookup('Something unknown.')).toBe('voice/fallback.mp3');
  });

  it('counts the real length of the pieces, less the overlap, in every wait on words', () => {
    const clips = createVoiceClips();
    clips.use(manifest);
    const text = 'Not that one. 11 is not a multiple of 3.';
    const total = 900 + 500 + 1200 + 400 - 3 * STITCH_OVERLAP_MS;
    expect(speechMs(text, 1)).toBeGreaterThanOrEqual(total);
    expect(speechMs(text, 2)).toBeCloseTo(Math.max(400 + 65 * text.length, total) / 2, 5);
    setClipDurations({});
  });

  it('an older manifest with no pieces still loads', () => {
    const clips = createVoiceClips();
    clips.use({ version: 1, lines: {}, grunts: {} });
    expect(clips.lookup('Hello.')).toBeUndefined();
  });
});
