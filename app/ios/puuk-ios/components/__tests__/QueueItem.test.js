import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ActionSheetIOS, StyleSheet, TouchableOpacity } from 'react-native';
import QueueItem from '../QueueItem';
import { palette } from '../../shared/theme';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));
jest.mock('../../shared/media/CoverImage', () => 'CoverImage');
// The row itself is the shared TrackCard; render its menu control so the
// queue handle stays testable.
jest.mock('../../shared/components/TrackCard', () => {
  const { View } = require('react-native');
  return (props) => (
    <View testID="queue-track-card" {...props}>
      {props.menuControl}
    </View>
  );
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    GestureDetector: ({ children }) => <View>{children}</View>,
    Gesture: {
      Pan: () => {
        const gesture = {
          activeOffsetY: () => gesture,
          onStart: () => gesture,
          onUpdate: () => gesture,
          onEnd: () => gesture,
          onFinalize: () => gesture,
        };
        return gesture;
      },
    },
  };
});
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = require('react-native');
  return ({ children, renderRightActions }) => (
    <View>
      {children}
      {renderRightActions?.()}
    </View>
  );
});
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    ReduceMotion: { System: 'system' },
    useSharedValue: (value) => React.useRef({ value }).current,
    useAnimatedStyle: (factory) => factory(),
    withSpring: (value) => value,
    withTiming: (value) => value,
    cancelAnimation: () => {},
    runOnJS: (fn) => fn,
  };
});

describe('QueueItem', () => {
  const item = {
    id: 'q-1',
    title: 'Resonance',
    artist: 'Home',
    coverArt: 'https://puuk.app/cover/1',
    queueOrigin: 'manual',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const renderItem = async (props = {}) => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <QueueItem
          item={item}
          rowHeight={70}
          dragScroll={{ value: 0 }}
          onPress={jest.fn()}
          onRemove={jest.fn()}
          onMove={jest.fn()}
          onDragStart={jest.fn()}
          onDragUpdate={jest.fn()}
          onDragEnd={jest.fn()}
          {...props}
        />,
      );
    });
    return renderer;
  };

  test('renders the row as an upcoming TrackCard with theme danger swipe and a dark action sheet', async () => {
    const actionSheetSpy = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});
    const onRemove = jest.fn();
    const renderer = await renderItem({ onRemove });

    const card = renderer.root.findByProps({ testID: 'queue-track-card' });
    expect(card.props.upcoming).toBe(true);
    expect(card.props.meta).toBeTruthy();
    expect(card.props.swipeRemove.color).toBe(palette.danger);
    expect(card.props.swipeRemove.onPress).toBe(onRemove);

    const handleIcon = renderer.root
      .findAllByType('Ionicons')
      .find((icon) => icon.props.name === 'reorder-three-outline');
    expect(handleIcon.props.color).toBe(palette.textSecondary);

    const handleBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.props.accessibilityLabel === 'Actions for Resonance');
    await act(async () => {
      handleBtn.props.onPress();
    });
    expect(actionSheetSpy).toHaveBeenCalledWith(
      expect.objectContaining({ userInterfaceStyle: 'dark' }),
      expect.any(Function),
    );

    await act(async () => renderer.unmount());
  });

  test('lifts the dragged row with the theme glass highlight', async () => {
    const renderer = await renderItem({ dragging: true });
    const highlight = renderer.root
      .findAll((node) => node.props?.pointerEvents === 'none' && node.props?.style)
      .map((node) => StyleSheet.flatten(node.props.style))
      .find((style) => style.backgroundColor === palette.glassBorder);
    expect(highlight).toBeTruthy();
    await act(async () => renderer.unmount());
  });
});
