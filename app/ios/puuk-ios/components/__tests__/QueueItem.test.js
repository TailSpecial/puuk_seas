import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ActionSheetIOS, StyleSheet, Text, TouchableOpacity } from 'react-native';
import QueueItem from '../QueueItem';
import {
  DEFAULT_ACCENT,
  deriveAccent,
  palette,
  radii,
} from '../../shared/theme';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));
jest.mock('../../shared/media/CoverImage', () => 'CoverImage');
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

  test('uses theme tokens for typography, contrast, swipe danger icon, and dark action sheet', async () => {
    const actionSheetSpy = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});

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
          onPlayNext={jest.fn()}
          onDragStart={jest.fn()}
          onDragUpdate={jest.fn()}
          onDragEnd={jest.fn()}
        />,
      );
    });

    const title = renderer.root
      .findAllByType(Text)
      .find((node) => node.props.children === 'Resonance');
    expect(StyleSheet.flatten(title.props.style).color).toBe(palette.textPrimary);

    const cover = renderer.root.findByType('CoverImage');
    expect(StyleSheet.flatten(cover.props.style).borderRadius).toBe(radii.artwork);

    const icons = renderer.root.findAllByType('Ionicons');
    const trash = icons.find((icon) => icon.props.name === 'trash-outline');
    const handleIcon = icons.find(
      (icon) => icon.props.name === 'reorder-three-outline',
    );
    expect(trash.props.color).toBe(palette.danger);
    expect(handleIcon.props.color).toBe(palette.textSecondary);

    const handleBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.props.accessibilityLabel === 'Actions for Resonance');
    await act(async () => {
      handleBtn.props.onPress();
    });
    expect(actionSheetSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userInterfaceStyle: 'dark',
      }),
      expect.any(Function),
    );

    await act(async () => renderer.unmount());
  });

  test('highlights current track with theme accent and playing icon', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <QueueItem
          item={item}
          isCurrent={true}
          rowHeight={70}
          dragScroll={{ value: 0 }}
          onPress={jest.fn()}
          onRemove={jest.fn()}
          onMove={jest.fn()}
          onPlayNext={jest.fn()}
          onDragStart={jest.fn()}
          onDragUpdate={jest.fn()}
          onDragEnd={jest.fn()}
        />,
      );
    });

    const title = renderer.root
      .findAllByType(Text)
      .find((node) => node.props.children === 'Resonance');
    expect(StyleSheet.flatten(title.props.style).color).toBe(DEFAULT_ACCENT);

    const playingIcon = renderer.root
      .findAllByType('Ionicons')
      .find((icon) => icon.props.name === 'musical-notes');
    expect(playingIcon).toBeTruthy();
    expect(playingIcon.props.color).toBe(DEFAULT_ACCENT);

    const rowStyle = StyleSheet.flatten(renderer.root.children[0].props.style);
    expect(rowStyle.backgroundColor).toBe(deriveAccent(DEFAULT_ACCENT).accentSoft);

    await act(async () => renderer.unmount());
  });
});
