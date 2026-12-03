import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  AccessibilityInfo,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import * as SecureStore from 'expo-secure-store';
import MiniPlayerBar from '../MiniPlayerBar';
import {
  DEFAULT_ACCENT,
  GlassSurface,
  ThemeProvider,
  palette,
  radii,
} from '../../../shared/theme';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  updateSetting,
} from '../../../shared/storage/settings';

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

jest.mock('../../../shared/media/CoverImage', () => 'CoverImage');
let mockReaction;

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    GestureDetector: ({ gesture, children }) => (
      <View testID="mini-gesture-detector" gesture={gesture}>
        {children}
      </View>
    ),
    Gesture: {
      Pan: () => {
        const gesture = {
          activeOffsetY: () => gesture,
          activeOffsetX: () => gesture,
          failOffsetX: () => gesture,
          failOffsetY: () => gesture,
          onStart: () => gesture,
          onUpdate: () => gesture,
          onEnd: () => gesture,
        };
        return gesture;
      },
    },
  };
});

jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Comp) => Comp,
      View,
      Text,
    },
    useAnimatedStyle: (fn) => fn(),
    useAnimatedReaction: (prepare, react) => {
      mockReaction = { prepare, react };
    },
    useReducedMotion: () => false,
    runOnJS: (fn) => fn,
    interpolate: (_val, _in, output) => output[0],
    Extrapolation: { CLAMP: 'clamp' },
  };
});

describe('MiniPlayerBar', () => {
  const mockCurrent = {
    id: 1,
    title: 'Current Song',
    artist: 'Current Artist',
    coverArt: 'http://c.jpg',
    cover_color: '#3A7BD5',
  };
  const mockPrev = {
    id: 0,
    title: 'Prev Song',
    artist: 'Prev Artist',
    coverArt: 'http://p.jpg',
  };
  const mockNext = {
    id: 2,
    title: 'Next Song',
    artist: 'Next Artist',
    coverArt: 'http://n.jpg',
  };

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

  it('renders prepared next and previous tracks along with the current track without ThemeProvider', async () => {
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MiniPlayerBar
          currentTrack={mockCurrent}
          previousTrack={mockPrev}
          nextTrack={mockNext}
          trackSwipeX={{ value: 0 }}
          expandProgress={{ value: 0 }}
          isPlaying={true}
        />,
      );
    });

    const root = renderer.root;
    const textNodes = root.findAllByType('Text');
    const renderedTexts = textNodes.map((n) => n.props.children);

    expect(renderedTexts).toContain('Current Song');
    expect(renderedTexts).toContain('Current Artist');
    expect(renderedTexts).toContain('Prev Song');
    expect(renderedTexts).toContain('Prev Artist');
    expect(renderedTexts).toContain('Next Song');
    expect(renderedTexts).toContain('Next Artist');

    const surface = root.findByType(GlassSurface);
    expect(surface.props.variant).toBe('chrome');
    expect(surface.props.interactive).toBe(true);
    expect(surface.props.tintColor).toBeUndefined();

    const covers = root.findAllByType('CoverImage');
    expect(covers.length).toBe(3);
    const flatCoverStyle = Object.assign(
      {},
      ...(Array.isArray(covers[1].props.style)
        ? covers[1].props.style
        : [covers[1].props.style]),
    );
    expect(flatCoverStyle.borderRadius).toBe(radii.artwork);

    // No progress bar when progress props are absent
    expect(
      root.findAllByProps({ testID: 'mini-player-progress' }),
    ).toHaveLength(0);

    await act(async () => renderer.unmount());
  });

  it('shows the selected song and allows pause while its audio is loading', async () => {
    const togglePlayPause = jest.fn();
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MiniPlayerBar
          currentTrack={mockCurrent}
          isStartingPlayback
          togglePlayPause={togglePlayPause}
        />,
      );
    });
    expect(
      renderer.root.findAllByType('Text').map((node) => node.props.children),
    ).toContain(mockCurrent.title);
    const play = renderer.root.findByProps({ testID: 'mini-play-button' });
    expect(play.props.accessibilityState.busy).toBe(true);
    expect(play.props.accessibilityLabel).toBe('Pause');
    act(() => play.props.onPress({ stopPropagation() {} }));
    expect(togglePlayPause).toHaveBeenCalledTimes(1);
    act(() => renderer.unmount());
  });

  it('opens the full player when pressing the current track', () => {
    const handleExpand = jest.fn();
    let renderer;
    act(() => {
      renderer = TestRenderer.create(
        <MiniPlayerBar
          currentTrack={mockCurrent}
          isPlayerVisible={false}
          expandProgress={{ value: 0 }}
          handleExpand={handleExpand}
        />,
      );
    });
    const track = renderer.root
      .findAllByType(TouchableOpacity)
      .find((node) => node.props.onPress === handleExpand);
    expect(track.props.accessibilityRole).toBe('button');
    expect(track.props.accessibilityLabel).toBe('Current Song, Current Artist');
    act(() => {
      track.props.onPress();
    });
    expect(handleExpand).toHaveBeenCalledTimes(1);
    act(() => {
      renderer.unmount();
    });
  });

  it('renders like button to the left of play/pause with accessibility labels and theme accent', async () => {
    const onToggleLike = jest.fn();
    const togglePlayPause = jest.fn();

    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <MiniPlayerBar
          currentTrack={mockCurrent}
          previousTrack={mockPrev}
          nextTrack={mockNext}
          trackSwipeX={{ value: 0 }}
          isPlaying={false}
          togglePlayPause={togglePlayPause}
          onToggleLike={onToggleLike}
          isLiked={true}
        />,
      );
    });

    const root = renderer.root;
    const likeButton = root.findByProps({ testID: 'mini-like-button' });
    const playButton = root.findByProps({ testID: 'mini-play-button' });
    expect(likeButton).toBeTruthy();
    expect(playButton).toBeTruthy();

    expect(likeButton.props.accessibilityRole).toBe('button');
    expect(likeButton.props.accessibilityLabel).toBe('Remove from Favorites');
    expect(likeButton.props.accessibilityState).toEqual({ selected: true });
    expect(playButton.props.accessibilityLabel).toBe('Play');

    const likeIcon = likeButton.findByType('Ionicons');
    expect(likeIcon.props.name).toBe('heart');
    expect(likeIcon.props.color).toBe(DEFAULT_ACCENT);

    act(() => {
      likeButton.props.onPress({ stopPropagation: jest.fn() });
    });
    expect(onToggleLike).toHaveBeenCalledTimes(1);

    act(() => {
      playButton.props.onPress({ stopPropagation: jest.fn() });
    });
    expect(togglePlayPause).toHaveBeenCalledTimes(1);

    // Verify unliked state accessibilityLabel and token color
    await act(async () => {
      renderer.update(
        <MiniPlayerBar
          currentTrack={mockCurrent}
          isPlaying={false}
          togglePlayPause={togglePlayPause}
          onToggleLike={onToggleLike}
          isLiked={false}
        />,
      );
    });
    const unlikedBtn = renderer.root.findByProps({
      testID: 'mini-like-button',
    });
    expect(unlikedBtn.props.accessibilityLabel).toBe('Add to Favorites');
    expect(unlikedBtn.props.accessibilityState).toEqual({ selected: false });
    expect(unlikedBtn.findByType('Ionicons').props.color).toBe(
      palette.textSecondary,
    );

    await act(async () => renderer.unmount());
  });

  it('applies ThemeProvider accent, optional cover tint, panGesture, and progress line when supplied', async () => {
    const customAccent = '#5AC8FA';
    const mockPanGesture = { id: 'mini-pan' };
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <MiniPlayerBar
            currentTrack={mockCurrent}
            isPlaying={true}
            isLiked={true}
            panGesture={mockPanGesture}
            progress={0.4}
            togglePlayPause={jest.fn()}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      await updateSetting('accentColor', customAccent);
      await updateSetting('miniPlayerCoverTint', true);
    });

    const root = renderer.root;
    const detector = root.findByProps({ testID: 'mini-gesture-detector' });
    expect(detector.props.gesture).toBe(mockPanGesture);

    const surface = root.findByType(GlassSurface);
    expect(surface.props.tintColor).toBe('#3A7BD5');

    const likeIcon = root
      .findByProps({ testID: 'mini-like-button' })
      .findByType('Ionicons');
    expect(likeIcon.props.color).toBe(customAccent);

    const progressTrack = root.findByProps({ testID: 'mini-player-progress' });
    expect(progressTrack).toBeTruthy();
    const progressFill = root.findByProps({
      testID: 'mini-player-progress-fill',
    });
    const fillStyle = StyleSheet.flatten(progressFill.props.style);
    expect(fillStyle.width).toBe('40%');
    expect(fillStyle.backgroundColor).toBe(customAccent);

    await act(async () => renderer.unmount());
  });

  it('dematerializes during expansion and restores the same capsule on a cancelled drag', async () => {
    isLiquidGlassAvailable.mockReturnValueOnce(true);
    const expandProgress = { value: 0 };
    const mini = (visible) => (
      <ThemeProvider>
        <MiniPlayerBar
          currentTrack={mockCurrent}
          expandProgress={expandProgress}
          isPlayerVisible={visible}
        />
      </ThemeProvider>
    );
    let renderer;
    await act(async () => {
      renderer = TestRenderer.create(mini(false));
    });
    const glass = renderer.root
      .findAllByType(View)
      .find((v) => v.props.glassEffectStyle);
    act(() => glass.props.onLayout({}));
    expect(glass.props).toMatchObject({
      colorScheme: 'auto',
      isInteractive: true,
      glassEffectStyle: { style: 'regular', animate: true },
    });
    expandProgress.value = 0.5;
    act(() => mockReaction.react(mockReaction.prepare(), false));
    expect(glass.props.glassEffectStyle.style).toBe('none');
    expandProgress.value = 0;
    act(() => mockReaction.react(mockReaction.prepare(), true));
    expect(glass.props.glassEffectStyle.style).toBe('regular');
    act(() => renderer.update(mini(true)));
    expect(glass.props.glassEffectStyle.style).toBe('none');
    expect(glass.props.pointerEvents).toBe('none');
    act(() => renderer.unmount());
  });
});
