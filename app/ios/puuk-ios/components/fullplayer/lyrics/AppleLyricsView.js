import React, { useEffect, useRef, useCallback, useMemo, useSyncExternalStore } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { parseLyricsResult } from '../../../offline/lyrics/provider';
import { useTranslation } from '../../../shared/localization/useLanguage';
import { getTrackId } from '../../../shared/domain/trackAdapter';
import { TopBlurOverlay, BottomBlurOverlay } from '../BlurOverlays';
import PlayerArtistLine from '../PlayerArtistLine';
import ReactLyricsBody, { LYRIC_LINE_STYLE } from './ReactLyricsBody';
import SwiftLyricsBody, { hasSwiftLyrics } from './SwiftLyricsBody';

import { getSettings, addSettingsListener } from '../../../shared/storage/settings';

import { buildLyricStops } from './linerMotion';

const getSmoothLyricScroll = () => getSettings().smoothLyricScroll === true;

const createLyricsStyles = ({
  width,
  height,
  insets,
}) => ({
  appleLyricsContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: width,
    height: height,
    backgroundColor: 'transparent',
  },
  lyricsMiniHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 30,
    height: 40,
  },
  lyricsMiniArtSpacer: {
    width: 44,
    height: 44,
    marginRight: 16,
  },
  lyricsMiniTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  lyricsMiniTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
    letterSpacing: -0.25,
  },
  lyricsMiniArtist: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    letterSpacing: -0.125,
  },
  syncedLyricsWrapper: {
    flex: 1,
    width: width,
    height: height,
    overflow: 'hidden',
  },
  syncedLyricsList: {
    width: width,
    paddingTop: (insets?.top || 47) + 115,
    paddingHorizontal: 30,
  },
  lyricsScrollView: {
    width: width,
    height: height,
  },
  lyricLine: LYRIC_LINE_STYLE,
  noLyricsText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 18,
    textAlign: 'center',
    marginTop: 100,
  },
  lyricsHeartBtn: {
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  plainLyricsWrapper: {
    paddingVertical: 10,
    paddingBottom: 40,
  },
  plainSectionTitle: {
    color: '#FFDAB9',
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: 22,
    marginBottom: 8,
  },
  plainLyricText: {
    color: '#ffffff',
    fontSize: 21,
    fontWeight: '600',
    lineHeight: 34,
    letterSpacing: -0.3,
    marginVertical: 4,
    textAlign: 'left',
  },
  plainStanzaSpacer: {
    height: 18,
  },
});

const AppleLyricsView = ({
  lyricsResult,
  player,
  sourceAttemptId,
  isLyricsView,
  currentTrack,
  currentTime: fallbackTime,
  isPlayerVisible,
  isQueueVisible,
  seekTo,
  onToggleLike,
  trackIsLiked,
  displayTitle,
  displayArtist,
  playbackRate,
  insets,
  width,
  height,
  contentAnimatedStyle,
  lyricsTransition,
  lyricsViewAnimatedStyle,
  lyricsMiniHeaderAnimatedStyle,
  lyricsMiniTextAnimatedStyle,
  lyricsMiniHeartAnimatedStyle,
  lyricsContentAnimatedStyle,
  onCloseLyrics,
  lyricsHeaderSwipeGesture,
  onExitCompactMode,
  isEffectivelyCompact,
  onLyricsCompactChange,
  onRegisterResetTimer,
  isControlsInteractionActive = false,
}) => {
  const smoothScroll = useSyncExternalStore(addSettingsListener, getSmoothLyricScroll);
  const translate = useTranslation();
  const trackId = getTrackId(currentTrack);
  const visibleLyricsResult = isPlayerVisible ? lyricsResult : undefined;
  const parsed = useMemo(() => parseLyricsResult(visibleLyricsResult, trackId), [visibleLyricsResult, trackId]);
  const stops = useMemo(() => smoothScroll && parsed.isSynced ? buildLyricStops(parsed.lines) : [],
    [parsed, smoothScroll]);
  const isLyricsCompactRef = useRef(isEffectivelyCompact);
  isLyricsCompactRef.current = isEffectivelyCompact;
  const inactivityTimerRef = useRef(null);
  const controlsInteractionRef = useRef(isControlsInteractionActive);
  controlsInteractionRef.current = isControlsInteractionActive;

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    if (isLyricsView && !isLyricsCompactRef.current && !controlsInteractionRef.current) {
      inactivityTimerRef.current = setTimeout(() => {
        isLyricsCompactRef.current = true;
        onLyricsCompactChange?.(true);
      }, 3000);
    }
  }, [isLyricsView, onLyricsCompactChange]);

  useEffect(() => {
    resetInactivityTimer();
  }, [isControlsInteractionActive, resetInactivityTimer]);

  useEffect(() => {
    isLyricsCompactRef.current = false;
    onLyricsCompactChange?.(false);
    resetInactivityTimer();
  }, [trackId, onLyricsCompactChange, resetInactivityTimer]);

  const exitCompactMode = useCallback(() => {
    isLyricsCompactRef.current = false;
    onLyricsCompactChange?.(false);
    resetInactivityTimer();
  }, [onLyricsCompactChange, resetInactivityTimer]);

  const onExitCompactModeRef = useRef(onExitCompactMode);
  onExitCompactModeRef.current = onExitCompactMode;
  useEffect(() => {
    if (onExitCompactModeRef.current) {
      onExitCompactModeRef.current(exitCompactMode);
    }
  }, [exitCompactMode]);

  const onRegisterResetTimerRef = useRef(onRegisterResetTimer);
  onRegisterResetTimerRef.current = onRegisterResetTimer;
  useEffect(() => {
    if (onRegisterResetTimerRef.current) {
      onRegisterResetTimerRef.current(resetInactivityTimer);
    }
  }, [resetInactivityTimer]);

  useEffect(() => () => clearTimeout(inactivityTimerRef.current), []);
  const internalLyricsOverlaysStyle = useAnimatedStyle(() => {
    if (!lyricsTransition) return { opacity: 1 };
    const val =
      typeof lyricsTransition.value === 'number' ? lyricsTransition.value : 1;
    const clamped = Math.max(0.2, Math.min(0.85, val));
    const opacity = (clamped - 0.2) / 0.65;
    return { opacity };
  });

  const styles = useMemo(
    () =>
      createLyricsStyles({
        width,
        height,
        insets,
      }),
    [width, height, insets?.top],
  );
  const renderedHeader = useMemo(() => (
    <GestureDetector gesture={lyricsHeaderSwipeGesture}>
      <Animated.View style={[styles.lyricsMiniHeader, lyricsMiniHeaderAnimatedStyle, {
        zIndex: 20, position: 'absolute', top: 0, left: 0, right: 0,
        paddingTop: (insets?.top || 47) + 10, height: (insets?.top || 47) + 64,
        backgroundColor: 'transparent', paddingHorizontal: 30,
      }]}>
        <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
          onPress={onCloseLyrics} activeOpacity={0.8}>
          <View style={styles.lyricsMiniArtSpacer} />
          <Animated.View style={[styles.lyricsMiniTextContainer, lyricsMiniTextAnimatedStyle]}>
            <Text style={styles.lyricsMiniTitle} numberOfLines={1}>{displayTitle}</Text>
            <PlayerArtistLine playbackRate={playbackRate}>
              <Text style={styles.lyricsMiniArtist} numberOfLines={1}>{displayArtist}</Text>
            </PlayerArtistLine>
          </Animated.View>
        </TouchableOpacity>
        <Animated.View style={lyricsMiniHeartAnimatedStyle}>
          <TouchableOpacity onPress={() => onToggleLike?.()}
            accessibilityRole="button"
            accessibilityLabel={translate(trackIsLiked ? 'removeFromFavorites' : 'addToFavorites')}
            accessibilityState={{ selected: trackIsLiked }}
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={styles.lyricsHeartBtn}>
            <Ionicons name={trackIsLiked ? 'heart' : 'heart-outline'} size={24}
              color={trackIsLiked ? '#ff2d55' : '#e5e5ea'} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  ), [lyricsHeaderSwipeGesture, styles, lyricsMiniHeaderAnimatedStyle,
    lyricsMiniTextAnimatedStyle, lyricsMiniHeartAnimatedStyle, insets?.top,
    onCloseLyrics, displayTitle, displayArtist, playbackRate, onToggleLike, trackIsLiked, translate]);
  const isActive = isLyricsView && !isQueueVisible;

  return (
    <>
      {isPlayerVisible && (
        <Animated.View
          style={[
            styles.appleLyricsContainer,
            contentAnimatedStyle,
            lyricsViewAnimatedStyle,
            {
              position: 'absolute',
              top: 0,
              left: 0,
              width: width,
              height: height,
              zIndex: 5,
            },
          ]}
          pointerEvents={isActive ? 'auto' : 'none'}
          accessibilityElementsHidden={!isActive}
          importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}
        >
          {/* Header changes with track/actions, never with audio position. */}
          {renderedHeader}

          {/* Body */}
          <Animated.View
            style={[
              { flex: 1, width: '100%', overflow: 'hidden' },
              lyricsContentAnimatedStyle,
            ]}
          >
            {hasSwiftLyrics ? (
              <SwiftLyricsBody
                key={trackId} stops={stops} smoothScroll={smoothScroll} parsed={parsed} loading={lyricsResult?.state === 'loading'}
                player={player} sourceAttemptId={sourceAttemptId} fallbackTime={fallbackTime}
                visible={isPlayerVisible && isLyricsView && !isQueueVisible}
                compact={isEffectivelyCompact} insets={insets} seekTo={seekTo}
                onDragStart={() => clearTimeout(inactivityTimerRef.current)}
                onInteractionEnd={resetInactivityTimer}
              />
            ) : (
              <ReactLyricsBody stops={stops} smoothScroll={smoothScroll} parsed={parsed} lyricsResult={lyricsResult} trackId={trackId}
                player={player} sourceAttemptId={sourceAttemptId} fallbackTime={fallbackTime}
                isLyricsView={isLyricsView}
                isPlayerVisible={isPlayerVisible} isQueueVisible={isQueueVisible} seekTo={seekTo}
                insets={insets} width={width} height={height} styles={styles}
                isEffectivelyCompact={isEffectivelyCompact} inactivityTimerRef={inactivityTimerRef}
                isLyricsCompactRef={isLyricsCompactRef} resetInactivityTimer={resetInactivityTimer} />
            )}
          </Animated.View>

          {/* Top and Bottom Blur Vignettes */}
          <Animated.View
            style={[StyleSheet.absoluteFill, internalLyricsOverlaysStyle]}
            pointerEvents="none"
          >
            <TopBlurOverlay insets={insets} />
            <BottomBlurOverlay insets={insets} />
          </Animated.View>
        </Animated.View>
      )}
    </>
  );
};

export default React.memo(AppleLyricsView);
