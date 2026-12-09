import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { deriveCoverPalette } from '../../../shared/color/coverPalette';
import { DEFAULT_ACCENT } from '../../../shared/theme';

const mockReactions = [];
const mockSharedValues = [];

jest.mock('expo', () => {
  const actual = jest.requireActual('expo');
  return {
    ...actual,
    requireOptionalNativeModule: jest.fn((name) =>
      name === 'PuukAmbient' ? { isSupported: () => true } : null,
    ),
    requireNativeView: jest.fn(() => 'MockPuukAmbientView'),
  };
});

jest.mock('../useRecentlyListened', () => ({
  useRecentlyListened: jest.fn(() => ({
    tracks: [],
    isLoading: false,
    refresh: jest.fn(),
  })),
}));

jest.mock('../GenreMixesSection', () => () => null);

jest.mock('../YourMixCard', () => {
  const { View } = require('react-native');
  return jest.fn((props) => <View {...props} testID="mock-your-mix-card" />);
});

jest.mock('../../../shared/media/CoverImage', () => 'CoverImage');

jest.mock('../../../shared/audio/audioReactivity', () => ({
  requestAudioReactivity: jest.fn(() => jest.fn()),
}));

jest.mock('../../../shared/audio/audioLevels', () => ({
  audioEnergy: { value: 0 },
  audioPulse: { value: 0 },
}));

jest.mock('react-native-reanimated', () => {
  const { View, Text, FlatList } = require('react-native');
  const ReactMod = require('react');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Comp) => Comp,
      View,
      Text,
      FlatList,
    },
    useSharedValue: (init) => {
      const ref = ReactMod.useRef(null);
      if (!ref.current) {
        ref.current = { value: init };
        mockSharedValues.push(ref.current);
      }
      return ref.current;
    },
    useAnimatedStyle: (fn) => fn(),
    useAnimatedScrollHandler: () => jest.fn(),
    useAnimatedReaction: (prepare, react) => {
      mockReactions.push({ prepare, react });
    },
    useReducedMotion: () => false,
    interpolate: (value, input, output) =>
      value <= input[0] ? output[0] : output[output.length - 1],
    Extrapolation: { CLAMP: 'clamp' },
    withSpring: (to) => to,
    withTiming: (to) => to,
    withRepeat: (anim) => anim,
    withSequence: (...args) => args[0],
    cancelAnimation: jest.fn(),
    runOnJS: (fn) => fn,
    ReduceMotion: { System: 'system' },
    Easing: {
      linear: () => {},
      out: () => () => {},
      inOut: () => () => {},
      sin: () => {},
      quad: () => {},
      cubic: () => {},
    },
    FadeInDown: { delay: () => ({ duration: () => ({}) }) },
    FadeInRight: { delay: () => ({ duration: () => ({}) }) },
  };
});

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

import HomeScreen from '../HomeScreen';
import YourMixCard from '../YourMixCard';
import { requestAudioReactivity } from '../../../shared/audio/audioReactivity';

describe('HomeScreen (native PuukAmbient path)', () => {
  const mockTracks = [
    {
      id: 'tr-1',
      title: 'Song One',
      artist: 'Artist One',
      coverArt: 'https://puuk.app/cov1.jpg',
      cover_color: '#2463EB',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockReactions.length = 0;
    mockSharedValues.length = 0;
  });

  test('renders NativeAmbientBackground instead of HomeAmbientBackground and never calls requestAudioReactivity', () => {
    // Paused: the theme accent colours the backdrop; playing: the cover.
    const expectedPalette = deriveCoverPalette(DEFAULT_ACCENT);
    const coverPalette = deriveCoverPalette('#2463EB');

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          currentTrack={mockTracks[0]}
          isPlaying={false}
          isVisible
        />,
      );
    });

    expect(
      renderer.root.findAllByProps({ testID: 'home-ambient-background' }),
    ).toHaveLength(0);
    const nativeBg = renderer.root.findByProps({
      testID: 'native-ambient-background',
    });
    expect(nativeBg.props.pointerEvents).toBe('none');

    const nativeView = () =>
      renderer.root.findByProps({ testID: 'native-ambient-view' });
    expect(nativeView().props.playing).toBe(false);
    expect(nativeView().props.active).toBe(true);
    expect(nativeView().props.reactive).toBe(true);
    expect(nativeView().props.palette).toEqual({
      primary: expectedPalette.primary,
      highlight: expectedPalette.highlight,
      deep: expectedPalette.deep,
      adjacent: expectedPalette.adjacent,
      base: expectedPalette.baseTop,
    });
    // Colours also go as plain string props (robust native conversion).
    expect(nativeView().props.primaryColor).toBe(expectedPalette.primary);
    expect(nativeView().props.highlightColor).toBe(expectedPalette.highlight);
    expect(nativeView().props.deepColor).toBe(expectedPalette.deep);
    expect(nativeView().props.adjacentColor).toBe(expectedPalette.adjacent);
    expect(nativeView().props.baseColor).toBe(expectedPalette.baseTop);
    expect(requestAudioReactivity).not.toHaveBeenCalled();

    // Playing switches the backdrop to the cover colour.
    act(() => {
      renderer.update(
        <HomeScreen
          tracks={mockTracks}
          currentTrack={mockTracks[0]}
          isPlaying={true}
          isVisible
        />,
      );
    });
    expect(nativeView().props.playing).toBe(true);
    expect(nativeView().props.primaryColor).toBe(coverPalette.primary);
    expect(nativeView().props.baseColor).toBe(coverPalette.baseTop);
    expect(requestAudioReactivity).not.toHaveBeenCalled();

    // Scrolling never pauses the background: it keeps flowing under the list.
    const scrollY = mockSharedValues[0];
    scrollY.value = 900;
    expect(nativeView().props.active).toBe(true);

    // Hiding Home (other tab, full player, modal) sets active=false.
    act(() => {
      renderer.update(
        <HomeScreen
          tracks={mockTracks}
          currentTrack={mockTracks[0]}
          isPlaying={true}
          isVisible={false}
        />,
      );
    });
    expect(nativeView().props.active).toBe(false);
    expect(requestAudioReactivity).not.toHaveBeenCalled();

    act(() => renderer.unmount());
  });
});
