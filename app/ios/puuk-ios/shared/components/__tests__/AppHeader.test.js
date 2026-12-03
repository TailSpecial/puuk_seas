import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
} from 'react-native';
import AppHeader from '../AppHeader';
import SyncHeaderIndicator from '../SyncHeaderIndicator';
import {
  DEFAULT_ACCENT,
  GlassSurface,
  ThemeProvider,
  palette,
  typography,
} from '../../theme';

let mockSettings = {
  accentColor: '#FFDAB9',
  glassMaterial: 'liquid',
  miniPlayerCoverTint: false,
  language: 'ru',
};

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('expo-blur', () => ({
  BlurView: 'BlurView',
}));

jest.mock('../../storage/settings', () => ({
  getSettings: jest.fn(() => ({ ...mockSettings })),
  addSettingsListener: jest.fn(() => () => {}),
}));

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: {
      View,
    },
    useSharedValue: (init) => ({ value: init }),
    useAnimatedStyle: (fn) => fn(),
    useReducedMotion: () => false,
    ReduceMotion: { System: 'system' },
    withTiming: (to) => to,
    interpolate: (val, input, output) => output[0],
    Easing: {
      out: () => {},
      cubic: () => {},
    },
  };
});

describe('AppHeader with SyncHeaderIndicator integration', () => {
  beforeEach(() => {
    mockSettings = {
      accentColor: '#FFDAB9',
      glassMaterial: 'liquid',
      miniPlayerCoverTint: false,
      language: 'ru',
    };
    jest
      .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
      .mockResolvedValue(false);
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockReturnValue({ remove: jest.fn() });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('размещает индикатор непосредственно слева от профиля и сохраняет кнопку плейлиста', () => {
    let renderer;
    const onAddPlaylist = jest.fn();
    const onOpenAuthModal = jest.fn();

    act(() => {
      renderer = TestRenderer.create(
        <AppHeader
          activeTab="Library"
          currentUser={{ is_authenticated: true }}
          onAddPlaylist={onAddPlaylist}
          onOpenAuthModal={onOpenAuthModal}
          syncStatus={{
            isLoading: true,
            hasError: false,
            isServerUnavailable: false,
            isNetworkError: false,
            errors: [],
          }}
        />,
      );
    });

    const root = renderer.root;
    const texts = root.findAllByType(Text);
    expect(texts.map((text) => text.props.children)).toEqual(
      expect.arrayContaining(['puuk', 'поиск', 'медиатека']),
    );
    expect(StyleSheet.flatten(texts[0].props.style)).toMatchObject({
      fontSize: typography.largeTitle.fontSize,
      lineHeight: typography.largeTitle.lineHeight,
      fontWeight: typography.largeTitle.fontWeight,
    });

    // Все кнопки-иконки шапки используют GlassSurface variant="control" размером 44pt
    const glassControls = root.findAllByType(GlassSurface);
    expect(glassControls.length).toBe(3);
    for (const control of glassControls) {
      expect(control.props.variant).toBe('control');
      expect(StyleSheet.flatten(control.props.style)).toMatchObject({
        width: 44,
        height: 44,
      });
    }

    // Без ThemeProvider акцент берётся из темы по умолчанию
    const profileBtn = root.findByProps({ accessibilityLabel: 'Профиль' });
    expect(profileBtn.findByType('Ionicons').props.color).toBe(DEFAULT_ACCENT);

    // Ищем контейнер с правыми кнопками
    const views = root.findAllByType(View);
    const rightContainer = views.find((v) => {
      if (!Array.isArray(v.props.children)) return false;
      return v.props.children.some(
        (child) =>
          React.isValidElement(child) &&
          child.type === SyncHeaderIndicator,
      );
    });

    expect(rightContainer).toBeTruthy();

    const children = rightContainer.props.children;
    const indicatorIndex = children.findIndex(
      (c) => React.isValidElement(c) && c.type === SyncHeaderIndicator,
    );
    const profileIndex = children.findIndex(
      (c) =>
        React.isValidElement(c) &&
        c.type === TouchableOpacity &&
        c.props.accessibilityLabel === 'Профиль',
    );

    expect(indicatorIndex).toBeGreaterThan(-1);
    expect(profileIndex).toBeGreaterThan(-1);
    expect(indicatorIndex).toBe(profileIndex - 1);

    act(() => renderer.unmount());
  });

  test('использует акцент из ThemeProvider и нейтральный цвет для неавторизованного профиля', async () => {
    mockSettings.accentColor = '#5AC8FA';
    let renderer;

    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <AppHeader
            activeTab="Home"
            currentUser={{ is_authenticated: true }}
            onAddPlaylist={jest.fn()}
            onOpenAuthModal={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    const authProfile = renderer.root.findByProps({
      accessibilityLabel: 'Профиль',
    });
    expect(authProfile.props.accessibilityRole).toBe('button');
    expect(authProfile.findByType('Ionicons').props.color).toBe('#5AC8FA');

    // Home must not mount the add button: native Liquid Glass ignores parent
    // opacity, so a hidden-by-opacity button showed up as an empty glass circle.
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: 'Новый плейлист' }),
    ).toHaveLength(0);

    await act(async () => {
      renderer.update(
        <ThemeProvider>
          <AppHeader
            activeTab="Home"
            currentUser={{ is_authenticated: false }}
            onOpenAuthModal={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    const guestProfile = renderer.root.findByProps({
      accessibilityLabel: 'Профиль',
    });
    expect(guestProfile.findByType('Ionicons').props.color).toBe(
      palette.textSecondary,
    );

    await act(async () => renderer.unmount());
  });
});
