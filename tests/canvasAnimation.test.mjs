import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animateCanvas } from '../src/canvasAnimation.ts';

test('canvas sleeps at rest, offscreen, unfocused and after interaction; cleans up', () => {
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  let now = 0;
  let id = 0;
  let intersect;
  let draws = 0;
  let focused = true;
  const frames = new Map();
  const canvas = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => focused });
  const media = Object.assign(new EventTarget(), { matches: false });
  const win = Object.assign(new EventTarget(), { matchMedia: () => media });
  const mocks = {
    window: win, document: doc, performance: { now: () => now },
    requestAnimationFrame: callback => { frames.set(++id, callback); return id; },
    cancelAnimationFrame: key => frames.delete(key),
    IntersectionObserver: class {
      constructor(callback) { intersect = value => callback([{ isIntersecting: value }]); }
      observe() {}
      disconnect() {}
    },
  };
  for (const [key, value] of Object.entries(mocks)) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const step = time => {
    now = time;
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(time));
  };
  try {
    animateCanvas(canvas, () => draws++, false)();
    assert.equal(draws, 1);
    assert.equal(frames.size, 0);
    const stop = animateCanvas(canvas, () => draws++, true, true);
    assert.equal(frames.size, 0);
    intersect(true);
    step(40);
    assert.equal(draws, 3);
    step(45);
    assert.equal(draws, 3, 'limits frame rate');
    intersect(false);
    assert.equal(frames.size, 0);
    intersect(true);
    focused = false;
    win.dispatchEvent(new Event('blur'));
    assert.equal(frames.size, 0);
    focused = true;
    win.dispatchEvent(new Event('focus'));
    assert.equal(frames.size, 1);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    assert.equal(frames.size, 0);
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    step(2100);
    assert.equal(frames.size, 0, 'parked pointer does not keep animating');
    canvas.dispatchEvent(new Event('pointermove'));
    assert.equal(frames.size, 1);
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    assert.equal(frames.size, 0);
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    stop();
    canvas.dispatchEvent(new Event('pointermove'));
    win.dispatchEvent(new Event('focus'));
    assert.equal(frames.size, 0, 'cleanup removes wake-up listeners');
  } finally {
    for (const key of Object.keys(mocks)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  }
});
