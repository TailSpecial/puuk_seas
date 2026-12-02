import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import TrackContextMenuModal from '../TrackContextMenuModal';
import {
  GlassSurface,
  motion,
  palette,
  radii,
  typography,
} from '../../theme';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

const sampleTrack = {
  id: 'track-1',
  title: 'Midnight City',
  artist: 'M83',
};

describe('TrackContextMenuModal', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renders GlassSurface sheet with grabber, scrim, 44pt+ items, hairline dividers, and motion.spring', async () => {
    const springSpy = jest.spyOn(Animated, 'spring');
    const onClose = jest.fn();
    const onPlayNext = jest.fn();
    const onAddToPlaylist = jest.fn();
    const onEditTrack = jest.fn();

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <TrackContextMenuModal
          visible={true}
          track={sampleTrack}
          onClose={onClose}
          onPlayNext={onPlayNext}
          onAddToPlaylist={onAddToPlaylist}
          onEditTrack={onEditTrack}
        />,
      );
    });

    const sheet = renderer.root.findByProps({
      testID: 'track-context-menu-sheet',
    });
    expect(sheet.type).toBe(GlassSurface);
    expect(sheet.props.variant).toBe('panel');
    expect(sheet.props.radius).toBe(radii.xl);
    expect(renderer.root.findByProps({ testID: 'sheet-grabber' })).toBeTruthy();

    expect(springSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        ...motion.spring,
        toValue: 0,
        useNativeDriver: true,
      }),
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    expect(buttons.length).toBe(3);
    for (const button of buttons) {
      expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(44);
      expect(button.props.accessibilityRole).toBe('button');
    }

    const playNextLabel = renderer.root
      .findAllByType(Text)
      .find((node) => node.props.children === 'Play Next');
    expect(StyleSheet.flatten(playNextLabel.props.style)).toMatchObject({
      fontSize: typography.body.fontSize,
      color: palette.textPrimary,
    });

    await act(async () => {
      buttons[0].props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onPlayNext).toHaveBeenCalledWith(sampleTrack);

    await act(async () => renderer.unmount());
  });

  test('uses fade without spring translation when Reduce Motion is enabled', async () => {
    const springSpy = jest.spyOn(Animated, 'spring');
    const timingSpy = jest.spyOn(Animated, 'timing');
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <TrackContextMenuModal
          visible={false}
          track={sampleTrack}
          onClose={jest.fn()}
          onAddToPlaylist={jest.fn()}
          onEditTrack={jest.fn()}
        />,
      );
    });

    springSpy.mockClear();
    timingSpy.mockClear();

    await act(async () => {
      renderer.update(
        <TrackContextMenuModal
          visible={true}
          track={sampleTrack}
          onClose={jest.fn()}
          onAddToPlaylist={jest.fn()}
          onEditTrack={jest.fn()}
        />,
      );
    });

    expect(springSpy).not.toHaveBeenCalled();
    expect(timingSpy).toHaveBeenCalled();
    await act(async () => renderer.unmount());
  });
});
