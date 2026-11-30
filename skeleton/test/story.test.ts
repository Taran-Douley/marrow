import { describe, expect, it } from 'vitest';
import { STORY_GAP_MS, createKit, createStory, type StoryLine } from '../src';

// The story player: lines in turn, each skippable with one press, each said again on request, never waiting for ever.

function player(estimates: Record<string, number>, state = { speaking: false }) {
  const said: string[] = [];
  let stops = 0;
  const story = createStory({
    say: (line) => {
      said.push(line.type);
      return estimates[line.type] ?? 1000;
    },
    speaking: () => state.speaking,
    stop: () => void (stops += 1),
  });
  return { story, said, state, stops: () => stops };
}

const lines: StoryLine[] = [{ type: 'a' }, { type: 'b' }, { type: 'c' }];

describe('the story player', () => {
  it('says each line in turn, when the one before has had its time', () => {
    const { story, said } = player({ a: 2000, b: 3000, c: 1000 });
    story.start(lines, 0);
    expect(said).toEqual(['a']);
    story.tick(1000);
    expect(said).toEqual(['a']);
    story.tick(2000 + STORY_GAP_MS);
    expect(said).toEqual(['a', 'b']);
    story.tick(2000 + STORY_GAP_MS + 3000 + STORY_GAP_MS);
    expect(said).toEqual(['a', 'b', 'c']);
  });

  it('one press skips the line being said and goes on to the next', () => {
    const { story, said, stops } = player({});
    story.start(lines, 0);
    expect(story.skip(100)).toBe(true);
    expect(said).toEqual(['a', 'b']);
    expect(stops()).toBeGreaterThan(1); // it stops what was being said before the next begins
    expect(story.skip(200)).toBe(true);
    expect(said).toEqual(['a', 'b', 'c']);
  });

  it('a press after the last line ends the story, runs onDone once, and is then not taken', () => {
    const { story } = player({});
    let done = 0;
    story.start([{ type: 'a' }], 0, () => (done += 1));
    expect(story.active()).toBe(true);
    expect(story.skip(10)).toBe(true);
    expect(done).toBe(1);
    expect(story.active()).toBe(false);
    expect(story.skip(20)).toBe(false);
    expect(done).toBe(1);
  });

  it('moves on early once the voice has been heard to start and stop', () => {
    const state = { speaking: false };
    const { story, said } = player({ a: 10_000 }, state);
    story.start(lines, 0);
    state.speaking = true;
    story.tick(500);
    state.speaking = false;
    story.tick(1200);
    expect(said).toEqual(['a', 'b']);
  });

  it('never waits for ever on a voice that will not stop', () => {
    const state = { speaking: true };
    const { story, said } = player({ a: 1000 }, state);
    story.start(lines, 0);
    story.tick(900);
    expect(said).toEqual(['a']);
    story.tick(2000 + STORY_GAP_MS + 1);
    expect(said).toEqual(['a', 'b']);
  });

  it('a line said again is waited for before the next one', () => {
    const { story, said } = player({ a: 1000 });
    story.start(lines, 0);
    story.hold(900, 4000);
    story.tick(1500);
    expect(said).toEqual(['a']);
    story.tick(4901);
    expect(said).toEqual(['a', 'b']);
  });

  it('cancel stops the story at once, with no onDone', () => {
    const { story, said } = player({});
    let done = 0;
    story.start(lines, 0, () => (done += 1));
    story.cancel();
    story.tick(99_999);
    expect(said).toEqual(['a']);
    expect(done).toBe(0);
    expect(story.active()).toBe(false);
  });

  it('an empty story is done at once', () => {
    const { story } = player({});
    let done = 0;
    story.start([], 0, () => (done += 1));
    expect(done).toBe(1);
    expect(story.active()).toBe(false);
  });
});

describe('story lines in the line script', () => {
  it('a character who always says a fixed line is named, so a recording is made in that voice', () => {
    const kit = createKit({
      characters: { narrator: {}, mabel: { name: 'Mabel' } },
      events: { 'story-a': { say: 'Hello, dear.', speaker: 'mabel', simple: { say: 'Hello.' }, caption: 'Hello, dear.' }, 'story-b': { say: 'A room.' } },
    });
    const script = kit.lineScript();
    expect(script.find((l) => l.text === 'Hello, dear.')).toMatchObject({ template: false, from: "event 'story-a', said by mabel" });
    expect(script.find((l) => l.text === 'Hello.')?.from).toContain('said by mabel');
    expect(script.find((l) => l.text === 'A room.')?.from).not.toContain('said by');
  });
});
