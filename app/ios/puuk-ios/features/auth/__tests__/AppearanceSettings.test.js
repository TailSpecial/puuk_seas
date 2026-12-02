import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, Text, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import {
  ACCENT_PRESETS,
  GlassSurface,
  ThemeProvider,
} from '../../../shared/theme';
import { getSettings, t } from '../../../shared/storage/settings';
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
