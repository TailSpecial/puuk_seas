import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import { BlurView } from 'expo-blur';
import {
  ACCENT_PRESETS,
  GlassSurface,
  ThemeProvider,
} from '../../../shared/theme';
import * as settings from '../../../shared/storage/settings';
import { getSettings, t, updateSetting } from '../../../shared/storage/settings';
import AppearanceSettings from '../AppearanceSettings';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn() }));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));

test('updates the live preview, radio selections and Russian material hints', async () => {
  let tree;
  let notifyAccessibility;
  jest
    .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((event, callback) => {
      if (event === 'reduceTransparencyChanged') notifyAccessibility = callback;
      return { remove: jest.fn() };
    });
  try {
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <AppearanceSettings lang="ru" />
        </ThemeProvider>,
      );
    });
    const radio = (label) =>
      tree.root
        .findAllByType(TouchableOpacity)
        .find(
          ({ props }) =>
            props.accessibilityRole === 'radio' &&
            props.accessibilityLabel === label,
        );
    const hasText = (key) =>
      tree.root
        .findAllByType(Text)
        .some(({ props }) => props.children === t(key, 'ru'));
    for (const { labelKey } of ACCENT_PRESETS)
      expect(radio(t(labelKey, 'ru'))).toBeDefined();
    expect(radio('Коралл').props.accessibilityState.selected).toBe(true);
    expect(hasText('liquidUsesFrosted')).toBe(true);
    await act(async () => radio('Мята').props.onPress());
    expect(getSettings().accentColor).toBe('#4FE3C1');
    expect(radio('Мята').props.accessibilityState.selected).toBe(true);
    expect(radio('Коралл').props.accessibilityState.selected).toBe(false);
    const preview = () => tree.root.findByType(GlassSurface);
    expect(preview().props.variant).toBe('chrome');
    expect(preview().props.tintColor).toBeUndefined();
    await act(async () =>
      tree.root
        .findByProps({ accessibilityLabel: t('miniPlayerCoverTint', 'ru') })
        .props.onValueChange(true),
    );
    expect(getSettings().miniPlayerCoverTint).toBe(true);
    expect(preview().props.tintColor).toBeTruthy();
    await act(async () => radio('Сплошное').props.onPress());
    expect(preview().findAllByType(BlurView)).toHaveLength(0);
    expect(radio('Сплошное').props.accessibilityState.selected).toBe(true);
    await act(async () => notifyAccessibility(true));
    expect(hasText('reducedUsesSolid')).toBe(true);
    expect(hasText('liquidUsesFrosted')).toBe(false);
    await act(async () => radio('Матовое').props.onPress());
    expect(getSettings().glassMaterial).toBe('frosted');
    expect(preview().findAllByType(BlurView)).toHaveLength(0);
    await act(async () => notifyAccessibility(false));
    expect(preview().findByType(BlurView).props.tint).toBe(
      'systemChromeMaterialDark',
    );
  } finally {
    if (tree) await act(async () => tree.unmount());
    jest.restoreAllMocks();
  }
});

test('renders Home background options, updates setting on Silk selection, and shows Reduce Motion note', async () => {
  await updateSetting('homeBackground', 'lava');
  const updateSpy = jest.spyOn(settings, 'updateSetting');
  let notifyReduceMotion;
  jest
    .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((event, callback) => {
      if (event === 'reduceMotionChanged') notifyReduceMotion = callback;
      return { remove: jest.fn() };
    });

  let tree;
  try {
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <AppearanceSettings lang="en" />
        </ThemeProvider>,
      );
    });

    const radio = (label) =>
      tree.root
        .findAllByType(TouchableOpacity)
        .find(
          ({ props }) =>
            props.accessibilityRole === 'radio' &&
            props.accessibilityLabel === label,
        );
    const hasText = (key) =>
      tree.root
        .findAllByType(Text)
        .some(({ props }) => props.children === t(key, 'en'));

    expect(hasText('homeBackground')).toBe(true);
    expect(hasText('homeBackgroundHint')).toBe(true);
    expect(hasText('homeBackgroundStill')).toBe(false);

    const lavaRadio = radio('Lava');
    const silkRadio = radio('Silk');
    const wavesRadio = radio('Waves');
    expect(lavaRadio).toBeDefined();
    expect(silkRadio).toBeDefined();
    expect(wavesRadio).toBeDefined();
    expect(lavaRadio.props.accessibilityState).toEqual({ selected: true });
    expect(silkRadio.props.accessibilityState).toEqual({ selected: false });
    expect(wavesRadio.props.accessibilityState).toEqual({ selected: false });

    // Every static 60x40 (radius 10) preview swatch is rendered.
    for (const mode of ['lava', 'silk', 'waves']) {
      const swatch = tree.root.findByProps({
        testID: `home-background-preview-${mode}`,
      });
      const flat = StyleSheet.flatten(swatch.props.style);
      expect(flat.width).toBe(60);
      expect(flat.height).toBe(40);
      expect(flat.borderRadius).toBe(10);
    }

    // Selecting Silk calls updateSetting('homeBackground', 'silk') and updates radio state.
    await act(async () => silkRadio.props.onPress());
    expect(updateSpy).toHaveBeenCalledWith('homeBackground', 'silk');
    expect(getSettings().homeBackground).toBe('silk');
    expect(radio('Silk').props.accessibilityState).toEqual({ selected: true });
    expect(radio('Lava').props.accessibilityState).toEqual({ selected: false });

    await act(async () => radio('Waves').props.onPress());
    expect(updateSpy).toHaveBeenCalledWith('homeBackground', 'waves');
    expect(getSettings().homeBackground).toBe('waves');
    expect(radio('Waves').props.accessibilityState).toEqual({ selected: true });
    expect(radio('Silk').props.accessibilityState).toEqual({ selected: false });

    // Enabling Reduce Motion shows the stillness note.
    await act(async () => notifyReduceMotion(true));
    expect(hasText('homeBackgroundStill')).toBe(true);

    await act(async () => notifyReduceMotion(false));
    expect(hasText('homeBackgroundStill')).toBe(false);
  } finally {
    if (tree) await act(async () => tree.unmount());
    await updateSetting('homeBackground', 'lava');
    jest.restoreAllMocks();
  }
});
