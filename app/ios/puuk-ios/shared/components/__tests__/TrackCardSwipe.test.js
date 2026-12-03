import React from 'react';
import { Pressable, Text, View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import TrackCardSwipe from '../TrackCardSwipe';
import { actionGeometry, releaseLevel, SWIPE_DIAMETER, SWIPE_INSET, visibleTravel } from '../trackSwipeMotion';
import 'react-native-gesture-handler/jestSetup';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: 'GestureDetector',
}));
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true, default: { View, createAnimatedComponent: (component) => component },
    useSharedValue: (value) => React.useRef({ value }).current,
    useAnimatedStyle: (style) => style(),
    useDerivedValue: (compute) => ({ get value() { return compute(); } }),
    useAnimatedReaction: jest.fn(),
    runOnJS: (callback) => callback,
    cancelAnimation: jest.fn(),
    withSpring: (target, config, done) => { done?.(true); return target; },
  };
});

// Measured centers in the 640 px recording, normalized to Puuk's 68 pt row.
it.each([
  [3, 330, 579], [3, 360, 563], [3, 398, 497], [3, 440, 384], [3, 491, 209],
  [2, 255, 76], [2, 321, 108], [2, 495, 431],
])('keeps the primary glyph on its recorded path (%i actions, %i px travel)', (count, drag, center) => {
  const scale = 68 / 129;
  const { iconShift } = actionGeometry(drag * scale, count, 640 * scale);
  const fromEdge = SWIPE_INSET + SWIPE_DIAMETER / 2 + iconShift;
  const expected = count === 3 ? 640 - center : center;
  expect(Math.abs(fromEdge - expected * scale)).toBeLessThan(5);
});

it('resolves a closing flick without opening actions on the other side', () => {
  expect(releaseLevel(-42, 700, 2, 3)).toBe(0);
  expect(releaseLevel(42, -700, 2, 3)).toBe(0);
  expect(releaseLevel(120, 0, 0, 1)).toBe(0);
});

it('tracks the finger through the buttons and progressively resists overdrag on either side', () => {
  for (const side of [-1, 1]) {
    const at = (distance) => side * visibleTravel(side * distance, 340, 2, 3);
    expect(at(174)).toBe(174);
    expect(at(290)).toBeGreaterThan(at(260));
    expect(at(320) - at(290)).toBeLessThan(at(290) - at(260));
    expect(at(320)).toBeLessThan(340 * 0.77);
  }
  expect(visibleTravel(80, 340, 0, 1)).toBe(0);
});

it('keeps commands tap-only through a short swipe, cancellation, reversal and full swipe', async () => {
  const action = (name) => ({ icon: 'list', label: name, caption: name, color: '#555', onPress: jest.fn() });
  const next = action('Next');
  const like = action('Favorite');
  const playlist = action('Playlist');
  const ref = React.createRef();
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <TrackCardSwipe ref={ref} leading={[like, playlist]} trailing={[next, playlist, like]}>
        <Text>Track</Text>
      </TrackCardSwipe>,
    );
  });
  const handlers = tree.root.findByType('GestureDetector').props.gesture.handlers;
  const active = () => tree.root.findAllByType(Pressable.type ?? Pressable).filter(button => !button.props.disabled);
  async function swipe(travel, success = true) {
    await act(async () => {
      handlers.onStart({ translationX: 0 });
      handlers.onUpdate({ translationX: travel });
      handlers.onEnd({ velocityX: 0 }, success);
    });
  }
  await act(async () => {
    tree.root.findAllByType(View).find(node => node.props.onLayout)
      .props.onLayout({ nativeEvent: { layout: { width: 340 } } });
  });
  expect(ref.current.close()).toBe(false);
  await swipe(-60);
  expect(active().map(button => button.props.accessibilityLabel)).toEqual(['Next']);
  await swipe(160, false);
  expect(active().map(button => button.props.accessibilityLabel)).toEqual(['Next']);
  await swipe(500);
  expect(active().map(button => button.props.accessibilityLabel)).toEqual(['Favorite', 'Playlist']);
  await swipe(-600);
  expect(active().map(button => button.props.accessibilityLabel)).toEqual(['Next', 'Playlist', 'Favorite']);
  for (const command of [next, like, playlist]) expect(command.onPress).not.toHaveBeenCalled();
  const tap = active()[0].props.onPress;
  await act(async () => { tap(); tap(); });
  expect(next.onPress).toHaveBeenCalledTimes(1);
  expect(active()).toHaveLength(0);
  expect(ref.current.close()).toBe(false);
  await act(async () => tree.unmount());
});
