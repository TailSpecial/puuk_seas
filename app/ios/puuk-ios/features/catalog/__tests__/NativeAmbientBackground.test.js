import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { DeviceEventEmitter, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  DEFAULT_COVER_PALETTE,
  deriveCoverPalette,
} from '../../../shared/color/coverPalette';

const mockUseTheme = jest.fn(() => ({ reduceMotion: false }));
const mockGetSettings = jest.fn(() => ({ homeBackground: 'lava' }));
const mockProbe = {
  nativeModule: { isSupported: jest.fn(() => true) },
  nativeView: 'MockNativeAmbientView',
  throwOnView: false,
  moduleCalls: [],
  viewCalls: [],
};

jest.mock('expo', () => {
  const actual = jest.requireActual('expo');
  return {
    ...actual,
    requireOptionalNativeModule: (name) => {
      mockProbe.moduleCalls.push(name);
      return name === 'PuukAmbient' ? mockProbe.nativeModule : null;
    },
    requireNativeView: (name) => {
      mockProbe.viewCalls.push(name);
      if (mockProbe.throwOnView) throw new Error('native view unavailable');
      return mockProbe.nativeView;
    },
  };
});

jest.mock('../../../shared/theme', () => ({
  useTheme: () => mockUseTheme(),
}));

jest.mock('../../../shared/storage/settings', () => ({
  getSettings: () => mockGetSettings(),
}));

const {
  default: NativeAmbientBackground,
  isNativeAmbientAvailable,
} = require('../NativeAmbientBackground');

const initialModuleCalls = [...mockProbe.moduleCalls];
const initialViewCalls = [...mockProbe.viewCalls];
const initialIsSupportedCalls = mockProbe.nativeModule.isSupported.mock.calls.length;

function probeAvailability({
  nativeModule,
  nativeView = 'MockNativeAmbientView',
  throwOnView = false,
}) {
  mockProbe.nativeModule = nativeModule;
  mockProbe.nativeView = nativeView;
  mockProbe.throwOnView = throwOnView;
  mockProbe.moduleCalls = [];
  mockProbe.viewCalls = [];

  let mod;
  jest.isolateModules(() => {
    mod = require('../NativeAmbientBackground');
  });

  return {
    isNativeAmbientAvailable: mod.isNativeAmbientAvailable,
    moduleCalls: [...mockProbe.moduleCalls],
    viewCalls: [...mockProbe.viewCalls],
  };
}

describe('NativeAmbientBackground', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseTheme.mockReturnValue({ reduceMotion: false });
    mockGetSettings.mockReturnValue({ homeBackground: 'lava' });
  });

  describe('native availability probe', () => {
    test('resolves requireNativeView once at module scope when supported', () => {
      expect(isNativeAmbientAvailable).toBe(true);
      expect(initialModuleCalls).toEqual(['PuukAmbient']);
      expect(initialIsSupportedCalls).toBe(1);
      expect(initialViewCalls).toEqual(['PuukAmbient']);
    });

    test('reports unavailable and skips requireNativeView when module is missing', () => {
      const result = probeAvailability({ nativeModule: null });

      expect(result.moduleCalls).toEqual(['PuukAmbient']);
      expect(result.viewCalls).toEqual([]);
      expect(result.isNativeAmbientAvailable).toBe(false);
    });

    test('reports unavailable and skips requireNativeView when isSupported() returns false', () => {
      const isSupported = jest.fn(() => false);
      const result = probeAvailability({ nativeModule: { isSupported } });

      expect(isSupported).toHaveBeenCalledTimes(1);
      expect(result.viewCalls).toEqual([]);
      expect(result.isNativeAmbientAvailable).toBe(false);
    });

    test('reports unavailable cleanly when isSupported() or requireNativeView throws', () => {
      const throwingMod = probeAvailability({
        nativeModule: {
          isSupported: () => {
            throw new Error('metal init error');
          },
        },
      });
      expect(throwingMod.isNativeAmbientAvailable).toBe(false);
      expect(throwingMod.viewCalls).toEqual([]);

      const throwingView = probeAvailability({
        nativeModule: { isSupported: () => true },
        throwOnView: true,
      });
      expect(throwingView.viewCalls).toEqual(['PuukAmbient']);
      expect(throwingView.isNativeAmbientAvailable).toBe(false);
    });
  });

  describe('props, settings subscription, and palette memoization', () => {
    test('passes mode from settings and reacts to PUUK_SETTINGS_CHANGED', () => {
      mockGetSettings.mockReturnValue({ homeBackground: 'silk' });

      let renderer;
      act(() => {
        renderer = TestRenderer.create(
          <NativeAmbientBackground
            coverColor="#2463EB"
            isVisible
            isPlaying
            isCovered={false}
          />,
        );
      });

      const nativeView = () =>
        renderer.root.findByProps({ testID: 'native-ambient-view' });
      expect(nativeView().props.mode).toBe('silk');
      expect(nativeView().props.playing).toBe(true);
      expect(nativeView().props.active).toBe(true);
      expect(nativeView().props.reactive).toBe(true);
      expect(nativeView().props.reduceMotion).toBe(false);
      expect(nativeView().props.pointerEvents).toBe('none');
      const container = renderer.root.findByProps({
        testID: 'native-ambient-background',
      });
      // RN 0.88 removed StyleSheet.absoluteFillObject (undefined); wrapper,
      // native view, and vignette must all resolve to concrete absolute fill.
      const absoluteFillExpectation = expect.objectContaining({
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      });
      expect(StyleSheet.flatten(container.props.style)).toEqual(
        absoluteFillExpectation,
      );
      expect(StyleSheet.flatten(nativeView().props.style)).toEqual(
        absoluteFillExpectation,
      );

      // Readability vignette sits full-bleed on top without obscuring the hero.
      const vignette = renderer.root.findByProps({
        testID: 'home-ambient-readability-vignette',
      });
      expect(vignette.type).toBe(LinearGradient);
      expect(StyleSheet.flatten(vignette.props.style)).toEqual(
        absoluteFillExpectation,
      );
      expect(vignette.props.colors[vignette.props.colors.length - 1]).toBe(
        'rgba(0, 0, 0, 0.94)',
      );

      // Settings event switches mode to lava.
      act(() => {
        DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', {
          homeBackground: 'lava',
        });
      });
      expect(nativeView().props.mode).toBe('lava');

      // Unrelated settings change keeps mode intact.
      act(() => {
        DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', {
          hapticsEnabled: false,
        });
      });
      expect(nativeView().props.mode).toBe('lava');

      // Switching back to silk via key/value shape also works.
      act(() => {
        DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', {
          homeBackground: 'silk',
          key: 'homeBackground',
          value: 'silk',
        });
      });
      expect(nativeView().props.mode).toBe('silk');

      // Waves is a native mode too; unknown values are ignored.
      act(() => {
        DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', {
          key: 'homeBackground',
          value: 'waves',
        });
      });
      expect(nativeView().props.mode).toBe('waves');
      act(() => {
        DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', {
          homeBackground: 'aurora',
        });
      });
      expect(nativeView().props.mode).toBe('waves');

      act(() => renderer.unmount());
    });

    test('starts in waves when it is the saved background and falls back to lava for unknown modes', () => {
      mockGetSettings.mockReturnValue({ homeBackground: 'waves' });
      let renderer;
      act(() => {
        renderer = TestRenderer.create(<NativeAmbientBackground coverColor="#2463EB" />);
      });
      const mode = () =>
        renderer.root.findByProps({ testID: 'native-ambient-view' }).props.mode;
      expect(mode()).toBe('waves');
      act(() => renderer.unmount());

      mockGetSettings.mockReturnValue({ homeBackground: 'aurora' });
      act(() => {
        renderer = TestRenderer.create(<NativeAmbientBackground coverColor="#2463EB" />);
      });
      expect(mode()).toBe('lava');
      act(() => renderer.unmount());
    });

    test('maps coverPalette with base <- baseTop and keeps palette identity stable across same-color re-renders', () => {
      const expected = deriveCoverPalette('#2463EB');

      let renderer;
      act(() => {
        renderer = TestRenderer.create(
          <NativeAmbientBackground
            coverColor="#2463EB"
            isVisible
            isPlaying={false}
            isCovered={false}
          />,
        );
      });

      const nativeView = () =>
        renderer.root.findByProps({ testID: 'native-ambient-view' });
      const initialPalette = nativeView().props.palette;
      expect(initialPalette).toEqual({
        primary: expected.primary,
        highlight: expected.highlight,
        deep: expected.deep,
        adjacent: expected.adjacent,
        base: expected.baseTop,
      });
      expect(Object.keys(initialPalette).sort()).toEqual([
        'adjacent',
        'base',
        'deep',
        'highlight',
        'primary',
      ]);

      // Re-rendering with same coverColor (toggling playing/covered/mode) preserves object identity.
      act(() => {
        renderer.update(
          <NativeAmbientBackground
            coverColor="#2463EB"
            isVisible
            isPlaying={true}
            isCovered={true}
          />,
        );
      });
      expect(nativeView().props.palette).toBe(initialPalette);

      act(() => {
        DeviceEventEmitter.emit('PUUK_SETTINGS_CHANGED', {
          homeBackground: 'silk',
        });
      });
      expect(nativeView().props.palette).toBe(initialPalette);

      // Changing to a different chromatic color produces a new mapped palette.
      const green = deriveCoverPalette('#1DB954');
      act(() => {
        renderer.update(
          <NativeAmbientBackground
            coverColor="#1DB954"
            isVisible
            isPlaying={true}
            isCovered={false}
          />,
        );
      });
      const nextPalette = nativeView().props.palette;
      expect(nextPalette).not.toBe(initialPalette);
      expect(nextPalette).toEqual({
        primary: green.primary,
        highlight: green.highlight,
        deep: green.deep,
        adjacent: green.adjacent,
        base: green.baseTop,
      });

      // Missing/achromatic color falls back to DEFAULT_COVER_PALETTE.
      act(() => {
        renderer.update(
          <NativeAmbientBackground
            coverColor={null}
            isVisible
            isPlaying={false}
            isCovered={false}
          />,
        );
      });
      expect(nativeView().props.palette).toEqual({
        primary: DEFAULT_COVER_PALETTE.primary,
        highlight: DEFAULT_COVER_PALETTE.highlight,
        deep: DEFAULT_COVER_PALETTE.deep,
        adjacent: DEFAULT_COVER_PALETTE.adjacent,
        base: DEFAULT_COVER_PALETTE.baseTop,
      });

      act(() => renderer.unmount());
    });

    test('sets active=false when isCovered or !isVisible, and forwards reduceMotion from theme', () => {
      mockUseTheme.mockReturnValue({ reduceMotion: true });

      let renderer;
      act(() => {
        renderer = TestRenderer.create(
          <NativeAmbientBackground
            coverColor="#E11D48"
            isVisible={true}
            isPlaying={true}
            isCovered={false}
          />,
        );
      });

      const nativeView = () =>
        renderer.root.findByProps({ testID: 'native-ambient-view' });
      expect(nativeView().props.active).toBe(true);
      expect(nativeView().props.reduceMotion).toBe(true);

      act(() => {
        renderer.update(
          <NativeAmbientBackground
            coverColor="#E11D48"
            isVisible={true}
            isPlaying={true}
            isCovered={true}
          />,
        );
      });
      expect(nativeView().props.active).toBe(false);

      act(() => {
        renderer.update(
          <NativeAmbientBackground
            coverColor="#E11D48"
            isVisible={false}
            isPlaying={true}
            isCovered={false}
          />,
        );
      });
      expect(nativeView().props.active).toBe(false);

      act(() => renderer.unmount());
    });
  });
});
