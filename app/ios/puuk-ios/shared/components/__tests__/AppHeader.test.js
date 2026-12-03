import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import AppHeader from '../AppHeader';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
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

    const buttons = root.findAllByType(TouchableOpacity);
    expect(
      buttons.map(({ props }) => props.testID || props.accessibilityLabel),
    ).toEqual(['Новый плейлист', 'sync-header-indicator', 'Профиль']);

    act(() => renderer.unmount());
  });

  test('материализует кнопку медиатеки и освобождает её место при возврате на Home', async () => {
    jest.useFakeTimers();
    isLiquidGlassAvailable.mockReturnValue(true);
    const onAddPlaylist = jest.fn();
    const header = (activeTab) => (
      <ThemeProvider>
        <AppHeader
          activeTab={activeTab}
          onAddPlaylist={onAddPlaylist}
          onOpenAuthModal={() => {}}
        />
      </ThemeProvider>
    );
    let renderer;
    try {
      await act(async () => {
        renderer = TestRenderer.create(header('Home'));
      });
      const glasses = () =>
        renderer.root
          .findAllByType(View)
          .filter((v) => v.props.glassEffectStyle);
      expect(glasses().map((v) => v.props.glassEffectStyle)).toEqual(['clear']);
      expect(glasses()[0].props).toMatchObject({
        isInteractive: true,
        colorScheme: 'auto',
      });

      act(() => renderer.update(header('Library')));
      const add = glasses()[0];
      expect(add.props.glassEffectStyle.style).toBe('none');
      act(() => add.props.onLayout({}));
      expect(add.props.glassEffectStyle).toMatchObject({
        style: 'regular',
        animate: true,
      });
      expect(add.props.isInteractive).toBe(true);
      act(() =>
        add
          .findByProps({ accessibilityLabel: 'Новый плейлист' })
          .props.onPress(),
      );
      expect(onAddPlaylist).toHaveBeenCalledTimes(1);

      act(() => renderer.update(header('Home')));
      expect(add.props.glassEffectStyle).toMatchObject({
        style: 'none',
        animate: true,
      });
      expect(add.props.pointerEvents).toBe('none');
      expect(
        renderer.root.findAllByProps({ accessibilityLabel: 'Новый плейлист' }),
      ).toHaveLength(0);
      act(() =>
        jest.advanceTimersByTime(
          add.props.glassEffectStyle.animationDuration * 1000,
        ),
      );
      expect(glasses().map((v) => v.props.glassEffectStyle)).toEqual(['clear']);
    } finally {
      if (renderer) act(() => renderer.unmount());
      isLiquidGlassAvailable.mockReturnValue(false);
      jest.useRealTimers();
    }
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
