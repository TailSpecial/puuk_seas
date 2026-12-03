import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import AmbientBackground from '../AmbientBackground';
import playerStyles from '../playerStyles';

jest.mock('../../../shared/media/CoverImage', () => {
  const React = require('react');
  const { View } = require('react-native');
  return (props) => <View testID="ambient-cover-image" {...props} />;
});

jest.mock('expo-blur', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BlurView: (props) => <View testID="ambient-blur-view" {...props} />,
  };
});

jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: (props) => (
      <View testID="ambient-linear-gradient" {...props} />
    ),
  };
});

const mockCancelAnimation = jest.fn();
const mockWithTiming = jest.fn((to, config, cb) => {
  if (typeof cb === 'function') cb(true);
  return to;
});
const mockWithRepeat = jest.fn((anim) => anim);
const mockWithSequence = jest.fn((...anims) => anims[0]);

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: {
      View: (props) => <View {...props} />,
    },
    useSharedValue: (init) => require('react').useRef({ value: init }).current,
    useAnimatedStyle: (fn) => fn(),
    withTiming: (to, config, cb) => mockWithTiming(to, config, cb),
    withRepeat: (anim, count, reverse) => mockWithRepeat(anim, count, reverse),
    withSequence: (...anims) => mockWithSequence(...anims),
    cancelAnimation: (val) => mockCancelAnimation(val),
    runOnJS: (fn) => fn,
    interpolate: (val, input, output) => {
      if (val <= input[0]) return output[0];
      if (val >= input[1]) return output[1];
      return (
        output[0] +
        ((val - input[0]) / (input[1] - input[0])) * (output[1] - output[0])
      );
    },
    Extrapolation: { CLAMP: 'clamp' },
    Easing: {
      bezier: () => () => {},
    },
    ReduceMotion: {
      System: 'system',
    },
  };
});

jest.mock('../../../shared/api/api', () => ({
  authFetch: jest.fn(),
}));

describe('AmbientBackground - Apple Music Style Full Player Ambient Background', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const trackA = {
    id: 101,
    title: 'Track A',
    artist: 'Artist A',
    coverArt: 'https://puuk.fun/api/cover/101',
    cover_color: '#ff5500',
  };

  const trackB = {
    id: 102,
    title: 'Track B',
    artist: 'Artist B',
    coverArt: 'https://puuk.fun/api/cover/102',
    cover_color: '#00cc88',
  };

  const trackWithoutColor = {
    id: 103,
    title: 'Track C',
    artist: 'Artist C',
    coverArt: 'https://puuk.fun/api/cover/103',
  };

  it('renders with pointerEvents="none" and accessibility elements hidden', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={true}
          isPlayerVisible={true}
        />,
      );
    });

    const root = renderer.root;
    const outerViews = root.findAllByType(require('react-native').View);
    const container = outerViews[0];

    expect(container.props.pointerEvents).toBe('none');
    expect(container.props.accessibilityElementsHidden).toBe(true);
    expect(container.props.importantForAccessibility).toBe(
      'no-hide-descendants',
    );
  });

  it('renders hardware BlurView and multi-stop contrast vignette gradient', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={true}
          isPlayerVisible={true}
        />,
      );
    });

    const root = renderer.root;
    const blurView = root.findByProps({ testID: 'ambient-blur-view' });
    expect(blurView).toBeDefined();
    expect(blurView.props.tint).toBe('dark');

    const gradient = root.findByProps({ testID: 'ambient-linear-gradient' });
    expect(gradient).toBeDefined();
    expect(gradient.props.colors.length).toBe(4);
  });

  it('fills the player behind both tracks, including the blur and vignette', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground currentTrack={trackA} nextTrack={trackB} isPlayerVisible />,
      );
    });
    const fullSize = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 };
    expect(StyleSheet.flatten(playerStyles.container)).toMatchObject(fullSize);

    const backgrounds = renderer.root.findAll(node => node.type === 'View' &&
      ['ambient-cover-image', 'ambient-blur-view', 'ambient-linear-gradient'].includes(node.props.testID));
    expect(backgrounds).toHaveLength(6);
    for (const element of backgrounds) {
      // Only the artwork itself is a scaled thumbnail. Its wrappers, the blur
      // and the vignette must fill their parent independently of image size.
      let node = element.props.testID === 'ambient-cover-image' ? element.parent : element;
      while (node) {
        if (node.type === 'View') expect(StyleSheet.flatten(node.props.style)).toMatchObject(fullSize);
        node = node.parent;
      }
    }
  });

  it('renders dual blurred CoverImage layers with heavy blurRadius', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={true}
          isPlayerVisible={true}
        />,
      );
    });

    const root = renderer.root;
    // Query host View elements with testID to match exact component instances
    const covers = root.findAll(
      (n) => n.type === 'View' && n.props.testID === 'ambient-cover-image',
    );
    expect(covers.length).toBe(2);
    expect(covers[0].props.source).toBe(trackA.coverArt);
    for (const cover of covers) {
      const { width, transform } = cover.props.style;
      expect(width * require('react-native').PixelRatio.get()).toBeLessThanOrEqual(256.01);
      expect(cover.props.blurRadius * transform[0].scale).toBeGreaterThanOrEqual(35);
    }
  });

  it('uses vibrant track.cover_color for soft SVG radial gradient accent pools', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={true}
          isPlayerVisible={true}
        />,
      );
    });

    const root = renderer.root;
    const softOrbs = root.findAll(
      (n) => n.type === 'View' && n.props.testID === 'ambient-soft-orb',
    );
    expect(softOrbs.length).toBe(2);

    const stops = root.findAllByType(require('react-native-svg').Stop);
    expect(stops.length).toBeGreaterThan(0);
    expect(stops[0].props.stopColor).toBe(trackA.cover_color);
  });

  it('renders the color resolved by the player when the track has no embedded color', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(<AmbientBackground
        currentTrack={trackWithoutColor} color="#9933ff" isPlaying isPlayerVisible
      />);
    });

    const root = renderer.root;
    const softOrbs = root.findAll(
      (n) => n.type === 'View' && n.props.testID === 'ambient-soft-orb',
    );
    expect(softOrbs.length).toBe(2);

    const stops = root.findAllByType(require('react-native-svg').Stop);
    expect(stops[0].props.stopColor).toBe('#9933ff');
  });

  const screen = (track, nextTrack) => <AmbientBackground
    currentTrack={track} nextTrack={nextTrack} isPlaying isPlayerVisible
  />;
  const images = (renderer, track) => renderer.root.findAll(
    n => n.type === 'View' && n.props.testID === 'ambient-cover-image' && n.props.source === track.coverArt,
  );
  const fades = () => mockWithTiming.mock.calls.filter(([, config]) => config.duration === 650);

  it('prepares the queued artwork, waits for both images and keeps its native views through promotion', async () => {
    let renderer;
    await act(async () => { renderer = TestRenderer.create(screen(trackA, trackB)); });
    const prepared = images(renderer, trackB);
    expect(prepared).toHaveLength(2);
    await act(async () => { prepared[0].props.onLoadEnd(); });
    await act(async () => { renderer.update(screen(trackB)); });
    expect(fades()).toHaveLength(0);
    const colors = renderer.root.findAllByType(require('react-native-svg').Stop).map(n => n.props.stopColor);
    expect(colors).toContain(trackA.cover_color);
    expect(colors).toContain(trackB.cover_color);
    await act(async () => { prepared[1].props.onLoadEnd(); });
    expect(fades()).toHaveLength(1);
    expect(images(renderer, trackA)).toHaveLength(0);
    expect(images(renderer, trackB)[0]).toBe(prepared[0]);
  });

  it('finishes the visible blend and discards intermediate selections during rapid skips', async () => {
    mockWithTiming.mockImplementation((to) => to);
    let renderer;
    try {
      await act(async () => { renderer = TestRenderer.create(screen(trackA, trackB)); });
      await act(async () => { images(renderer, trackB).forEach(n => n.props.onLoadEnd()); });
      await act(async () => { renderer.update(screen(trackB)); });
      const finish = fades()[0][2];
      await act(async () => { renderer.update(screen(trackWithoutColor)); });
      await act(async () => { renderer.update(screen(trackA)); });
      expect(images(renderer, trackWithoutColor)).toHaveLength(0);
      expect(images(renderer, trackB)).toHaveLength(2);
      await act(async () => { finish(true); });
      await act(async () => { images(renderer, trackA).forEach(n => n.props.onLoadEnd()); });
      expect(fades()).toHaveLength(2);
      await act(async () => { finish(true); });
      expect(images(renderer, trackB)).toHaveLength(2);
      await act(async () => { fades()[1][2](true); });
      expect(images(renderer, trackA)).toHaveLength(2);
      expect(images(renderer, trackB)).toHaveLength(0);
    } finally {
      mockWithTiming.mockImplementation((to, config, cb) => { cb?.(true); return to; });
      await act(async () => { renderer?.unmount(); });
    }
  });

  it('crossfades to a track with no artwork without waiting for image events', async () => {
    let renderer;
    await act(async () => { renderer = TestRenderer.create(screen(trackA)); });
    await act(async () => { renderer.update(screen({ id: 404 })); });
    expect(fades()).toHaveLength(1);
    expect(images(renderer, trackA)).toHaveLength(0);
  });

  it('cancels motion animations when isPlayerVisible is false', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={true}
          isPlayerVisible={false}
        />,
      );
    });

    expect(mockCancelAnimation).toHaveBeenCalled();
  });

  it('runs breathing and drifting animations when isPlaying and isPlayerVisible are true', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={true}
          isPlayerVisible={true}
        />,
      );
    });

    expect(mockWithRepeat).toHaveBeenCalled();
  });

  it('gently returns to resting scale when paused', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <AmbientBackground
          currentTrack={trackA}
          isPlaying={false}
          isPlayerVisible={true}
        />,
      );
    });

    // Resting scale 1.2 with 1200ms easing
    expect(mockWithTiming).toHaveBeenCalledWith(
      1.2,
      expect.objectContaining({ duration: 1200 }),
      undefined,
    );
  });
});
