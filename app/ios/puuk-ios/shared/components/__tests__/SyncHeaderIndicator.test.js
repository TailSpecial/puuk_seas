import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import * as SecureStore from 'expo-secure-store';
import SyncHeaderIndicator from '../SyncHeaderIndicator';
import SyncStatusModal from '../SyncStatusModal';
import {
  DEFAULT_ACCENT,
  GlassSurface,
  ThemeProvider,
  palette,
} from '../../theme';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  updateSetting,
} from '../../storage/settings';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

jest.mock('expo-blur', () => ({
  BlurView: 'BlurView',
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

describe('SyncHeaderIndicator component', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    SecureStore.getItemAsync.mockResolvedValue(
      JSON.stringify(DEFAULT_SETTINGS),
    );
    await loadSettings();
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

  test('исчезает при отсутствии активных операций и ошибок (idle)', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <SyncHeaderIndicator
          syncStatus={{
            isLoading: false,
            hasError: false,
            isServerUnavailable: false,
            isNetworkError: false,
            errors: [],
          }}
        />,
      );
    });

    expect(renderer.toJSON()).toBeNull();
  });

  test('отображает небольшую крутилку на GlassSurface control (44pt) без ThemeProvider', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <SyncHeaderIndicator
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
    const spinner = root.findByType(ActivityIndicator);
    expect(spinner).toBeTruthy();
    expect(spinner.props.size).toBe('small');
    expect(spinner.props.color).toBe(DEFAULT_ACCENT);

    const glass = root.findByType(GlassSurface);
    expect(glass.props.variant).toBe('control');
    expect(glass.props.interactive).toBe(false);
    expect(StyleSheet.flatten(glass.props.style)).toMatchObject({
      width: 44,
      height: 44,
    });

    const button = root.findByProps({ testID: 'sync-header-indicator' });
    expect(button.props.accessibilityLabel).toBe('Syncing data');
    act(() => renderer.unmount());
  });

  test('использует акцент из ThemeProvider на спиннере', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SyncHeaderIndicator
            syncStatus={{
              isLoading: true,
              hasError: false,
              isServerUnavailable: false,
              isNetworkError: false,
              errors: [],
            }}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => updateSetting('accentColor', '#4FE3C1'));

    const spinner = renderer.root.findByType(ActivityIndicator);
    expect(spinner.props.color).toBe('#4FE3C1');

    await act(async () => renderer.unmount());
  });

  test('материализует ошибку над медиа и убирает стекло после синхронизации', async () => {
    jest.useFakeTimers();
    isLiquidGlassAvailable.mockReturnValueOnce(true);
    const indicator = (isLoading, hasError) => (
      <ThemeProvider>
        <SyncHeaderIndicator
          overMedia
          syncStatus={{ isLoading, hasError, errors: [] }}
        />
      </ThemeProvider>
    );
    let renderer;
    try {
      await act(async () => {
        renderer = TestRenderer.create(indicator(false, false));
      });
      const glasses = () =>
        renderer.root
          .findAllByType(View)
          .filter((v) => v.props.glassEffectStyle);
      expect(glasses()).toHaveLength(0);
      act(() => renderer.update(indicator(true, false)));
      const glass = glasses()[0];
      act(() => glass.props.onLayout({}));
      expect(glass.props.glassEffectStyle).toMatchObject({
        style: 'clear',
        animate: true,
      });
      expect(glass.props.isInteractive).toBe(false);
      act(() => renderer.update(indicator(false, true)));
      expect(glass.props.isInteractive).toBe(true);
      act(() => renderer.update(indicator(false, false)));
      expect(glass.props.glassEffectStyle.style).toBe('none');
      expect(glass.props.isInteractive).toBe(true);
      expect(glass.props.pointerEvents).toBe('none');
      expect(
        renderer.root.findAllByProps({ testID: 'sync-header-indicator' }),
      ).toHaveLength(0);
      act(() =>
        jest.advanceTimersByTime(
          glass.props.glassEffectStyle.animationDuration * 1000,
        ),
      );
      expect(glasses()).toHaveLength(0);
    } finally {
      if (renderer) act(() => renderer.unmount());
      jest.useRealTimers();
    }
  });

  test('отображает спокойную иконку при ошибке соединения', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <SyncHeaderIndicator
          syncStatus={{
            isLoading: false,
            hasError: true,
            isServerUnavailable: false,
            isNetworkError: true,
            errors: [{ id: 'catalog', error: { message: 'Network failed' } }],
          }}
        />,
      );
    });

    const root = renderer.root;
    const icon = root.findByProps({ testID: 'sync-indicator-error-icon' });
    expect(icon).toBeTruthy();
    expect(icon.props.name).toBe('cloud-offline-outline');
    expect(icon.props.color).toBe(palette.warning);

    const glass = root.findByType(GlassSurface);
    expect(glass.props.variant).toBe('control');
    expect(glass.props.interactive).toBe(true);
    expect(glass.props.tintColor).toBe(palette.warning);

    const button = root.findByProps({ testID: 'sync-header-indicator' });
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.hitSlop).toEqual({
      top: 10,
      bottom: 10,
      left: 10,
      right: 10,
    });
    act(() => renderer.unmount());
  });

  test('нажатие на ошибку открывает краткий статус и действие «Повторить»', () => {
    const onRetryMock = jest.fn();
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <SyncHeaderIndicator
          onRetry={onRetryMock}
          syncStatus={{
            isLoading: false,
            hasError: true,
            isServerUnavailable: false,
            isNetworkError: true,
            errors: [{ id: 'catalog', error: { message: 'Network failed' } }],
          }}
        />,
      );
    });

    const root = renderer.root;
    const button = root.findByProps({ testID: 'sync-header-indicator' });

    act(() => {
      button.props.onPress();
    });

    const modal = root.findByType(SyncStatusModal);
    expect(modal.props.visible).toBe(true);

    const retryBtn = root.findByProps({ testID: 'sync-modal-retry-button' });
    act(() => {
      retryBtn.props.onPress();
    });

    expect(onRetryMock).toHaveBeenCalledTimes(1);
    expect(modal.props.visible).toBe(false);
    act(() => renderer.unmount());
  });

  test('для 5xx сообщает о недоступности сервера, не утверждая, что у телефона нет интернета', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <SyncStatusModal
          visible={true}
          onClose={() => {}}
          onRetry={() => {}}
          isServerUnavailable={true}
          isNetworkError={false}
          errors={[{ id: 'catalog', error: { status: 500 } }]}
        />,
      );
    });

    const root = renderer.root;
    const texts = root.findAllByType(Text);
    const titleText = texts.find(
      (t) => t.props.children === 'Server unavailable',
    );
    expect(titleText).toBeTruthy();

    const bodyText = texts.find((t) =>
      String(t.props.children).includes(
        'Puuk is temporarily unavailable (5xx)',
      ),
    );
    expect(bodyText).toBeTruthy();
    expect(String(bodyText.props.children)).not.toContain('нет интернета');
    act(() => renderer.unmount());
  });
});
