import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Image, StyleSheet, View } from 'react-native';
import { withTiming } from 'react-native-reanimated';
import GenrePillTransition from '../GenrePillTransition';

jest.mock('react-native-worklets', () => ({ scheduleOnRN: (run, id) => run(id) }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View, Image: require('react-native').Image },
  cancelAnimation: jest.fn(),
  Easing: { bezier: jest.fn(), inOut: jest.fn(), out: jest.fn() },
  Extrapolation: { CLAMP: 'clamp' },
  interpolate: jest.fn(() => 0),
  useAnimatedStyle: fn => fn(),
  useDerivedValue: fn => ({ get: fn }),
  useSharedValue: initial => ({ get: () => initial, set: jest.fn() }),
  withTiming: jest.fn(),
}));

test('lays out the pill at its original position before starting expansion', () => {
  const origin = { x: 28, y: 170, width: 100, height: 142 };
  const transition = { id: 1, item: { id: 'electronic' }, origin, width: 390, height: 720 };
  const onCovered = jest.fn();
  jest.useFakeTimers();
  let tree;
  try {
    act(() => {
      tree = TestRenderer.create(
        <GenrePillTransition transition={transition} onCovered={onCovered} onDismissed={jest.fn()} />,
      );
    });
    const [overlay, clip] = tree.root.findAllByType(View);
    expect(StyleSheet.flatten(clip.props.style)).toMatchObject({
      left: 28, top: 170, width: 100, height: 142, borderRadius: 50,
    });
    expect(withTiming).not.toHaveBeenCalled();

    act(() => {
      overlay.props.onLayout();
      overlay.props.onLayout();
      jest.advanceTimersToNextFrame();
    });
    expect(withTiming).toHaveBeenCalledTimes(1);
    expect(onCovered).not.toHaveBeenCalled();
    const [, , complete] = withTiming.mock.calls[0];
    act(() => complete(true));
    expect(onCovered).toHaveBeenCalledWith(1);
  } finally {
    act(() => tree?.unmount());
    jest.useRealTimers();
  }
});

test('covers the genre page before returning and then shrinks towards the original pill', () => {
  const origin = { x: 28, y: 170, width: 100, height: 142 };
  const transition = { id: 2, item: { id: 'electronic' }, origin, width: 390, height: 720, closing: true };
  const onCovered = jest.fn();
  const onDismissed = jest.fn();
  const screen = reveal => (
    <GenrePillTransition transition={{ ...transition, reveal }} onCovered={onCovered} onDismissed={onDismissed} />
  );
  withTiming.mockClear();
  jest.useFakeTimers();
  let tree;
  try {
    act(() => { tree = TestRenderer.create(screen(false)); });
    const [overlay, clip] = tree.root.findAllByType(View);
    expect(StyleSheet.flatten(clip.props.style)).toMatchObject({
      left: 0, top: 0, width: 390, height: 720, borderRadius: 0, opacity: 0,
    });
    act(() => {
      overlay.props.onLayout();
      jest.advanceTimersToNextFrame();
    });
    expect(withTiming).not.toHaveBeenCalled();
    act(() => {
      tree.root.findAllByType(Image).find(image => image.props.onLoad).props.onLoad();
      jest.advanceTimersToNextFrame();
    });
    expect(withTiming).toHaveBeenCalledTimes(1);
    act(() => withTiming.mock.calls[0][2](true));
    expect(onCovered).toHaveBeenCalledWith(2);
    expect(onDismissed).not.toHaveBeenCalled();

    act(() => tree.update(screen(true)));
    act(() => jest.advanceTimersToNextFrame());
    expect(withTiming.mock.calls[1][0]).toBe(0);
    act(() => withTiming.mock.calls[1][2](true));
    expect(onDismissed).toHaveBeenCalledWith(2);
  } finally {
    act(() => tree?.unmount());
    jest.useRealTimers();
  }
});
