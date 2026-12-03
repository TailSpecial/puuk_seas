import { useTranslation } from '../../shared/localization/useLanguage';
import { musicLabel } from '../../shared/localization/musicLabel';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { GlassSurface, useTheme, useThemedStyles } from '../../shared/theme';
import MiniPlayerTrackCard from './MiniPlayerTrackCard';
import defaultStyles from './playerStyles';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const MINI_CAPSULE_HEIGHT = 58;
const ACTIONS_ESTIMATED_WIDTH = 96;

const createMiniPlayerStyles = ({ colors, radii, spacing }) =>
  StyleSheet.create({
    capsuleWrap: {
      width: '100%',
    },
    capsule: {
      width: '100%',
      height: MINI_CAPSULE_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      paddingRight: spacing.xs,
    },
    trackViewport: {
      flex: 1,
      height: 44,
      overflow: 'hidden',
    },
    trackMediaLayer: {
      flex: 1,
      height: 44,
    },
    trackTitle: { color: colors.chromeLabel },
    trackArtist: { color: colors.chromeSecondary },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      zIndex: 10,
    },
    progressTrack: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      bottom: 0,
      height: 2,
      backgroundColor: colors.hairline,
      borderRadius: radii.full,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: colors.accent,
      borderRadius: radii.full,
    },
  });

const MiniPlayerBar = ({
  styles: propStyles,
  currentTrack,
  displayTitle,
  isPlaying,
  isStartingPlayback,
  isPlayerVisible,
  handleExpand,
  togglePlayPause,
  fetchNextTrack: _fetchNextTrack,
  nextTrack,
  previousTrack,
  trackSwipeX,
  miniPlayerAnimatedStyle,
  panGesture,
  bottomBarHeight,
  insets,
  expandProgress,
  onToggleLike,
  isLiked,
  progress,
  currentTime,
  duration,
}) => {
  const translate = useTranslation();
  const { colors, spacing, preferences, material } = useTheme();
  const themedStyles = useThemedStyles(createMiniPlayerStyles);
  const styles = propStyles || defaultStyles;
  const liquid = material === 'liquid';
  const trackStyles = useMemo(
    () =>
      liquid
        ? {
            ...styles,
            miniPlayerTitle: [styles.miniPlayerTitle, themedStyles.trackTitle],
            miniPlayerArtist: [
              styles.miniPlayerArtist,
              themedStyles.trackArtist,
            ],
          }
        : styles,
    [liquid, styles, themedStyles],
  );
  const title =
    musicLabel(displayTitle || currentTrack?.title, translate) || 'Puuk';
  const artist =
    musicLabel(currentTrack?.artist, translate) || translate('selectTrack');
  const trackIsLiked =
    isLiked !== undefined ? isLiked : !!currentTrack?.is_liked;

  const rawCoverColor = currentTrack?.cover_color;
  const coverTint =
    preferences.miniPlayerCoverTint &&
    typeof rawCoverColor === 'string' &&
    rawCoverColor.trim().length > 0
      ? rawCoverColor.trim()
      : undefined;

  const progressRatio =
    typeof progress === 'number' && Number.isFinite(progress)
      ? Math.min(1, Math.max(0, progress))
      : typeof currentTime === 'number' &&
          typeof duration === 'number' &&
          duration > 0
        ? Math.min(1, Math.max(0, currentTime / duration))
        : null;

  // Matches App.js horizontal swipe travel distance so incoming cards land at x = 0.
  const slideDistance = SCREEN_WIDTH - 100 + 24;
  const defaultViewportWidth = Math.max(
    120,
    SCREEN_WIDTH - spacing.lg * 2 - ACTIONS_ESTIMATED_WIDTH - spacing.xs,
  );
  const [viewportWidth, setViewportWidth] = useState(defaultViewportWidth);
  const [expanding, setExpanding] = useState(false);

  // UIKit ignores ancestor opacity. Cross the JS boundary only when the
  // gesture leaves or returns to the collapsed end, including cancellation.
  useAnimatedReaction(
    () => liquid && (expandProgress?.value ?? 0) > 0.04,
    (awayFromMini, previous) => {
      if (awayFromMini !== (previous ?? false))
        runOnJS(setExpanding)(awayFromMini);
    },
  );

  const handleViewportLayout = useCallback((event) => {
    const measured = event?.nativeEvent?.layout?.width;
    if (typeof measured === 'number' && measured > 0) {
      setViewportWidth((prev) => (prev === measured ? prev : measured));
    }
  }, []);

  // Моментальное скрытие при старте разворачивания, чтобы не было кроссфейда с FullPlayerModal
  const trackMediaVisibilityStyle = useAnimatedStyle(() => {
    if (!expandProgress) return {};
    const isExpandedOrExpanding = expandProgress.value > 0.005;
    return {
      opacity: isExpandedOrExpanding ? 0 : 1,
    };
  });

  const capsuleAnimatedStyle = useAnimatedStyle(() => {
    if (liquid || !expandProgress) return {};
    const opacity = interpolate(
      expandProgress.value,
      [0, 0.2],
      [1, 0],
      Extrapolation.CLAMP,
    );
    return { opacity };
  });

  const currentTrackAnimatedStyle = useAnimatedStyle(() => {
    const swipeX = trackSwipeX ? trackSwipeX.value : 0;
    return {
      transform: [{ translateX: swipeX }],
    };
  });

  const nextTrackAnimatedStyle = useAnimatedStyle(() => {
    if (!nextTrack || !trackSwipeX) return { display: 'none' };
    const swipeX = trackSwipeX.value;
    return {
      transform: [{ translateX: slideDistance + swipeX }],
      display: 'flex',
    };
  });

  const prevTrackAnimatedStyle = useAnimatedStyle(() => {
    if (!previousTrack || !trackSwipeX) return { display: 'none' };
    const swipeX = trackSwipeX.value;
    return {
      transform: [{ translateX: -slideDistance + swipeX }],
      display: 'flex',
    };
  });

  const miniButtonsAnimatedStyle = useAnimatedStyle(() => {
    if (!expandProgress) return {};
    const opacity = interpolate(
      expandProgress.value,
      [0, 0.2],
      [1, 0],
      Extrapolation.CLAMP,
    );
    const translateX = interpolate(
      expandProgress.value,
      [0, 0.2],
      [0, 20],
      Extrapolation.CLAMP,
    );
    return {
      opacity,
      transform: [{ translateX }],
    };
  });

  const content = (
    <Animated.View
      style={[
        styles.miniPlayerContainer,
        bottomBarHeight
          ? { height: bottomBarHeight, paddingBottom: insets?.bottom || 0 }
          : null,
        miniPlayerAnimatedStyle,
      ]}
      pointerEvents={isPlayerVisible ? 'none' : 'auto'}
    >
      <Animated.View
        style={[themedStyles.capsuleWrap, !liquid && capsuleAnimatedStyle]}
      >
        <GlassSurface
          variant="chrome"
          interactive
          visible={
            liquid
              ? !!currentTrack && !isPlayerVisible && !expanding
              : undefined
          }
          tintColor={coverTint}
          style={themedStyles.capsule}
          testID="mini-player-surface"
        >
          <TouchableOpacity
            style={themedStyles.trackViewport}
            onPress={handleExpand}
            onLayout={handleViewportLayout}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${artist}`}
            accessibilityHint={translate('expandControls')}
          >
            <Animated.View
              style={[themedStyles.trackMediaLayer, trackMediaVisibilityStyle]}
            >
              {/* Подготовленный предыдущий трек слева */}
              <MiniPlayerTrackCard
                track={previousTrack}
                title={previousTrack?.title}
                artist={previousTrack?.artist}
                width={viewportWidth}
                style={prevTrackAnimatedStyle}
                styles={trackStyles}
              />

              {/* Текущий трек по центру */}
              <MiniPlayerTrackCard
                track={currentTrack}
                title={title}
                artist={artist}
                width={viewportWidth}
                style={currentTrackAnimatedStyle}
                styles={trackStyles}
              />

              {/* Подготовленный следующий трек справа */}
              <MiniPlayerTrackCard
                track={nextTrack}
                title={nextTrack?.title}
                artist={nextTrack?.artist}
                width={viewportWidth}
                style={nextTrackAnimatedStyle}
                styles={trackStyles}
              />
            </Animated.View>
          </TouchableOpacity>

          <Animated.View
            style={[themedStyles.actionsRow, miniButtonsAnimatedStyle]}
          >
            <TouchableOpacity
              testID="mini-like-button"
              accessibilityRole="button"
              accessibilityLabel={translate(
                trackIsLiked ? 'removeFromFavorites' : 'addToFavorites',
              )}
              accessibilityState={{ selected: trackIsLiked }}
              style={styles.miniPlayerButton}
              onPress={(e) => {
                e.stopPropagation();
                onToggleLike && onToggleLike();
              }}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              activeOpacity={0.7}
            >
              <Ionicons
                name={trackIsLiked ? 'heart' : 'heart-outline'}
                size={22}
                color={
                  trackIsLiked ? colors.chromeAccent : colors.chromeSecondary
                }
              />
            </TouchableOpacity>
            <TouchableOpacity
              testID="mini-play-button"
              accessibilityRole="button"
              accessibilityLabel={translate(
                isPlaying || isStartingPlayback ? 'pause' : 'playAction',
              )}
              accessibilityState={{ busy: !!isStartingPlayback }}
              style={styles.miniPlayerButton}
              onPress={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              activeOpacity={0.7}
            >
              {isStartingPlayback ? (
                <ActivityIndicator size="small" color={colors.chromeLabel} />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={24}
                  color={colors.chromeLabel}
                />
              )}
            </TouchableOpacity>
          </Animated.View>

          {progressRatio !== null && (
            <View
              pointerEvents="none"
              style={themedStyles.progressTrack}
              testID="mini-player-progress"
            >
              <View
                testID="mini-player-progress-fill"
                style={[
                  themedStyles.progressFill,
                  { width: `${progressRatio * 100}%` },
                ]}
              />
            </View>
          )}
        </GlassSurface>
      </Animated.View>
    </Animated.View>
  );

  if (panGesture) {
    return <GestureDetector gesture={panGesture}>{content}</GestureDetector>;
  }

  return content;
};

export default React.memo(MiniPlayerBar);
