import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Filter, FeGaussianBlur, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { cancelAnimation, withRepeat } from 'react-native-reanimated';
import YourMixCard from '../YourMixCard';
import {
  DEFAULT_COVER_PALETTE,
  deriveCoverPalette,
} from '../../../shared/color/coverPalette';
import { requestAudioReactivity } from '../../../shared/audio/audioReactivity';

let mockReducedMotion = false;
let mockReactions = [];
const reactionFor = (marker) =>
  [...mockReactions]
    .reverse()
    .find(({ prepare }) => String(prepare).includes(marker));
const mockOffscreenReaction = (...args) => reactionFor('scrollY').react(...args);

jest.mock('../../../shared/audio/audioReactivity', () => ({
  requestAudioReactivity: jest.fn(() => jest.fn()),
}));

jest.mock('react-native-reanimated', () => {
  const { View: RNView, Text: RNText } = require('react-native');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Comp) => Comp,
      View: RNView,
      Text: RNText,
    },
    useSharedValue: (init) => require('react').useRef({ value: init }).current,
    useAnimatedStyle: (fn) => fn(),
    withSpring: (to) => to,
    withTiming: (to) => to,
    withSequence: (...args) => args[0],
    withRepeat: jest.fn((anim) => anim),
    cancelAnimation: jest.fn(),
    useReducedMotion: () => mockReducedMotion,
    useAnimatedReaction: (prepare, react) => {
      mockReactions.push({ prepare, react });
    },
    runOnJS: (fn) => fn,
    ReduceMotion: { System: 'system' },
    Easing: {
      out: () => () => {},
      linear: () => {},
      inOut: () => () => {},
      sin: () => {},
      quad: () => {},
      ease: () => {},
    },
    FadeInDown: {
      duration: () => ({
        springify: () => ({
          reduceMotion: () => ({}),
        }),
      }),
    },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
}));

describe('YourMixCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReducedMotion = false;
    mockReactions = [];
  });

  test('renders as a transparent hero without its own opaque backdrop or playback reactivity', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<YourMixCard isVisible />);
    });

    const root = renderer.root;
    const backdrop = root.findByProps({ testID: 'your-mix-backdrop' });
    const style = StyleSheet.flatten(backdrop.props.style);
    expect(style.backgroundColor).toBe('transparent');

    // Old per-card background/playback layers now belong to HomeAmbientBackground.
    expect(root.findAllByProps({ testID: 'your-mix-base-gradient' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'your-mix-animated-gradient' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'your-mix-aura' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'your-mix-beat-wash' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'your-mix-particles' })).toHaveLength(0);
    expect(root.findAllByType(Filter)).toHaveLength(0);
    expect(root.findAllByType(FeGaussianBlur)).toHaveLength(0);
    expect(requestAudioReactivity).not.toHaveBeenCalled();

    // Only the title remains: no separate play button.
    expect(root.findAllByProps({ testID: 'your-mix-play-button' })).toHaveLength(0);

    act(() => renderer.unmount());
  });

  test('tints subtle rasterized light shafts from coverColor and falls back to warm sunset default', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<YourMixCard isVisible />);
    });

    const defaultStops = renderer.root
      .findAllByType(Stop)
      .map((s) => s.props.stopColor);
    expect(defaultStops).toContain(DEFAULT_COVER_PALETTE.highlight);
    expect(defaultStops).toContain(DEFAULT_COVER_PALETTE.primary);

    const rasterized = renderer.root.findAll(
      (n) => n.type === View && n.props.shouldRasterizeIOS === true,
    );
    expect(rasterized).toHaveLength(1);

    const bluePalette = deriveCoverPalette('#2463EB');
    act(() => {
      renderer.update(<YourMixCard isVisible coverColor="#2463EB" />);
    });
    const blueStops = renderer.root
      .findAllByType(Stop)
      .map((s) => s.props.stopColor);
    expect(blueStops).toContain(bluePalette.highlight);
    expect(blueStops).toContain(bluePalette.primary);

    act(() => renderer.unmount());
  });

  test('takes the top third of the first screen (~36% height)', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<YourMixCard isVisible />);
    });
    const style = StyleSheet.flatten(
      renderer.root.findByProps({ testID: 'your-mix-backdrop' }).props.style,
    );
    // jest window is 750 x 1334
    expect(style.height).toBeGreaterThanOrEqual(1334 * 0.36 - 1);
    expect(style.height).toBeLessThan(1334 * 0.5);
    act(() => renderer.unmount());
  });

  test('keeps decorative loop off when Reduce Motion is enabled', () => {
    mockReducedMotion = true;
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<YourMixCard isVisible />);
    });
    expect(withRepeat).not.toHaveBeenCalled();
    act(() => renderer.unmount());
  });

  test('pauses the ray loop while scrolled offscreen and resumes when back', () => {
    const isPlayingShared = { value: 1 };
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <YourMixCard isVisible scrollY={{ value: 0 }} isPlayingShared={isPlayingShared} />,
      );
    });
    const playback = () => reactionFor('isPlayingShared');
    expect(playback().prepare()).toBe(3);
    act(() => { playback().react(3, 1); });
    expect(withRepeat).toHaveBeenCalledTimes(1);

    // Scrolled away: loopsAllowed drops to 0 -> state 2 settles the loop.
    act(() => { mockOffscreenReaction(true, false); });
    expect(playback().prepare()).toBe(2);
    cancelAnimation.mockClear();
    act(() => { playback().react(2, 3); });
    expect(cancelAnimation).toHaveBeenCalledTimes(1);

    act(() => { mockOffscreenReaction(false, true); });
    expect(playback().prepare()).toBe(3);
    act(() => { playback().react(3, 2); });
    expect(withRepeat).toHaveBeenCalledTimes(2);
    act(() => renderer.unmount());
  });

  test('stretches upward on overscroll so no gap appears above the hero', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <YourMixCard isVisible scrollY={{ value: -100 }} />,
      );
    });
    const style = StyleSheet.flatten(
      renderer.root.findByProps({ testID: 'your-mix-backdrop' }).props.style,
    );
    const [{ translateY }, { scale }] = style.transform;
    // Top edge moves up by exactly the overscroll; the bottom edge stays put.
    expect(style.height * (scale - 1)).toBeCloseTo(100);
    expect(translateY).toBeCloseTo(-50);
    act(() => renderer.unmount());
  });

  test('keeps the rays still when idle and breathes only while music plays on screen', () => {
    const isPlayingShared = { value: 0 };
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <YourMixCard isVisible isPlayingShared={isPlayingShared} />,
      );
    });
    const playback = () => reactionFor('isPlayingShared');
    // Visible but paused: nothing loops on an idle Home.
    expect(playback().prepare()).toBe(1);
    expect(withRepeat).not.toHaveBeenCalled();

    isPlayingShared.value = 1;
    expect(playback().prepare()).toBe(3);
    act(() => { playback().react(3, 1); });
    expect(withRepeat).toHaveBeenCalledTimes(1);

    // Hidden (other tab / player open): loop settles.
    act(() => { renderer.update(<YourMixCard isVisible={false} isPlayingShared={isPlayingShared} />); });
    expect(playback().prepare()).toBe(2);
    cancelAnimation.mockClear();
    act(() => { playback().react(2, 3); });
    expect(cancelAnimation).toHaveBeenCalledTimes(1);

    cancelAnimation.mockClear();
    act(() => renderer.unmount());
    expect(cancelAnimation).toHaveBeenCalled();
  });

  test('renders "your mix" title text without pill badges', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<YourMixCard onPress={() => {}} />);
    });

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('your mix');
    expect(texts).not.toContain('tap to play');
    expect(texts).not.toContain('playing');
    act(() => renderer.unmount());
  });

  test('shows pending playback immediately, fires haptics, and blocks rapid double tap', async () => {
    let finish;
    const onPress = jest.fn(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<YourMixCard onPress={onPress} />);
    });
    const button = renderer.root.findByType(TouchableOpacity);
    expect(button.props.accessibilityRole).toBe('button');

    act(() => {
      button.props.onPress();
      button.props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(button.props.accessibilityState.busy).toBe(true);
    expect(button.props.disabled).toBe(true);
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    const titleStyle = () => StyleSheet.flatten(renderer.root.findByType(Text).props.style);
    expect(titleStyle().opacity).toBe(0.55);

    await act(async () => finish());
    expect(button.props.disabled).toBe(false);
    expect(button.props.accessibilityState.busy).toBe(false);
    expect(titleStyle().opacity).toBeUndefined();
    act(() => renderer.unmount());
  });
});
