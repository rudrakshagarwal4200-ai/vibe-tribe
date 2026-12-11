import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VenueControls } from '../client/venue-controls.ts';
import { SHOWCASE } from '../shared/showcase.ts';

test('the public showcase respects opt-out and the shared clip end time', (t) => {
  class Clip {
    currentTime = 0;
    duration = 3;
    paused = true;
    onloadedmetadata?: () => void;
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() {}
    load() {}
  }
  const clips: Clip[] = [];
  const context = { fillRect() {}, fillText() {} };
  const elements = {
    document: { createElement(tag: string) {
      if (tag === 'canvas') return { getContext: () => context };
      assert.equal(tag, 'audio');
      const clip = new Clip();
      clips.push(clip);
      return clip;
    } },
    HTMLVideoElement: class {},
  };
  for (const [name, value] of Object.entries(elements)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  let click: (event: unknown) => void;
  const root = { addEventListener(type: string, listener: typeof click) {
    if (type === 'click') click = listener;
  } };
  const controls = new VenueControls(root as unknown as HTMLElement, String);
  const button = { dataset: { venue: 'media' }, setAttribute() {} };
  const toggle = () => click({ target: { closest: () => button } });
  const starts = 100_000;
  controls.state = { type: 'island-state', starts, groups: [], slides: [
    { kind: 'audio', url: 'https://media.example.com/clip.mp3', seconds: 10 },
  ] };
  controls.update(starts, SHOWCASE);
  assert.equal(clips.length, 0, 'a visitor must opt in before any clip loads');
  toggle();
  controls.update(starts + 1_000, SHOWCASE);
  clips[0].onloadedmetadata!();
  assert.equal(clips[0].currentTime, 1);
  assert.equal(clips[0].paused, false);
  toggle();
  assert.equal(clips[0].paused, true, 'Stop must take effect even before the next frame');
  controls.update(starts + 2_000, { ...SHOWCASE, y: 0 });
  toggle();
  controls.update(starts + 5_000, SHOWCASE);
  clips[1].onloadedmetadata!();
  assert.equal(clips[1].currentTime, 3);
  assert.equal(clips[1].paused, true, 'a late arrival must not restart a clip that has ended');
  controls.update(starts + 10_000, SHOWCASE);
  clips[2].onloadedmetadata!();
  assert.equal(clips[2].currentTime, 0);
  assert.equal(clips[2].paused, false, 'the next scheduled loop starts normally');
});
