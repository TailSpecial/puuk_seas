import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  DeviceEventEmitter,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import { Stop } from 'react-native-svg';
import HomeScreen from '../HomeScreen';
import YourMixCard from '../YourMixCard';
import { useRecentlyListened } from '../useRecentlyListened';
import { deriveCoverPalette } from '../../../shared/color/coverPalette';
import { DEFAULT_ACCENT } from '../../../shared/theme';
import { AMBIENT_REST_DELAY_MS } from '../useAmbientColor';
import { requestAudioReactivity } from '../../../shared/audio/audioReactivity';

jest.mock('../useRecentlyListened', () => ({
  useRecentlyListened: jest.fn(() => ({
    tracks: [],
    isLoading: false,
    refresh: jest.fn(),
  })),
}));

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
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Comp) => Comp,
      View,
      Text,
      FlatList,
    },
    // Stable across renders, like the real shared value.
    useSharedValue: (init) => require('react').useRef({ value: init }).current,
    useAnimatedStyle: (fn) => fn(),
    useAnimatedScrollHandler: () => jest.fn(),
    useAnimatedReaction: jest.fn(),
    useReducedMotion: () => false,
    interpolate: (value, input, output) =>
      value <= input[0] ? output[0] : output[output.length - 1],
    Extrapolation: { CLAMP: 'clamp' },
    withSpring: (to) => to,
    withTiming: (to, _config, cb) => {
      if (typeof cb === 'function') cb(true);
      return to;
    },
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
    FadeInDown: {
      delay: () => ({
        duration: () => ({}),
      }),
    },
    FadeInRight: {
      delay: () => ({
        duration: () => ({}),
      }),
    },
  };
});

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

describe('HomeScreen', () => {
  const mockTracks = [
    {
      id: 'tr-1',
      title: 'Song One',
      artist: 'Artist One',
      coverArt: 'https://puuk.app/cov1.jpg',
    },
    {
      id: 'tr-2',
      title: 'Song Two',
      artist: 'Artist Two',
      coverArt: 'https://puuk.app/cov2.jpg',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('reuses the wave card on playback updates and updates its visibility', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<HomeScreen tracks={mockTracks} />);
    });
    const initialRenders = YourMixCard.mock.calls.length;
    expect(initialRenders).toBeGreaterThan(0);

    act(() => {
      renderer.update(
        <HomeScreen tracks={mockTracks} currentTrack={mockTracks[0]} isPlaying />,
      );
    });
    expect(YourMixCard).toHaveBeenCalledTimes(initialRenders);

    act(() => {
      renderer.update(
        <HomeScreen
          tracks={mockTracks}
          currentTrack={mockTracks[0]}
          isPlaying
          isVisible={false}
        />,
      );
    });
    expect(YourMixCard.mock.lastCall[0].isVisible).toBe(false);
    act(() => renderer.unmount());
  });

  test('mounts full-screen HomeAmbientBackground behind transparent FlatList, in the accent at rest and the cover while playing', () => {
    jest.useFakeTimers();
    const coloredTrack = {
      ...mockTracks[0],
      cover_color: '#2463EB',
    };
    const coverPalette = deriveCoverPalette('#2463EB');
    const accentPalette = deriveCoverPalette(DEFAULT_ACCENT);
    const render = (isPlaying) => (
      <HomeScreen
        tracks={mockTracks}
        currentTrack={coloredTrack}
        isPlaying={isPlaying}
        isVisible
      />
    );

    let renderer;
    act(() => {
      renderer = TestRenderer.create(render(false));
    });

    const root = renderer.root;
    const bg = () => root.findByProps({ testID: 'home-ambient-background' });
    expect(bg().props.pointerEvents).toBe('none');

    const flatList = root.findByType(FlatList);
    expect(StyleSheet.flatten(flatList.props.style).backgroundColor).toBe(
      'transparent',
    );

    const stopColors = () =>
      bg()
        .findAllByType(Stop)
        .map((s) => s.props.stopColor);
    // Paused or idle: the theme accent colours the backdrop.
    expect(stopColors()).toContain(accentPalette.primary);
    expect(stopColors()).not.toContain(coverPalette.primary);

    // Playing: the cover takes over at once.
    act(() => renderer.update(render(true)));
    expect(stopColors()).toContain(coverPalette.primary);

    // A short pause (buffering, next track) keeps the cover and does not
    // re-render YourMixCard.
    const rendersBeforePause = YourMixCard.mock.calls.length;
    act(() => renderer.update(render(false)));
    act(() => jest.advanceTimersByTime(AMBIENT_REST_DELAY_MS - 100));
    act(() => renderer.update(render(true)));
    expect(stopColors()).toContain(coverPalette.primary);
    expect(YourMixCard).toHaveBeenCalledTimes(rendersBeforePause);

    // A real pause settles back to the accent.
    act(() => renderer.update(render(false)));
    act(() => jest.advanceTimersByTime(AMBIENT_REST_DELAY_MS));
    expect(stopColors()).toContain(accentPalette.primary);

    act(() => renderer.unmount());
    jest.useRealTimers();
  });

  test('renders YourMixCard and tracks list directly below it', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
          onStartWave={() => {}}
        />,
      );
    });

    const root = renderer.root;
    const card = root.findByType(YourMixCard);
    expect(card).toBeTruthy();

    const texts = root.findAllByType(Text);
    const hasSongOne = texts.some((t) => t.props.children === 'Song One');
    const hasSongTwo = texts.some((t) => t.props.children === 'Song Two');
    expect(hasSongOne).toBe(true);
    expect(hasSongTwo).toBe(true);
  });

  test('passes onPlayTrack when a track row is tapped', () => {
    const onPlayTrackMock = jest.fn();
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
          onPlayTrack={onPlayTrackMock}
          onStartWave={() => {}}
        />,
      );
    });

    const root = renderer.root;
    const touchables = root.findAllByType(TouchableOpacity);
    // Find the touchable for the first track
    const firstTrackTouchable = touchables.find((t) => {
      const textChildren = t.findAllByType(Text);
      return textChildren.some((child) => child.props.children === 'Song One');
    });

    expect(firstTrackTouchable).toBeTruthy();
    act(() => {
      firstTrackTouchable.props.onPress();
    });

    expect(onPlayTrackMock).toHaveBeenCalledWith(mockTracks[0]);
  });

  test('passes onStartWave callback to YourMixCard', () => {
    const onStartWaveMock = jest.fn();
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
          onStartWave={onStartWaveMock}
        />,
      );
    });

    const root = renderer.root;
    const card = root.findByType(YourMixCard);
    act(() => {
      card.props.onPress();
    });

    expect(onStartWaveMock).toHaveBeenCalledTimes(1);
  });

  test('listens to PUUK_SCROLL_TO_TOP_HOME event safely', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
        />,
      );
    });

    expect(() => {
      act(() => {
        DeviceEventEmitter.emit('PUUK_SCROLL_TO_TOP_HOME');
      });
    }).not.toThrow();

    expect(() => {
      act(() => {
        renderer.unmount();
      });
    }).not.toThrow();
  });

  test('renders GenreMixesSection with "made for you" under YourMixCard', () => {
    const mockGenreMixes = [
      {
        id: 'genre-rock',
        genre: 'Rock',
        title: 'Rock for you',
        tracks: [{ id: 'tr-1', title: 'Rock Song', artist: 'Rocker' }],
      },
      {
        id: 'genre-ambient',
        genre: 'Ambient',
        title: 'Ambient for you',
        tracks: [{ id: 'tr-2', title: 'Space Wind', artist: 'Sky' }],
      },
    ];

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
          genreMixes={mockGenreMixes}
        />,
      );
    });

    const root = renderer.root;
    const texts = root.findAllByType(Text).map((t) => t.props.children);

    expect(texts).toContain('Genre Mixes');
    expect(texts).toContain('made for you');
    expect(texts).toContain('Rock');
    expect(texts).toContain('Ambient');
  });

  test('renders header dimming scrim with pointerEvents="none"', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
        />,
      );
    });

    const root = renderer.root;
    const scrim = root.findByProps({ testID: 'home-header-scrim' });
    expect(scrim).toBeTruthy();
    expect(scrim.props.pointerEvents).toBe('none');
  });

  test('renders RecentlyListenedSection in header when history exists', () => {
    useRecentlyListened.mockReturnValueOnce({
      tracks: [
        { id: 'rec-1', title: 'Recent Song 1', artist: 'Recent Artist 1' },
      ],
      isLoading: false,
      refresh: jest.fn(),
    });

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
        />,
      );
    });

    const root = renderer.root;
    const section = root.findByProps({ testID: 'recently-listened-section' });
    expect(section).toBeTruthy();

    const texts = root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Recently listened');
    expect(texts).toContain('Recent Song 1');

    // Verify ordering in header: Section Header Tracks is rendered after Recently listened
    const tracksHeader = texts.indexOf('Tracks');
    const recentlyListenedIndex = texts.indexOf('Recently listened');
    expect(recentlyListenedIndex).toBeLessThan(tracksHeader);
  });

  test('tapping RecentlyListened card calls onPlayTrack, ellipsis calls onPressEllipsis', () => {
    const onPlayTrack = jest.fn();
    const onPressEllipsis = jest.fn();

    const recentTrack = { id: 'rec-1', title: 'Recent Song 1', artist: 'Recent Artist 1' };
    useRecentlyListened.mockReturnValue({
      tracks: [recentTrack],
      isLoading: false,
      refresh: jest.fn(),
    });

    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
          onPlayTrack={onPlayTrack}
          onPressEllipsis={onPressEllipsis}
        />,
      );
    });

    const root = renderer.root;
    const card = root.findByProps({ testID: 'recently-listened-card-rec-1' });
    act(() => {
      card.props.onPress();
    });
    expect(onPlayTrack).toHaveBeenCalledWith(recentTrack);

    const ellipsis = root.findByProps({ testID: 'recently-listened-ellipsis-rec-1' });
    act(() => {
      ellipsis.props.onPress({ stopPropagation: jest.fn() });
    });
    expect(onPressEllipsis).toHaveBeenCalledWith(recentTrack);
  });

  test('pagination triggers onLoadMoreTracks when scrolling near end', () => {
    const onLoadMoreTracks = jest.fn();
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          isPlaying={false}
          currentTrack={null}
          hasMoreTracks={true}
          isLoadingMoreTracks={false}
          onLoadMoreTracks={onLoadMoreTracks}
        />,
      );
    });

    const root = renderer.root;
    const flatList = root.findByType(FlatList);
    act(() => {
      flatList.props.onEndReached();
    });
    expect(onLoadMoreTracks).toHaveBeenCalledTimes(1);
  });

  test('falls back to HomeAmbientBackground when native PuukAmbient is unavailable', () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <HomeScreen
          tracks={mockTracks}
          currentTrack={{ ...mockTracks[0], cover_color: '#2463EB' }}
          isPlaying
          isVisible
        />,
      );
    });

    expect(
      renderer.root.findAllByProps({ testID: 'home-ambient-background' }).length,
    ).toBeGreaterThan(0);
    expect(
      renderer.root.findAllByProps({ testID: 'native-ambient-background' }),
    ).toHaveLength(0);
    expect(requestAudioReactivity).toHaveBeenCalledTimes(1);

    act(() => renderer.unmount());
  });
});
