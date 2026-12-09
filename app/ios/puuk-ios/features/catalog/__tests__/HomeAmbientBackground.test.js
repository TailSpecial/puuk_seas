import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet, View } from 'react-native';
import { Stop, Filter, FeGaussianBlur } from 'react-native-svg';
import {
  cancelAnimation,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import HomeAmbientBackground from '../HomeAmbientBackground';
import {
  DEFAULT_COVER_PALETTE,
  NEUTRAL_AMBIENT_PALETTE,
  deriveCoverPalette,
} from '../../../shared/color/coverPalette';
import { audioEnergy, audioPulse } from '../../../shared/audio/audioLevels';
import { requestAudioReactivity } from '../../../shared/audio/audioReactivity';

let mockReducedMotion = false;
let mockReactions = [];
let mockAnimatedStyles = [];
let mockPendingTimingCallbacks = [];
let mockAutoCompleteTiming = true;

const latestReaction = () => mockReactions[mockReactions.length - 1];
const hostByTestId = (root, testID) =>
  root.findAll((node) => node.type === 'View' && node.props.testID === testID);

jest.mock('../../../shared/audio/audioReactivity', () => {
  const releaseFns = [];
  return {
    requestAudioReactivity: jest.fn(() => {
      const release = jest.fn();
      releaseFns.push(release);
      return release;
    }),
    __releaseFns: releaseFns,
  };
});

jest.mock('../../../shared/audio/audioLevels', () => ({
  audioEnergy: { value: 0 },
  audioPulse: { value: 0 },
}));

jest.mock('react-native-reanimated', () => {
  const { View: RNView } = require('react-native');
  return {
    __esModule: true,
    default: {
      View: RNView,
      createAnimatedComponent: (Comp) => Comp,
    },
    useSharedValue: (init) => require('react').useRef({ value: init }).current,
    useAnimatedStyle: (fn) => {
      mockAnimatedStyles.push(fn);
      return fn();
    },
    useReducedMotion: () => mockReducedMotion,
    useAnimatedReaction: (prepare, react) => {
      mockReactions.push({ prepare, react });
    },
    withTiming: jest.fn((to, config, cb) => {
      if (typeof cb === 'function') {
        if (mockAutoCompleteTiming) {
          cb(true);
        } else {
          mockPendingTimingCallbacks.push(cb);
        }
      }
      return to;
    }),
    withSpring: jest.fn((to) => to),
    withRepeat: jest.fn((anim) => anim),
    cancelAnimation: jest.fn(),
    runOnJS: (fn) => fn,
    Easing: {
      linear: () => {},
      out: () => () => {},
      quad: () => {},
      cubic: () => {},
    },
  };
});

describe('HomeAmbientBackground', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReducedMotion = false;
    mockReactions = [];
    mockAnimatedStyles = [];
    mockPendingTimingCallbacks = [];
    mockAutoCompleteTiming = true;
    audioEnergy.value = 0;
    audioPulse.value = 0;
  });

  test('renders the sunset default without a colour and graphite for a hueless one', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<HomeAmbientBackground isVisible />);
    });

    const stops = renderer.root.findAllByType(Stop);
    const stopColors = stops.map((s) => s.props.stopColor);
    expect(stopColors).toContain(DEFAULT_COVER_PALETTE.primary);
    expect(stopColors).toContain(DEFAULT_COVER_PALETTE.highlight);
    expect(stopColors).toContain(DEFAULT_COVER_PALETTE.adjacent);
    expect(stopColors).toContain(DEFAULT_COVER_PALETTE.deep);

    act(() => {
      renderer.update(<HomeAmbientBackground isVisible coverColor="#808080" />);
    });
    const grayStops = renderer.root.findAllByType(Stop).map((s) => s.props.stopColor);
    expect(grayStops).toContain(NEUTRAL_AMBIENT_PALETTE.primary);
    expect(grayStops).not.toContain(DEFAULT_COVER_PALETTE.primary);

    act(() => renderer.unmount());
  });

  test('derives radial blob colors from current track coverColor without SVG blur filters', () => {
    const expected = deriveCoverPalette('#2463EB');
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground isVisible coverColor="#2463EB" />,
      );
    });

    const root = renderer.root;
    const container = root.findByProps({ testID: 'home-ambient-background' });
    expect(container.props.pointerEvents).toBe('none');
    expect(container.props.accessibilityElementsHidden).toBe(true);
    expect(container.props.importantForAccessibility).toBe('no-hide-descendants');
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
    expect(
      StyleSheet.flatten(
        hostByTestId(root, 'home-ambient-current-layer')[0].props.style,
      ),
    ).toEqual(absoluteFillExpectation);

    // No SVG Gaussian blur filters (thermal constraint).
    expect(root.findAllByType(Filter)).toHaveLength(0);
    expect(root.findAllByType(FeGaussianBlur)).toHaveLength(0);

    // 4 rasterized blob layers with derived colors.
    const rasterizedViews = root.findAll(
      (node) => node.type === View && node.props.shouldRasterizeIOS === true,
    );
    expect(rasterizedViews).toHaveLength(4);

    const stopColors = root.findAllByType(Stop).map((s) => s.props.stopColor);
    expect(stopColors).toContain(expected.primary);
    expect(stopColors).toContain(expected.highlight);
    expect(stopColors).toContain(expected.adjacent);
    expect(stopColors).toContain(expected.deep);

    // Bottom readability vignette is present and full-bleed.
    const vignette = root.findByProps({
      testID: 'home-ambient-readability-vignette',
    });
    expect(StyleSheet.flatten(vignette.props.style)).toEqual(
      absoluteFillExpectation,
    );
    expect(vignette.props.colors[vignette.props.colors.length - 1]).toMatch(
      /rgba\(0,\s*0,\s*0,\s*0\.9\d\)/,
    );

    act(() => renderer.unmount());
  });

  test('requests audio reactivity only while visible and keeps an idle backdrop at rest', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground isVisible={false} coverColor="#1DB954" />,
      );
    });
    expect(withRepeat).not.toHaveBeenCalled();
    expect(requestAudioReactivity).not.toHaveBeenCalled();

    // Becomes visible while nothing plays -> no loops (no idle frames), but
    // audio reactivity is requested so playback can react immediately.
    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible coverColor="#1DB954" />,
      );
    });
    expect(withRepeat).not.toHaveBeenCalled();
    expect(requestAudioReactivity).toHaveBeenCalledTimes(1);
    const firstRelease = requestAudioReactivity.mock.results[0].value;
    expect(firstRelease).not.toHaveBeenCalled();

    // Hidden again -> releases audio reactivity.
    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible={false} coverColor="#1DB954" />,
      );
    });
    expect(firstRelease).toHaveBeenCalledTimes(1);

    // Visible again -> re-acquires audio reactivity, still no idle loops.
    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible coverColor="#1DB954" />,
      );
    });
    expect(withRepeat).not.toHaveBeenCalled();
    expect(requestAudioReactivity).toHaveBeenCalledTimes(2);
    const secondRelease = requestAudioReactivity.mock.results[1].value;

    // Unmount -> releases audio reactivity and cancels all animations.
    act(() => renderer.unmount());
    expect(secondRelease).toHaveBeenCalledTimes(1);
  });

  test('keeps background static with no loops and no audio sampling when Reduce Motion is enabled', () => {
    mockReducedMotion = true;
    const isPlayingShared = { value: 1 };
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground
          isVisible
          coverColor="#8B5CF6"
          isPlayingShared={isPlayingShared}
        />,
      );
    });

    expect(withRepeat).not.toHaveBeenCalled();
    expect(requestAudioReactivity).not.toHaveBeenCalled();
    // Playing while Reduce Motion is enabled still reports loopsAllowed = 0 (state 2).
    expect(latestReaction().prepare()).toBe(2);

    act(() => renderer.unmount());
  });

  test('engages playback swirl and music reactivity via shared values and settles on pause', () => {
    const isPlayingShared = { value: 1 };
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground
          isVisible
          coverColor="#E11D48"
          isPlayingShared={isPlayingShared}
        />,
      );
    });

    const reaction = latestReaction();
    expect(reaction.prepare()).toBe(3); // playing + visible
    expect(withRepeat).not.toHaveBeenCalled(); // nothing moves before playback

    // Enter playing+visible -> starts drift (phaseA) + swirl (phaseB) and
    // springs playMix -> 1.
    act(() => {
      reaction.react(3, 1);
    });
    expect(withRepeat).toHaveBeenCalledTimes(2);
    expect(withSpring).toHaveBeenCalledWith(1, expect.any(Object));

    // Audio energy and pulse drive blob scale & opacity on the UI thread
    // (without requiring a React re-render of the memoized background).
    const evalHighlightStyle = mockAnimatedStyles[mockAnimatedStyles.length - 1];
    const restingStyle = evalHighlightStyle();
    const restingScale = restingStyle.transform.find(
      (t) => t.scale !== undefined,
    ).scale;

    audioEnergy.value = 0.8;
    audioPulse.value = 1;
    const activeStyle = evalHighlightStyle();
    const activeScale = activeStyle.transform.find(
      (t) => t.scale !== undefined,
    ).scale;
    expect(activeScale).toBeGreaterThan(restingScale + 0.2);
    expect(activeStyle.opacity).toBeGreaterThan(0.8);

    // Pause -> cancels drift and swirl and smoothly settles playMix back to 0.
    isPlayingShared.value = 0;
    expect(reaction.prepare()).toBe(1);
    cancelAnimation.mockClear();
    withTiming.mockClear();
    act(() => {
      reaction.react(1, 3);
    });
    expect(cancelAnimation).toHaveBeenCalledTimes(2);
    expect(withTiming).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ duration: 650 }),
    );

    act(() => renderer.unmount());
  });

  test('double-buffers and crossfades smoothly when coverColor changes to a different palette', () => {
    mockAutoCompleteTiming = false;
    const blue = deriveCoverPalette('#2463EB');
    const green = deriveCoverPalette('#1DB954');

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground isVisible coverColor="#2463EB" />,
      );
    });

    // Steady state: only the current layer is mounted.
    expect(hostByTestId(renderer.root, 'home-ambient-outgoing-layer')).toHaveLength(0);
    expect(hostByTestId(renderer.root, 'home-ambient-current-layer')).toHaveLength(1);

    withTiming.mockClear();

    // Switch track cover color -> mounts outgoing (blue) beneath incoming (green) and runs 800ms fade.
    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible coverColor="#1DB954" />,
      );
    });

    expect(withTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: 800 }),
      expect.any(Function),
    );
    const outgoing = hostByTestId(renderer.root, 'home-ambient-outgoing-layer')[0];
    const current = hostByTestId(renderer.root, 'home-ambient-current-layer')[0];
    expect(outgoing.findAllByType(Stop).map((s) => s.props.stopColor)).toContain(
      blue.primary,
    );
    expect(current.findAllByType(Stop).map((s) => s.props.stopColor)).toContain(
      green.primary,
    );

    // Completing the crossfade unmounts the outgoing layer.
    expect(mockPendingTimingCallbacks).toHaveLength(1);
    act(() => {
      mockPendingTimingCallbacks[0](true);
    });
    expect(hostByTestId(renderer.root, 'home-ambient-outgoing-layer')).toHaveLength(0);
    expect(
      hostByTestId(renderer.root, 'home-ambient-current-layer')[0]
        .findAllByType(Stop)
        .map((s) => s.props.stopColor),
    ).toContain(green.primary);

    act(() => renderer.unmount());
  });

  test('ignores stale crossfade completion callbacks on rapid track switches and drops buffer when hidden', () => {
    mockAutoCompleteTiming = false;
    const rose = deriveCoverPalette('#E11D48');

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground isVisible coverColor="#2463EB" />,
      );
    });

    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible coverColor="#1DB954" />,
      );
    });
    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible coverColor="#E11D48" />,
      );
    });
    expect(mockPendingTimingCallbacks).toHaveLength(2);

    // Firing the stale first callback must not clear the active second crossfade.
    act(() => {
      mockPendingTimingCallbacks[0](true);
    });
    expect(hostByTestId(renderer.root, 'home-ambient-outgoing-layer')).toHaveLength(1);

    // Hiding Home mid-crossfade immediately cleans up the outgoing buffer.
    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible={false} coverColor="#E11D48" />,
      );
    });
    expect(hostByTestId(renderer.root, 'home-ambient-outgoing-layer')).toHaveLength(0);
    expect(
      hostByTestId(renderer.root, 'home-ambient-current-layer')[0]
        .findAllByType(Stop)
        .map((s) => s.props.stopColor),
    ).toContain(rose.primary);

    act(() => renderer.unmount());
  });

  test('does not trigger a crossfade when switching between two tracks that share the same effective palette', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeAmbientBackground isVisible coverColor="#808080" />,
      );
    });
    withTiming.mockClear();

    act(() => {
      renderer.update(
        <HomeAmbientBackground isVisible coverColor="#777777" />,
      );
    });
    expect(withTiming).not.toHaveBeenCalled();
    act(() => renderer.unmount());
  });
});
