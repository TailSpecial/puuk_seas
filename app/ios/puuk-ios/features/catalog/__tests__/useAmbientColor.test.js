import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AMBIENT_REST_DELAY_MS, useAmbientColor } from '../useAmbientColor';

const ACCENT = '#8B7CFF';
let color;
function Probe(props) {
  color = useAmbientColor({ accentColor: ACCENT, ...props });
  return null;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a playing cover without hue leaves the accent in place', () => {
  act(() => {
    TestRenderer.create(<Probe coverColor='#7A7A7A' isPlaying />);
  });
  expect(color).toBe(ACCENT);
});

test('nothing loaded rests on the accent from the first frame', () => {
  act(() => {
    TestRenderer.create(<Probe coverColor={null} isPlaying={false} />);
  });
  expect(color).toBe(ACCENT);
});

test('pausing returns to the accent only after the rest delay', () => {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(<Probe coverColor='#2463EB' isPlaying />);
  });
  expect(color).toBe('#2463EB');
  act(() => renderer.update(<Probe coverColor='#2463EB' isPlaying={false} />));
  act(() => jest.advanceTimersByTime(AMBIENT_REST_DELAY_MS - 1));
  expect(color).toBe('#2463EB');
  act(() => jest.advanceTimersByTime(1));
  expect(color).toBe(ACCENT);
});
