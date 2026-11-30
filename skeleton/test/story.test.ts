import { describe, expect, it } from 'vitest';
import { STORY_DOUBLE_PRESS_MS, STORY_GAP_MS, STORY_PATIENCE, STORY_SCENE_GAP_MS, STORY_STUCK_MS, createKit, createStory, type StoryLine } from '../src';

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

const lines: StoryLine[] = [{ type: 'a', scene: 'one' }, { type: 'b', scene: 'one' }, { type: 'c', scene: 'two' }];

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
    expect(said).toEqual(['a', 'b']); // the end of a scene is a longer pause
    story.tick(2000 + STORY_GAP_MS + 3000 + STORY_SCENE_GAP_MS);
    expect(said).toEqual(['a', 'b', 'c']);
  });

  it('pauses between sentences for a natural breath, longer between scenes', () => {
    expect(STORY_GAP_MS).toBeGreaterThanOrEqual(400);
    expect(STORY_GAP_MS).toBeLessThanOrEqual(700);
    expect(STORY_SCENE_GAP_MS).toBeGreaterThan(STORY_GAP_MS);
  });

  it('never moves on while the line is still being spoken, however long it takes', () => {
    const state = { speaking: false };
    const { story, said } = player({ a: 1000 }, state);
    story.start(lines, 0);
    state.speaking = true;
    story.tick(100);
    story.tick(1000 + STORY_GAP_MS + 1);
    story.tick(2500);
    expect(said).toEqual(['a']);
    state.speaking = false;
    story.tick(2600);
    expect(said).toEqual(['a']); // the breath after the sentence, from when the voice stopped
    story.tick(2600 + STORY_GAP_MS);
    expect(said).toEqual(['a', 'b']);
  });

  it('a second press within a second skips the rest of the scene; a single press only the sentence', () => {
    const { story, said } = player({});
    story.start(lines, 0);
    expect(story.skip(100)).toBe(true);
    expect(said).toEqual(['a', 'b']);
    expect(story.skip(100 + STORY_DOUBLE_PRESS_MS - 1)).toBe(true);
    expect(said).toEqual(['a', 'b', 'c']);
    const two = player({});
    two.story.start(lines, 0);
    two.story.skip(100);
    two.story.skip(100 + STORY_DOUBLE_PRESS_MS + 500); // too late to count as a second press
    expect(two.said).toEqual(['a', 'b', 'c']);
    expect(two.story.active()).toBe(true);
  });

  it('a press that ends a scene never lets the next quick press skip the new scene', () => {
    const { story, said } = player({});
    story.start([{ type: 'a', scene: 'one' }, { type: 'b', scene: 'two' }, { type: 'c', scene: 'two' }, { type: 'd', scene: 'three' }], 0);
    story.skip(100); // a was the whole of scene one: now b, in scene two
    story.skip(200); // only b, not the rest of scene two
    expect(said).toEqual(['a', 'b', 'c']);
    story.skip(300); // a second press inside scene two: the rest of it
    expect(said).toEqual(['a', 'b', 'c', 'd']);
  });

  it('Escape skips the scene; the view tells the game which panel to draw', () => {
    const { story, said } = player({});
    story.start([{ type: 'a', scene: 's', panel: 'p1' }, { type: 'b', scene: 's', panel: 'p2' }, { type: 'c', scene: 't', panel: 'p3' }], 0);
    expect(story.view()).toMatchObject({ line: { panel: 'p1' }, indexInScene: 0, sceneLines: 2, sceneAt: 0 });
    story.skip(10);
    expect(story.view()).toMatchObject({ line: { panel: 'p2' }, indexInScene: 1, sceneAt: 0, lineAt: 10 });
    story.skipScene(5000);
    expect(said).toEqual(['a', 'b', 'c']);
    expect(story.view()).toMatchObject({ line: { panel: 'p3' }, sceneAt: 5000 });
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

  it('moves on early once the voice has been heard to start and stop, after the pause', () => {
    const state = { speaking: false };
    const { story, said } = player({ a: 10_000 }, state);
    story.start(lines, 0);
    state.speaking = true;
    story.tick(500);
    state.speaking = false;
    story.tick(600);
    story.tick(600 + STORY_GAP_MS);
    expect(said).toEqual(['a', 'b']);
  });

  it('never waits for ever on a voice that will not stop', () => {
    const state = { speaking: true };
    const { story, said } = player({ a: 1000 }, state);
    story.start(lines, 0);
    story.tick(900);
    expect(said).toEqual(['a']);
    story.tick(1000 * STORY_PATIENCE + STORY_STUCK_MS - 1);
    expect(said).toEqual(['a']);
    story.tick(1000 * STORY_PATIENCE + STORY_STUCK_MS + 1);
    expect(said).toEqual(['a', 'b']);
  });

  it('a line said again is waited for before the next one', () => {
    const { story, said } = player({ a: 1000 });
    story.start(lines, 0);
    story.hold(900, 4000);
    story.tick(1500);
    expect(said).toEqual(['a']);
    story.tick(4901);
    story.tick(4901 + STORY_GAP_MS);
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
