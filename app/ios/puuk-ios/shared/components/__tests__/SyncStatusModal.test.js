import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  Text,
} from 'react-native';
import SyncStatusModal from '../SyncStatusModal';
import {
  DEFAULT_ACCENT,
  GlassSurface,
  deriveAccent,
  motion,
  palette,
  radii,
} from '../../theme';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

describe('SyncStatusModal', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renders GlassSurface panel with palette.warning icons/items and theme accent retry CTA', async () => {
    const springSpy = jest.spyOn(Animated, 'spring');
    const onRetry = jest.fn();
    const onClose = jest.fn();

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <SyncStatusModal
          visible={true}
          onClose={onClose}
          onRetry={onRetry}
          isServerUnavailable={true}
          isNetworkError={false}
          errors={[
            { id: 'catalog', error: { message: 'Timeout', isTimeout: true } },
            { id: 'playlists', error: { message: '503' } },
          ]}
        />,
      );
    });

    const card = renderer.root.findByProps({ testID: 'sync-status-modal-card' });
    expect(card.type).toBe(GlassSurface);
    expect(card.props.variant).toBe('panel');
    expect(card.props.radius).toBe(radii.lg);

    const icons = renderer.root.findAllByType('Ionicons');
    expect(icons[0].props.name).toBe('cloud-offline-outline');
    expect(icons[0].props.color).toBe(palette.warning);
    expect(icons.slice(1).every((icon) => icon.props.color === palette.warning)).toBe(true);

    const retryBtn = renderer.root.findByProps({
      testID: 'sync-modal-retry-button',
    });
    expect(StyleSheet.flatten(retryBtn.props.style)).toMatchObject({
      backgroundColor: DEFAULT_ACCENT,
      minHeight: 48,
    });
    expect(StyleSheet.flatten(retryBtn.findByType(Text).props.style).color).toBe(
      deriveAccent(DEFAULT_ACCENT).onAccent,
    );

    const closeBtn = renderer.root.findByProps({
      testID: 'sync-modal-close-button',
    });
    expect(StyleSheet.flatten(closeBtn.props.style).minHeight).toBeGreaterThanOrEqual(44);

    expect(springSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        ...motion.springSnappy,
        useNativeDriver: true,
      }),
    );

    await act(async () => {
      retryBtn.props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => renderer.unmount());
  });

  test('uses fade without spring transform when Reduce Motion is enabled', async () => {
    const springSpy = jest.spyOn(Animated, 'spring');
    const timingSpy = jest.spyOn(Animated, 'timing');
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <SyncStatusModal
          visible={false}
          onClose={jest.fn()}
          onRetry={jest.fn()}
          isServerUnavailable={false}
          isNetworkError={true}
        />,
      );
    });

    springSpy.mockClear();
    timingSpy.mockClear();

    await act(async () => {
      renderer.update(
        <SyncStatusModal
          visible={true}
          onClose={jest.fn()}
          onRetry={jest.fn()}
          isServerUnavailable={false}
          isNetworkError={true}
        />,
      );
    });

    expect(springSpy).not.toHaveBeenCalled();
    expect(timingSpy).toHaveBeenCalled();
    await act(async () => renderer.unmount());
  });
});
